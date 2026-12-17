-- Criar regional (dentro de UMA região do IBGE) copiando preços e planos de outra regional,
-- e travar a exclusão de regional em uso. Uso típico: dividir o Sul em "Sul — SC" e
-- "Sul — PR e RS" para bases que atendem só parte da região.

create or replace function public.admin_criar_regional(
  p_id text,
  p_nome text,
  p_regiao text,
  p_ufs text[],
  p_copiar_de text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_tab public.tabelas%rowtype;
  v_tab_id text;
  v_ocupadas text;
begin
  if not public.is_admin() then
    raise exception 'Só o administrador cria regionais.' using errcode = '42501';
  end if;
  if coalesce(trim(p_nome), '') = '' then
    raise exception 'Informe o nome da regional.' using errcode = '22023';
  end if;
  if public.ufs_da_regiao(p_regiao) is null then
    raise exception 'Escolha a região da regional.' using errcode = '22023';
  end if;
  if coalesce(array_length(p_ufs, 1), 0) = 0 then
    raise exception 'Marque pelo menos um estado.' using errcode = '22023';
  end if;
  if not (p_ufs <@ public.ufs_da_regiao(p_regiao)) then
    raise exception 'Só estados da região escolhida.' using errcode = '22023';
  end if;

  -- R1: cada estado pertence a uma regional só
  select string_agg(distinct u || ' (' || r.nome || ')', ', ')
    into v_ocupadas
    from public.regionais r, unnest(r.ufs) u
   where u = any (p_ufs);
  if v_ocupadas is not null then
    raise exception 'Estado já está em outra regional: %. Tire de lá antes.', v_ocupadas using errcode = '23505';
  end if;

  if p_copiar_de is not null and not exists (
    select 1 from public.regionais where id = p_copiar_de and regiao = p_regiao
  ) then
    raise exception 'Copie de uma regional da mesma região.' using errcode = '22023';
  end if;

  insert into public.regionais (id, nome, regiao, ufs)
  values (p_id, trim(p_nome), p_regiao, (select array_agg(distinct u order by u) from unnest(p_ufs) u));

  if p_copiar_de is null then
    return p_id;
  end if;

  -- tabela vigente hoje (se duas servirem, a de início mais recente — R4) e as faixas dela
  select * into v_tab
    from public.tabelas
   where regional_id = p_copiar_de
     and vigente_de <= v_hoje
     and (vigente_ate is null or vigente_ate >= v_hoje)
   order by vigente_de desc
   limit 1;

  if found then
    v_tab_id := p_id || '-' || to_char(v_tab.vigente_de, 'YYYY-MM-DD');
    insert into public.tabelas (id, regional_id, nome, vigente_de, vigente_ate, adesao_padrao_centavos, lista_de_veiculos)
    values (
      v_tab_id, p_id,
      'Tabela ' || to_char(v_tab.vigente_de, 'YYYY') || ' — ' || trim(p_nome) || ' (' || to_char(v_tab.vigente_de, 'DD/MM') || ')',
      v_tab.vigente_de, v_tab.vigente_ate, v_tab.adesao_padrao_centavos, v_tab.lista_de_veiculos
    );
    insert into public.faixas (tabela_id, categoria_id, fipe_de_centavos, fipe_ate_centavos, adesao_centavos,
                               participacao_tipo, participacao_valor, cobra_rastreador, mensalidades)
    select v_tab_id, categoria_id, fipe_de_centavos, fipe_ate_centavos, adesao_centavos,
           participacao_tipo, participacao_valor, cobra_rastreador, mensalidades
      from public.faixas
     where tabela_id = v_tab.id;
  end if;

  -- planos: o que cada um inclui e os adicionais oferecidos (R18/R19) e em quais regionais vende (R12)
  insert into public.plano_composicao (plano_id, regional_id, servicos, adicionais)
  select plano_id, p_id, servicos, adicionais
    from public.plano_composicao
   where regional_id = p_copiar_de;

  update public.planos
     set regionais = array_append(regionais, p_id)
   where p_copiar_de = any (regionais) and not (p_id = any (regionais));

  -- bases que atendiam a regional de origem passam a atender a nova (R3)
  update public.bases
     set regionais = array_append(regionais, p_id)
   where p_copiar_de = any (regionais) and not (p_id = any (regionais));

  return p_id;
end;
$$;

revoke all on function public.admin_criar_regional(text, text, text, text[], text) from public, anon;
grant execute on function public.admin_criar_regional(text, text, text, text[], text) to authenticated;

-- Regional em uso não sai: nem pela tela, nem pela API.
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
  if n > 0 then v_motivos := v_motivos || (n || ' tabela(s) de preço'); end if;
  select count(*) into n from public.plano_composicao where regional_id = old.id;
  if n > 0 then v_motivos := v_motivos || (n || ' composição(ões) de plano'); end if;
  select count(*) into n from public.bases where old.id = any (regionais);
  if n > 0 then v_motivos := v_motivos || (n || ' base(s)'); end if;
  if array_length(v_motivos, 1) > 0 then
    raise exception 'Não dá pra excluir: a regional "%" tem %. Tire esses vínculos antes.',
      old.nome, array_to_string(v_motivos, ', ') using errcode = '23503';
  end if;
  return old;
end;
$$;

drop trigger if exists regionais_impedir_exclusao on public.regionais;
create trigger regionais_impedir_exclusao
  before delete on public.regionais
  for each row execute function public.impedir_exclusao_regional_em_uso();
