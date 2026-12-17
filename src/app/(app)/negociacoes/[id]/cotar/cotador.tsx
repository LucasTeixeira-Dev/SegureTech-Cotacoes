"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { gerarCotacao, simular, type Ajustes, type Simulacao } from "./actions";
import { reais, dataBR, lerReais, reaisParaCampo } from "@/lib/formato";
import { MOTIVOS_FORA_TEXTO } from "@/lib/negociacao";
import type { PlanoCotado } from "@/lib/motor";

const CUPONS = [null, 5, 10, 15] as const;

export function Cotador({
  negociacaoId,
  inicial,
  admin,
  bases,
  hoje,
  baseUsuario,
}: {
  negociacaoId: string;
  inicial: Simulacao;
  admin: boolean;
  bases: { id: string; nome: string }[];
  hoje: string;
  baseUsuario: string;
}) {
  const [ajustes, setAjustes] = useState<Ajustes>({
    plano: null,
    adicionais: {},
    adesoes: {},
    cupom_pct: null,
    data: hoje,
    base: baseUsuario,
  });
  const [sim, setSim] = useState<Simulacao>(inicial);
  const [calculando, iniciarCalculo] = useTransition();
  const [gerando, iniciarGeracao] = useTransition();
  const [erroGerar, setErroGerar] = useState<{ texto: string; codigo?: string } | null>(null);
  // O campo de data tem estado próprio: enquanto a pessoa digita, o navegador entrega valor vazio
  // ou incompleto, e isso não pode voltar o campo para hoje. Só uma data completa vai para a cotação.
  const [dataCampo, setDataCampo] = useState(hoje);
  const primeira = useRef(true);

  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    const t = setTimeout(() => {
      iniciarCalculo(async () => {
        try {
          setSim(await simular(negociacaoId, ajustes));
        } catch {
          setErroGerar({ texto: "Não foi possível recalcular. Verifique sua conexão." });
        }
      });
    }, 150);
    return () => clearTimeout(t);
  }, [ajustes, negociacaoId]);

  // `oficial` é o que seria gravado. Com adicionais em conflito ou base que não atende o estado,
  // ele é um erro, mas a tela segue mostrando os planos pela prévia, com o aviso e o botão de
  // gerar desabilitado — assim dá pra corrigir ali mesmo.
  const oficial = sim.resultado;
  const r = oficial.status === "erro" && sim.previa && sim.previa.status !== "erro" ? sim.previa : oficial;
  const foraDaBase = oficial.status === "erro" && oficial.codigo === "regional_fora_da_base";
  const bloqueado = oficial.status === "erro";
  const conflitos = r.status === "ok" ? (r.conflitos ?? []) : [];

  function alternarAdicional(plano: string, id: string) {
    setAjustes((a) => {
      const atuais = new Set(a.adicionais[plano] ?? []);
      if (atuais.has(id)) atuais.delete(id);
      else atuais.add(id);
      return { ...a, adicionais: { ...a.adicionais, [plano]: [...atuais] } };
    });
  }

  function combinarAdesao(plano: string, texto: string) {
    setAjustes((a) => {
      const adesoes = { ...a.adesoes };
      const v = lerReais(texto);
      if (texto.trim() === "" || v == null) delete adesoes[plano];
      else adesoes[plano] = v;
      return { ...a, adesoes };
    });
  }

  function gerar() {
    setErroGerar(null);
    iniciarGeracao(async () => {
      const res = await gerarCotacao(negociacaoId, ajustes);
      if (res?.erro) setErroGerar({ texto: res.erro, codigo: res.codigo });
    });
  }

  return (
    <div className="space-y-5 pb-32">
      {admin && (
        <div className="cartao flex flex-wrap items-end gap-4 border-dashed p-4">
          <div>
            <label className="rotulo" htmlFor="data-cot">Data da cotação</label>
            <input
              id="data-cot"
              type="date"
              className="campo"
              value={dataCampo}
              min="2000-01-01"
              max="2099-12-31"
              onChange={(e) => {
                const v = e.target.value;
                setDataCampo(v);
                if (/^(19|20)\d{2}-\d{2}-\d{2}$/.test(v)) setAjustes((a) => ({ ...a, data: v }));
              }}
              onBlur={() => {
                // campo apagado: volta para hoje
                if (!dataCampo) {
                  setDataCampo(hoje);
                  setAjustes((a) => ({ ...a, data: hoje }));
                }
              }}
            />
            {ajustes.data !== hoje && (
              <button
                type="button"
                className="mt-1 text-xs font-semibold text-azul"
                onClick={() => {
                  setDataCampo(hoje);
                  setAjustes((a) => ({ ...a, data: hoje }));
                }}
              >
                Voltar para hoje
              </button>
            )}
          </div>
          <div>
            <label className="rotulo" htmlFor="base-cot">Base</label>
            <select
              id="base-cot"
              className="campo"
              value={ajustes.base ?? baseUsuario}
              onChange={(e) => setAjustes((a) => ({ ...a, base: e.target.value }))}
            >
              {bases.map((b) => (
                <option key={b.id} value={b.id}>{b.nome}</option>
              ))}
            </select>
          </div>
          <p className="max-w-sm text-xs text-cinza">
            Visível só para administrador: permite conferir cotações em outra data (ex.: tabela antiga do Sudeste) ou base.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm text-cinza">
          {sim.nomes.tabela && <span className="rounded-full bg-white px-3 py-1 ring-1 ring-linha">{sim.nomes.tabela}</span>}
          {sim.nomes.categoria && <span className="rounded-full bg-white px-3 py-1 ring-1 ring-linha">Categoria: {sim.nomes.categoria}</span>}
          {sim.nomes.base && <span className="rounded-full bg-white px-3 py-1 ring-1 ring-linha">Base: {sim.nomes.base}</span>}
          {calculando && <span className="text-azul">recalculando…</span>}
        </div>

        {r.status === "ok" && (
          <div className="flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-linha" role="radiogroup" aria-label="Cupom de desconto">
            <span className="px-2 text-xs font-semibold uppercase tracking-wide text-cinza">Cupom</span>
            {CUPONS.map((c) => (
              <button
                key={String(c)}
                type="button"
                role="radio"
                aria-checked={ajustes.cupom_pct === c}
                onClick={() => setAjustes((a) => ({ ...a, cupom_pct: c }))}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  ajustes.cupom_pct === c ? "bg-marinho text-white" : "text-marinho hover:bg-nevoa"
                }`}
              >
                {c ? `${c}%` : "Sem"}
              </button>
            ))}
          </div>
        )}
      </div>

      {r.status === "erro" && !(foraDaBase && r === oficial) && (
        <div className="cartao border-perigo/30 p-6">
          <p className="font-display text-lg font-bold text-perigo">Não dá pra cotar assim</p>
          <p className="mt-1 text-sm text-tinta">{r.mensagem}</p>
          <p className="mt-3 text-sm">
            <Link href={`/negociacoes/${negociacaoId}#editar`} className="font-semibold text-azul">
              Editar os dados da negociação
            </Link>
          </p>
          <p className="mt-1 text-xs text-cinza">Código: {r.codigo}</p>
        </div>
      )}

      {foraDaBase && oficial.status === "erro" && (
        <div role="alert" className="rounded-xl border border-perigo/30 bg-perigo/10 px-4 py-3 text-sm text-perigo">
          <p className="font-semibold">{oficial.mensagem}</p>
          <p className="mt-1">
            {r.status === "ok"
              ? "Os valores abaixo são só para consulta: essa venda não pode ser feita por esta base. "
              : "Essa venda não pode ser feita por esta base. "}
            <Link href={`/negociacoes/${negociacaoId}#editar`} className="font-semibold underline">
              Editar o estado da negociação
            </Link>
            {admin ? " ou escolha outra base no quadro acima." : " ou fale com o administrador."}
          </p>
          <p className="mt-1 text-xs opacity-80">Código: regional_fora_da_base</p>
        </div>
      )}

      {r.status === "fora_da_tabela" && (
        <div className="cartao border-ambar/50 p-6">
          <p className="font-display text-lg font-bold text-marinho">Fora da tabela</p>
          <p className="mt-1 text-tinta">
            {MOTIVOS_FORA_TEXTO[r.motivo] ?? r.motivo}
            {r.teto_centavos ? ` — o teto para essa categoria é ${reais(r.teto_centavos)}.` : ""}
            {r.cobre_desde ? ` — essa marca é coberta a partir do ano ${r.cobre_desde}.` : ""}
          </p>
          <p className="mt-1 text-xs text-cinza">Código: {r.motivo}</p>
          <p className="mt-3 text-sm text-cinza">
            {r.motivo === "acima_do_teto" && "Não existe cotação pelo teto. "}
            {!bloqueado &&
              "Você ainda pode registrar esta cotação sem planos: ela fica no histórico da negociação com o motivo, para o time saber por que não houve proposta."}
          </p>
        </div>
      )}

      {conflitos.length > 0 && (
        <div role="alert" className="rounded-xl border border-perigo/30 bg-perigo/10 px-4 py-3 text-sm text-perigo">
          <p className="font-semibold">Há adicionais que não podem ser contratados juntos:</p>
          <ul className="mt-1 list-disc pl-5">
            {conflitos.map((c) => (
              <li key={`${c.plano}-${c.adicionais.join("-")}`}>{c.mensagem}</li>
            ))}
          </ul>
          <p className="mt-1">Desmarque um deles para gerar a cotação.</p>
          <p className="mt-1 text-xs opacity-80">Código: adicionais_conflitantes</p>
        </div>
      )}

      {r.status === "ok" && (
        <div className={`grid gap-4 ${r.planos.length > 1 ? "md:grid-cols-2" : "max-w-xl"} ${r.planos.length > 2 ? "xl:grid-cols-3" : ""}`}>
          {r.planos.map((p) => (
            <CartaoPlano
              key={p.plano}
              p={p}
              escolhido={ajustes.plano === p.plano}
              onEscolher={() => setAjustes((a) => ({ ...a, plano: a.plano === p.plano ? null : p.plano }))}
              onAdicional={(id) => alternarAdicional(p.plano, id)}
              conflitantes={conflitos.filter((c) => c.plano === p.plano).flatMap((c) => c.adicionais)}
              adesaoTexto={ajustes.adesoes[p.plano] != null ? reaisParaCampo(ajustes.adesoes[p.plano]) : ""}
              onAdesao={(t) => combinarAdesao(p.plano, t)}
            />
          ))}
        </div>
      )}

      {/* resumo fixo no rodapé: o que vale para a cotação toda */}
      <div className="fixed inset-x-0 bottom-16 z-20 border-t border-linha bg-white/95 backdrop-blur lg:bottom-0 lg:left-64">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          {r.status === "ok" ? (
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <div>
                <dt className="text-xs text-cinza">Participação em evento</dt>
                <dd className="font-semibold text-marinho">
                  {reais(r.participacao.valor_centavos)}
                  {r.participacao.tipo === "percentual" && r.participacao.bps != null && (
                    <span className="font-normal text-cinza"> · {(r.participacao.bps / 100).toLocaleString("pt-BR")}% da FIPE</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-cinza">Adesão (uma vez)</dt>
                <dd className="font-semibold text-marinho">{reais(r.adesao_final_centavos)}</dd>
              </div>
              <div>
                <dt className="text-xs text-cinza">Validade da proposta</dt>
                <dd className="font-semibold text-marinho">{dataBR(r.valida_ate)}</dd>
              </div>
              {r.cobra_rastreador && (
                <div>
                  <dt className="text-xs text-cinza">Rastreador</dt>
                  <dd className="font-semibold text-[#8a5a0b]">Obrigatório nesta faixa</dd>
                </div>
              )}
            </dl>
          ) : (
            <span className="text-sm text-cinza">{r.status === "erro" ? "Corrija o problema para gerar a cotação." : "Sem planos para este veículo."}</span>
          )}
          <div className="flex items-center gap-3">
            {foraDaBase && <span className="text-xs font-semibold text-perigo">A base não atende este estado</span>}
            {!foraDaBase && conflitos.length > 0 && (
              <span className="text-xs font-semibold text-perigo">Desmarque o adicional em conflito</span>
            )}
            {r.status === "ok" && !ajustes.plano && !bloqueado && (
              <span className="hidden text-xs text-cinza sm:inline">Nenhum plano marcado como escolhido</span>
            )}
            <button
              type="button"
              onClick={gerar}
              disabled={gerando || calculando || bloqueado}
              className="botao-destaque px-5 py-2.5"
            >
              {gerando ? "Gerando…" : r.status === "fora_da_tabela" ? "Registrar fora da tabela" : "Gerar cotação"}
            </button>
          </div>
        </div>
        {erroGerar && (
          <p className="px-4 pb-3 text-center text-sm text-perigo">
            {erroGerar.texto}
            {erroGerar.codigo && <span className="block text-xs opacity-80">Código: {erroGerar.codigo}</span>}
          </p>
        )}
      </div>
    </div>
  );
}

function CartaoPlano({
  p,
  escolhido,
  onEscolher,
  onAdicional,
  adesaoTexto,
  onAdesao,
  conflitantes = [],
}: {
  p: PlanoCotado;
  escolhido: boolean;
  onEscolher: () => void;
  onAdicional: (id: string) => void;
  adesaoTexto: string;
  onAdesao: (t: string) => void;
  conflitantes?: string[];
}) {
  const [verTodos, setVerTodos] = useState(false);
  const [adesao, setAdesao] = useState(adesaoTexto);
  const mostrar = verTodos ? p.servicos : p.servicos.slice(0, 6);
  // Riscado só quando há desconto, e o riscado é o preço ANTES do cupom (tabela + adicionais).
  // Riscar a mensalidade de tabela confundiria: com adicional, o final pode ficar acima dela.
  const antesDoCupom = p.mensalidade_original_centavos + p.adicionais_centavos;
  const comDesconto = p.mensalidade_final_centavos < antesDoCupom;

  return (
    <article className={`cartao flex flex-col p-5 transition ${escolhido ? "ring-2 ring-ambar" : ""}`}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-marinho">{p.nome}</h2>
          <p className="text-sm text-cinza">{p.descricao}</p>
        </div>
        {escolhido && <span className="rounded-full bg-ambar px-2.5 py-1 text-xs font-bold text-marinho-escuro">Escolhido</span>}
      </header>

      <div className="mt-4">
        {comDesconto && (
          <p className="text-sm text-cinza">
            <span className="line-through">{reais(antesDoCupom)}/mês</span>{" "}
            <span className="font-semibold text-sucesso">−{p.cupom_pct}%</span>
          </p>
        )}
        <p className="font-display text-3xl font-extrabold text-marinho">
          {reais(p.mensalidade_final_centavos)}
          <span className="text-base font-semibold text-cinza">/mês</span>
        </p>
        <p className="mt-1 text-xs text-cinza">
          Tabela {reais(p.mensalidade_original_centavos)}
          {p.adicionais_centavos > 0 && <> + adicionais {reais(p.adicionais_centavos)}</>}
          {p.cupom_pct ? <> − cupom {p.cupom_pct}%</> : null}
        </p>
      </div>

      <ul className="mt-4 space-y-1.5 text-sm">
        {mostrar.map((s) => (
          <li key={s} className="flex gap-2">
            <span className="mt-0.5 text-sucesso" aria-hidden="true">✓</span>
            <span>{s}</span>
          </li>
        ))}
      </ul>
      {p.servicos.length > 6 && (
        <button type="button" onClick={() => setVerTodos((v) => !v)} className="mt-2 self-start text-sm font-semibold text-azul">
          {verTodos ? "Ver menos" : `Ver todos os ${p.servicos.length} serviços`}
        </button>
      )}

      {p.adicionais.length > 0 && (
        <fieldset className="mt-5 border-t border-linha pt-4">
          <legend className="rotulo">Adicionais</legend>
          <div className="space-y-2">
            {p.adicionais.map((a) => (
              <label
                key={a.id}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 ${
                  conflitantes.includes(a.id) ? "bg-perigo/10 ring-1 ring-perigo/40" : "hover:bg-nevoa"
                }`}
              >
                <span className={`flex items-center gap-2 text-sm ${conflitantes.includes(a.id) ? "font-semibold text-perigo" : ""}`}>
                  <input type="checkbox" checked={a.marcado} onChange={() => onAdicional(a.id)} className="h-4 w-4 accent-azul" />
                  {a.nome}
                  {conflitantes.includes(a.id) && <span className="text-xs font-normal">(conflito)</span>}
                </span>
                <span className="text-sm font-semibold text-marinho">{a.preco_centavos ? `+ ${reais(a.preco_centavos)}` : "Grátis"}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-4 border-t border-linha pt-4">
        <label className="rotulo" htmlFor={`adesao-${p.plano}`}>
          Adesão combinada <span className="normal-case">(tabela {reais(p.adesao_original_centavos)})</span>
        </label>
        <input
          id={`adesao-${p.plano}`}
          className="campo"
          inputMode="decimal"
          placeholder={reaisParaCampo(p.adesao_original_centavos)}
          value={adesao}
          onChange={(e) => setAdesao(e.target.value)}
          onBlur={() => onAdesao(adesao)}
          onKeyDown={(e) => e.key === "Enter" && onAdesao(adesao)}
        />
        {p.adesao_final_centavos !== p.adesao_original_centavos && (
          <p className="mt-1 text-xs text-[#8a5a0b]">Adesão combinada: {reais(p.adesao_final_centavos)}</p>
        )}
      </div>

      <button type="button" onClick={onEscolher} className={`mt-5 ${escolhido ? "botao-secundario" : "botao-primario"}`}>
        {escolhido ? "Desmarcar escolha" : "Escolher este plano"}
      </button>
    </article>
  );
}
