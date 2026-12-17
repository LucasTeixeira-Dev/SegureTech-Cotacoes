"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirAdmin } from "@/lib/auth";
import { criarSupabase } from "@/lib/supabase/server";
import { lerReais, regiaoDe } from "@/lib/formato";
import type { EstadoAcao } from "@/components/form-acao";

// ------------------------------------------------------------ utilitários
const txt = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const todos = (d: FormData, k: string) => d.getAll(k).map(String).filter(Boolean);
const ok = (msg = "Salvo."): EstadoAcao => ({ ok: msg, em: Date.now() });
const erro = (msg: string): EstadoAcao => ({ erro: msg, em: Date.now() });

function slug(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
}

function inteiroOuNull(v: string): number | null {
  if (v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : NaN;
}

function atualizar() {
  revalidatePath("/configuracao", "layout");
}

function traduzir(e: { message: string; code?: string }) {
  if (e.code === "23503") {
    // a trava do banco já explica onde o item é usado
    return e.message.startsWith("Não dá pra excluir") ? e.message : "Não dá pra excluir: o item está em uso em outra configuração.";
  }
  if (e.code === "23505") return "Já existe um item com esse identificador.";
  return e.message;
}

// ------------------------------------------------------------ regionais
/**
 * Cria uma regional dentro de UMA região, com estados livres, copiando (opcional) a tabela vigente,
 * as faixas, os planos e as bases de outra regional da mesma região. Tudo numa transação só
 * (função `admin_criar_regional`, migration 0010). Ex.: dividir o Sul para bases que atendem só SC.
 */
export async function criarRegional(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const nome = txt(d, "nome");
  const regiao = regiaoDe(txt(d, "regiao"));
  const ufs = [...new Set(todos(d, "ufs").map((u) => u.toUpperCase()))].sort();
  const copiarDe = txt(d, "copiar_de");
  if (!nome) return erro("Informe o nome da regional.");
  if (!regiao) return erro("Escolha a região.");
  if (!ufs.length) return erro("Marque pelo menos um estado da região.");

  const sb = await criarSupabase();
  const movidos = await estadosQueMudam(sb, ufs);
  const base = slug(nome) || regiao.id;
  const { data: existentes } = await sb.from("regionais").select("id").like("id", `${base}%`);
  const usados = new Set((existentes ?? []).map((r) => r.id));
  let id = base;
  for (let i = 2; usados.has(id); i++) id = `${base}_${i}`;

  const { error } = await sb.rpc("admin_criar_regional", {
    p_id: id,
    p_nome: nome,
    p_regiao: regiao.id,
    p_ufs: ufs,
    p_copiar_de: copiarDe && copiarDe !== "nenhuma" ? copiarDe : null,
  });
  if (error) return erro(error.message);
  atualizar();
  return ok(
    (copiarDe && copiarDe !== "nenhuma"
      ? `Regional "${nome}" criada com os preços e planos copiados. Ajuste a tabela dela se o preço for diferente.`
      : `Regional "${nome}" criada sem preços: cadastre uma tabela e a composição dos planos antes de cotar nesses estados.`) +
      movidos,
  );
}

/** " SC saiu de Sul." — estados marcados que hoje estão em outra regional (e vão sair de lá). */
async function estadosQueMudam(sb: Awaited<ReturnType<typeof criarSupabase>>, ufs: string[], exceto?: string) {
  if (!ufs.length) return "";
  let q = sb.from("regionais").select("id, nome, ufs").overlaps("ufs", ufs);
  if (exceto) q = q.neq("id", exceto);
  const { data } = await q;
  const partes = (data ?? []).map((r) => `${(r.ufs as string[]).filter((u) => ufs.includes(u)).join(", ")} saiu de ${r.nome}`);
  return partes.length ? ` ${partes.join("; ")}.` : "";
}

export async function excluirRegional(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const id = txt(d, "id");
  const sb = await criarSupabase();
  // o banco recusa se houver tabela de preço ou base ligada; o que os planos incluíam nela sai junto
  // (migrations 0010 e 0011)
  const { data, error } = await sb.from("regionais").delete().eq("id", id).select("id");
  if (error) return erro(traduzir(error));
  if (!data?.length) return erro("Regional não encontrada.");
  atualizar();
  return ok("Regional excluída.");
}

export async function salvarRegional(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const id = txt(d, "id");
  const nome = txt(d, "nome");
  const ufs = [...new Set(todos(d, "ufs").map((u) => u.toUpperCase()))].sort();
  if (!id) return erro("Regional inválida.");
  if (!nome) return erro("Informe o nome da regional.");

  const sb = await criarSupabase();
  const { data: atual } = await sb.from("regionais").select("regiao").eq("id", id).maybeSingle();
  if (!atual) return erro("Regional não encontrada.");

  // só estados da região da regional (o banco também garante)
  const regiao = regiaoDe(atual.regiao);
  if (!regiao) return erro("Região da regional inválida.");
  const fora = ufs.filter((u) => !(regiao.ufs as readonly string[]).includes(u));
  if (fora.length) return erro(`${fora.join(", ")} não é(são) da região ${regiao.nome}.`);

  // R1: cada estado pertence a uma regional só — o estado marcado que está em outra regional sai de lá
  const movidos = await estadosQueMudam(sb, ufs, id);
  const { data: outras } = await sb.from("regionais").select("id, ufs").neq("id", id).overlaps("ufs", ufs.length ? ufs : ["--"]);
  for (const o of outras ?? []) {
    const { error: e1 } = await sb
      .from("regionais")
      .update({ ufs: (o.ufs as string[]).filter((u) => !ufs.includes(u)) })
      .eq("id", o.id);
    if (e1) return erro(traduzir(e1));
  }

  const { error } = await sb.from("regionais").update({ nome, ufs }).eq("id", id);
  if (error) return erro(traduzir(error));
  atualizar();
  return ok(
    (ufs.length ? "Regional salva." : "Regional salva sem estados: veículos dessa região não cotam até você marcar algum.") + movidos,
  );
}

// ------------------------------------------------------------ bases
export async function salvarBase(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const nome = txt(d, "nome");
  const id = txt(d, "id") || slug(nome).replace(/_/g, "-");
  const novo = txt(d, "novo") === "1";
  const publico = [...new Set(todos(d, "publico"))].filter((p) => p === "interno" || p === "externo");
  const regionais = todos(d, "regionais");
  if (!nome) return erro("Informe o nome da base.");
  if (publico.length === 0) return erro("Marque o público da base: interno, externo ou os dois.");
  const sb = await criarSupabase();
  const { error } = novo
    ? await sb.from("bases").insert({ id, nome, publico, regionais })
    : await sb.from("bases").update({ nome, publico, regionais }).eq("id", id);
  if (error) return erro(traduzir(error));
  atualizar();
  return ok(novo ? "Base criada." : "Base salva.");
}

export async function excluirBase(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const id = txt(d, "id");
  const sb = await criarSupabase();
  const { count } = await sb.from("negociacoes").select("id", { count: "exact", head: true }).eq("base_id", id);
  if (count) return erro("A base tem negociações registradas e não pode ser excluída.");
  const { error } = await sb.from("bases").delete().eq("id", id);
  if (error) return erro(traduzir(error));
  atualizar();
  return ok("Base excluída.");
}

// ------------------------------------------------------------ serviços
export async function salvarServico(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const nome = txt(d, "nome");
  const id = txt(d, "id") || slug(nome);
  const novo = txt(d, "novo") === "1";
  const tipo = txt(d, "tipo") || null;
  const descricao = txt(d, "descricao") || null;
  if (!nome) return erro("Informe o nome do serviço.");
  const sb = await criarSupabase();
  const { error } = novo
    ? await sb.from("servicos").insert({ id, nome, tipo, descricao })
    : await sb.from("servicos").update({ nome, tipo, descricao }).eq("id", id);
  if (error) return erro(traduzir(error));
  atualizar();
  return ok(novo ? "Serviço criado. Inclua-o nos planos em Planos → Composição." : "Serviço salvo.");
}

/**
 * Composições (plano × regional) que usam o serviço ou adicional.
 * Confere no código: o filtro `contains` do supabase-js não monta certo a busca dentro de um
 * array JSON de objetos (nunca achava nada). O banco também barra a exclusão (migration 0009).
 */
async function usosNaComposicao(campo: "servicos" | "adicionais", chave: "servico" | "adicional", id: string) {
  const sb = await criarSupabase();
  const { data, error } = await sb.from("plano_composicao").select(`plano_id, regional_id, ${campo}`);
  if (error) throw new Error(error.message);
  return (data ?? []).filter((c) =>
    ((c as Record<string, unknown>)[campo] as Record<string, string>[] | null)?.some((item) => item[chave] === id),
  );
}

export async function excluirServico(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const id = txt(d, "id");
  const usos = await usosNaComposicao("servicos", "servico", id);
  if (usos.length) return erro(`O serviço está em ${usos.length} composição(ões) de plano. Remova-o dos planos antes.`);
  const sb = await criarSupabase();
  const { error } = await sb.from("servicos").delete().eq("id", id);
  if (error) return erro(traduzir(error));
  atualizar();
  return ok("Serviço excluído.");
}

// ------------------------------------------------------------ adicionais
export async function salvarAdicional(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const nome = txt(d, "nome");
  const id = txt(d, "id") || slug(nome);
  const novo = txt(d, "novo") === "1";
  const preco = lerReais(txt(d, "preco") || "0");
  const conflita_com = todos(d, "conflita_com").filter((x) => x !== id);
  const propagar = txt(d, "propagar") === "1";
  if (!nome) return erro("Informe o nome do adicional.");
  if (preco == null) return erro("Preço inválido.");

  const sb = await criarSupabase();
  const { error } = novo
    ? await sb.from("adicionais").insert({ id, nome, preco_centavos: preco, conflita_com })
    : await sb.from("adicionais").update({ nome, preco_centavos: preco, conflita_com }).eq("id", id);
  if (error) return erro(traduzir(error));

  // conflito é simétrico: se A conflita com B, B conflita com A
  const { data: lista } = await sb.from("adicionais").select("id, conflita_com");
  for (const a of lista ?? []) {
    if (a.id === id) continue;
    const tem = (a.conflita_com as string[]).includes(id);
    const deve = conflita_com.includes(a.id);
    if (tem !== deve) {
      const novoConf = deve ? [...(a.conflita_com as string[]), id] : (a.conflita_com as string[]).filter((x) => x !== id);
      await sb.from("adicionais").update({ conflita_com: novoConf }).eq("id", a.id);
    }
  }

  let msg = novo ? "Adicional criado. Ofereça-o nos planos em Planos → Composição." : "Adicional salvo.";
  if (propagar && !novo) {
    const { data: comps } = await sb.from("plano_composicao").select("plano_id, regional_id, adicionais");
    let n = 0;
    for (const c of comps ?? []) {
      const ads = c.adicionais as { adicional: string; preco_centavos: number }[];
      if (!ads.some((a) => a.adicional === id)) continue;
      await sb
        .from("plano_composicao")
        .update({ adicionais: ads.map((a) => (a.adicional === id ? { ...a, preco_centavos: preco } : a)) })
        .eq("plano_id", c.plano_id)
        .eq("regional_id", c.regional_id);
      n++;
    }
    msg += ` Preço aplicado em ${n} composição(ões).`;
  }
  atualizar();
  return ok(msg);
}

export async function excluirAdicional(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const id = txt(d, "id");
  const usos = await usosNaComposicao("adicionais", "adicional", id);
  if (usos.length) return erro(`O adicional é oferecido em ${usos.length} composição(ões). Remova-o dos planos antes.`);
  const sb = await criarSupabase();
  const { error } = await sb.from("adicionais").delete().eq("id", id);
  if (error) return erro(traduzir(error));
  const { data: lista } = await sb.from("adicionais").select("id, conflita_com").contains("conflita_com", [id]);
  for (const a of lista ?? []) {
    await sb.from("adicionais").update({ conflita_com: (a.conflita_com as string[]).filter((x) => x !== id) }).eq("id", a.id);
  }
  atualizar();
  return ok("Adicional excluído.");
}

// ------------------------------------------------------------ planos
export async function salvarPlano(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const nome = txt(d, "nome");
  const id = txt(d, "id") || slug(nome);
  const novo = txt(d, "novo") === "1";
  const descricao = txt(d, "descricao") || null;
  const tipo_veiculo = txt(d, "tipo_veiculo");
  const ordem = inteiroOuNull(txt(d, "ordem")) ?? 0;
  const regionais = todos(d, "regionais");
  if (!nome) return erro("Informe o nome do plano.");
  if (!["carro", "moto", "caminhao"].includes(tipo_veiculo)) return erro("Tipo de veículo inválido.");
  if (Number.isNaN(ordem)) return erro("Ordem inválida.");
  const sb = await criarSupabase();
  const { error } = novo
    ? await sb.from("planos").insert({ id, nome, descricao, tipo_veiculo, ordem, regionais })
    : await sb.from("planos").update({ nome, descricao, tipo_veiculo, ordem, regionais }).eq("id", id);
  if (error) return erro(traduzir(error));
  atualizar();
  if (novo) redirect(`/configuracao/planos/${id}`);
  return ok("Plano salvo.");
}

export async function excluirPlano(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const id = txt(d, "id");
  const sb = await criarSupabase();
  const { count } = await sb.from("faixas").select("id", { count: "exact", head: true }).not(`mensalidades->${id}`, "is", null);
  if (count) return erro(`O plano tem preço em ${count} faixa(s). Remova os preços das tabelas antes.`);
  const { error } = await sb.from("planos").delete().eq("id", id);
  if (error) return erro(traduzir(error));
  atualizar();
  redirect("/configuracao/planos");
}

/** Composição de um plano numa regional: serviços (com ordem e detalhe) e adicionais (com preço). */
export async function salvarComposicao(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const plano = txt(d, "plano");
  const regional = txt(d, "regional");
  const sb = await criarSupabase();
  const [{ data: servicos }, { data: adicionais }] = await Promise.all([
    sb.from("servicos").select("id"),
    sb.from("adicionais").select("id"),
  ]);

  const itens = (servicos ?? [])
    .filter((s) => d.get(`incluir_${s.id}`) === "1")
    .map((s) => ({
      servico: s.id,
      detalhe: txt(d, `detalhe_${s.id}`),
      ordem: Number(txt(d, `ordem_${s.id}`) || 999),
    }))
    .sort((a, b) => a.ordem - b.ordem)
    .map(({ servico, detalhe }) => (detalhe ? { servico, detalhe } : { servico }));

  const ads: { adicional: string; preco_centavos: number }[] = [];
  for (const a of adicionais ?? []) {
    if (d.get(`oferecer_${a.id}`) !== "1") continue;
    const preco = lerReais(txt(d, `preco_${a.id}`) || "0");
    if (preco == null) return erro(`Preço inválido no adicional ${a.id}.`);
    ads.push({ adicional: a.id, preco_centavos: preco });
  }

  const { error } = await sb
    .from("plano_composicao")
    .upsert({ plano_id: plano, regional_id: regional, servicos: itens, adicionais: ads }, { onConflict: "plano_id,regional_id" });
  if (error) return erro(traduzir(error));
  atualizar();
  return ok(`Composição salva: ${itens.length} serviços e ${ads.length} adicionais.`);
}

// ------------------------------------------------------------ tabelas de preço
export async function salvarTabela(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const id = txt(d, "id");
  const nome = txt(d, "nome");
  const vigente_de = txt(d, "vigente_de");
  const vigente_ate = txt(d, "vigente_ate") || null;
  const adesao = lerReais(txt(d, "adesao_padrao"));
  const lista = txt(d, "lista_de_veiculos");
  if (!nome || !vigente_de) return erro("Informe nome e início da vigência.");
  if (vigente_ate && vigente_ate < vigente_de) return erro("O fim da vigência não pode ser antes do início.");
  if (adesao == null) return erro("Adesão padrão inválida.");
  const sb = await criarSupabase();
  const { error } = await sb
    .from("tabelas")
    .update({ nome, vigente_de, vigente_ate, adesao_padrao_centavos: adesao, lista_de_veiculos: lista })
    .eq("id", id);
  if (error) return erro(traduzir(error));
  atualizar();
  return ok("Tabela salva. Cotações já geradas não mudam.");
}

/** Nova versão de uma tabela: copia as faixas e (opcional) encerra a anterior na véspera. */
export async function novaVersaoTabela(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const origem = txt(d, "origem");
  const vigente_de = txt(d, "vigente_de");
  const encerrar = txt(d, "encerrar") === "1";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vigente_de)) return erro("Informe o início da vigência da nova tabela.");

  const sb = await criarSupabase();
  const { data: t } = await sb.from("tabelas").select("*").eq("id", origem).single();
  if (!t) return erro("Tabela de origem não encontrada.");
  if (vigente_de <= t.vigente_de) return erro("A nova versão precisa começar depois do início da tabela de origem.");

  const id = `${t.regional_id}-${vigente_de}`;
  const [a, m, dia] = vigente_de.split("-");
  const regional = (await sb.from("regionais").select("nome").eq("id", t.regional_id).single()).data?.nome ?? t.regional_id;
  const { error } = await sb.from("tabelas").insert({
    id,
    regional_id: t.regional_id,
    nome: `Tabela ${a} — ${regional} (${dia}/${m})`,
    vigente_de,
    vigente_ate: t.vigente_ate && t.vigente_ate >= vigente_de ? t.vigente_ate : null,
    adesao_padrao_centavos: t.adesao_padrao_centavos,
    lista_de_veiculos: t.lista_de_veiculos,
  });
  if (error) return erro(traduzir(error));

  const { data: faixas } = await sb
    .from("faixas")
    .select("categoria_id, fipe_de_centavos, fipe_ate_centavos, adesao_centavos, participacao_tipo, participacao_valor, cobra_rastreador, mensalidades")
    .eq("tabela_id", origem);
  if (faixas?.length) {
    const { error: e2 } = await sb.from("faixas").insert(faixas.map((f) => ({ ...f, tabela_id: id })));
    if (e2) return erro(traduzir(e2));
  }
  if (encerrar) {
    const vespera = new Date(`${vigente_de}T12:00:00Z`);
    vespera.setUTCDate(vespera.getUTCDate() - 1);
    await sb.from("tabelas").update({ vigente_ate: vespera.toISOString().slice(0, 10) }).eq("id", origem);
  }
  atualizar();
  redirect(`/configuracao/tabelas/${id}`);
}

export async function excluirTabela(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const id = txt(d, "id");
  const sb = await criarSupabase();
  const { error } = await sb.from("tabelas").delete().eq("id", id); // faixas saem em cascata
  if (error) return erro(traduzir(error));
  atualizar();
  redirect("/configuracao/tabelas");
}

function lerFaixa(d: FormData, planos: string[]) {
  const de = lerReais(txt(d, "fipe_de"));
  const ate = lerReais(txt(d, "fipe_ate"));
  const adesaoTxt = txt(d, "adesao");
  const adesao = adesaoTxt ? lerReais(adesaoTxt) : null;
  const tipo = txt(d, "participacao_tipo");
  const valorTxt = txt(d, "participacao_valor");
  if (de == null || ate == null) return "Informe o início e o fim da faixa.";
  if (ate < de) return "O fim da faixa precisa ser maior que o início.";
  if (adesaoTxt && adesao == null) return "Adesão inválida.";
  let participacao_valor: number | null;
  if (tipo === "fixa") participacao_valor = lerReais(valorTxt);
  else if (tipo === "percentual") {
    const pct = Number(valorTxt.replace(",", "."));
    participacao_valor = Number.isFinite(pct) && pct >= 0 ? Math.round(pct * 100) : null; // % → bps
  } else return "Escolha o tipo de participação.";
  if (participacao_valor == null) return "Valor de participação inválido.";

  const mensalidades: Record<string, number> = {};
  for (const p of planos) {
    const v = txt(d, `m_${p}`);
    if (!v) continue;
    const c = lerReais(v);
    if (c == null) return `Mensalidade inválida no plano ${p}.`;
    mensalidades[p] = c;
  }
  return {
    fipe_de_centavos: de,
    fipe_ate_centavos: ate,
    adesao_centavos: adesao,
    participacao_tipo: tipo,
    participacao_valor,
    cobra_rastreador: txt(d, "cobra_rastreador") === "1",
    mensalidades,
  };
}

export async function salvarFaixa(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const id = txt(d, "id");
  const tabela = txt(d, "tabela");
  const categoria = txt(d, "categoria");
  const planos = todos(d, "planos");
  const faixa = lerFaixa(d, planos);
  if (typeof faixa === "string") return erro(faixa);
  const sb = await criarSupabase();
  const { error } = id
    ? await sb.from("faixas").update(faixa).eq("id", Number(id))
    : await sb.from("faixas").insert({ ...faixa, tabela_id: tabela, categoria_id: categoria });
  if (error) return erro(traduzir(error));
  atualizar();
  return ok(id ? "Faixa salva." : "Faixa adicionada.");
}

export async function excluirFaixa(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const sb = await criarSupabase();
  const { error } = await sb.from("faixas").delete().eq("id", Number(txt(d, "id")));
  if (error) return erro(traduzir(error));
  atualizar();
  return ok("Faixa excluída.");
}

// ------------------------------------------------------------ usuários
export async function criarUsuario(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  await exigirAdmin();
  const sb = await criarSupabase();
  const { error } = await sb.rpc("admin_criar_usuario", {
    p_email: txt(d, "email"),
    p_senha: String(d.get("senha") ?? ""),
    p_nome: txt(d, "nome"),
    p_papel: txt(d, "papel"),
    p_base: txt(d, "base_id"),
    p_whatsapp: txt(d, "whatsapp"),
  });
  if (error) return erro(error.message);
  atualizar();
  return ok("Usuário criado. Ele já pode entrar com o e-mail e a senha informados.");
}

export async function salvarUsuario(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const eu = await exigirAdmin();
  const id = txt(d, "id");
  const papel = txt(d, "papel");
  const ativo = txt(d, "ativo") === "1";
  if (id === eu.id && (papel !== "admin" || !ativo)) return erro("Você não pode tirar o seu próprio acesso de administrador.");
  if (!["admin", "vendedor"].includes(papel)) return erro("Perfil inválido.");
  const sb = await criarSupabase();
  const { error } = await sb
    .from("perfis")
    .update({ nome: txt(d, "nome"), papel, base_id: txt(d, "base_id") || null, whatsapp: txt(d, "whatsapp") || null, ativo })
    .eq("id", id);
  if (error) return erro(traduzir(error));
  const senha = String(d.get("senha") ?? "");
  if (senha) {
    const { error: e2 } = await sb.rpc("admin_definir_senha", { p_usuario: id, p_senha: senha });
    if (e2) return erro(e2.message);
  }
  atualizar();
  return ok(senha ? "Usuário salvo e senha redefinida." : "Usuário salvo.");
}
