import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { criarSupabase } from "@/lib/supabase/server";
import { Marca } from "@/components/marca";
import { BotaoImprimir } from "@/components/acoes-proposta";
import { dataBR, dataHoraBR, hojeSP, linkWhatsApp, nomeTipo, numeroCotacao, reais } from "@/lib/formato";
import type { ResultadoCotacao, PlanoCotado } from "@/lib/motor";

type Proposta = {
  numero: number;
  criado_em: string;
  valida_ate: string | null;
  status: "ok" | "fora_da_tabela";
  resultado: ResultadoCotacao;
  retrato: {
    data: string;
    cliente: { nome: string };
    veiculo: {
      tipo: string; marca: string; modelo: string; ano_modelo: number | null;
      valor_fipe_centavos: number; uf: string; uf_nome: string; placa: string | null;
    };
    vendedor: { nome: string; whatsapp: string | null; email: string };
    tabela?: string;
  };
};

const carregar = cache(async (token: string): Promise<Proposta | null> => {
  if (!/^[a-f0-9]{16,64}$/.test(token)) return null;
  const sb = await criarSupabase();
  const { data } = await sb.rpc("proposta_publica", { p_token: token });
  return (data as Proposta | null) ?? null;
});

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const p = await carregar((await params).token);
  return {
    title: p ? `Proposta nº ${numeroCotacao(p.numero)}` : "Proposta",
    robots: { index: false, follow: false },
  };
}

export default async function PropostaPage({ params }: { params: Promise<{ token: string }> }) {
  const p = await carregar((await params).token);
  if (!p) notFound();

  const r = p.resultado;
  const v = p.retrato.veiculo;
  const vencida = p.valida_ate != null && p.valida_ate < hojeSP();
  const whats = linkWhatsApp(
    p.retrato.vendedor.whatsapp,
    `Olá, ${p.retrato.vendedor.nome.split(" ")[0]}! Vi a proposta nº ${numeroCotacao(p.numero)} da SegureTech e quero conversar.`,
  );

  return (
    <main className="min-h-screen bg-nevoa px-0 py-0 sm:px-4 sm:py-10 print:p-0">
      <article className="mx-auto max-w-3xl overflow-hidden bg-white shadow-[0_10px_40px_rgba(15,39,66,0.12)] sm:rounded-2xl print:max-w-none print:shadow-none">
        {/* cabeçalho do documento */}
        <header className="relative overflow-hidden bg-marinho px-6 pb-8 pt-6 text-white sm:px-10">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-ambar/30 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <Marca claro />
            <div className="text-right text-sm">
              <p className="text-white/70">Proposta nº</p>
              <p className="font-display text-xl font-bold">{numeroCotacao(p.numero)}</p>
            </div>
          </div>
          <h1 className="relative mt-8 text-2xl font-extrabold leading-tight sm:text-3xl">
            Proteção veicular para o seu {v.marca} {v.modelo.split(" ")[0]}
          </h1>
          <p className="relative mt-2 text-white/80">
            Preparada para {p.retrato.cliente.nome} em {dataBR(p.retrato.data)}.
          </p>
          {p.status === "ok" && (
            <p className={`relative mt-4 inline-flex rounded-full px-3 py-1 text-sm font-semibold ${vencida ? "bg-perigo text-white" : "bg-ambar text-marinho-escuro"}`}>
              {vencida ? `Proposta vencida em ${dataBR(p.valida_ate)} — peça uma nova ao seu consultor` : `Válida até ${dataBR(p.valida_ate)}`}
            </p>
          )}
        </header>

        <div className="space-y-8 px-6 py-8 sm:px-10">
          {/* cliente e veículo */}
          <section className="grid gap-4 sm:grid-cols-2">
            <Bloco rotulo="Cliente" valor={p.retrato.cliente.nome} />
            <Bloco
              rotulo="Veículo"
              valor={`${v.marca} ${v.modelo}${v.ano_modelo ? ` ${v.ano_modelo}` : ""}`}
              extra={`${nomeTipo(v.tipo)}${v.placa ? ` · placa ${v.placa}` : ""}`}
            />
            <Bloco rotulo="Valor FIPE" valor={reais(v.valor_fipe_centavos)} />
            <Bloco rotulo="Circula em" valor={v.uf_nome} />
          </section>

          {r.status === "fora_da_tabela" || r.status === "erro" ? (
            <section className="rounded-2xl border border-ambar/40 bg-ambar-claro p-6">
              <h2 className="text-lg font-bold text-marinho">Ainda não temos um plano para este veículo</h2>
              <p className="mt-2 text-sm text-tinta">{r.mensagem}</p>
              <p className="mt-2 text-sm text-cinza">Fale com o seu consultor para avaliarmos outras opções.</p>
            </section>
          ) : (
            <>
              {/* valores que valem para todos os planos */}
              <section className="grid gap-4 rounded-2xl bg-nevoa p-5 sm:grid-cols-2">
                <div>
                  <p className="rotulo">Adesão (paga uma vez)</p>
                  <p className="font-display text-2xl font-bold text-marinho">{reais(r.adesao_final_centavos)}</p>
                  {r.adesao_final_centavos !== r.adesao_original_centavos && (
                    <p className="text-xs text-cinza">Condição especial combinada (tabela {reais(r.adesao_original_centavos)})</p>
                  )}
                </div>
                <div>
                  <p className="rotulo">Participação em evento</p>
                  <p className="font-display text-2xl font-bold text-marinho">{reais(r.participacao.valor_centavos)}</p>
                  <p className="text-xs text-cinza">
                    {r.participacao.tipo === "percentual" && r.participacao.bps != null
                      ? `${(r.participacao.bps / 100).toLocaleString("pt-BR")}% do valor FIPE · `
                      : "Valor fixo · "}
                    pago só se houver um evento (batida, roubo…)
                  </p>
                </div>
                {r.cobra_rastreador && (
                  <p className="text-sm font-semibold text-[#8a5a0b] sm:col-span-2">
                    Para esta faixa de valor é necessária a instalação de rastreador.
                  </p>
                )}
              </section>

              {/* planos */}
              <section>
                <h2 className="mb-4 text-xl font-bold text-marinho">
                  {r.planos.length > 1 ? "Planos disponíveis" : "Seu plano"}
                </h2>
                <div className={`grid gap-4 ${r.planos.length > 1 ? "sm:grid-cols-2" : ""}`}>
                  {r.planos.map((plano) => (
                    <CartaoPlano key={plano.plano} p={plano} />
                  ))}
                </div>
              </section>
            </>
          )}

          {/* consultor */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-linha p-5">
            <div>
              <p className="rotulo">Seu consultor</p>
              <p className="font-display text-lg font-bold text-marinho">{p.retrato.vendedor.nome}</p>
              <p className="text-sm text-cinza">{p.retrato.vendedor.email}</p>
            </div>
            {whats && (
              <a href={whats} target="_blank" rel="noreferrer" className="botao bg-[#1f8a5b] px-5 py-2.5 text-white hover:brightness-95 nao-imprimir">
                Falar no WhatsApp
              </a>
            )}
          </section>

          <footer className="space-y-2 border-t border-linha pt-5 text-xs leading-relaxed text-cinza">
            <p>
              Valores calculados {p.retrato.tabela ? `pela ${p.retrato.tabela}` : "pela tabela vigente"} em {dataBR(p.retrato.data)}.
              A mensalidade mostrada já inclui os adicionais escolhidos e o desconto do cupom, quando houver. O desconto vale
              só para a mensalidade; adesão e participação não têm desconto.
            </p>
            <p>
              Proposta nº {numeroCotacao(p.numero)} gerada em {dataHoraBR(p.criado_em)}
              {p.valida_ate ? `, válida até ${dataBR(p.valida_ate)}` : ""}. Os valores desta proposta não mudam durante a validade.
            </p>
            <div className="nao-imprimir pt-2">
              <BotaoImprimir />
            </div>
          </footer>
        </div>
      </article>
    </main>
  );
}

function Bloco({ rotulo, valor, extra }: { rotulo: string; valor: string; extra?: string }) {
  return (
    <div className="border-l-4 border-azul pl-3">
      <p className="rotulo">{rotulo}</p>
      <p className="font-semibold text-marinho">{valor}</p>
      {extra && <p className="text-xs text-cinza">{extra}</p>}
    </div>
  );
}

function CartaoPlano({ p }: { p: PlanoCotado }) {
  const principais = p.servicos.slice(0, 6);
  const resto = p.servicos.slice(6);
  const marcados = p.adicionais.filter((a) => a.marcado);
  return (
    <article className={`flex flex-col rounded-2xl border p-5 break-inside-avoid ${p.selecionado ? "border-ambar bg-ambar-claro/40 ring-2 ring-ambar" : "border-linha"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-xl font-bold text-marinho">{p.nome}</h3>
          <p className="text-sm text-cinza">{p.descricao}</p>
        </div>
        {p.selecionado && <span className="rounded-full bg-ambar px-2.5 py-1 text-xs font-bold text-marinho-escuro">Escolhido</span>}
      </div>
      <div className="mt-4">
        {p.mensalidade_final_centavos !== p.mensalidade_original_centavos + p.adicionais_centavos && (
          <p className="text-sm text-cinza line-through">{reais(p.mensalidade_original_centavos + p.adicionais_centavos)}/mês</p>
        )}
        <p className="font-display text-3xl font-extrabold text-marinho">
          {reais(p.mensalidade_final_centavos)}
          <span className="text-base font-semibold text-cinza">/mês</span>
        </p>
        {p.cupom_pct ? <p className="text-xs font-semibold text-sucesso">Com {p.cupom_pct}% de desconto</p> : null}
        {p.adesao_final_centavos !== p.adesao_original_centavos && (
          <p className="text-xs text-cinza">Adesão neste plano: {reais(p.adesao_final_centavos)}</p>
        )}
      </div>

      <ul className="mt-4 space-y-1.5 text-sm">
        {principais.map((s) => (
          <li key={s} className="flex gap-2">
            <span className="text-sucesso" aria-hidden="true">✓</span>
            {s}
          </li>
        ))}
      </ul>
      {resto.length > 0 && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-semibold text-azul">+ e mais {resto.length} serviços</summary>
          <ul className="mt-2 space-y-1.5">
            {resto.map((s) => (
              <li key={s} className="flex gap-2">
                <span className="text-sucesso" aria-hidden="true">✓</span>
                {s}
              </li>
            ))}
          </ul>
        </details>
      )}

      {marcados.length > 0 && (
        <div className="mt-4 border-t border-linha pt-3 text-sm">
          <p className="rotulo">Adicionais incluídos</p>
          <ul className="space-y-1">
            {marcados.map((a) => (
              <li key={a.id} className="flex justify-between gap-2">
                <span>{a.nome}</span>
                <span className="font-semibold">{a.preco_centavos ? reais(a.preco_centavos) : "Grátis"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
