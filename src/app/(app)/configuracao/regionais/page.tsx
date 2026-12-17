import type { Metadata } from "next";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { regiaoDe, UFS } from "@/lib/formato";
import { salvarRegional } from "../actions";
import { GradeUFs } from "./grade-ufs";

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
      subtitulo="A regional da cotação sai do estado onde o veículo circula. Cada regional mostra só os estados da sua região: marque os que ela atende."
    >
      {semRegional.length > 0 && (
        <p className="mb-4 text-sm text-cinza">
          Estados sem regional (não cotam): <strong>{semRegional.map((u) => u.uf).join(", ")}</strong>
        </p>
      )}
      <div className="space-y-4">
        {lista.map((r) => (
          <div key={r.id} className="cartao p-5">
            <FormAcao action={salvarRegional} className="space-y-3">
              <input type="hidden" name="id" value={r.id} />
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-64">
                  <label className="rotulo">Nome</label>
                  <input name="nome" defaultValue={r.nome} className="campo" required />
                </div>
                <p className="pb-2 text-sm text-cinza">
                  Região <strong className="text-marinho">{regiaoDe(r.regiao)?.nome ?? r.regiao}</strong> · id: {r.id}
                </p>
              </div>
              <GradeUFs regiao={r.regiao} marcadas={r.ufs as string[]} ocupadas={donoDe(r.id)} />
              <BotaoEnviar>Salvar</BotaoEnviar>
            </FormAcao>
          </div>
        ))}
      </div>
    </Pagina>
  );
}
