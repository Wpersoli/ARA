-- Guarda segredos Meta no Supabase Vault e expõe somente RPCs restritas ao backend.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;
create table if not exists private.ara_meta_credentials (
  business_code text primary key,
  meta_access_token_id uuid,
  meta_app_secret_id uuid,
  meta_verify_token_id uuid,
  meta_phone_number_id text,
  updated_at timestamptz not null default now()
);
revoke all on table private.ara_meta_credentials from public, anon, authenticated, service_role;

create or replace function public.ara_get_meta_config(p_code text)
returns jsonb language sql security definer
set search_path = pg_catalog, public, private, vault, pg_temp
as $$
  select coalesce((
    select jsonb_build_object(
      'meta_access_token', (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.meta_access_token_id),
      'meta_app_secret', (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.meta_app_secret_id),
      'meta_verify_token', (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.meta_verify_token_id),
      'meta_phone_number_id', c.meta_phone_number_id
    )
    from private.ara_meta_credentials c
    where c.business_code = coalesce(p_code, '__platform__')
  ), '{}'::jsonb);
$$;

create or replace function public.ara_set_meta_config(
  p_code text, p_access_token text, p_app_secret text, p_verify_token text, p_phone_number_id text
)
returns void language plpgsql security definer
set search_path = pg_catalog, public, private, vault, pg_temp
as $$
declare v_key text := coalesce(p_code, '__platform__'); v_row private.ara_meta_credentials%rowtype;
begin
  if p_code is not null and not exists (select 1 from public.ara_businesses b where b.code = p_code) then
    raise exception 'business not found';
  end if;
  insert into private.ara_meta_credentials(business_code) values (v_key) on conflict (business_code) do nothing;
  select * into v_row from private.ara_meta_credentials where business_code = v_key for update;
  if nullif(btrim(p_access_token), '') is not null then
    if v_row.meta_access_token_id is null then
      v_row.meta_access_token_id := vault.create_secret(p_access_token, v_key || '_meta_access_token', 'ARA Meta access token', null);
    else
      perform vault.update_secret(v_row.meta_access_token_id, p_access_token, null, null, null);
    end if;
  end if;
  if nullif(btrim(p_app_secret), '') is not null then
    if v_row.meta_app_secret_id is null then
      v_row.meta_app_secret_id := vault.create_secret(p_app_secret, v_key || '_meta_app_secret', 'ARA Meta app secret', null);
    else
      perform vault.update_secret(v_row.meta_app_secret_id, p_app_secret, null, null, null);
    end if;
  end if;
  if nullif(btrim(p_verify_token), '') is not null then
    if v_row.meta_verify_token_id is null then
      v_row.meta_verify_token_id := vault.create_secret(p_verify_token, v_key || '_meta_verify_token', 'ARA Meta verify token', null);
    else
      perform vault.update_secret(v_row.meta_verify_token_id, p_verify_token, null, null, null);
    end if;
  end if;
  update private.ara_meta_credentials
    set meta_access_token_id = v_row.meta_access_token_id,
        meta_app_secret_id = v_row.meta_app_secret_id,
        meta_verify_token_id = v_row.meta_verify_token_id,
        meta_phone_number_id = coalesce(nullif(btrim(p_phone_number_id), ''), meta_phone_number_id),
        updated_at = now()
    where business_code = v_key;
end;
$$;
revoke all on function public.ara_get_meta_config(text) from public, anon, authenticated;
revoke all on function public.ara_set_meta_config(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.ara_get_meta_config(text) to service_role;
grant execute on function public.ara_set_meta_config(text,text,text,text,text) to service_role;
revoke all on vault.decrypted_secrets from service_role, anon, authenticated;
commit;
