import type { Metadata } from "next";
import Link from "next/link";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina, Etiqueta } from "@/components/ui";
import { dataBR, hojeSP } from "@/lib/formato";

export const metadata: Metadata = { title: "Configuração" };

export default async function ConfiguracaoPage() {
  const sb = await criarSupabase();
  const hoje = hojeSP();
  const contar = (t: string) => sb.from(t).select("*", { count: "exact", head: true }).then((r) => r.count ?? 0);
  const [regionais, bases, servicos, adicionais, planos, faixas, usuarios, { data: tabelas }] = await Promise.all([
    contar("regionais"), contar("bases"), contar("servicos"), contar("adicionais"), contar("planos"), contar("faixas"), contar("perfis"),
    sb.from("tabelas").select("id, nome, vigente_de, vigente_ate, regional_id").order("regional_id").order("vigente_de"),
  ]);

  const itens = [
    { href: "/configuracao/tabelas", titulo: "Tabelas de preços", n: `${tabelas?.length ?? 0} tabelas · ${faixas} faixas`, texto: "Vigência e valores de cada faixa: mensalidade, adesão e participação." },
    { href: "/configuracao/planos", titulo: "Planos", n: planos, texto: "O que cada plano inclui em cada regional e os adicionais que oferece." },
    { href: "/configuracao/servicos", titulo: "Serviços", n: servicos, texto: "O catálogo de coberturas e assistências." },
    { href: "/configuracao/adicionais", titulo: "Adicionais", n: adicionais, texto: "Serviços extras com preço próprio e conflitos entre si." },
    { href: "/configuracao/regionais", titulo: "Regionais", n: regionais, texto: "Os estados de cada regional." },
    { href: "/configuracao/bases", titulo: "Bases", n: bases, texto: "As equipes de venda e as regionais que cada uma atende." },
    { href: "/configuracao/usuarios", titulo: "Usuários", n: usuarios, texto: "Quem vende, quem administra e a base de cada um." },
  ];

  return (
    <Pagina titulo="Configuração" subtitulo="Só administradores veem e alteram estas telas. Mudanças valem para as próximas cotações; as já geradas não mudam.">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {itens.map((i) => (
          <Link key={i.href} href={i.href} className="cartao p-5 transition hover:ring-2 hover:ring-azul/30">
            <p className="font-display text-lg font-bold text-marinho">{i.titulo}</p>
            <p className="text-sm font-semibold text-azul">{i.n}</p>
            <p className="mt-2 text-sm text-cinza">{i.texto}</p>
          </Link>
        ))}
      </div>

      <h2 className="mb-3 mt-10 text-lg font-bold text-marinho">Vigência das tabelas</h2>
      <div className="cartao overflow-x-auto">
        <table className="tabela">
          <thead><tr><th>Tabela</th><th>Vigência</th><th>Situação</th></tr></thead>
          <tbody>
            {tabelas?.map((t) => {
              const vigente = t.vigente_de <= hoje && (!t.vigente_ate || hoje <= t.vigente_ate);
              const futura = t.vigente_de > hoje;
              return (
                <tr key={t.id}>
                  <td><Link className="font-semibold text-marinho hover:text-azul" href={`/configuracao/tabelas/${t.id}`}>{t.nome}</Link></td>
                  <td>{dataBR(t.vigente_de)} → {t.vigente_ate ? dataBR(t.vigente_ate) : "sem fim"}</td>
                  <td>{vigente ? <Etiqueta cor="verde">Vigente</Etiqueta> : futura ? <Etiqueta cor="azul">Futura</Etiqueta> : <Etiqueta>Encerrada</Etiqueta>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Pagina>
  );
}
