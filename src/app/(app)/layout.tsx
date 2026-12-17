import Link from "next/link";
import { exigirUsuario } from "@/lib/auth";
import { Marca } from "@/components/marca";
import { MenuInferior, MenuLateral } from "@/components/navegacao";
import { BotaoSair } from "@/components/botao-sair";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  const admin = usuario.papel === "admin";

  return (
    <div className="min-h-screen lg:flex">
      <aside className="nao-imprimir sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between bg-marinho p-4 lg:flex">
        <div>
          <Link href="/" className="mb-8 block px-2 pt-2">
            <Marca claro />
          </Link>
          <MenuLateral admin={admin} />
        </div>
        <div className="rounded-xl bg-white/8 p-3 text-white">
          <p className="truncate text-sm font-semibold">{usuario.nome}</p>
          <p className="truncate text-xs text-white/60">
            {admin ? "Administrador" : "Vendedor"} · {usuario.email}
          </p>
          <div className="mt-3">
            <BotaoSair variante="claro" rotulo="Sair da conta" />
          </div>
        </div>
      </aside>

      <header className="nao-imprimir sticky top-0 z-30 flex items-center justify-between border-b border-linha bg-white px-4 py-3 lg:hidden">
        <Link href="/">
          <Marca />
        </Link>
        <BotaoSair variante="texto" />
      </header>

      <main className="min-w-0 flex-1 pb-24 lg:pb-0">{children}</main>
      <MenuInferior admin={admin} />
    </div>
  );
}
