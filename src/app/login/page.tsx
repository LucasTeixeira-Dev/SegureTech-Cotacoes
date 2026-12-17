import type { Metadata } from "next";
import { Marca } from "@/components/marca";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Aviso } from "@/components/ui";
import { entrar } from "./actions";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ volta?: string; motivo?: string }>;
}) {
  const { volta = "/", motivo } = await searchParams;

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Amanhecer na estrada: o universo visual da marca, desenhado em SVG */}
      <section className="relative hidden overflow-hidden bg-marinho lg:block">
        <svg viewBox="0 0 800 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0f2742" />
              <stop offset=".45" stopColor="#2b7bbf" />
              <stop offset=".62" stopColor="#f3c77a" />
              <stop offset=".7" stopColor="#e8a83a" />
            </linearGradient>
            <radialGradient id="sol" cx=".5" cy=".5" r=".5">
              <stop offset="0" stopColor="#fff4d6" />
              <stop offset=".5" stopColor="#f6cf7d" />
              <stop offset="1" stopColor="#e8a83a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="800" height="900" fill="url(#ceu)" />
          <circle cx="400" cy="600" r="190" fill="url(#sol)" />
          <path d="M0 600c120-40 220-30 330-10s250 30 470-25V900H0z" fill="#1d4a78" />
          <path d="M0 660c160-30 300-10 420 0s250 0 380-30V900H0z" fill="#17375e" />
          <path d="M385 612h30l190 288H195z" fill="#0f2742" />
          <path d="M398 640h4l4 40h-12zM396 710h8l6 70h-20zM392 820h16l8 80h-32z" fill="#f5f7fa" opacity=".9" />
        </svg>
        <div className="absolute inset-x-0 bottom-0 h-[36%] bg-gradient-to-t from-marinho-escuro via-marinho-escuro/85 to-transparent" />
        <div className="relative z-10 flex h-full flex-col justify-between p-12 text-white">
          <Marca claro />
          <div className="max-w-md">
            <h2 className="text-4xl font-extrabold leading-tight">
              Proteção clara, do primeiro contato à proposta.
            </h2>
            <p className="mt-4 text-white/80">
              Cote com as tabelas oficiais, ajuste com o cliente e envie uma proposta pronta pelo WhatsApp em minutos.
            </p>
          </div>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Marca />
          </div>
          <h1 className="text-2xl font-bold text-marinho">Entrar</h1>
          <p className="mt-1 text-sm text-cinza">Acesse com o seu usuário de vendas ou de administração.</p>

          {motivo === "sem-perfil" && (
            <div className="mt-4">
              <Aviso tipo="alerta">Seu usuário não tem um perfil ativo. Fale com o administrador.</Aviso>
            </div>
          )}

          <FormAcao action={entrar} className="mt-6 space-y-4">
            <input type="hidden" name="volta" value={volta} />
            <div>
              <label className="rotulo" htmlFor="email">E-mail</label>
              <input id="email" name="email" type="email" autoComplete="username" required className="campo" />
            </div>
            <div>
              <label className="rotulo" htmlFor="senha">Senha</label>
              <input id="senha" name="senha" type="password" autoComplete="current-password" required className="campo" />
            </div>
            <BotaoEnviar className="botao-primario w-full py-2.5" pendente="Entrando…">
              Entrar
            </BotaoEnviar>
          </FormAcao>
        </div>
      </section>
    </main>
  );
}
