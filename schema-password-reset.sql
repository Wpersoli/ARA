create table if not exists public.ara_password_resets (
  id text primary key,
  email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0
);
create index if not exists ara_password_resets_expiry_idx on public.ara_password_resets(expires_at);
alter table public.ara_password_resets enable row level security;
revoke all on public.ara_password_resets from anon, authenticated;

create or replace function public.ara_finish_password_reset(p_id text, p_hash text, p_salt text, p_password_hash text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_reset public.ara_password_resets%rowtype;
begin
  select * into v_reset from public.ara_password_resets where id=p_id for update;
  if not found or v_reset.expires_at <= now() or v_reset.attempts >= 5 then return false; end if;
  update public.ara_password_resets set attempts=attempts+1 where id=p_id;
  if v_reset.code_hash <> p_hash then return false; end if;
  update public.ara_businesses set salt=p_salt,password_hash=p_password_hash where email=v_reset.email;
  delete from public.ara_sessions where email=v_reset.email;
  delete from public.ara_password_resets where email=v_reset.email;
  return true;
end;
$$;
revoke all on function public.ara_finish_password_reset(text,text,text,text) from public, anon, authenticated;
grant execute on function public.ara_finish_password_reset(text,text,text,text) to service_role;
