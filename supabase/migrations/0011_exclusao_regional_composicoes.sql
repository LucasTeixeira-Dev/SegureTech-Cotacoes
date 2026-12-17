-- A trava de exclusão de regional (0010) passa a olhar só o que dá pra desfazer pela tela:
-- tabelas de preço (Config → Tabelas → excluir) e bases (Config → Bases → desmarcar a regional).
-- O que cada plano inclui naquela regional não tem uso sem ela: sai junto (FK em cascata),
-- e a regional é tirada da lista "vende em" dos planos.

create or replace function public.impedir_exclusao_regional_em_uso()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_motivos text[] := '{}';
  n int;
begin
  select count(*) into n from public.tabelas where regional_id = old.id;
  if n > 0 then v_motivos := v_motivos || ('tem ' || n || ' tabela(s) de preço'); end if;
  select count(*) into n from public.bases where old.id = any (regionais);
  if n > 0 then v_motivos := v_motivos || ('é atendida por ' || n || ' base(s)'); end if;
  if array_length(v_motivos, 1) > 0 then
    raise exception 'Não dá pra excluir: a regional "%" %. Exclua as tabelas dela e desmarque-a nas bases antes.',
      old.nome, array_to_string(v_motivos, ' e ') using errcode = '23503';
  end if;
  update public.planos set regionais = array_remove(regionais, old.id) where old.id = any (regionais);
  return old;
end;
$$;
