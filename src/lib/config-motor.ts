import "server-only";
import type { Supabase } from "@/lib/supabase/server";
import { configDoBanco, tabelaVigente, type ConfigMotor, type LinhasConfig } from "@/lib/motor";

async function tudo<T>(consulta: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await consulta;
  if (error) throw new Error(error.message);
  return data ?? [];
}

/**
 * Carrega as tabelas de configuração do banco no formato do motor.
 * Com `para` informado, traz só a lista de veículos da tabela que vale para aquela
 * cotação (a lista inteira tem ~16 mil modelos; não precisa trafegar tudo).
 */
export async function carregarConfigMotor(
  sb: Supabase,
  para?: { uf?: string | null; data: string; baseId?: string | null },
): Promise<ConfigMotor> {
  const [regionais, bases, categorias, servicos, adicionais, planos, plano_composicao, tabelas, faixas] =
    await Promise.all([
      tudo<LinhasConfig["regionais"][number]>(sb.from("regionais").select("id, nome, ufs")),
      tudo<LinhasConfig["bases"][number]>(sb.from("bases").select("id, nome, regionais")),
      tudo<LinhasConfig["categorias"][number]>(sb.from("categorias").select("id, nome, tipo_veiculo, desempate")),
      tudo<LinhasConfig["servicos"][number]>(sb.from("servicos").select("id, nome, tipo, descricao")),
      tudo<LinhasConfig["adicionais"][number]>(sb.from("adicionais").select("id, nome, preco_centavos, conflita_com")),
      tudo<LinhasConfig["planos"][number]>(sb.from("planos").select("id, nome, descricao, tipo_veiculo, ordem, regionais")),
      tudo<LinhasConfig["plano_composicao"][number]>(
        sb.from("plano_composicao").select("plano_id, regional_id, servicos, adicionais"),
      ),
      tudo<LinhasConfig["tabelas"][number]>(
        sb.from("tabelas").select("id, regional_id, nome, vigente_de, vigente_ate, adesao_padrao_centavos, lista_de_veiculos"),
      ),
      tudo<LinhasConfig["faixas"][number]>(
        sb
          .from("faixas")
          .select(
            "tabela_id, categoria_id, fipe_de_centavos, fipe_ate_centavos, adesao_centavos, participacao_tipo, participacao_valor, cobra_rastreador, mensalidades",
          )
          .range(0, 9999),
      ),
    ]);

  const base: LinhasConfig = {
    regionais, bases, categorias, servicos, adicionais, planos, plano_composicao, tabelas, faixas,
    listas_veiculos: [],
  };

  // Descobre quais listas de veículos serão necessárias
  let listas: string[] | null = null;
  if (para) {
    const parcial = configDoBanco(base);
    const uf = (para.uf ?? "").trim().toUpperCase();
    let regionalId = uf ? parcial.regionais.find((r) => r.ufs.includes(uf))?.id : undefined;
    if (!uf) {
      const b = parcial.bases.find((x) => x.id === para.baseId);
      if (b?.regionais.length === 1) regionalId = b.regionais[0];
    }
    const t = regionalId ? tabelaVigente(parcial, regionalId, para.data) : null;
    listas = t ? [t.lista_de_veiculos] : [];
  }

  if (listas === null || listas.length > 0) {
    let q = sb.from("listas_veiculos").select("lista_id, categoria_id, marca, ano_minimo, familias, versoes");
    if (listas) q = q.in("lista_id", listas);
    base.listas_veiculos = await tudo<LinhasConfig["listas_veiculos"][number]>(q.range(0, 9999));
  }

  return configDoBanco(base);
}

/** Estados (UF) que a base atende: os das regionais marcadas nela. */
export async function ufsDaBase(sb: Supabase, baseId: string | null | undefined): Promise<string[]> {
  if (!baseId) return [];
  const { data: base } = await sb.from("bases").select("regionais").eq("id", baseId).maybeSingle();
  const ids = (base?.regionais as string[] | undefined) ?? [];
  if (!ids.length) return [];
  const { data: regionais } = await sb.from("regionais").select("ufs").in("id", ids);
  return [...new Set((regionais ?? []).flatMap((r) => r.ufs as string[]))].sort();
}
