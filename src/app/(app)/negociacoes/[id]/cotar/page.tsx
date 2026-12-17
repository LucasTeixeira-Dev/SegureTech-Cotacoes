import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina } from "@/components/ui";
import { hojeSP, nomeTipo, nomeUF, reais } from "@/lib/formato";
import type { Negociacao } from "@/lib/negociacao";
import { simular } from "./actions";
import { Cotador } from "./cotador";

export const metadata: Metadata = { title: "Cotar" };

export default async function CotarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const usuario = await exigirUsuario();
  const sb = await criarSupabase();
  const { data: neg } = await sb.from("negociacoes").select("*").eq("id", id).maybeSingle<Negociacao>();
  if (!neg) notFound();

  const admin = usuario.papel === "admin";
  const hoje = hojeSP();
  const [inicial, { data: bases }] = await Promise.all([
    simular(id, { plano: null, adicionais: {}, adesoes: {}, cupom_pct: null, data: hoje, base: neg.base_id }),
    sb.from("bases").select("id, nome").order("nome"),
  ]);

  return (
    <Pagina
      titulo={`Cotar · ${neg.cliente_nome}`}
      voltar={{ href: `/negociacoes/${id}`, rotulo: "Negociação" }}
      subtitulo={
        <>
          {nomeTipo(neg.tipo_veiculo)} · {neg.marca} {neg.modelo}
          {neg.ano_modelo ? ` ${neg.ano_modelo}` : ""} · FIPE {reais(neg.valor_fipe_centavos)} · circula em {nomeUF(neg.uf)}{" "}
          <Link href={`/negociacoes/${id}#editar`} className="font-semibold text-azul">editar dados</Link>
        </>
      }
    >
      <Cotador
        negociacaoId={id}
        inicial={inicial}
        admin={admin}
        bases={bases ?? []}
        hoje={hoje}
        baseUsuario={neg.base_id}
      />
    </Pagina>
  );
}
