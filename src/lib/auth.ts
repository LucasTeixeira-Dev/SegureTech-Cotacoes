import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { criarSupabase } from "@/lib/supabase/server";

export type Papel = "admin" | "vendedor";

export interface Usuario {
  id: string;
  email: string;
  nome: string;
  papel: Papel;
  base_id: string | null;
  whatsapp: string | null;
}

/** Usuário logado com perfil ativo, ou null. Memoizado por requisição. */
export const obterUsuario = cache(async (): Promise<Usuario | null> => {
  const sb = await criarSupabase();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return null;
  const { data: perfil } = await sb
    .from("perfis")
    .select("id, nome, papel, base_id, whatsapp, ativo")
    .eq("id", user.id)
    .maybeSingle();
  if (!perfil || !perfil.ativo) return null;
  return {
    id: perfil.id,
    email: user.email ?? "",
    nome: perfil.nome,
    papel: perfil.papel as Papel,
    base_id: perfil.base_id,
    whatsapp: perfil.whatsapp,
  };
});

export async function exigirUsuario(): Promise<Usuario> {
  const u = await obterUsuario();
  if (!u) redirect("/sair?motivo=sem-perfil");
  return u;
}

export async function exigirAdmin(): Promise<Usuario> {
  const u = await exigirUsuario();
  if (u.papel !== "admin") redirect("/?aviso=somente-admin");
  return u;
}
