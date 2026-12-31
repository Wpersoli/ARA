alter table private.ara_webhook_inbox
  add column if not exists incoming_recorded_at timestamptz,
  add column if not exists reply_attempted_at timestamptz,
  add column if not exists reply_sent_at timestamptz;

create or replace function public.ara_worker_record_inbound(
  p_message_id text, p_code text, p_phone text, p_text text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private, pg_temp
as $$
declare v_row private.ara_webhook_inbox%rowtype;
begin
  select * into v_row from private.ara_webhook_inbox where message_id=p_message_id for update;
  if not found then raise exception 'webhook inbox record not found'; end if;
  if v_row.incoming_recorded_at is not null then return false; end if;
  perform public.ara_record_message(p_code,p_phone,'cliente',left(p_text,2000));
  update private.ara_webhook_inbox set incoming_recorded_at=now() where message_id=p_message_id;
  return true;
end $$;

create or replace function public.ara_worker_begin_reply(p_message_id text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, private, pg_temp
as $$
declare v_row private.ara_webhook_inbox%rowtype;
begin
  select * into v_row from private.ara_webhook_inbox where message_id=p_message_id for update;
  if not found then raise exception 'webhook inbox record not found'; end if;
  if v_row.reply_sent_at is not null then return 'sent'; end if;
  if v_row.reply_attempted_at is not null then return 'unknown'; end if;
  update private.ara_webhook_inbox set reply_attempted_at=now() where message_id=p_message_id;
  return 'started';
end $$;

create or replace function public.ara_worker_release_reply(p_message_id text)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, private, pg_temp
as $$
begin
  update private.ara_webhook_inbox set reply_attempted_at=null
  where message_id=p_message_id and reply_sent_at is null;
  return found;
end $$;

create or replace function public.ara_worker_record_reply(
  p_message_id text, p_code text, p_phone text, p_text text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private, pg_temp
as $$
declare v_row private.ara_webhook_inbox%rowtype;
begin
  select * into v_row from private.ara_webhook_inbox where message_id=p_message_id for update;
  if not found then raise exception 'webhook inbox record not found'; end if;
  if v_row.reply_sent_at is not null then return false; end if;
  if v_row.reply_attempted_at is null then raise exception 'reply attempt was not reserved'; end if;
  perform public.ara_record_message(p_code,p_phone,'ara',left(p_text,2000));
  update private.ara_webhook_inbox set reply_sent_at=now() where message_id=p_message_id;
  return true;
end $$;

revoke all on function public.ara_worker_record_inbound(text,text,text,text) from public, anon, authenticated;
revoke all on function public.ara_worker_begin_reply(text) from public, anon, authenticated;
revoke all on function public.ara_worker_release_reply(text) from public, anon, authenticated;
revoke all on function public.ara_worker_record_reply(text,text,text,text) from public, anon, authenticated;
grant execute on function public.ara_worker_record_inbound(text,text,text,text) to service_role;
grant execute on function public.ara_worker_begin_reply(text) to service_role;
grant execute on function public.ara_worker_release_reply(text) to service_role;
grant execute on function public.ara_worker_record_reply(text,text,text,text) to service_role;
