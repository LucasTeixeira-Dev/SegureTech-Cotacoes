import type { Metadata } from "next";
import Link from "next/link";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina, Etiqueta } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { dataBR, hojeSP, reais } from "@/lib/formato";
import { novaVersaoTabela } from "../actions";

export const metadata: Metadata = { title: "Tabelas de preços" };

export default async function TabelasPage() {
  const sb = await criarSupabase();
  const hoje = hojeSP();
  const [{ data: tabelas }, { data: regionais }, { data: faixas }] = await Promise.all([
    sb.from("tabelas").select("id, nome, regional_id, vigente_de, vigente_ate, adesao_padrao_centavos").order("vigente_de", { ascending: false }),
    sb.from("regionais").select("id, nome").order("nome"),
    sb.from("faixas").select("tabela_id").range(0, 9999),
  ]);
  const qtd = new Map<string, number>();
  for (const f of faixas ?? []) qtd.set(f.tabela_id, (qtd.get(f.tabela_id) ?? 0) + 1);

  return (
    <Pagina
      titulo="Tabelas de preços"
      subtitulo="Cada regional tem tabelas com vigência. Vale a tabela vigente na data da cotação; se duas servirem, vale a de início mais recente."
    >
      <div className="space-y-6">
        {regionais?.map((r) => {
          const doRegional = tabelas?.filter((t) => t.regional_id === r.id) ?? [];
          const vigente = doRegional.find((t) => t.vigente_de <= hoje && (!t.vigente_ate || hoje <= t.vigente_ate));
          return (
            <section key={r.id} className="cartao p-5">
              <h2 className="mb-3 text-lg font-bold text-marinho">{r.nome}</h2>
              <ul className="divide-y divide-linha">
                {doRegional.map((t) => {
                  const ativa = t.id === vigente?.id;
                  const futura = t.vigente_de > hoje;
                  return (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <Link href={`/configuracao/tabelas/${t.id}`} className="font-semibold text-marinho hover:text-azul">{t.nome}</Link>
                        <p className="text-sm text-cinza">
                          {dataBR(t.vigente_de)} → {t.vigente_ate ? dataBR(t.vigente_ate) : "sem fim"} · {qtd.get(t.id) ?? 0} faixas · adesão {reais(t.adesao_padrao_centavos)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {ativa ? <Etiqueta cor="verde">Vigente hoje</Etiqueta> : futura ? <Etiqueta cor="azul">Futura</Etiqueta> : <Etiqueta>Encerrada</Etiqueta>}
                        <Link href={`/configuracao/tabelas/${t.id}`} className="botao-secundario">Editar</Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {doRegional.length > 0 && (
                <details className="mt-3 rounded-xl bg-nevoa p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-azul">+ Nova versão da tabela (reajuste)</summary>
                  <FormAcao action={novaVersaoTabela} className="mt-3 flex flex-wrap items-end gap-3">
                    <div>
                      <label className="rotulo">Copiar faixas de</label>
                      <select name="origem" defaultValue={vigente?.id ?? doRegional[0].id} className="campo">
                        {doRegional.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="rotulo">Vigente a partir de</label>
                      <input type="date" name="vigente_de" required className="campo" />
                    </div>
                    <label className="flex items-center gap-2 pb-2 text-sm">
                      <input type="checkbox" name="encerrar" value="1" defaultChecked className="accent-azul" />
                      Encerrar a de origem na véspera
                    </label>
                    <BotaoEnviar>Criar e editar valores</BotaoEnviar>
                  </FormAcao>
                </details>
              )}
            </section>
          );
        })}
      </div>
    </Pagina>
  );
}
