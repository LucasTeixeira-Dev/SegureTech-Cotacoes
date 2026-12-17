import { describe, expect, it } from "vitest";
import dados from "../../../data/dados.json";
import { calcularCotacao, configDoBanco, type ConfigMotor, type EntradaCotacao, type LinhasConfig } from "./index";

// Simula o que o seed grava no banco e confere que o motor dá o mesmo resultado.
const d = dados as unknown as ConfigMotor & { casos_de_conferencia: { casos: { id: string; entrada: EntradaCotacao }[] } };

const linhas: LinhasConfig = {
  regionais: d.regionais,
  bases: d.bases.map((b) => ({ ...b, publico: b.publico ?? null })),
  categorias: d.categorias,
  servicos: d.servicos.map((s) => ({ ...s, tipo: s.tipo ?? null })),
  adicionais: d.adicionais,
  planos: d.planos.map((p) => ({ ...p, descricao: p.descricao ?? null })),
  plano_composicao: d.planos.flatMap((p) =>
    Object.entries(p.composicao).map(([regional_id, c]) => ({ plano_id: p.id, regional_id, ...c })),
  ),
  tabelas: d.tabelas.map((t) => ({ ...t, regional_id: t.regional })),
  faixas: d.tabelas.flatMap((t) =>
    t.faixas.map((f) => ({
      tabela_id: t.id,
      categoria_id: f.categoria,
      fipe_de_centavos: String(f.fipe_de_centavos), // bigint chega como string às vezes
      fipe_ate_centavos: f.fipe_ate_centavos,
      adesao_centavos: f.adesao_centavos,
      participacao_tipo: f.participacao.tipo,
      participacao_valor: f.participacao.tipo === "fixa" ? f.participacao.centavos : f.participacao.bps,
      cobra_rastreador: f.cobra_rastreador,
      mensalidades: f.mensalidades,
    })),
  ),
  listas_veiculos: Object.entries(d.listas_de_veiculos).flatMap(([lista_id, cats]) =>
    Object.entries(cats).flatMap(([categoria_id, marcas]) => marcas.map((m) => ({ lista_id, categoria_id, ...m }))),
  ),
};

describe("configDoBanco", () => {
  const cfg = configDoBanco(linhas);
  it.each(d.casos_de_conferencia.casos.map((c) => [c.id, c.entrada] as const))(
    "%s: mesmo resultado lendo do banco",
    (_id, entrada) => {
      expect(calcularCotacao(entrada, cfg)).toEqual(calcularCotacao(entrada, d));
    },
  );
});
