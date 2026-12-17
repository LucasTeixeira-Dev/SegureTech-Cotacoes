-- Serviço ou adicional usado na composição de algum plano não pode ser excluído:
-- a composição ficaria apontando para um item que não existe (o cotador mostraria o id cru).
-- A tela já confere antes; esta trava garante o mesmo para qualquer chamada à API.

create or replace function public.impedir_exclusao_em_uso()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_chave text := case tg_table_name when 'servicos' then 'servico' else 'adicional' end;
  v_campo text := case tg_table_name when 'servicos' then 'servicos' else 'adicionais' end;
  v_usos int;
begin
  execute format(
    'select count(*) from public.plano_composicao where %I @> jsonb_build_array(jsonb_build_object(%L, $1))',
    v_campo, v_chave
  ) into v_usos using old.id;

  if v_usos > 0 then
    raise exception 'Não dá pra excluir: "%" está em % composição(ões) de plano. Tire dos planos antes.', old.nome, v_usos
      using errcode = '23503';
  end if;
  return old;
end;
$$;

drop trigger if exists servicos_em_uso on public.servicos;
create trigger servicos_em_uso
  before delete on public.servicos
  for each row execute function public.impedir_exclusao_em_uso();

drop trigger if exists adicionais_em_uso on public.adicionais;
create trigger adicionais_em_uso
  before delete on public.adicionais
  for each row execute function public.impedir_exclusao_em_uso();
