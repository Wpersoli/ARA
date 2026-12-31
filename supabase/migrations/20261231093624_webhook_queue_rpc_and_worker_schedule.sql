create or replace function public.ara_enqueue_webhook(p_payload jsonb)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public, pgmq, pg_temp
as $$
declare v_id bigint;
begin
  if p_payload is null
     or nullif(p_payload->>'message_id','') is null
     or nullif(p_payload->>'phone_number_id','') is null
     or jsonb_typeof(p_payload->'message') <> 'object' then
    raise exception 'invalid webhook envelope';
  end if;
  select pgmq.send('ara_webhooks', p_payload) into v_id;
  return v_id;
end $$;

create or replace function public.ara_worker_authorized(p_token text)
returns boolean
language sql
security definer
set search_path = pg_catalog, private, extensions, pg_temp
as $$
  select coalesce(
    p_token is not null
    and exists (
      select 1 from private.ara_worker_auth a
      where a.id = true
        and a.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    ), false
  );
$$;

create or replace function public.ara_worker_claim(p_qty integer default 10)
returns table(msg_id bigint, read_ct bigint, message jsonb)
language sql
security definer
set search_path = pg_catalog, pgmq, pg_temp
as $$
  select m.msg_id, m.read_ct, m.message
  from pgmq.read('ara_webhooks', 300, least(greatest(coalesce(p_qty,10),1),10)) m;
$$;

create or replace function public.ara_worker_ack(p_msg_id bigint)
returns boolean
language sql
security definer
set search_path = pg_catalog, pgmq, pg_temp
as $$
  select pgmq.archive('ara_webhooks', p_msg_id);
$$;

create or replace function public.ara_worker_dead_letter(p_msg_id bigint, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, pgmq, pg_temp
as $$
declare v_payload jsonb;
begin
  select q.message into v_payload from pgmq.q_ara_webhooks q where q.msg_id = p_msg_id;
  if v_payload is null then return false; end if;
  perform pgmq.send('ara_webhooks_dlq', v_payload || jsonb_build_object('failure_reason', left(coalesce(p_reason,'unknown'),500)));
  return pgmq.archive('ara_webhooks', p_msg_id);
end $$;

revoke all on function public.ara_enqueue_webhook(jsonb) from public, anon, authenticated;
revoke all on function public.ara_worker_authorized(text) from public, anon, authenticated;
revoke all on function public.ara_worker_claim(integer) from public, anon, authenticated;
revoke all on function public.ara_worker_ack(bigint) from public, anon, authenticated;
revoke all on function public.ara_worker_dead_letter(bigint,text) from public, anon, authenticated;
grant execute on function public.ara_enqueue_webhook(jsonb) to service_role;
grant execute on function public.ara_worker_authorized(text) to service_role;
grant execute on function public.ara_worker_claim(integer) to service_role;
grant execute on function public.ara_worker_ack(bigint) to service_role;
grant execute on function public.ara_worker_dead_letter(bigint,text) to service_role;
