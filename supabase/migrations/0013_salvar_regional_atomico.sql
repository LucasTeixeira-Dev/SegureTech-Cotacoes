-- Salvar regional numa transação só. Antes, o app tirava o estado da regional antiga e depois gravava
-- esta, em chamadas separadas: se a última falhasse, o estado ficava sem regional (e parava de cotar).
-- Agora valida, move os estados (R1: um estado, uma regional) e grava tudo de uma vez.
-- Devolve o que mudou de lugar, ex.: 'SC saiu de Sul' (ou null).

create or replace function public.admin_salvar_regional(
  p_id text,
  p_nome text,
  p_ufs text[]
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ufs text[] := coalesce((select array_agg(distinct upper(u) order by upper(u)) from unnest(p_ufs) u), '{}');
  v_regiao text;
  v_fora text;
  v_movidos text;
begin
  if not public.is_admin() then
    raise exception 'Só o administrador edita regionais.' using errcode = '42501';
  end if;
  if coalesce(trim(p_nome), '') = '' then
    raise exception 'Informe o nome da regional.' using errcode = '22023';
  end if;

  select regiao into v_regiao from public.regionais where id = p_id for update;
  if not found then
    raise exception 'Regional não encontrada.' using errcode = 'P0002';
  end if;

  select string_agg(u, ', ' order by u) into v_fora
    from unnest(v_ufs) u
   where not (u = any (public.ufs_da_regiao(v_regiao)));
  if v_fora is not null then
    raise exception '% não é(são) da região desta regional.', v_fora using errcode = '22023';
  end if;

  -- o que vai mudar de lugar (para a mensagem), antes de mover
  select string_agg(x.movidos || ' saiu de ' || x.nome, '; ' order by x.nome) into v_movidos
    from (
      select r.nome, string_agg(u, ', ' order by u) as movidos
        from public.regionais r, unnest(r.ufs) u
       where r.id <> p_id and u = any (v_ufs)
       group by r.id, r.nome
    ) x;

  -- R1: estado marcado que estava em outra regional sai de lá
  update public.regionais r
     set ufs = coalesce((select array_agg(u order by u) from unnest(r.ufs) u where not (u = any (v_ufs))), '{}')
   where r.id <> p_id and r.ufs && v_ufs;

  update public.regionais set nome = trim(p_nome), ufs = v_ufs where id = p_id;

  return v_movidos;
end;
$$;

revoke all on function public.admin_salvar_regional(text, text, text[]) from public, anon;
grant execute on function public.admin_salvar_regional(text, text, text[]) to authenticated;
