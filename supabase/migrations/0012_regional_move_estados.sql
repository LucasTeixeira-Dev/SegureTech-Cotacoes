-- Nova regional pode receber estados que estão em outra regional: eles saem de lá e vão para a nova,
-- na mesma transação (antes a criação recusava estado ocupado).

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

  if p_copiar_de is not null and not exists (
    select 1 from public.regionais where id = p_copiar_de and regiao = p_regiao
  ) then
    raise exception 'Copie de uma regional da mesma região.' using errcode = '22023';
  end if;

  -- R1: cada estado pertence a uma regional só. Estado marcado que estava em outra regional
  -- sai de lá e vem para a nova (ex.: SC sai do Sul e vai para "Sul — Santa Catarina").
  update public.regionais r
     set ufs = coalesce((select array_agg(u order by u) from unnest(r.ufs) u where not (u = any (p_ufs))), '{}')
   where r.ufs && p_ufs;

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

