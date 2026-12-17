-- Ajustes apontados pelo linter de segurança do Supabase.
-- proposta_publica continua liberada para anon de propósito: é o link público da proposta.
alter function public.bloquear_alteracao_cotacao() set search_path = public;
alter function public.tocar_atualizado_em() set search_path = public;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
