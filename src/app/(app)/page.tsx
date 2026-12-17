import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina, Etiqueta, Aviso } from "@/components/ui";
import { dataBR, hojeSP, numeroCotacao } from "@/lib/formato";
import { corEtapa, nomeEtapa } from "@/lib/negociacao";

export const metadata: Metadata = { title: "Início" };

function somarDias(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export default async function InicioPage({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const { aviso } = await searchParams;
  const usuario = await exigirUsuario();
  const sb = await criarSupabase();
  const hoje = hojeSP();
  const inicioMes = `${hoje.slice(0, 7)}-01`;
  const inicioHojeSP = `${hoje}T00:00:00-03:00`;

  const contar = (q: PromiseLike<{ count: number | null }>) => q.then((r) => r.count ?? 0);

  const [abertas, cotacoesHoje, propostasValidas, vendasMes, perdidasMes, vencendo, recentes] = await Promise.all([
    contar(sb.from("negociacoes").select("id", { count: "exact", head: true }).in("etapa", ["novo_lead", "cotacao", "em_negociacao"])),
    contar(sb.from("cotacoes").select("id", { count: "exact", head: true }).gte("criado_em", inicioHojeSP)),
    contar(sb.from("cotacoes").select("id", { count: "exact", head: true }).eq("status", "ok").gte("valida_ate", hoje)),
    contar(sb.from("negociacoes").select("id", { count: "exact", head: true }).eq("etapa", "venda").gte("atualizado_em", inicioMes)),
    contar(sb.from("negociacoes").select("id", { count: "exact", head: true }).eq("etapa", "perdida").gte("atualizado_em", inicioMes)),
    sb
      .from("cotacoes")
      .select("numero, valida_ate, negociacao_id, retrato, negociacoes!inner(etapa)")
      .eq("status", "ok")
      .gte("valida_ate", hoje)
      .lte("valida_ate", somarDias(hoje, 2))
      .in("negociacoes.etapa", ["cotacao", "em_negociacao"])
      .order("valida_ate")
      .limit(8)
      .returns<{ numero: number; valida_ate: string; negociacao_id: string; retrato: { cliente: { nome: string } } }[]>(),
    sb
      .from("negociacoes")
      .select("id, cliente_nome, marca, modelo, etapa, atualizado_em")
      .order("atualizado_em", { ascending: false })
      .limit(6),
  ]);

  const cartoes = [
    { rotulo: "Negociações abertas", valor: abertas, href: "/negociacoes" },
    { rotulo: "Cotações hoje", valor: cotacoesHoje, href: "/cotacoes" },
    { rotulo: "Propostas válidas", valor: propostasValidas, href: "/cotacoes?f=validas" },
    { rotulo: "Vendas no mês", valor: vendasMes, href: "/negociacoes", destaque: true },
  ];
  const fechadas = vendasMes + perdidasMes;

  return (
    <Pagina
      titulo={`Olá, ${usuario.nome.split(" ")[0]}`}
      subtitulo={`Resumo de ${dataBR(hoje)}${usuario.papel === "admin" ? " · visão de toda a operação" : ""}`}
      acoes={<Link href="/negociacoes/nova" className="botao-destaque">+ Nova negociação</Link>}
    >
      {aviso === "somente-admin" && (
        <div className="mb-5"><Aviso tipo="alerta">A Configuração é exclusiva do administrador.</Aviso></div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cartoes.map((c) => (
          <Link key={c.rotulo} href={c.href} className={`cartao p-4 transition hover:ring-2 hover:ring-azul/30 ${c.destaque ? "bg-marinho text-white" : ""}`}>
            <p className={`text-xs font-semibold uppercase tracking-wide ${c.destaque ? "text-white/70" : "text-cinza"}`}>{c.rotulo}</p>
            <p className={`mt-1 font-display text-3xl font-extrabold ${c.destaque ? "text-ambar" : "text-marinho"}`}>{c.valor}</p>
          </Link>
        ))}
      </div>
      {fechadas > 0 && (
        <p className="mt-2 text-sm text-cinza">
          Conversão do mês: <strong className="text-marinho">{Math.round((vendasMes / fechadas) * 100)}%</strong> ({vendasMes} vendas, {perdidasMes} perdidas)
        </p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-bold text-marinho">Propostas vencendo em até 2 dias</h2>
          {!vencendo.data?.length ? (
            <p className="cartao p-4 text-sm text-cinza">Nenhuma proposta aberta vencendo. 👍</p>
          ) : (
            <ul className="cartao divide-y divide-linha">
              {vencendo.data.map((c) => (
                <li key={c.numero}>
                  <Link href={`/negociacoes/${c.negociacao_id}`} className="flex items-center justify-between px-4 py-3 hover:bg-nevoa">
                    <span>
                      <span className="font-semibold text-marinho">{c.retrato.cliente.nome}</span>
                      <span className="block text-xs text-cinza">Cotação nº {numeroCotacao(c.numero)}</span>
                    </span>
                    <Etiqueta cor={c.valida_ate === hoje ? "vermelho" : "ambar"}>
                      {c.valida_ate === hoje ? "Vence hoje" : `Vence ${dataBR(c.valida_ate)}`}
                    </Etiqueta>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-lg font-bold text-marinho">Movimentadas recentemente</h2>
          {!recentes.data?.length ? (
            <div className="cartao p-6 text-center">
              <p className="text-sm text-cinza">Nada por aqui ainda.</p>
              <Link href="/negociacoes/nova" className="botao-destaque mt-3">Começar a primeira negociação</Link>
            </div>
          ) : (
            <ul className="cartao divide-y divide-linha">
              {recentes.data.map((n) => (
                <li key={n.id}>
                  <Link href={`/negociacoes/${n.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-nevoa">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-marinho">{n.cliente_nome}</span>
                      <span className="block truncate text-xs text-cinza">{n.marca} {n.modelo}</span>
                    </span>
                    <Etiqueta cor={corEtapa(n.etapa) as never}>{nomeEtapa(n.etapa)}</Etiqueta>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Pagina>
  );
}
