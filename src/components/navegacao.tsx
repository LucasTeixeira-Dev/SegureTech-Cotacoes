"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; rotulo: string; icone: React.ReactNode; exato?: boolean };

const ic = (d: string) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

const ITENS: Item[] = [
  { href: "/", rotulo: "Início", icone: ic("M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10"), exato: true },
  { href: "/negociacoes", rotulo: "Funil", icone: ic("M3 5h18l-7 8v6l-4 2v-8z"), exato: true },
  { href: "/negociacoes/nova", rotulo: "Nova", icone: ic("M12 5v14M5 12h14") },
  { href: "/cotacoes", rotulo: "Cotações", icone: ic("M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6") },
];
const ADMIN: Item = {
  href: "/configuracao",
  rotulo: "Configuração",
  icone: ic("M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"),
};

function ativo(caminho: string, item: Item) {
  if (item.exato) return caminho === item.href || (item.href === "/negociacoes" && /^\/negociacoes\/(?!nova)/.test(caminho));
  return caminho === item.href || caminho.startsWith(item.href + "/");
}

export function MenuLateral({ admin }: { admin: boolean }) {
  const caminho = usePathname();
  const itens = admin ? [...ITENS, ADMIN] : ITENS;
  return (
    <nav className="flex flex-col gap-1">
      {itens.map((item) => {
        const on = ativo(caminho, item);
        const nova = item.href === "/negociacoes/nova";
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              nova
                ? "mb-2 bg-ambar text-marinho-escuro hover:brightness-95"
                : on
                  ? "bg-white/12 text-white"
                  : "text-white/70 hover:bg-white/8 hover:text-white"
            }`}
          >
            {item.icone}
            {nova ? "Nova negociação" : item.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}

export function MenuInferior({ admin }: { admin: boolean }) {
  const caminho = usePathname();
  const itens = admin ? [...ITENS, ADMIN] : ITENS;
  return (
    <nav className="nao-imprimir fixed inset-x-0 bottom-0 z-30 border-t border-linha bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="flex">
        {itens.map((item) => {
          const on = ativo(caminho, item);
          const nova = item.href === "/negociacoes/nova";
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                  nova ? "text-marinho" : on ? "text-azul" : "text-cinza"
                }`}
              >
                <span className={nova ? "rounded-full bg-ambar p-1.5" : ""}>{item.icone}</span>
                {item.rotulo === "Configuração" ? "Config." : item.rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
