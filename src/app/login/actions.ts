"use server";

import { redirect } from "next/navigation";
import { criarSupabase } from "@/lib/supabase/server";
import type { EstadoAcao } from "@/components/form-acao";

export async function entrar(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const email = String(dados.get("email") ?? "").trim();
  const senha = String(dados.get("senha") ?? "");
  const volta = String(dados.get("volta") ?? "/");
  if (!email || !senha) return { erro: "Informe e-mail e senha." };

  const sb = await criarSupabase();
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) return { erro: "E-mail ou senha incorretos." };

  // só aceita caminho interno, para não virar redirecionamento aberto
  redirect(volta.startsWith("/") && !volta.startsWith("//") ? volta : "/");
}
