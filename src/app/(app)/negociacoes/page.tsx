import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina, Vazio } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { moverEtapa } from "./actions";
import { ETAPAS, type Negociacao } from "@/lib/negociacao";
import { nomeTipo, reais } from "@/lib/formato";

export const metadata: Metadata = { title: "Funil" };

const PROXIMA: Record<string, { id: string; rotulo: string } | undefined> = {
  novo_lead: { id: "cotacao", rotulo: "Cotação →" },
  cotacao: { id: "em_negociacao", rotulo: "Negociar →" },
  em_negociacao: { id: "venda", rotulo: "Vendeu ✓" },
};

const BORDA: Record<string, string> = {
  novo_lead: "border-t-cinza/50",
  cotacao: "border-t-azul",
  em_negociacao: "border-t-ambar",
  venda: "border-t-sucesso",
  perdida: "border-t-perigo",
};

function diasDesde(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? "hoje" : d === 1 ? "ontem" : `há ${d} dias`;
}

export default async function FunilPage({ searchParams }: { searchParams: Promise<{ q?: string; de?: string }> }) {
  const { q = "", de } = await searchParams;
  const usuario = await exigirUsuario();
  const sb = await criarSupabase();

  let consulta = sb
    .from("negociacoes")
    .select("id, numero, etapa, cliente_nome, cliente_celular, tipo_veiculo, marca, modelo, ano_modelo, valor_fipe_centavos, uf, atualizado_em, vendedor_id, motivo_perda")
    .order("atualizado_em", { ascending: false })
    .limit(500);
  if (q.trim()) {
    const termo = q.trim().replace(/[%,()]/g, " ");
    consulta = consulta.or(`cliente_nome.ilike.%${termo}%,modelo.ilike.%${termo}%,placa.ilike.%${termo}%,cliente_celular.ilike.%${termo.replace(/\D/g, "") || termo}%`);
  }
  if (usuario.papel === "admin" && de === "eu") consulta = consulta.eq("vendedor_id", usuario.id);

  const { data } = await consulta.returns<Negociacao[]>();
  const negs = data ?? [];

  return (
    <Pagina
      titulo="Funil de negociações"
      subtitulo={usuario.papel === "admin" ? "Você vê as negociações de todos os vendedores." : "Suas negociações, da primeira conversa até a venda."}
      acoes={<Link href="/negociacoes/nova" className="botao-destaque">+ Nova negociação</Link>}
    >
      <form className="mb-5 flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Buscar cliente, modelo, placa ou celular" className="campo max-w-sm" aria-label="Buscar" />
        {usuario.papel === "admin" && (
          <select name="de" defaultValue={de ?? ""} className="campo w-auto" aria-label="Vendedor">
            <option value="">Todos os vendedores</option>
            <option value="eu">Só as minhas</option>
          </select>
        )}
        <button className="botao-secundario">Filtrar</button>
        {(q || de) && <Link href="/negociacoes" className="botao text-cinza">Limpar</Link>}
      </form>

      {negs.length === 0 && !q ? (
        <Vazio
          titulo="Nenhuma negociação ainda"
          texto="Comece cadastrando o cliente e o veículo. Em seguida o sistema mostra os planos com o preço certo."
          acao={<Link href="/negociacoes/nova" className="botao-destaque">Nova negociação</Link>}
        />
      ) : (
        <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          {ETAPAS.map((etapa) => {
            const da = negs.filter((n) => n.etapa === etapa.id);
            const soma = da.reduce((s, n) => s + Number(n.valor_fipe_centavos), 0);
            return (
              <section key={etapa.id} className="w-[290px] shrink-0 snap-start">
                <header className={`mb-3 rounded-xl border-t-4 bg-white px-3 py-2 ring-1 ring-linha ${BORDA[etapa.id]}`}>
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-marinho">{etapa.nome}</h2>
                    <span className="rounded-full bg-nevoa px-2 text-sm font-semibold text-cinza">{da.length}</span>
                  </div>
                  {da.length > 0 && <p className="text-xs text-cinza">FIPE somada {reais(soma)}</p>}
                </header>
                <ul className="space-y-2">
                  {da.map((n) => (
                    <li key={n.id} className="cartao p-3">
                      <Link href={`/negociacoes/${n.id}`} className="block">
                        <p className="font-semibold text-marinho">{n.cliente_nome}</p>
                        <p className="text-sm">{n.marca} {n.modelo}{n.ano_modelo ? ` ${n.ano_modelo}` : ""}</p>
                        <p className="mt-1 text-xs text-cinza">
                          {nomeTipo(n.tipo_veiculo)} · {reais(n.valor_fipe_centavos)} · {n.uf} · {diasDesde(n.atualizado_em)}
                        </p>
                        {n.motivo_perda && <p className="mt-1 text-xs text-perigo">{n.motivo_perda}</p>}
                      </Link>
                      <div className="mt-2 flex flex-wrap gap-2 border-t border-linha pt-2">
                        {(n.etapa === "novo_lead" || n.etapa === "cotacao" || n.etapa === "em_negociacao") && (
                          <Link href={`/negociacoes/${n.id}/cotar`} className="text-xs font-semibold text-azul">Cotar</Link>
                        )}
                        {PROXIMA[n.etapa] && (
                          <FormAcao action={moverEtapa} className="ml-auto">
                            <input type="hidden" name="id" value={n.id} />
                            <input type="hidden" name="etapa" value={PROXIMA[n.etapa]!.id} />
                            <BotaoEnviar className="text-xs font-semibold text-marinho hover:text-azul" pendente="…">
                              {PROXIMA[n.etapa]!.rotulo}
                            </BotaoEnviar>
                          </FormAcao>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </Pagina>
  );
}
