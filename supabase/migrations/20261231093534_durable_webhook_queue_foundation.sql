create extension if not exists pgmq;
create extension if not exists pg_net with schema extensions;
select pgmq.create('ara_webhooks');
select pgmq.create('ara_webhooks_dlq');

create table if not exists private.ara_worker_auth (
  id boolean primary key default true check (id),
  token_hash text not null,
  updated_at timestamptz not null default now()
);
alter table private.ara_worker_auth enable row level security;
revoke all on private.ara_worker_auth from public, anon, authenticated, service_role;

do $$
declare
  v_token text := encode(gen_random_bytes(32), 'hex');
  v_secret_id uuid;
begin
  select id into v_secret_id from vault.secrets where name = 'ara_webhook_worker_token' limit 1;
  if v_secret_id is null then
    v_secret_id := vault.create_secret(v_token, 'ara_webhook_worker_token', 'ARA webhook worker authentication', null);
  else
    perform vault.update_secret(v_secret_id, v_token, null, null, null);
  end if;
  insert into private.ara_worker_auth(id, token_hash)
  values (true, encode(digest(v_token, 'sha256'), 'hex'))
  on conflict (id) do update set token_hash = excluded.token_hash, updated_at = now();
end $$;
