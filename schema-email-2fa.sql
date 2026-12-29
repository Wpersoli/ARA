create table if not exists public.ara_login_challenges (
  id text primary key,
  email text not null references public.ara_businesses(email) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0
);
alter table public.ara_login_challenges enable row level security;
revoke all on public.ara_login_challenges from anon, authenticated;
grant all on public.ara_login_challenges to service_role;
create or replace function public.ara_verify_challenge(p_id text,p_hash text)
returns text language plpgsql security definer set search_path=public as $$
declare c public.ara_login_challenges;
begin
  select * into c from public.ara_login_challenges where id=p_id for update;
  if not found or c.expires_at <= now() or c.attempts >= 5 then return null; end if;
  if c.code_hash <> p_hash then
    update public.ara_login_challenges set attempts=attempts+1 where id=p_id;
    return null;
  end if;
  delete from public.ara_login_challenges where id=p_id;
  return c.email;
end;
$$;
revoke all on function public.ara_verify_challenge(text,text) from public,anon,authenticated;
grant execute on function public.ara_verify_challenge(text,text) to service_role;

