import type { Metadata } from "next";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { excluirServico, salvarServico } from "../actions";

export const metadata: Metadata = { title: "Serviços" };

const TIPOS = [
  { id: "cobertura", nome: "Cobertura" },
  { id: "assistencia", nome: "Assistência" },
  { id: "beneficio", nome: "Benefício" },
];

export default async function ServicosPage() {
  const sb = await criarSupabase();
  const [{ data: servicos }, { data: comps }] = await Promise.all([
    sb.from("servicos").select("id, nome, tipo, descricao").order("tipo").order("nome"),
    sb.from("plano_composicao").select("servicos"),
  ]);
  const usos = new Map<string, number>();
  for (const c of comps ?? []) for (const s of c.servicos as { servico: string }[]) usos.set(s.servico, (usos.get(s.servico) ?? 0) + 1);
  const tipos = [...new Set([...TIPOS.map((t) => t.id), ...(servicos ?? []).map((s) => s.tipo).filter(Boolean)])] as string[];

  return (
    <Pagina titulo="Serviços" subtitulo="Catálogo de serviços. O que cada plano inclui (e o detalhe, como a quilometragem) é definido em Planos → Composição.">
      <div className="cartao overflow-x-auto">
        <table className="tabela min-w-[860px]">
          <thead><tr><th>Nome</th><th className="w-40">Tipo</th><th>Descrição</th><th className="w-24">Em uso</th><th className="w-44" /></tr></thead>
          <tbody>
            {servicos?.map((s) => (
              <tr key={s.id}>
                <td colSpan={5} className="p-0">
                  <div className="grid grid-cols-[1fr_160px_1fr_96px_auto_auto] items-start gap-2 px-3 py-2">
                  <FormAcao action={salvarServico} className="contents">
                    <input type="hidden" name="id" value={s.id} />
                    <input name="nome" defaultValue={s.nome} className="campo" required aria-label="Nome" />
                    <select name="tipo" defaultValue={s.tipo ?? ""} className="campo" aria-label="Tipo">
                      {tipos.map((t) => <option key={t} value={t}>{TIPOS.find((x) => x.id === t)?.nome ?? t}</option>)}
                    </select>
                    <input name="descricao" defaultValue={s.descricao ?? ""} className="campo" aria-label="Descrição" placeholder="opcional" />
                    <span className="pt-2 text-sm text-cinza">{usos.get(s.id) ?? 0} plano(s)</span>
                    <BotaoEnviar className="botao-secundario">Salvar</BotaoEnviar>
                  </FormAcao>
                  <FormAcao action={excluirServico} confirmar={`Excluir o serviço "${s.nome}"?`} className="contents">
                    <input type="hidden" name="id" value={s.id} />
                    <BotaoEnviar className="botao-perigo" pendente="Excluindo…">Excluir</BotaoEnviar>
                  </FormAcao>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cartao mt-6 border-dashed p-5">
        <h2 className="mb-3 font-bold text-marinho">Novo serviço</h2>
        <FormAcao action={salvarServico} limparAoSalvar className="grid gap-3 md:grid-cols-[1fr_160px_1fr_auto] md:items-end">
          <input type="hidden" name="novo" value="1" />
          <div><label className="rotulo">Nome</label><input name="nome" className="campo" required /></div>
          <div>
            <label className="rotulo">Tipo</label>
            <select name="tipo" className="campo">{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
          </div>
          <div><label className="rotulo">Descrição</label><input name="descricao" className="campo" placeholder="opcional" /></div>
          <BotaoEnviar>Criar</BotaoEnviar>
        </FormAcao>
      </div>
    </Pagina>
  );
}
