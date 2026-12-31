create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create or replace function public.ara_cleanup_expired()
returns void language plpgsql set search_path = public, pg_temp as $$
begin
  delete from public.ara_sessions where expires_at < now();
  delete from public.ara_login_challenges where expires_at < now();
  delete from public.ara_pending_signup where expires_at < now();
  delete from public.ara_password_resets where expires_at < now();
  delete from public.ara_email_changes where expires_at < now();
  delete from public.ara_auth_attempts where window_start < now() - interval '1 day';
  delete from public.ara_chat_sessions where last_at < now() - interval '1 day';
  delete from public.ara_seen_messages where created_at < now() - interval '31 days';
  delete from public.ara_lite_sends where created_at < now() - interval '31 days';
end;
$$;
revoke all on function public.ara_cleanup_expired() from public, anon, authenticated;

select cron.schedule('aha-cleanup-expired', '0 * * * *', 'select public.ara_cleanup_expired()');
