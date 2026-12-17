import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina, Etiqueta, Vazio } from "@/components/ui";
import { dataBR, dataHoraBR, hojeSP, numeroCotacao, reais } from "@/lib/formato";
import { MOTIVOS_FORA_TEXTO } from "@/lib/negociacao";
import type { ResultadoCotacao } from "@/lib/motor";

export const metadata: Metadata = { title: "Cotações" };

type Linha = {
  id: string;
  numero: number;
  criado_em: string;
  status: "ok" | "fora_da_tabela";
  valida_ate: string | null;
  token_publico: string;
  negociacao_id: string;
  resultado: ResultadoCotacao;
  retrato: { cliente: { nome: string }; veiculo: { marca: string; modelo: string; ano_modelo: number | null }; vendedor: { nome: string } };
};

const FILTROS = [
  { id: "", nome: "Todas" },
  { id: "validas", nome: "Válidas" },
  { id: "vencidas", nome: "Vencidas" },
  { id: "fora", nome: "Fora da tabela" },
];

export default async function CotacoesPage({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const { f = "", q = "" } = await searchParams;
  const usuario = await exigirUsuario();
  const sb = await criarSupabase();
  const hoje = hojeSP();

  let consulta = sb
    .from("cotacoes")
    .select("id, numero, criado_em, status, valida_ate, token_publico, negociacao_id, resultado, retrato")
    .order("numero", { ascending: false })
    .limit(300);
  if (f === "validas") consulta = consulta.eq("status", "ok").gte("valida_ate", hoje);
  if (f === "vencidas") consulta = consulta.eq("status", "ok").lt("valida_ate", hoje);
  if (f === "fora") consulta = consulta.eq("status", "fora_da_tabela");
  if (/^\d+$/.test(q.trim())) consulta = consulta.eq("numero", Number(q.trim()));
  else if (q.trim()) consulta = consulta.ilike("retrato->cliente->>nome", `%${q.trim().replace(/[%,]/g, " ")}%`);

  const { data } = await consulta.returns<Linha[]>();
  const linhas = data ?? [];

  return (
    <Pagina
      titulo="Cotações"
      subtitulo={`Histórico ${usuario.papel === "admin" ? "de todos os vendedores" : "das suas cotações"}. Cada cotação é um retrato: não muda, mesmo que a tabela mude.`}
    >
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {FILTROS.map((x) => (
          <Link
            key={x.id}
            href={x.id ? `/cotacoes?f=${x.id}` : "/cotacoes"}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${f === x.id ? "bg-marinho text-white" : "bg-white text-marinho ring-1 ring-linha"}`}
          >
            {x.nome}
          </Link>
        ))}
        <form className="ml-auto flex gap-2" role="search">
          {f && <input type="hidden" name="f" value={f} />}
          <input name="q" defaultValue={q} placeholder="Nº ou nome do cliente" className="campo w-56" aria-label="Buscar cotação" />
          <button className="botao-secundario">Buscar</button>
        </form>
      </div>

      {linhas.length === 0 ? (
        <Vazio titulo="Nenhuma cotação encontrada" texto="As cotações aparecem aqui assim que você gera a primeira em uma negociação." />
      ) : (
        <div className="cartao overflow-x-auto">
          <table className="tabela min-w-[760px]">
            <thead>
              <tr>
                <th>Nº</th>
                <th>Cliente / veículo</th>
                <th>Planos</th>
                <th>Situação</th>
                <th>Gerada</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {linhas.map((c) => {
                const r = c.resultado;
                return (
                  <tr key={c.id}>
                    <td className="font-semibold text-marinho">{numeroCotacao(c.numero)}</td>
                    <td>
                      <Link href={`/negociacoes/${c.negociacao_id}`} className="font-semibold text-marinho hover:text-azul">
                        {c.retrato.cliente.nome}
                      </Link>
                      <p className="text-xs text-cinza">
                        {c.retrato.veiculo.marca} {c.retrato.veiculo.modelo}
                        {c.retrato.veiculo.ano_modelo ? ` ${c.retrato.veiculo.ano_modelo}` : ""}
                        {usuario.papel === "admin" ? ` · ${c.retrato.vendedor.nome}` : ""}
                      </p>
                    </td>
                    <td className="text-xs">
                      {r.status === "ok"
                        ? r.planos.map((p) => (
                            <span key={p.plano} className={`mr-1 inline-block ${p.selecionado ? "font-bold text-marinho" : ""}`}>
                              {p.nome} {reais(p.mensalidade_final_centavos)}
                              {p.selecionado ? " ★" : ""}
                            </span>
                          ))
                        : r.status === "fora_da_tabela"
                          ? (
                              <>
                                {MOTIVOS_FORA_TEXTO[r.motivo] ?? r.motivo}
                                <span className="block text-cinza">Código: {r.motivo}</span>
                              </>
                            )
                          : "—"}
                    </td>
                    <td>
                      {c.status === "fora_da_tabela" ? (
                        <Etiqueta cor="ambar">Fora da tabela</Etiqueta>
                      ) : c.valida_ate && c.valida_ate < hoje ? (
                        <Etiqueta cor="vermelho">Vencida {dataBR(c.valida_ate)}</Etiqueta>
                      ) : (
                        <Etiqueta cor="verde">Até {dataBR(c.valida_ate)}</Etiqueta>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs text-cinza">{dataHoraBR(c.criado_em)}</td>
                    <td className="text-right">
                      {c.status === "ok" && (
                        <Link href={`/p/${c.token_publico}`} target="_blank" className="text-sm font-semibold text-azul">
                          Proposta ↗
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Pagina>
  );
}
