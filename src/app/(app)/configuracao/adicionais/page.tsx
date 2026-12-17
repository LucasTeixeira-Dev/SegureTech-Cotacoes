import type { Metadata } from "next";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { reaisParaCampo } from "@/lib/formato";
import { excluirAdicional, salvarAdicional } from "../actions";

export const metadata: Metadata = { title: "Adicionais" };

export default async function AdicionaisPage() {
  const sb = await criarSupabase();
  const [{ data: adicionais }, { data: comps }] = await Promise.all([
    sb.from("adicionais").select("id, nome, preco_centavos, conflita_com").order("nome"),
    sb.from("plano_composicao").select("adicionais"),
  ]);
  const usos = new Map<string, number>();
  for (const c of comps ?? []) for (const a of c.adicionais as { adicional: string }[]) usos.set(a.adicional, (usos.get(a.adicional) ?? 0) + 1);

  return (
    <Pagina
      titulo="Adicionais"
      subtitulo="Serviços extras que somam na mensalidade final. O preço cobrado é o da composição de cada plano; o preço aqui é a referência para novos planos."
    >
      <div className="space-y-3">
        {adicionais?.map((a) => (
          <div key={a.id} className="cartao flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
            {/* forms "contents": Salvar e Excluir lado a lado */}
            <FormAcao action={salvarAdicional} className="contents">
              <input type="hidden" name="id" value={a.id} />
              <div className="grid w-full gap-3 md:grid-cols-[1fr_160px] md:items-end">
                <div><label className="rotulo">Nome</label><input name="nome" defaultValue={a.nome} className="campo" required /></div>
                <div><label className="rotulo">Preço (R$/mês)</label><input name="preco" defaultValue={reaisParaCampo(a.preco_centavos)} className="campo" inputMode="decimal" /></div>
              </div>
              <fieldset className="w-full">
                <legend className="rotulo">Não pode ser contratado junto com</legend>
                <div className="flex flex-wrap gap-1.5">
                  {adicionais.filter((x) => x.id !== a.id).map((x) => (
                    <label key={x.id} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-linha px-2 py-1 text-sm has-[:checked]:border-perigo has-[:checked]:bg-perigo/5">
                      <input type="checkbox" name="conflita_com" value={x.id} defaultChecked={(a.conflita_com as string[]).includes(x.id)} className="accent-perigo" />
                      {x.nome}
                    </label>
                  ))}
                </div>
              </fieldset>
              <BotaoEnviar>Salvar</BotaoEnviar>
                <label className="order-2 flex items-center gap-2 text-sm text-cinza">
                  <input type="checkbox" name="propagar" value="1" className="accent-azul" />
                  Aplicar este preço nos {usos.get(a.id) ?? 0} plano(s)/regional(is) que oferecem
                </label>
            </FormAcao>
            <FormAcao action={excluirAdicional} confirmar={`Excluir o adicional "${a.nome}"?`} className="contents">
              <input type="hidden" name="id" value={a.id} />
              <BotaoEnviar className="botao-perigo order-1" pendente="Excluindo…">Excluir</BotaoEnviar>
            </FormAcao>
          </div>
        ))}

        <div className="cartao border-dashed p-4">
          <h2 className="mb-3 font-bold text-marinho">Novo adicional</h2>
          <FormAcao action={salvarAdicional} limparAoSalvar className="grid gap-3 md:grid-cols-[1fr_160px_auto] md:items-end">
            <input type="hidden" name="novo" value="1" />
            <div><label className="rotulo">Nome</label><input name="nome" className="campo" required /></div>
            <div><label className="rotulo">Preço (R$/mês)</label><input name="preco" className="campo" inputMode="decimal" placeholder="0,00" /></div>
            <BotaoEnviar>Criar</BotaoEnviar>
          </FormAcao>
        </div>
      </div>
    </Pagina>
  );
}
