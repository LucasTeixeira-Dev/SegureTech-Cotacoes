import type { Metadata } from "next";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { excluirBase, salvarBase } from "../actions";

export const metadata: Metadata = { title: "Bases" };

type Regional = { id: string; nome: string };

const PUBLICOS = [
  { id: "interno", nome: "Interno" },
  { id: "externo", nome: "Externo" },
];

function Campos({ b, regionais }: { b?: { nome: string; publico: string[] | null; regionais: string[] }; regionais: Regional[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-[1fr_200px_2fr] md:items-end">
      <div>
        <label className="rotulo">Nome</label>
        <input name="nome" defaultValue={b?.nome} className="campo" required />
      </div>
      <fieldset>
        <legend className="rotulo">Público</legend>
        <div className="flex flex-wrap gap-1.5">
          {PUBLICOS.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-linha px-2 py-1 text-sm has-[:checked]:border-azul has-[:checked]:bg-azul-claro">
              <input type="checkbox" name="publico" value={p.id} defaultChecked={(b?.publico ?? ["externo"]).includes(p.id)} className="accent-azul" />
              {p.nome}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="rotulo">Regionais atendidas</legend>
        <div className="flex flex-wrap gap-1.5">
          {regionais.map((r) => (
            <label key={r.id} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-linha px-2 py-1 text-sm has-[:checked]:border-azul has-[:checked]:bg-azul-claro">
              <input type="checkbox" name="regionais" value={r.id} defaultChecked={b?.regionais.includes(r.id)} className="accent-azul" />
              {r.nome}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export default async function BasesPage() {
  const sb = await criarSupabase();
  const [{ data: bases }, { data: regionais }] = await Promise.all([
    sb.from("bases").select("id, nome, publico, regionais").order("nome"),
    sb.from("regionais").select("id, nome").order("nome"),
  ]);

  return (
    <Pagina titulo="Bases" subtitulo="Base é a equipe de vendas. Só cota em regionais que a base atende. Base com uma regional só dispensa informar o estado.">
      <div className="space-y-3">
        {bases?.map((b) => (
          <div key={b.id} className="cartao flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
            {/* os dois forms são "contents" pra Salvar e Excluir ficarem lado a lado (form não pode ficar dentro de form) */}
            <FormAcao action={salvarBase} className="contents">
              <input type="hidden" name="id" value={b.id} />
              <div className="w-full"><Campos b={b as never} regionais={regionais ?? []} /></div>
              <BotaoEnviar>Salvar</BotaoEnviar>
            </FormAcao>
            <FormAcao action={excluirBase} confirmar={`Excluir a base ${b.nome}?`} className="contents">
              <input type="hidden" name="id" value={b.id} />
              <BotaoEnviar className="botao-perigo" pendente="Excluindo…">Excluir</BotaoEnviar>
            </FormAcao>
            <span className="ml-auto text-xs text-cinza">id: {b.id}</span>
          </div>
        ))}
        <div className="cartao border-dashed p-4">
          <h2 className="mb-3 font-bold text-marinho">Nova base</h2>
          <FormAcao action={salvarBase} limparAoSalvar className="space-y-3">
            <input type="hidden" name="novo" value="1" />
            <Campos regionais={regionais ?? []} />
            <BotaoEnviar>Criar base</BotaoEnviar>
          </FormAcao>
        </div>
      </div>
    </Pagina>
  );
}
