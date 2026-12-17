import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina, Aviso } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { reais, reaisParaCampo } from "@/lib/formato";
import { excluirFaixa, excluirTabela, salvarFaixa, salvarTabela } from "../../actions";

export const metadata: Metadata = { title: "Tabela de preços" };

type Faixa = {
  id: number;
  categoria_id: string;
  fipe_de_centavos: number;
  fipe_ate_centavos: number;
  adesao_centavos: number | null;
  participacao_tipo: "fixa" | "percentual";
  participacao_valor: number;
  cobra_rastreador: boolean;
  mensalidades: Record<string, number>;
};

function problemas(faixas: Faixa[]) {
  const lista: string[] = [];
  const ord = [...faixas].sort((a, b) => Number(a.fipe_de_centavos) - Number(b.fipe_de_centavos));
  for (let i = 1; i < ord.length; i++) {
    const ant = Number(ord[i - 1].fipe_ate_centavos);
    const de = Number(ord[i].fipe_de_centavos);
    if (de <= ant) lista.push(`Sobreposição: ${reais(de)} já está na faixa anterior (até ${reais(ant)}).`);
    else if (de > ant + 1) lista.push(`Buraco: de ${reais(ant + 1)} a ${reais(de - 1)} não tem faixa (fica fora da tabela).`);
  }
  return lista;
}

export default async function TabelaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await criarSupabase();
  const [{ data: t }, { data: faixas }, { data: categorias }, { data: planos }, { data: listas }, { count: usos }] = await Promise.all([
    sb.from("tabelas").select("*").eq("id", id).maybeSingle(),
    sb.from("faixas").select("*").eq("tabela_id", id).order("categoria_id").order("fipe_de_centavos").returns<Faixa[]>(),
    sb.from("categorias").select("id, nome, tipo_veiculo, desempate").order("desempate"),
    sb.from("planos").select("id, nome, tipo_veiculo, ordem").order("ordem"),
    sb.from("tabelas").select("lista_de_veiculos"),
    sb.from("cotacoes").select("id", { count: "exact", head: true }).eq("resultado->>tabela", id),
  ]);
  if (!t) notFound();
  const listasDisponiveis = [...new Set((listas ?? []).map((l) => l.lista_de_veiculos))].sort();

  return (
    <Pagina
      titulo={t.nome}
      voltar={{ href: "/configuracao/tabelas", rotulo: "Tabelas de preços" }}
      subtitulo={`${usos ?? 0} cotação(ões) já usaram esta tabela — elas não mudam com as edições abaixo.`}
    >
      <section className="cartao mb-6 p-5">
        <FormAcao action={salvarTabela} className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_1.4fr_auto] md:items-end">
          <input type="hidden" name="id" value={t.id} />
          <div><label className="rotulo">Nome</label><input name="nome" defaultValue={t.nome} className="campo" required /></div>
          <div><label className="rotulo">Vigente de</label><input type="date" name="vigente_de" defaultValue={t.vigente_de} className="campo" required /></div>
          <div><label className="rotulo">Vigente até</label><input type="date" name="vigente_ate" defaultValue={t.vigente_ate ?? ""} className="campo" /></div>
          <div><label className="rotulo">Adesão padrão</label><input name="adesao_padrao" defaultValue={reaisParaCampo(t.adesao_padrao_centavos)} className="campo" inputMode="decimal" /></div>
          <div>
            <label className="rotulo">Lista de veículos</label>
            <select name="lista_de_veiculos" defaultValue={t.lista_de_veiculos} className="campo">
              {listasDisponiveis.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>
          <BotaoEnviar>Salvar</BotaoEnviar>
        </FormAcao>
        <p className="mt-2 text-xs text-cinza">Deixe &quot;vigente até&quot; vazio para uma tabela sem fim. A adesão padrão vale para faixas sem adesão própria.</p>
      </section>

      {categorias?.map((c) => {
        const dela = (faixas ?? []).filter((f) => f.categoria_id === c.id);
        const planosCat = (planos ?? []).filter(
          (p) => p.tipo_veiculo === c.tipo_veiculo || dela.some((f) => f.mensalidades[p.id] != null),
        );
        const teto = dela.length ? Math.max(...dela.map((f) => Number(f.fipe_ate_centavos))) : null;
        const alertas = problemas(dela);
        const gradeColunas = `120px 120px 110px 120px 100px 70px ${"110px ".repeat(planosCat.length)} auto`;
        return (
          <section key={c.id} className="mb-8">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-marinho">{c.nome}</h2>
              <p className="text-sm text-cinza">
                {dela.length} faixas{teto != null ? ` · teto ${reais(teto)}` : " · sem faixas: veículos desta categoria ficam fora da tabela"}
              </p>
            </div>
            {alertas.length > 0 && (
              <div className="mb-2"><Aviso tipo="alerta">{alertas.map((a) => <p key={a}>{a}</p>)}</Aviso></div>
            )}
            <div className="cartao overflow-x-auto">
              <div className="min-w-max">
                <div className="grid gap-2 border-b border-linha px-3 py-2 text-xs font-semibold uppercase tracking-wide text-cinza" style={{ gridTemplateColumns: gradeColunas }}>
                  <span>FIPE de</span><span>FIPE até</span><span>Adesão</span><span>Participação</span><span>Valor</span><span>Rastr.</span>
                  {planosCat.map((p) => <span key={p.id}>{p.nome}</span>)}
                  <span />
                </div>
                {[...dela, null].map((f) => (
                  <FormAcao key={f?.id ?? `nova-${c.id}`} action={salvarFaixa} limparAoSalvar={!f} className={`border-b border-linha/70 px-3 py-1.5 ${f ? "" : "bg-nevoa"}`}>
                    <div className="grid items-center gap-2" style={{ gridTemplateColumns: gradeColunas }}>
                      {f && <input type="hidden" name="id" value={f.id} />}
                      <input type="hidden" name="tabela" value={t.id} />
                      <input type="hidden" name="categoria" value={c.id} />
                      {planosCat.map((p) => <input key={p.id} type="hidden" name="planos" value={p.id} />)}
                      <input name="fipe_de" defaultValue={f ? reaisParaCampo(f.fipe_de_centavos) : ""} placeholder={f ? "" : "0,00"} className="campo px-2 py-1" inputMode="decimal" aria-label="FIPE de" />
                      <input name="fipe_ate" defaultValue={f ? reaisParaCampo(f.fipe_ate_centavos) : ""} placeholder={f ? "" : "0,00"} className="campo px-2 py-1" inputMode="decimal" aria-label="FIPE até" />
                      <input name="adesao" defaultValue={f?.adesao_centavos != null ? reaisParaCampo(f.adesao_centavos) : ""} placeholder="padrão" className="campo px-2 py-1" inputMode="decimal" aria-label="Adesão da faixa" />
                      <select name="participacao_tipo" defaultValue={f?.participacao_tipo ?? "fixa"} className="campo px-2 py-1" aria-label="Tipo de participação">
                        <option value="fixa">Fixa (R$)</option>
                        <option value="percentual">% da FIPE</option>
                      </select>
                      <input
                        name="participacao_valor"
                        defaultValue={f ? (f.participacao_tipo === "fixa" ? reaisParaCampo(f.participacao_valor) : String(f.participacao_valor / 100).replace(".", ",")) : ""}
                        className="campo px-2 py-1"
                        inputMode="decimal"
                        aria-label="Valor da participação"
                      />
                      <input type="checkbox" name="cobra_rastreador" value="1" defaultChecked={f?.cobra_rastreador} className="h-4 w-4 justify-self-center accent-azul" aria-label="Exige rastreador" />
                      {planosCat.map((p) => (
                        <input key={p.id} name={`m_${p.id}`} defaultValue={f?.mensalidades[p.id] != null ? reaisParaCampo(f.mensalidades[p.id]) : ""} placeholder="—" className="campo px-2 py-1" inputMode="decimal" aria-label={`Mensalidade ${p.nome}`} />
                      ))}
                      <BotaoEnviar className={f ? "botao-secundario px-3 py-1" : "botao-primario px-3 py-1"} pendente="…">{f ? "Salvar" : "+ Adicionar"}</BotaoEnviar>
                    </div>
                  </FormAcao>
                ))}
              </div>
            </div>
            {dela.length > 0 && (
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-cinza">Excluir faixas de {c.nome}</summary>
                <div className="mt-2 flex flex-wrap gap-2">
                  {dela.map((f) => (
                    <FormAcao key={f.id} action={excluirFaixa} confirmar={`Excluir a faixa ${reais(f.fipe_de_centavos)} a ${reais(f.fipe_ate_centavos)}?`}>
                      <input type="hidden" name="id" value={f.id} />
                      <BotaoEnviar className="botao-perigo px-2 py-1 text-xs" pendente="…">
                        {reais(f.fipe_de_centavos)} – {reais(f.fipe_ate_centavos)}
                      </BotaoEnviar>
                    </FormAcao>
                  ))}
                </div>
              </details>
            )}
          </section>
        );
      })}

      <p className="mb-2 text-xs text-cinza">
        Participação percentual em % da FIPE (ex.: 7 = 7%). Mensalidade vazia = plano não aparece nessa faixa.
      </p>
      <FormAcao action={excluirTabela} confirmar={`Excluir a tabela "${t.nome}" e todas as faixas? Cotações já geradas não mudam.`}>
        <input type="hidden" name="id" value={t.id} />
        <BotaoEnviar className="botao-perigo" pendente="Excluindo…">Excluir tabela</BotaoEnviar>
      </FormAcao>
    </Pagina>
  );
}
