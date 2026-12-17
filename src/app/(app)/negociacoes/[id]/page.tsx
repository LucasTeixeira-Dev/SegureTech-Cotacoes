import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { criarSupabase } from "@/lib/supabase/server";
import { origem } from "@/lib/origem";
import { ufsDaBase } from "@/lib/config-motor";
import { Pagina, Etiqueta, Aviso, Vazio } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { BotaoCopiar } from "@/components/acoes-proposta";
import { MoverEtapa } from "@/components/mover-etapa";
import { CamposNegociacao } from "@/components/campos-negociacao";
import { adicionarNota, atualizarNegociacao } from "../actions";
import {
  celularBR, dataBR, dataHoraBR, hojeSP, linkWhatsApp, nomeTipo, nomeUF, numeroCotacao, reais,
} from "@/lib/formato";
import { corEtapa, nomeEtapa, MOTIVOS_FORA_TEXTO, type Negociacao } from "@/lib/negociacao";
import type { ResultadoCotacao } from "@/lib/motor";

export const metadata: Metadata = { title: "Negociação" };

type CotacaoLinha = {
  id: string;
  numero: number;
  criado_em: string;
  status: "ok" | "fora_da_tabela";
  plano_escolhido: string | null;
  valida_ate: string | null;
  token_publico: string;
  resultado: ResultadoCotacao;
};

export default async function NegociacaoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cotacao?: string }>;
}) {
  const [{ id }, { cotacao: novaCotacao }] = await Promise.all([params, searchParams]);
  const usuario = await exigirUsuario();
  const sb = await criarSupabase();

  const [{ data: neg }, { data: cotacoes }, { data: eventos }, site] = await Promise.all([
    sb.from("negociacoes").select("*").eq("id", id).maybeSingle<Negociacao>(),
    sb
      .from("cotacoes")
      .select("id, numero, criado_em, status, plano_escolhido, valida_ate, token_publico, resultado")
      .eq("negociacao_id", id)
      .order("numero", { ascending: false })
      .returns<CotacaoLinha[]>(),
    sb
      .from("negociacao_eventos")
      .select("id, tipo, texto, criado_em, perfis(nome)")
      .eq("negociacao_id", id)
      .order("criado_em", { ascending: false })
      .returns<{ id: number; tipo: string; texto: string | null; criado_em: string; perfis: { nome: string } | null }[]>(),
    origem(),
  ]);
  if (!neg) notFound();
  const ufsPermitidas = await ufsDaBase(sb, neg.base_id);

  const hoje = hojeSP();
  const destaque = novaCotacao ? cotacoes?.find((c) => String(c.numero) === novaCotacao) : undefined;

  const mensagemWhats = (c: CotacaoLinha) =>
    `Olá, ${neg.cliente_nome.split(" ")[0]}! Aqui está a sua proposta de proteção veicular SegureTech para o ${neg.marca} ${neg.modelo}: ${site}/p/${c.token_publico}\nVálida até ${dataBR(c.valida_ate)}. Qualquer dúvida, é só me chamar por aqui. — ${usuario.nome}`;

  return (
    <Pagina
      titulo={neg.cliente_nome}
      voltar={{ href: "/negociacoes", rotulo: "Funil" }}
      subtitulo={
        <span className="inline-flex flex-wrap items-center gap-2">
          <Etiqueta cor={corEtapa(neg.etapa) as never}>{nomeEtapa(neg.etapa)}</Etiqueta>
          Negociação nº {neg.numero} · aberta em {dataHoraBR(neg.criado_em)}
          {neg.motivo_perda && <span className="text-perigo">· {neg.motivo_perda}</span>}
        </span>
      }
      acoes={
        <Link href={`/negociacoes/${id}/cotar`} className="botao-destaque">
          {cotacoes?.length ? "Nova cotação" : "Cotar agora"}
        </Link>
      }
    >
      {destaque && (
        <div className="mb-6">
          <Aviso tipo={destaque.status === "ok" ? "ok" : "alerta"}>
            {destaque.status === "ok" ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  <strong>Cotação nº {numeroCotacao(destaque.numero)} gerada.</strong> Envie a proposta para o cliente:
                </span>
                <span className="flex flex-wrap gap-2">
                  {linkWhatsApp(neg.cliente_celular) && (
                    <a className="botao-primario" target="_blank" rel="noreferrer" href={linkWhatsApp(neg.cliente_celular, mensagemWhats(destaque))!}>
                      Enviar no WhatsApp
                    </a>
                  )}
                  <Link className="botao-secundario" href={`/p/${destaque.token_publico}`} target="_blank">Ver proposta</Link>
                  <BotaoCopiar texto={`${site}/p/${destaque.token_publico}`} />
                </span>
              </div>
            ) : (
              <span>
                <strong>Cotação nº {numeroCotacao(destaque.numero)} registrada fora da tabela.</strong> Ela fica no histórico com o motivo.
              </span>
            )}
          </Aviso>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section>
            <h2 className="mb-3 text-lg font-bold text-marinho">Cotações</h2>
            {!cotacoes?.length ? (
              <Vazio
                titulo="Ainda sem cotação"
                texto="Veja os planos disponíveis com o preço da tabela vigente e gere a proposta."
                acao={<Link href={`/negociacoes/${id}/cotar`} className="botao-destaque">Cotar agora</Link>}
              />
            ) : (
              <ul className="space-y-3">
                {cotacoes.map((c) => {
                  const r = c.resultado;
                  const escolhido = r.status === "ok" ? r.planos.find((p) => p.selecionado) : undefined;
                  const vencida = c.valida_ate != null && c.valida_ate < hoje;
                  return (
                    <li key={c.id} className="cartao p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-display font-bold text-marinho">
                            Nº {numeroCotacao(c.numero)}{" "}
                            {c.status === "ok" ? (
                              vencida ? <Etiqueta cor="vermelho">Vencida</Etiqueta> : <Etiqueta cor="verde">Válida até {dataBR(c.valida_ate)}</Etiqueta>
                            ) : (
                              <Etiqueta cor="ambar">Fora da tabela</Etiqueta>
                            )}
                          </p>
                          <p className="text-xs text-cinza">{dataHoraBR(c.criado_em)}</p>
                        </div>
                        {c.status === "ok" && (
                          <div className="flex flex-wrap gap-2">
                            {linkWhatsApp(neg.cliente_celular) && (
                              <a className="botao-secundario" target="_blank" rel="noreferrer" href={linkWhatsApp(neg.cliente_celular, mensagemWhats(c))!}>
                                WhatsApp
                              </a>
                            )}
                            <Link className="botao-secundario" href={`/p/${c.token_publico}`} target="_blank">Proposta</Link>
                            <BotaoCopiar texto={`${site}/p/${c.token_publico}`} rotulo="Copiar link" />
                          </div>
                        )}
                      </div>
                      {r.status === "ok" ? (
                        <div className="mt-3 flex flex-wrap gap-2 text-sm">
                          {r.planos.map((p) => (
                            <span key={p.plano} className={`rounded-lg px-3 py-1.5 ${p.selecionado ? "bg-ambar-claro font-semibold text-marinho ring-1 ring-ambar" : "bg-nevoa"}`}>
                              {p.nome}: {reais(p.mensalidade_final_centavos)}/mês
                            </span>
                          ))}
                          <span className="rounded-lg bg-nevoa px-3 py-1.5">Adesão {reais(escolhido?.adesao_final_centavos ?? r.adesao_final_centavos)}</span>
                          <span className="rounded-lg bg-nevoa px-3 py-1.5">Participação {reais(r.participacao.valor_centavos)}</span>
                        </div>
                      ) : r.status === "fora_da_tabela" ? (
                        <p className="mt-2 text-sm text-tinta">
                          {MOTIVOS_FORA_TEXTO[r.motivo] ?? r.motivo}
                          {r.teto_centavos ? ` (teto ${reais(r.teto_centavos)})` : ""}
                          {r.cobre_desde ? ` (cobre a partir de ${r.cobre_desde})` : ""}
                          <span className="block text-xs text-cinza">Código: {r.motivo}</span>
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <details id="editar" className="cartao group p-5">
            <summary className="cursor-pointer list-none font-display font-bold text-marinho">
              Editar dados do cliente e do veículo <span className="text-cinza group-open:hidden">▸</span>
            </summary>
            <p className="mt-2 text-sm text-cinza">Cotações já geradas não mudam (são um retrato). Depois de editar, gere uma nova cotação.</p>
            <FormAcao action={atualizarNegociacao} className="mt-4">
              <CamposNegociacao v={neg} ufsPermitidas={ufsPermitidas} />
              <div className="mt-4 flex justify-end">
                <BotaoEnviar>Salvar alterações</BotaoEnviar>
              </div>
            </FormAcao>
          </details>
        </div>

        <aside className="space-y-6">
          <section className="cartao p-5">
            <h2 className="mb-3 font-bold text-marinho">Etapa do funil</h2>
            <MoverEtapa id={neg.id} etapa={neg.etapa} />
          </section>

          <section className="cartao p-5 text-sm">
            <h2 className="mb-3 font-bold text-marinho">Cliente</h2>
            <p className="font-semibold">{neg.cliente_nome}</p>
            <p>
              {linkWhatsApp(neg.cliente_celular) ? (
                <a className="text-azul" href={linkWhatsApp(neg.cliente_celular)!} target="_blank" rel="noreferrer">{celularBR(neg.cliente_celular)}</a>
              ) : celularBR(neg.cliente_celular)}
            </p>
            {neg.cliente_email && <p className="text-cinza">{neg.cliente_email}</p>}

            <h2 className="mb-2 mt-5 font-bold text-marinho">Veículo</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-cinza">Tipo</dt><dd>{nomeTipo(neg.tipo_veiculo)}</dd>
              <dt className="text-cinza">Veículo</dt><dd>{neg.marca} {neg.modelo}</dd>
              <dt className="text-cinza">Ano</dt><dd>{neg.ano_modelo ?? "—"}</dd>
              <dt className="text-cinza">FIPE</dt><dd>{reais(neg.valor_fipe_centavos)}{neg.codigo_fipe ? ` · ${neg.codigo_fipe}` : ""}</dd>
              <dt className="text-cinza">Circula</dt><dd>{nomeUF(neg.uf)}</dd>
              {neg.placa && (<><dt className="text-cinza">Placa</dt><dd>{neg.placa}</dd></>)}
            </dl>
          </section>

          <section className="cartao p-5">
            <h2 className="mb-3 font-bold text-marinho">Histórico</h2>
            <FormAcao action={adicionarNota} limparAoSalvar className="mb-4 space-y-2">
              <input type="hidden" name="id" value={neg.id} />
              <textarea name="texto" rows={2} className="campo" placeholder="Anotar um contato, uma objeção…" maxLength={1000} />
              <BotaoEnviar className="botao-secundario w-full">Anotar</BotaoEnviar>
            </FormAcao>
            <ol className="space-y-3 border-l-2 border-linha pl-4 text-sm">
              {eventos?.map((e) => (
                <li key={e.id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-azul" />
                  <p>{e.texto}</p>
                  <p className="text-xs text-cinza">{dataHoraBR(e.criado_em)}{e.perfis?.nome ? ` · ${e.perfis.nome}` : ""}</p>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </Pagina>
  );
}
