-- Gestão de usuários pela tela de Configuração, sem expor a service role ao app.
-- As funções rodam como definer, mas só executam se quem chama for admin.

create or replace function public.admin_listar_usuarios()
returns table (id uuid, email text, nome text, papel text, base_id text, whatsapp text, ativo boolean, ultimo_acesso timestamptz)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas administrador.' using errcode = '42501';
  end if;
  return query
    select p.id, u.email::text, p.nome, p.papel, p.base_id, p.whatsapp, p.ativo, u.last_sign_in_at
    from public.perfis p join auth.users u on u.id = p.id
    order by p.papel, p.nome;
end;
$$;

create or replace function public.admin_criar_usuario(
  p_email text, p_senha text, p_nome text, p_papel text, p_base text, p_whatsapp text default null
)
returns uuid
language plpgsql volatile security definer set search_path = public, auth, extensions
as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(trim(p_email));
begin
  if not public.is_admin() then
    raise exception 'Apenas administrador.' using errcode = '42501';
  end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'E-mail inválido.'; end if;
  if length(coalesce(p_senha, '')) < 8 then raise exception 'A senha precisa ter ao menos 8 caracteres.'; end if;
  if p_papel not in ('admin', 'vendedor') then raise exception 'Perfil inválido.'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'Já existe um usuário com esse e-mail.';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_senha, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
    'email', null, now(), now()
  );

  insert into public.perfis (id, nome, papel, base_id, whatsapp)
  values (v_id, trim(p_nome), p_papel, nullif(p_base, ''), nullif(trim(coalesce(p_whatsapp, '')), ''));

  return v_id;
end;
$$;

create or replace function public.admin_definir_senha(p_usuario uuid, p_senha text)
returns void
language plpgsql volatile security definer set search_path = public, auth, extensions
as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas administrador.' using errcode = '42501';
  end if;
  if length(coalesce(p_senha, '')) < 8 then raise exception 'A senha precisa ter ao menos 8 caracteres.'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_senha, extensions.gen_salt('bf')), updated_at = now()
   where id = p_usuario;
end;
$$;

revoke all on function public.admin_listar_usuarios() from public, anon;
revoke all on function public.admin_criar_usuario(text, text, text, text, text, text) from public, anon;
revoke all on function public.admin_definir_senha(uuid, text) from public, anon;
grant execute on function public.admin_listar_usuarios() to authenticated;
grant execute on function public.admin_criar_usuario(text, text, text, text, text, text) to authenticated;
grant execute on function public.admin_definir_senha(uuid, text) to authenticated;
