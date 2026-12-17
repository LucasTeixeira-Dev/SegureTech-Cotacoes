-- Placa única: uma placa identifica um veículo, então só pode estar em uma negociação
-- (em qualquer etapa). Cliente que volta depois de uma perda reabre a negociação existente.
-- A placa já chega normalizada pelo app (maiúsculas, só letras e números); o índice usa upper()
-- para garantir mesmo se alguém gravar direto pela API.
create unique index if not exists negociacoes_placa_unica
  on public.negociacoes (upper(placa))
  where placa is not null;

-- O vendedor não enxerga negociações de outros (RLS), então a checagem com mensagem
-- clara passa por esta função: diz se a placa está em uso e onde, sem expor dados do cliente.
create or replace function public.placa_em_uso(p_placa text, p_ignorar uuid default null)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'numero', n.numero,
    'etapa', n.etapa,
    'vendedor', p.nome,
    'minha', (n.vendedor_id = auth.uid() or public.is_admin()),
    'id', case when n.vendedor_id = auth.uid() or public.is_admin() then n.id end
  )
  from public.negociacoes n
  left join public.perfis p on p.id = n.vendedor_id
  where auth.uid() is not null
    and p_placa is not null
    and upper(n.placa) = upper(p_placa)
    and (p_ignorar is null or n.id <> p_ignorar)
  limit 1;
$$;

revoke all on function public.placa_em_uso(text, uuid) from public, anon;
grant execute on function public.placa_em_uso(text, uuid) to authenticated;
