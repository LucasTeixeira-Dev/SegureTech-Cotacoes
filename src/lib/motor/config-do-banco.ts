// Monta a ConfigMotor a partir das linhas das tabelas do Supabase.
// Mantém o motor independente do banco: o app carrega as linhas e passa por aqui.

import type { ConfigMotor, ListasDeVeiculos, Plano, Tabela } from "./tipos";

export interface LinhasConfig {
  regionais: { id: string; nome: string; ufs: string[] }[];
  bases: { id: string; nome: string; publico?: string | string[] | null; regionais: string[] }[];
  categorias: { id: string; nome: string; tipo_veiculo: string; desempate: number }[];
  servicos: { id: string; nome: string; tipo: string | null; descricao?: string | null }[];
  adicionais: { id: string; nome: string; preco_centavos: number; conflita_com: string[] }[];
  planos: {
    id: string;
    nome: string;
    descricao: string | null;
    tipo_veiculo: string;
    ordem: number;
    regionais: string[];
  }[];
  plano_composicao: {
    plano_id: string;
    regional_id: string;
    servicos: unknown;
    adicionais: unknown;
  }[];
  tabelas: {
    id: string;
    regional_id: string;
    nome: string;
    vigente_de: string;
    vigente_ate: string | null;
    adesao_padrao_centavos: number;
    lista_de_veiculos: string;
  }[];
  faixas: {
    tabela_id: string;
    categoria_id: string;
    fipe_de_centavos: number | string;
    fipe_ate_centavos: number | string;
    adesao_centavos: number | null;
    participacao_tipo: "fixa" | "percentual";
    participacao_valor: number;
    cobra_rastreador: boolean;
    mensalidades: Record<string, number>;
  }[];
  listas_veiculos: {
    lista_id: string;
    categoria_id: string;
    marca: string;
    ano_minimo: number | null;
    familias: string[];
    versoes: string[];
  }[];
}

export function configDoBanco(l: LinhasConfig): ConfigMotor {
  const planos: Plano[] = l.planos.map((p) => ({
    id: p.id,
    nome: p.nome,
    descricao: p.descricao ?? "",
    tipo_veiculo: p.tipo_veiculo as Plano["tipo_veiculo"],
    ordem: p.ordem,
    regionais: p.regionais,
    composicao: Object.fromEntries(
      l.plano_composicao
        .filter((c) => c.plano_id === p.id)
        .map((c) => [
          c.regional_id,
          {
            servicos: (c.servicos ?? []) as Plano["composicao"][string]["servicos"],
            adicionais: (c.adicionais ?? []) as Plano["composicao"][string]["adicionais"],
          },
        ]),
    ),
  }));

  const tabelas: Tabela[] = l.tabelas.map((t) => ({
    id: t.id,
    regional: t.regional_id,
    nome: t.nome,
    vigente_de: t.vigente_de,
    vigente_ate: t.vigente_ate,
    adesao_padrao_centavos: t.adesao_padrao_centavos,
    lista_de_veiculos: t.lista_de_veiculos,
    faixas: l.faixas
      .filter((f) => f.tabela_id === t.id)
      .map((f) => ({
        categoria: f.categoria_id,
        fipe_de_centavos: Number(f.fipe_de_centavos),
        fipe_ate_centavos: Number(f.fipe_ate_centavos),
        adesao_centavos: f.adesao_centavos,
        participacao:
          f.participacao_tipo === "fixa"
            ? { tipo: "fixa" as const, centavos: f.participacao_valor }
            : { tipo: "percentual" as const, bps: f.participacao_valor },
        cobra_rastreador: f.cobra_rastreador,
        mensalidades: f.mensalidades ?? {},
      }))
      .sort((a, b) => a.fipe_de_centavos - b.fipe_de_centavos),
  }));

  const listas: ListasDeVeiculos = {};
  for (const m of l.listas_veiculos) {
    ((listas[m.lista_id] ??= {})[m.categoria_id] ??= []).push({
      marca: m.marca,
      ano_minimo: m.ano_minimo,
      familias: m.familias ?? [],
      versoes: m.versoes ?? [],
    });
  }

  return {
    regionais: l.regionais,
    bases: l.bases.map((b) => ({ ...b, publico: b.publico ?? undefined })),
    categorias: l.categorias.map((c) => ({ ...c, tipo_veiculo: c.tipo_veiculo as Plano["tipo_veiculo"] })),
    servicos: l.servicos.map((s) => ({ ...s, tipo: s.tipo ?? undefined })),
    adicionais: l.adicionais,
    planos,
    tabelas,
    listas_de_veiculos: listas,
  };
}
