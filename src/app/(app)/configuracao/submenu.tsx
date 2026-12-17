"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [
  { href: "/configuracao", rotulo: "Visão geral" },
  { href: "/configuracao/tabelas", rotulo: "Tabelas de preços" },
  { href: "/configuracao/planos", rotulo: "Planos" },
  { href: "/configuracao/servicos", rotulo: "Serviços" },
  { href: "/configuracao/adicionais", rotulo: "Adicionais" },
  { href: "/configuracao/regionais", rotulo: "Regionais" },
  { href: "/configuracao/bases", rotulo: "Bases" },
  { href: "/configuracao/usuarios", rotulo: "Usuários" },
];

export function SubMenu() {
  const caminho = usePathname();
  return (
    <nav className="border-b border-linha bg-white">
      <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
        {ITENS.map((i) => {
          const on = i.href === "/configuracao" ? caminho === i.href : caminho.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                className={`block whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold ${
                  on ? "border-ambar text-marinho" : "border-transparent text-cinza hover:text-marinho"
                }`}
              >
                {i.rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
