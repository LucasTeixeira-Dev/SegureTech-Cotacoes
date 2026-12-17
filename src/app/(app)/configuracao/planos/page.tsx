import type { Metadata } from "next";
import Link from "next/link";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { nomeTipo, TIPOS_VEICULO } from "@/lib/formato";
import { salvarPlano } from "../actions";

export const metadata: Metadata = { title: "Planos" };

export default async function PlanosPage() {
  const sb = await criarSupabase();
  const [{ data: planos }, { data: regionais }, { data: comps }] = await Promise.all([
    sb.from("planos").select("id, nome, descricao, tipo_veiculo, ordem, regionais").order("ordem"),
    sb.from("regionais").select("id, nome").order("nome"),
    sb.from("plano_composicao").select("plano_id, regional_id, servicos, adicionais"),
  ]);

  return (
    <Pagina titulo="Planos" subtitulo="Cada plano tem uma composição por regional: os serviços incluídos e os adicionais oferecidos, com preço.">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {planos?.map((p) => (
          <Link key={p.id} href={`/configuracao/planos/${p.id}`} className="cartao p-5 transition hover:ring-2 hover:ring-azul/30">
            <p className="font-display text-xl font-bold text-marinho">{p.nome}</p>
            <p className="text-sm text-cinza">{p.descricao}</p>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-azul">{nomeTipo(p.tipo_veiculo)} · ordem {p.ordem}</p>
            <ul className="mt-3 space-y-1 text-sm">
              {regionais?.map((r) => {
                const c = comps?.find((x) => x.plano_id === p.id && x.regional_id === r.id);
                const atende = (p.regionais as string[]).includes(r.id);
                return (
                  <li key={r.id} className={`flex justify-between ${atende ? "" : "text-cinza/60 line-through"}`}>
                    <span>{r.nome}</span>
                    <span className="text-cinza">
                      {c ? `${(c.servicos as unknown[]).length} serviços · ${(c.adicionais as unknown[]).length} adicionais` : "sem composição"}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-sm font-semibold text-azul">Editar composição →</p>
          </Link>
        ))}
      </div>

      <div className="cartao mt-6 border-dashed p-5">
        <h2 className="mb-3 font-bold text-marinho">Novo plano</h2>
        <FormAcao action={salvarPlano} className="grid gap-3 md:grid-cols-[1fr_2fr_140px_100px_auto] md:items-end">
          <input type="hidden" name="novo" value="1" />
          <div><label className="rotulo">Nome</label><input name="nome" className="campo" required /></div>
          <div><label className="rotulo">Descrição</label><input name="descricao" className="campo" /></div>
          <div>
            <label className="rotulo">Veículo</label>
            <select name="tipo_veiculo" className="campo">{TIPOS_VEICULO.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
          </div>
          <div><label className="rotulo">Ordem</label><input name="ordem" type="number" defaultValue={50} className="campo" /></div>
          <BotaoEnviar>Criar</BotaoEnviar>
        </FormAcao>
        <p className="mt-2 text-xs text-cinza">Depois de criar, defina as regionais, a composição e coloque preço nas faixas das tabelas.</p>
      </div>
    </Pagina>
  );
}
