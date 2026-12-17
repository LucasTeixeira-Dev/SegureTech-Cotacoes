import { NextResponse, type NextRequest } from "next/server";
import { criarSupabase } from "@/lib/supabase/server";

// Encerra a sessão e volta ao login.
// Além do signOut, apaga na própria resposta todo cookie de sessão do Supabase (sb-*),
// para o navegador não continuar logado mesmo se a chamada ao Supabase falhar.
async function sair(request: NextRequest) {
  try {
    const sb = await criarSupabase();
    await sb.auth.signOut();
  } catch {
    // segue: os cookies são apagados abaixo de qualquer jeito
  }

  const url = new URL("/login", request.url);
  const motivo = request.nextUrl.searchParams.get("motivo");
  if (motivo) url.searchParams.set("motivo", motivo);

  // 303: depois de um POST, o navegador abre /login com GET
  const resposta = NextResponse.redirect(url, { status: 303 });
  for (const c of request.cookies.getAll()) {
    if (c.name.startsWith("sb-")) resposta.cookies.delete({ name: c.name, path: "/" });
  }
  resposta.headers.set("Cache-Control", "no-store");
  return resposta;
}

export const GET = sair;
export const POST = sair;
