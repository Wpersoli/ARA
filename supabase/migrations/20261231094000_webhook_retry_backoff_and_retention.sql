create or replace function public.ara_enqueue_webhook(p_payload jsonb)
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public, private, pgmq, pg_temp
as $$
declare v_id bigint; v_inserted integer; v_message_id text;
begin
  v_message_id := nullif(btrim(p_payload->>'message_id'), '');
  if p_payload is null
     or v_message_id is null
     or nullif(btrim(p_payload->>'phone_number_id'), '') is null
     or jsonb_typeof(p_payload->'message') is distinct from 'object'
     or p_payload->'message'->>'id' is distinct from v_message_id
     or p_payload->'message'->>'type' is distinct from 'text'
     or nullif(btrim(p_payload->'message'->>'from'), '') is null
     or nullif(btrim(p_payload->'message'->'text'->>'body'), '') is null
     or (p_payload->>'code' is not null and p_payload->>'code' !~ '^[A-F0-9]{8}$') then
    raise exception 'invalid webhook envelope';
  end if;
  insert into private.ara_webhook_inbox(message_id)
  values (v_message_id)
  on conflict (message_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then return null; end if;
  select pgmq.send('ara_webhooks', p_payload) into v_id;
  if v_id is null then raise exception 'webhook queue enqueue failed'; end if;
  return v_id;
end $$;

create or replace function public.ara_worker_retry(p_msg_id bigint, p_read_ct integer)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, pgmq, pg_temp
as $$
declare v_delay integer;
begin
  if p_msg_id is null or p_read_ct is null or p_read_ct < 1 or p_read_ct >= 5 then
    raise exception 'invalid retry state';
  end if;
  v_delay := least(3600, (300 * power(2, least(p_read_ct - 1, 3)))::integer);
  perform pgmq.set_vt('ara_webhooks', p_msg_id, v_delay);
  return v_delay;
end $$;
revoke all on function public.ara_worker_retry(bigint,integer) from public, anon, authenticated;
grant execute on function public.ara_worker_retry(bigint,integer) to service_role;

create or replace function private.ara_cleanup_webhook_history()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, private, pgmq, pg_temp
as $$
declare v_inbox integer; v_success_archive integer; v_dlq_archive integer;
begin
  delete from private.ara_webhook_inbox
  where (processed_at is not null and processed_at < now() - interval '30 days')
     or (dead_lettered_at is not null and dead_lettered_at < now() - interval '90 days');
  get diagnostics v_inbox = row_count;
  delete from pgmq.a_ara_webhooks where archived_at < now() - interval '30 days';
  get diagnostics v_success_archive = row_count;
  delete from pgmq.a_ara_webhooks_dlq where archived_at < now() - interval '90 days';
  get diagnostics v_dlq_archive = row_count;
  return jsonb_build_object('inbox_deleted',v_inbox,'success_archive_deleted',v_success_archive,'dlq_archive_deleted',v_dlq_archive);
end $$;
revoke all on function private.ara_cleanup_webhook_history() from public, anon, authenticated, service_role;
select cron.unschedule(jobid) from cron.job where jobname='ara-webhook-history-retention';
select cron.schedule('ara-webhook-history-retention','17 3 * * *','select private.ara_cleanup_webhook_history();');
