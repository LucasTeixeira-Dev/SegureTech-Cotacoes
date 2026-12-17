import type { Metadata } from "next";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { regiaoDe, UFS } from "@/lib/formato";
import { excluirRegional, salvarRegional } from "../actions";
import { GradeUFs } from "./grade-ufs";
import { NovaRegional } from "./nova-regional";

export const metadata: Metadata = { title: "Regionais" };

export default async function RegionaisPage() {
  const sb = await criarSupabase();
  const { data: regionais } = await sb.from("regionais").select("id, nome, ufs, regiao").order("nome");
  const lista = regionais ?? [];
  const donoDe = (excluir?: string) =>
    Object.fromEntries(lista.filter((r) => r.id !== excluir).flatMap((r) => (r.ufs as string[]).map((u) => [u, r.nome])));
  const semRegional = UFS.filter((u) => !lista.some((r) => (r.ufs as string[]).includes(u.uf)));

  return (
    <Pagina
      titulo="Regionais"
      subtitulo="A regional da cotação sai do estado onde o veículo circula. Cada regional mostra só os estados da sua região: marque os que ela atende. Uma região pode ser dividida em mais de uma regional; marcar um estado que está em outra regional traz ele para esta."
    >
      {semRegional.length > 0 && (
        <p className="mb-4 text-sm text-cinza">
          Estados sem regional (não cotam): <strong>{semRegional.map((u) => u.uf).join(", ")}</strong>
        </p>
      )}
      <NovaRegional
        regionais={lista.map((r) => ({ id: r.id, nome: r.nome, regiao: r.regiao }))}
        ocupadas={donoDe()}
      />
      <div className="space-y-4">
        {lista.map((r) => (
          <div key={r.id} className="cartao flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
            {/* forms "contents": Salvar e Excluir lado a lado */}
            <FormAcao action={salvarRegional} className="contents">
              <input type="hidden" name="id" value={r.id} />
              <div className="flex w-full flex-wrap items-end gap-3">
                <div className="w-64">
                  <label className="rotulo">Nome</label>
                  <input name="nome" defaultValue={r.nome} className="campo" required />
                </div>
                <p className="pb-2 text-sm text-cinza">
                  Região <strong className="text-marinho">{regiaoDe(r.regiao)?.nome ?? r.regiao}</strong> · id: {r.id}
                </p>
              </div>
              <div className="w-full">
                <GradeUFs regiao={r.regiao} marcadas={r.ufs as string[]} ocupadas={donoDe(r.id)} />
              </div>
              <BotaoEnviar>Salvar</BotaoEnviar>
            </FormAcao>
            <FormAcao action={excluirRegional} confirmar={`Excluir a regional ${r.nome}?`} className="contents">
              <input type="hidden" name="id" value={r.id} />
              <BotaoEnviar className="botao-perigo" pendente="Excluindo…">Excluir</BotaoEnviar>
            </FormAcao>
          </div>
        ))}
      </div>
    </Pagina>
  );
}
