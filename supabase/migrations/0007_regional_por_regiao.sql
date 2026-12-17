-- Cada regional pertence a uma região geográfica (IBGE) e só pode ter estados dessa região.
-- Ex.: SP só pode estar numa regional do Sudeste. Uma região pode ser dividida em mais de uma
-- regional (ex.: "Nordeste 1" e "Nordeste 2"), mas nunca misturar estados de regiões diferentes.

create or replace function public.ufs_da_regiao(p_regiao text)
returns text[]
language sql immutable
as $$
  select case p_regiao
    when 'norte'        then array['AC','AM','AP','PA','RO','RR','TO']
    when 'nordeste'     then array['AL','BA','CE','MA','PB','PE','PI','RN','SE']
    when 'centro_oeste' then array['DF','GO','MS','MT']
    when 'sudeste'      then array['ES','MG','RJ','SP']
    when 'sul'          then array['PR','RS','SC']
  end;
$$;

alter table public.regionais add column if not exists regiao text;

-- as 5 regionais do dados.json têm o id igual ao da região
update public.regionais set regiao = id
 where regiao is null and id in ('norte', 'nordeste', 'centro_oeste', 'sudeste', 'sul');

alter table public.regionais
  alter column regiao set not null,
  add constraint regionais_regiao_valida
    check (regiao in ('norte', 'nordeste', 'centro_oeste', 'sudeste', 'sul')),
  add constraint regionais_ufs_da_regiao
    check (ufs <@ public.ufs_da_regiao(regiao));

-- função sem dependência de schema: search_path fixo (linter de segurança)
alter function public.ufs_da_regiao(text) set search_path = '';
