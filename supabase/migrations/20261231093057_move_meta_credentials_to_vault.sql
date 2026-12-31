-- Migra valores legados para Vault antes de remover colunas em texto simples.
begin;
do $$
declare r record;
begin
  for r in
    select code, meta_access_token, meta_app_secret, meta_verify_token, meta_phone_number_id
    from public.ara_businesses
    where coalesce(meta_access_token,'') <> '' or coalesce(meta_app_secret,'') <> ''
       or coalesce(meta_verify_token,'') <> '' or coalesce(meta_phone_number_id,'') <> ''
  loop
    perform public.ara_set_meta_config(r.code, nullif(r.meta_access_token,''), nullif(r.meta_app_secret,''),
      nullif(r.meta_verify_token,''), nullif(r.meta_phone_number_id,''));
  end loop;
  for r in
    select meta_access_token, meta_app_secret, meta_verify_token, meta_phone_number_id
    from public.ara_settings where id=1
  loop
    if coalesce(r.meta_access_token,'') <> '' or coalesce(r.meta_app_secret,'') <> ''
       or coalesce(r.meta_verify_token,'') <> '' or coalesce(r.meta_phone_number_id,'') <> '' then
      perform public.ara_set_meta_config(null, nullif(r.meta_access_token,''), nullif(r.meta_app_secret,''),
        nullif(r.meta_verify_token,''), nullif(r.meta_phone_number_id,''));
    end if;
  end loop;
end $$;
alter table public.ara_businesses drop column meta_access_token, drop column meta_app_secret,
  drop column meta_verify_token, drop column meta_phone_number_id;
alter table public.ara_settings drop column meta_access_token, drop column meta_app_secret,
  drop column meta_verify_token, drop column meta_phone_number_id;
commit;
