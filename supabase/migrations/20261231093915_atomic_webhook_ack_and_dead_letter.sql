create or replace function public.ara_worker_ack(p_msg_id bigint)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, private, pgmq, pg_temp
as $$
declare v_message_id text;
begin
  select message->>'message_id' into v_message_id
  from pgmq.q_ara_webhooks where msg_id = p_msg_id for update;
  if v_message_id is null then return false; end if;
  if not pgmq.archive('ara_webhooks', p_msg_id) then return false; end if;
  update private.ara_webhook_inbox set processed_at=now()
  where message_id=v_message_id;
  return true;
end $$;

create or replace function public.ara_worker_dead_letter(p_msg_id bigint, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, private, pgmq, pg_temp
as $$
declare v_payload jsonb; v_message_id text; v_dlq_id bigint;
begin
  select q.message, q.message->>'message_id' into v_payload, v_message_id
  from pgmq.q_ara_webhooks q where q.msg_id = p_msg_id for update;
  if v_payload is null then return false; end if;
  select pgmq.send('ara_webhooks_dlq', v_payload || jsonb_build_object('failure_reason', left(coalesce(p_reason,'unknown'),500))) into v_dlq_id;
  if v_dlq_id is null then raise exception 'dead-letter enqueue failed'; end if;
  if not pgmq.archive('ara_webhooks', p_msg_id) then raise exception 'source queue archive failed'; end if;
  update private.ara_webhook_inbox set dead_lettered_at=now()
  where message_id=v_message_id;
  return true;
end $$;
