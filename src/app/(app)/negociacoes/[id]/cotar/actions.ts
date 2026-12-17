"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { criarSupabase, type Supabase } from "@/lib/supabase/server";
import { exigirUsuario, type Usuario } from "@/lib/auth";
import { carregarConfigMotor } from "@/lib/config-motor";
import { calcularCotacao, type ConfigMotor, type EntradaCotacao, type ResultadoCotacao } from "@/lib/motor";
import { hojeSP, nomeUF } from "@/lib/formato";
import type { Negociacao } from "@/lib/negociacao";

export interface Ajustes {
  plano: string | null;
  adicionais: Record<string, string[]>;
  adesoes: Record<string, number>;
  cupom_pct: number | null;
  /** só admin: para conferir cotações em outra data/base */
  data?: string | null;
  base?: string | null;
}

export interface Simulacao {
  resultado: ResultadoCotacao;
  /** Só quando o resultado é `adicionais_conflitantes` ou `regional_fora_da_base`: os planos calculados
   *  mesmo assim, para a tela continuar mostrando os cartões e a pessoa corrigir ali mesmo.
   *  Nunca é gravada (gerarCotacao recalcula sem prévia). */
  previa?: ResultadoCotacao;
  entrada: EntradaCotacao;
  nomes: { regional?: string; tabela?: string; categoria?: string; base?: string };
}

async function montar(sb: Supabase, usuario: Usuario, negociacaoId: string, ajustes: Ajustes) {
  const { data: neg } = await sb.from("negociacoes").select("*").eq("id", negociacaoId).maybeSingle<Negociacao>();
  if (!neg) throw new Error("Negociação não encontrada.");

  const admin = usuario.papel === "admin";
  const data = admin && ajustes.data && /^\d{4}-\d{2}-\d{2}$/.test(ajustes.data) ? ajustes.data : hojeSP();
  const base = admin && ajustes.base ? ajustes.base : neg.base_id;

  const entrada: EntradaCotacao = {
    data,
    base,
    uf: neg.uf,
    tipo: neg.tipo_veiculo,
    marca: neg.marca,
    modelo: neg.modelo,
    ano_modelo: neg.ano_modelo,
    valor_fipe_centavos: Number(neg.valor_fipe_centavos),
    plano: ajustes.plano || null,
    adicionais: ajustes.adicionais ?? {},
    adesoes: ajustes.adesoes ?? {},
    cupom_pct: ajustes.cupom_pct ?? null,
  };

  const cfg = await carregarConfigMotor(sb, { uf: neg.uf, data, baseId: base });
  const resultado = calcularCotacao(entrada, cfg);
  return { neg, entrada, resultado, cfg };
}

function nomesDe(cfg: ConfigMotor, r: ResultadoCotacao, baseId: string) {
  if (r.status === "erro") return { base: cfg.bases.find((b) => b.id === baseId)?.nome };
  const tabela = cfg.tabelas.find((t) => t.id === r.tabela);
  return {
    regional: cfg.regionais.find((x) => x.id === r.regional)?.nome,
    tabela: tabela?.nome,
    categoria: r.categoria ? cfg.categorias.find((c) => c.id === r.categoria)?.nome : undefined,
    base: cfg.bases.find((b) => b.id === baseId)?.nome,
  };
}

export async function simular(negociacaoId: string, ajustes: Ajustes): Promise<Simulacao> {
  const usuario = await exigirUsuario();
  const sb = await criarSupabase();
  const { entrada, resultado, cfg } = await montar(sb, usuario, negociacaoId, ajustes);
  const comPrevia = ["adicionais_conflitantes", "regional_fora_da_base"];
  const previa =
    resultado.status === "erro" && comPrevia.includes(resultado.codigo)
      ? calcularCotacao(entrada, cfg, { ignorarConflitos: true, ignorarBase: true })
      : undefined;
  return {
    resultado,
    ...(previa ? { previa } : {}),
    entrada,
    nomes: nomesDe(cfg, previa ?? resultado, entrada.base),
  };
}

/** Grava o retrato da cotação (R26). Recalcula no servidor: o navegador só manda os ajustes. */
export async function gerarCotacao(
  negociacaoId: string,
  ajustes: Ajustes,
): Promise<{ erro: string; codigo?: string }> {
  const usuario = await exigirUsuario();
  const sb = await criarSupabase();
  const { neg, entrada, resultado, cfg } = await montar(sb, usuario, negociacaoId, ajustes);

  if (resultado.status === "erro") return { erro: resultado.mensagem, codigo: resultado.codigo };

  const nomes = nomesDe(cfg, resultado, entrada.base);
  const retrato = {
    data: entrada.data,
    cliente: { nome: neg.cliente_nome, celular: neg.cliente_celular, email: neg.cliente_email },
    veiculo: {
      placa: neg.placa,
      tipo: neg.tipo_veiculo,
      marca: neg.marca,
      modelo: neg.modelo,
      ano_modelo: neg.ano_modelo,
      valor_fipe_centavos: Number(neg.valor_fipe_centavos),
      uf: neg.uf,
      uf_nome: nomeUF(neg.uf),
      codigo_fipe: neg.codigo_fipe,
    },
    vendedor: { id: usuario.id, nome: usuario.nome, whatsapp: usuario.whatsapp, email: usuario.email },
    base: { id: entrada.base, nome: nomes.base },
    regional: nomes.regional,
    tabela: nomes.tabela,
    categoria: nomes.categoria,
  };

  const { data: cot, error } = await sb
    .from("cotacoes")
    .insert({
      negociacao_id: neg.id,
      criado_por: usuario.id,
      status: resultado.status,
      plano_escolhido: resultado.status === "ok" ? (resultado.planos.find((p) => p.selecionado)?.plano ?? null) : null,
      valida_ate: resultado.status === "ok" ? resultado.valida_ate : null,
      entrada,
      resultado,
      retrato,
    })
    .select("numero")
    .single();
  if (error) return { erro: `Não foi possível gravar a cotação: ${error.message}` };

  // a negociação anda no funil ao ser cotada pela primeira vez
  if (neg.etapa === "novo_lead") {
    await sb.from("negociacoes").update({ etapa: "cotacao" }).eq("id", neg.id);
  } else {
    await sb.from("negociacoes").update({ atualizado_em: new Date().toISOString() }).eq("id", neg.id);
  }
  await sb.from("negociacao_eventos").insert({
    negociacao_id: neg.id,
    autor_id: usuario.id,
    tipo: "cotacao",
    de_etapa: neg.etapa,
    para_etapa: neg.etapa === "novo_lead" ? "cotacao" : neg.etapa,
    texto:
      resultado.status === "ok"
        ? `Cotação nº ${String(cot.numero).padStart(6, "0")} gerada`
        : `Cotação nº ${String(cot.numero).padStart(6, "0")} registrada fora da tabela (${resultado.mensagem} — código: ${resultado.motivo})`,
  });

  revalidatePath("/negociacoes");
  revalidatePath(`/negociacoes/${neg.id}`);
  revalidatePath("/cotacoes");
  revalidatePath("/");
  redirect(`/negociacoes/${neg.id}?cotacao=${cot.numero}`);
}
