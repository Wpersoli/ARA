create or replace function private.ara_trigger_webhook_worker()
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, private, vault, net, pg_temp
as $$
declare v_token text; v_request_id bigint;
begin
  select decrypted_secret into v_token
  from vault.decrypted_secrets
  where name='ara_webhook_worker_token'
  limit 1;
  if v_token is null then raise exception 'worker token missing'; end if;
  select net.http_post(
    url := 'https://cdmkzqvryqjqgwjcdnht.supabase.co/functions/v1/ara-api/internal/worker',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_token),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  ) into v_request_id;
  return v_request_id;
end $$;
