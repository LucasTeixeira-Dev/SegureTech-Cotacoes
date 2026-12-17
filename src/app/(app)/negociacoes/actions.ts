"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { criarSupabase } from "@/lib/supabase/server";
import { exigirUsuario } from "@/lib/auth";
import { lerReais, somenteDigitos, UFS } from "@/lib/formato";
import { etapaValida, nomeEtapa } from "@/lib/negociacao";
import type { EstadoAcao } from "@/components/form-acao";

type CamposNegociacao = {
  cliente_nome: string;
  cliente_celular: string;
  cliente_email: string | null;
  placa: string | null;
  tipo_veiculo: string;
  marca: string;
  modelo: string;
  ano_modelo: number | null;
  valor_fipe_centavos: number;
  uf: string;
  codigo_fipe: string | null;
};

function lerCampos(d: FormData): CamposNegociacao | string {
  const s = (k: string) => String(d.get(k) ?? "").trim();
  const nome = s("cliente_nome");
  const celular = somenteDigitos(s("cliente_celular"));
  const email = s("cliente_email");
  const placa = s("placa").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const tipo = s("tipo_veiculo");
  const marca = s("marca");
  const modelo = s("modelo");
  const anoTxt = s("ano_modelo");
  const valor = lerReais(s("valor_fipe"));
  const uf = s("uf").toUpperCase();

  if (nome.length < 3) return "Informe o nome do cliente.";
  if (celular.length < 10 || celular.length > 13) return "Informe o celular com DDD.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "E-mail inválido.";
  if (placa && !/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placa)) return "Placa inválida (ex.: ABC1D23 ou ABC1234).";
  if (!["carro", "moto", "caminhao"].includes(tipo)) return "Escolha o tipo do veículo.";
  if (!marca || !modelo) return "Informe marca e modelo do veículo.";
  const ano = anoTxt ? Number(anoTxt) : null;
  if (ano != null && (!Number.isInteger(ano) || ano < 1950 || ano > 2100)) return "Ano do modelo inválido.";
  if (valor == null || valor <= 0) return "Informe o valor FIPE.";
  if (!UFS.some((u) => u.uf === uf)) return "Escolha o estado onde o veículo circula.";

  return {
    cliente_nome: nome,
    cliente_celular: celular,
    cliente_email: email || null,
    placa: placa || null,
    tipo_veiculo: tipo,
    marca,
    modelo,
    ano_modelo: ano,
    valor_fipe_centavos: valor,
    uf,
    codigo_fipe: s("codigo_fipe") || null,
  };
}

type PlacaEmUso = { numero: number; etapa: string; vendedor: string | null; minha: boolean; id: string | null };

/** Placa é única (uma por veículo). Devolve a mensagem de erro, ou null se a placa está livre. */
async function placaRepetida(
  sb: Awaited<ReturnType<typeof criarSupabase>>,
  placa: string | null,
  ignorar?: string,
): Promise<string | null> {
  if (!placa) return null;
  const { data } = await sb.rpc("placa_em_uso", { p_placa: placa, p_ignorar: ignorar ?? null });
  const uso = data as PlacaEmUso | null;
  if (!uso) return null;
  const etapa = nomeEtapa(uso.etapa);
  return uso.minha
    ? `A placa ${placa} já está na negociação nº ${uso.numero} (${etapa}). Abra essa negociação pelo Funil em vez de cadastrar o veículo de novo.`
    : `A placa ${placa} já está em uma negociação de ${uso.vendedor ?? "outro vendedor"} (nº ${uso.numero}, ${etapa}). Fale com ele ou com o administrador.`;
}

/**
 * R1/R3 aplicadas já no cadastro: o estado precisa ter regional e a base precisa atendê-la.
 * Sem isso a negociação nunca poderia virar cotação, então nem é criada.
 */
async function baseNaoAtende(
  sb: Awaited<ReturnType<typeof criarSupabase>>,
  baseId: string,
  uf: string,
): Promise<EstadoAcao> {
  const [{ data: regional }, { data: base }] = await Promise.all([
    sb.from("regionais").select("id, nome").contains("ufs", [uf]).maybeSingle(),
    sb.from("bases").select("nome, regionais").eq("id", baseId).maybeSingle(),
  ]);
  if (!base) return { erro: "Base de vendas não encontrada. Fale com o administrador.", codigo: "base_inexistente" };
  if (!regional) {
    return { erro: `O estado ${uf} não pertence a nenhuma regional, então não dá pra cotar nele.`, codigo: "uf_sem_regional" };
  }
  if (!(base.regionais as string[]).includes(regional.id)) {
    return {
      erro: `A sua base (${base.nome}) não atende a regional ${regional.nome} (estado ${uf}). Escolha o estado onde o veículo circula dentro da sua área ou fale com o administrador.`,
      codigo: "regional_fora_da_base",
    };
  }
  return null;
}

const ERRO_PLACA_DUPLICADA = (placa: string | null) =>
  `A placa ${placa ?? ""} já está cadastrada em outra negociação.`;

export async function criarNegociacao(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  if (!usuario.base_id) return { erro: "Seu usuário não está ligado a uma base. Fale com o administrador." };
  const campos = lerCampos(d);
  if (typeof campos === "string") return { erro: campos };

  const sb = await criarSupabase();
  const foraDaBase = await baseNaoAtende(sb, usuario.base_id, campos.uf);
  if (foraDaBase) return foraDaBase;
  const repetida = await placaRepetida(sb, campos.placa);
  if (repetida) return { erro: repetida };

  const { data, error } = await sb
    .from("negociacoes")
    .insert({ ...campos, vendedor_id: usuario.id, base_id: usuario.base_id })
    .select("id")
    .single();
  if (error?.code === "23505") return { erro: ERRO_PLACA_DUPLICADA(campos.placa) };
  if (error) return { erro: `Não foi possível salvar: ${error.message}` };

  await sb.from("negociacao_eventos").insert({
    negociacao_id: data.id,
    autor_id: usuario.id,
    tipo: "criada",
    para_etapa: "novo_lead",
    texto: "Negociação criada",
  });
  revalidatePath("/negociacoes");
  redirect(`/negociacoes/${data.id}/cotar`);
}

export async function atualizarNegociacao(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  const id = String(d.get("id") ?? "");
  const campos = lerCampos(d);
  if (typeof campos === "string") return { erro: campos };
  const sb = await criarSupabase();
  const { data: atual } = await sb.from("negociacoes").select("base_id").eq("id", id).maybeSingle();
  if (!atual) return { erro: "Negociação não encontrada." };
  const foraDaBase = await baseNaoAtende(sb, atual.base_id, campos.uf);
  if (foraDaBase) return foraDaBase;
  const repetida = await placaRepetida(sb, campos.placa, id);
  if (repetida) return { erro: repetida };

  const { error } = await sb.from("negociacoes").update(campos).eq("id", id);
  if (error?.code === "23505") return { erro: ERRO_PLACA_DUPLICADA(campos.placa) };
  if (error) return { erro: error.message };
  await sb.from("negociacao_eventos").insert({
    negociacao_id: id,
    autor_id: usuario.id,
    tipo: "nota",
    texto: "Dados do cliente/veículo atualizados",
  });
  revalidatePath(`/negociacoes/${id}`);
  return { ok: "Dados atualizados. Gere uma nova cotação para refletir as mudanças." };
}

export async function moverEtapa(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  const id = String(d.get("id") ?? "");
  const etapa = String(d.get("etapa") ?? "");
  const motivo = String(d.get("motivo_perda") ?? "").trim();
  if (!etapaValida(etapa)) return { erro: "Etapa inválida." };
  if (etapa === "perdida" && !motivo) return { erro: "Informe o motivo da perda." };

  const sb = await criarSupabase();
  const { data: atual } = await sb.from("negociacoes").select("etapa").eq("id", id).single();
  if (!atual) return { erro: "Negociação não encontrada." };
  if (atual.etapa === etapa) return { ok: "Já está nessa etapa." };

  const { error } = await sb
    .from("negociacoes")
    .update({ etapa, motivo_perda: etapa === "perdida" ? motivo : null })
    .eq("id", id);
  if (error) return { erro: error.message };

  await sb.from("negociacao_eventos").insert({
    negociacao_id: id,
    autor_id: usuario.id,
    tipo: "etapa",
    de_etapa: atual.etapa,
    para_etapa: etapa,
    texto: etapa === "perdida" ? `Perdida: ${motivo}` : `Movida para ${nomeEtapa(etapa)}`,
  });
  revalidatePath("/negociacoes");
  revalidatePath(`/negociacoes/${id}`);
  revalidatePath("/");
  return { ok: `Movida para ${nomeEtapa(etapa)}.` };
}

export async function adicionarNota(_: EstadoAcao, d: FormData): Promise<EstadoAcao> {
  const usuario = await exigirUsuario();
  const id = String(d.get("id") ?? "");
  const texto = String(d.get("texto") ?? "").trim();
  if (!texto) return { erro: "Escreva a anotação." };
  const sb = await criarSupabase();
  const { error } = await sb
    .from("negociacao_eventos")
    .insert({ negociacao_id: id, autor_id: usuario.id, tipo: "nota", texto: texto.slice(0, 1000) });
  if (error) return { erro: error.message };
  revalidatePath(`/negociacoes/${id}`);
  return { ok: "Anotação registrada." };
}
