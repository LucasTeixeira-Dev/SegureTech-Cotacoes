-- SegureTech Cotações — schema inicial
-- Dinheiro sempre inteiro em centavos. Configuração editável só por admin.

-- ============================================================ perfis
create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  papel text not null default 'vendedor' check (papel in ('admin', 'vendedor')),
  base_id text,
  whatsapp text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.perfis where id = auth.uid() and papel = 'admin' and ativo);
$$;

-- ============================================================ configuração
create table public.regionais (
  id text primary key,
  nome text not null,
  ufs text[] not null default '{}'
);

create table public.bases (
  id text primary key,
  nome text not null,
  publico text,
  regionais text[] not null default '{}'
);

alter table public.perfis
  add constraint perfis_base_fk foreign key (base_id) references public.bases(id) on update cascade;

create table public.categorias (
  id text primary key,
  nome text not null,
  tipo_veiculo text not null check (tipo_veiculo in ('carro', 'moto', 'caminhao')),
  desempate int not null default 1
);

create table public.servicos (
  id text primary key,
  nome text not null,
  tipo text
);

create table public.adicionais (
  id text primary key,
  nome text not null,
  preco_centavos int not null default 0 check (preco_centavos >= 0),
  conflita_com text[] not null default '{}'
);

create table public.planos (
  id text primary key,
  nome text not null,
  descricao text,
  tipo_veiculo text not null check (tipo_veiculo in ('carro', 'moto', 'caminhao')),
  ordem int not null default 0,
  regionais text[] not null default '{}'
);

-- o que cada plano inclui em cada regional
-- servicos:   [{ "servico": "<id>", "detalhe": "..." }]
-- adicionais: [{ "adicional": "<id>", "preco_centavos": 5000 }]
create table public.plano_composicao (
  plano_id text not null references public.planos(id) on delete cascade on update cascade,
  regional_id text not null references public.regionais(id) on delete cascade on update cascade,
  servicos jsonb not null default '[]',
  adicionais jsonb not null default '[]',
  primary key (plano_id, regional_id)
);

create table public.tabelas (
  id text primary key,
  regional_id text not null references public.regionais(id) on update cascade,
  nome text not null,
  vigente_de date not null,
  vigente_ate date,
  adesao_padrao_centavos int not null check (adesao_padrao_centavos >= 0),
  lista_de_veiculos text not null,
  check (vigente_ate is null or vigente_ate >= vigente_de)
);

create table public.faixas (
  id bigint generated always as identity primary key,
  tabela_id text not null references public.tabelas(id) on delete cascade on update cascade,
  categoria_id text not null references public.categorias(id) on update cascade,
  fipe_de_centavos bigint not null check (fipe_de_centavos >= 0),
  fipe_ate_centavos bigint not null,
  adesao_centavos int check (adesao_centavos >= 0),
  participacao_tipo text not null check (participacao_tipo in ('fixa', 'percentual')),
  participacao_valor int not null check (participacao_valor >= 0), -- centavos (fixa) ou bps (percentual)
  cobra_rastreador boolean not null default false,
  mensalidades jsonb not null default '{}', -- { "<plano_id>": centavos }
  check (fipe_ate_centavos >= fipe_de_centavos)
);
create index faixas_tabela_idx on public.faixas (tabela_id, categoria_id);

-- lista de veículos (só importada, sem tela de edição)
create table public.listas_veiculos (
  lista_id text not null,
  categoria_id text not null references public.categorias(id) on update cascade,
  marca text not null,
  ano_minimo int,
  familias text[] not null default '{}',
  versoes text[] not null default '{}',
  primary key (lista_id, categoria_id, marca)
);

-- ============================================================ comercial
create table public.negociacoes (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  vendedor_id uuid not null default auth.uid() references public.perfis(id),
  base_id text not null references public.bases(id) on update cascade,
  etapa text not null default 'novo_lead'
    check (etapa in ('novo_lead', 'cotacao', 'em_negociacao', 'venda', 'perdida')),
  motivo_perda text,
  -- cliente
  cliente_nome text not null,
  cliente_celular text not null,
  cliente_email text,
  -- veículo
  placa text,
  tipo_veiculo text not null check (tipo_veiculo in ('carro', 'moto', 'caminhao')),
  marca text not null,
  modelo text not null,
  ano_modelo int,
  valor_fipe_centavos bigint not null check (valor_fipe_centavos >= 0),
  uf text,
  codigo_fipe text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index negociacoes_vendedor_idx on public.negociacoes (vendedor_id, etapa);

create table public.negociacao_eventos (
  id bigint generated always as identity primary key,
  negociacao_id uuid not null references public.negociacoes(id) on delete cascade,
  autor_id uuid default auth.uid() references public.perfis(id),
  tipo text not null, -- 'criada' | 'etapa' | 'cotacao' | 'nota'
  de_etapa text,
  para_etapa text,
  texto text,
  criado_em timestamptz not null default now()
);
create index negociacao_eventos_idx on public.negociacao_eventos (negociacao_id, criado_em);

-- cotação = retrato imutável (R26)
create table public.cotacoes (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  negociacao_id uuid not null references public.negociacoes(id) on delete restrict,
  criado_por uuid not null default auth.uid() references public.perfis(id),
  criado_em timestamptz not null default now(),
  status text not null check (status in ('ok', 'fora_da_tabela')),
  plano_escolhido text,
  valida_ate date,
  token_publico text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  entrada jsonb not null,
  resultado jsonb not null,  -- saída completa do motor
  retrato jsonb not null     -- cliente, veículo, vendedor e nomes no momento da cotação
);
create index cotacoes_negociacao_idx on public.cotacoes (negociacao_id, criado_em desc);

create or replace function public.bloquear_alteracao_cotacao()
returns trigger language plpgsql as $$
begin
  raise exception 'Cotação gerada não pode ser alterada. Gere uma nova cotação.';
end;
$$;
create trigger cotacoes_imutaveis
  before update or delete on public.cotacoes
  for each row execute function public.bloquear_alteracao_cotacao();

create or replace function public.tocar_atualizado_em()
returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;
create trigger negociacoes_atualizado_em
  before update on public.negociacoes
  for each row execute function public.tocar_atualizado_em();

-- proposta pública: só pelo token, sem login, sem expor a tabela
create or replace function public.proposta_publica(p_token text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'numero', c.numero,
    'criado_em', c.criado_em,
    'valida_ate', c.valida_ate,
    'status', c.status,
    'plano_escolhido', c.plano_escolhido,
    'resultado', c.resultado,
    'retrato', c.retrato
  )
  from public.cotacoes c
  where c.token_publico = p_token
  limit 1;
$$;
revoke all on function public.proposta_publica(text) from public;
grant execute on function public.proposta_publica(text) to anon, authenticated;

-- ============================================================ RLS
alter table public.perfis enable row level security;
alter table public.regionais enable row level security;
alter table public.bases enable row level security;
alter table public.categorias enable row level security;
alter table public.servicos enable row level security;
alter table public.adicionais enable row level security;
alter table public.planos enable row level security;
alter table public.plano_composicao enable row level security;
alter table public.tabelas enable row level security;
alter table public.faixas enable row level security;
alter table public.listas_veiculos enable row level security;
alter table public.negociacoes enable row level security;
alter table public.negociacao_eventos enable row level security;
alter table public.cotacoes enable row level security;

-- perfis
create policy perfis_select on public.perfis for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy perfis_admin_all on public.perfis for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- configuração: qualquer usuário logado lê; só admin escreve
do $$
declare t text;
begin
  foreach t in array array['regionais','bases','categorias','servicos','adicionais','planos',
                           'plano_composicao','tabelas','faixas','listas_veiculos']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())', t || '_delete', t);
  end loop;
end $$;

-- negociações: vendedor vê e mexe nas suas; admin vê tudo
create policy negociacoes_select on public.negociacoes for select to authenticated
  using (vendedor_id = auth.uid() or public.is_admin());
create policy negociacoes_insert on public.negociacoes for insert to authenticated
  with check (vendedor_id = auth.uid());
create policy negociacoes_update on public.negociacoes for update to authenticated
  using (vendedor_id = auth.uid() or public.is_admin())
  with check (vendedor_id = auth.uid() or public.is_admin());

create policy eventos_select on public.negociacao_eventos for select to authenticated
  using (exists (select 1 from public.negociacoes n where n.id = negociacao_id
                 and (n.vendedor_id = auth.uid() or public.is_admin())));
create policy eventos_insert on public.negociacao_eventos for insert to authenticated
  with check (autor_id = auth.uid() and exists (
    select 1 from public.negociacoes n where n.id = negociacao_id
      and (n.vendedor_id = auth.uid() or public.is_admin())));

-- cotações: leitura das próprias; inserção só nas próprias negociações; sem update/delete
create policy cotacoes_select on public.cotacoes for select to authenticated
  using (criado_por = auth.uid() or public.is_admin());
create policy cotacoes_insert on public.cotacoes for insert to authenticated
  with check (criado_por = auth.uid() and exists (
    select 1 from public.negociacoes n where n.id = negociacao_id
      and (n.vendedor_id = auth.uid() or public.is_admin())));
