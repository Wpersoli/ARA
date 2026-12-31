create table if not exists private.ara_webhook_inbox (
  message_id text primary key,
  enqueued_at timestamptz not null default now(),
  processed_at timestamptz,
  dead_lettered_at timestamptz
);
alter table private.ara_webhook_inbox enable row level security;
revoke all on private.ara_webhook_inbox from public, anon, authenticated, service_role;

create or replace function public.ara_enqueue_webhook(p_payload jsonb)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public, private, pgmq, pg_temp
as $$
declare v_id bigint; v_inserted integer;
begin
  if p_payload is null
     or nullif(p_payload->>'message_id','') is null
     or nullif(p_payload->>'phone_number_id','') is null
     or jsonb_typeof(p_payload->'message') <> 'object' then
    raise exception 'invalid webhook envelope';
  end if;
  insert into private.ara_webhook_inbox(message_id)
  values (p_payload->>'message_id')
  on conflict (message_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then return null; end if;
  select pgmq.send('ara_webhooks', p_payload) into v_id;
  return v_id;
end $$;

create or replace function public.ara_worker_ack(p_msg_id bigint)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, private, pgmq, pg_temp
as $$
declare v_message_id text;
begin
  select message->>'message_id' into v_message_id
  from pgmq.q_ara_webhooks where msg_id = p_msg_id;
  if v_message_id is null then return false; end if;
  update private.ara_webhook_inbox set processed_at=now()
  where message_id=v_message_id;
  return pgmq.archive('ara_webhooks', p_msg_id);
end $$;

create or replace function public.ara_worker_dead_letter(p_msg_id bigint, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, private, pgmq, pg_temp
as $$
declare v_payload jsonb; v_message_id text;
begin
  select q.message, q.message->>'message_id' into v_payload, v_message_id
  from pgmq.q_ara_webhooks q where q.msg_id = p_msg_id;
  if v_payload is null then return false; end if;
  perform pgmq.send('ara_webhooks_dlq', v_payload || jsonb_build_object('failure_reason', left(coalesce(p_reason,'unknown'),500)));
  update private.ara_webhook_inbox set dead_lettered_at=now()
  where message_id=v_message_id;
  return pgmq.archive('ara_webhooks', p_msg_id);
end $$;
