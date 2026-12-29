create table if not exists public.ara_auth_attempts (
  key_hash text primary key,
  window_start timestamptz not null,
  attempts integer not null
);
alter table public.ara_auth_attempts enable row level security;
revoke all on public.ara_auth_attempts from anon, authenticated;

create or replace function public.ara_auth_allowed(p_key text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
begin
  insert into public.ara_auth_attempts as a (key_hash, window_start, attempts)
  values (p_key, now(), 1)
  on conflict (key_hash) do update set
    attempts = case when a.window_start <= now() - interval '15 minutes' then 1 else least(a.attempts + 1, 1000000) end,
    window_start = case when a.window_start <= now() - interval '15 minutes' then now() else a.window_start end
  returning attempts into current_count;
  return current_count <= p_limit;
end;
$$;
revoke all on function public.ara_auth_allowed(text, integer) from public, anon, authenticated;
grant execute on function public.ara_auth_allowed(text, integer) to service_role;

