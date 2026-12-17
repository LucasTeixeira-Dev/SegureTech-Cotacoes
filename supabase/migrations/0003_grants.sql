-- Projetos novos do Supabase não concedem DML automaticamente nas tabelas criadas.
-- Logados (authenticated) e o seed (service_role) recebem acesso; quem decide o que cada um
-- vê ou altera é o RLS. O anon não lê tabela nenhuma: só a RPC proposta_publica(token).
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
revoke all on all tables in schema public from anon;
