import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina, Aviso } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { reaisParaCampo, TIPOS_VEICULO } from "@/lib/formato";
import { excluirPlano, salvarComposicao, salvarPlano } from "../../actions";

export const metadata: Metadata = { title: "Plano" };

type ItemServ = { servico: string; detalhe?: string };
type ItemAdic = { adicional: string; preco_centavos: number };

export default async function PlanoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ regional?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const sb = await criarSupabase();
  const [{ data: plano }, { data: regionais }, { data: servicos }, { data: adicionais }, { data: comps }] = await Promise.all([
    sb.from("planos").select("*").eq("id", id).maybeSingle(),
    sb.from("regionais").select("id, nome").order("nome"),
    sb.from("servicos").select("id, nome, tipo").order("nome"),
    sb.from("adicionais").select("id, nome, preco_centavos").order("nome"),
    sb.from("plano_composicao").select("regional_id, servicos, adicionais").eq("plano_id", id),
  ]);
  if (!plano) notFound();

  const regional = sp.regional ?? regionais?.[0]?.id ?? "";
  const comp = comps?.find((c) => c.regional_id === regional);
  const itens = (comp?.servicos ?? []) as ItemServ[];
  const ads = (comp?.adicionais ?? []) as ItemAdic[];
  const posicao = new Map(itens.map((s, i) => [s.servico, i + 1]));
  // serviços incluídos primeiro, na ordem da composição; depois os demais
  const ordenados = [...(servicos ?? [])].sort((a, b) => (posicao.get(a.id) ?? 999) - (posicao.get(b.id) ?? 999) || a.nome.localeCompare(b.nome));
  const atende = (plano.regionais as string[]).includes(regional);

  return (
    <Pagina titulo={`Plano ${plano.nome}`} voltar={{ href: "/configuracao/planos", rotulo: "Planos" }}>
      <section className="cartao mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
        {/* forms "contents": Salvar e Excluir lado a lado */}
        <FormAcao action={salvarPlano} className="contents">
          <input type="hidden" name="id" value={plano.id} />
          <div className="grid w-full gap-3 md:grid-cols-[1fr_2fr_140px_100px]">
            <div><label className="rotulo">Nome</label><input name="nome" defaultValue={plano.nome} className="campo" required /></div>
            <div><label className="rotulo">Descrição (aparece na proposta)</label><input name="descricao" defaultValue={plano.descricao ?? ""} className="campo" /></div>
            <div>
              <label className="rotulo">Veículo</label>
              <select name="tipo_veiculo" defaultValue={plano.tipo_veiculo} className="campo">{TIPOS_VEICULO.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
            </div>
            <div><label className="rotulo">Ordem</label><input name="ordem" type="number" defaultValue={plano.ordem} className="campo" /></div>
          </div>
          <fieldset className="w-full">
            <legend className="rotulo">Regionais onde é vendido</legend>
            <div className="flex flex-wrap gap-1.5">
              {regionais?.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-linha px-2 py-1 text-sm has-[:checked]:border-azul has-[:checked]:bg-azul-claro">
                  <input type="checkbox" name="regionais" value={r.id} defaultChecked={(plano.regionais as string[]).includes(r.id)} className="accent-azul" />
                  {r.nome}
                </label>
              ))}
            </div>
          </fieldset>
          <BotaoEnviar>Salvar plano</BotaoEnviar>
        </FormAcao>
        <FormAcao action={excluirPlano} confirmar={`Excluir o plano ${plano.nome}?`} className="contents">
          <input type="hidden" name="id" value={plano.id} />
          <BotaoEnviar className="botao-perigo" pendente="Excluindo…">Excluir plano</BotaoEnviar>
        </FormAcao>
      </section>

      <h2 className="mb-3 text-lg font-bold text-marinho">Composição por regional</h2>
      <div className="mb-4 flex flex-wrap gap-2">
        {regionais?.map((r) => (
          <Link
            key={r.id}
            href={`/configuracao/planos/${id}?regional=${r.id}`}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${r.id === regional ? "bg-marinho text-white" : "bg-white text-marinho ring-1 ring-linha"}`}
          >
            {r.nome}
          </Link>
        ))}
      </div>
      {!atende && (
        <div className="mb-4">
          <Aviso tipo="alerta">Este plano não está marcado para esta regional, então não aparece nas cotações daqui (mesmo com composição).</Aviso>
        </div>
      )}

      <FormAcao action={salvarComposicao} key={regional} className="space-y-6">
        <input type="hidden" name="plano" value={id} />
        <input type="hidden" name="regional" value={regional} />

        <section className="cartao overflow-x-auto">
          <table className="tabela min-w-[720px]">
            <thead><tr><th className="w-20">Incluir</th><th className="w-20">Ordem</th><th>Serviço</th><th>Detalhe (opcional)</th></tr></thead>
            <tbody>
              {ordenados.map((s) => {
                const item = itens.find((x) => x.servico === s.id);
                return (
                  <tr key={s.id} className={item ? "" : "text-cinza"}>
                    <td><input type="checkbox" name={`incluir_${s.id}`} value="1" defaultChecked={!!item} className="h-4 w-4 accent-azul" aria-label={`Incluir ${s.nome}`} /></td>
                    <td><input name={`ordem_${s.id}`} type="number" defaultValue={posicao.get(s.id) ?? ""} className="campo w-16 px-2 py-1" aria-label="Ordem" /></td>
                    <td>{s.nome}</td>
                    <td><input name={`detalhe_${s.id}`} defaultValue={item?.detalhe ?? ""} className="campo py-1" placeholder="ex.: 500km de ida e 500km de volta" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="cartao overflow-x-auto">
          <table className="tabela">
            <thead><tr><th className="w-24">Oferecer</th><th>Adicional</th><th className="w-48">Preço neste plano (R$/mês)</th></tr></thead>
            <tbody>
              {adicionais?.map((a) => {
                const item = ads.find((x) => x.adicional === a.id);
                return (
                  <tr key={a.id}>
                    <td><input type="checkbox" name={`oferecer_${a.id}`} value="1" defaultChecked={!!item} className="h-4 w-4 accent-azul" aria-label={`Oferecer ${a.nome}`} /></td>
                    <td>{a.nome}</td>
                    <td><input name={`preco_${a.id}`} defaultValue={reaisParaCampo(item?.preco_centavos ?? a.preco_centavos)} className="campo py-1" inputMode="decimal" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <div className="sticky bottom-20 flex justify-end lg:bottom-4">
          <BotaoEnviar className="botao-destaque px-6 py-2.5 shadow-lg">Salvar composição de {regionais?.find((r) => r.id === regional)?.nome}</BotaoEnviar>
        </div>
      </FormAcao>
    </Pagina>
  );
}
