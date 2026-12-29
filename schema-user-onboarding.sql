create table if not exists public.ara_pending_signup (
  id text primary key,
  email text not null unique,
  document text not null unique,
  payload jsonb not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0
);
create table if not exists public.ara_user_profiles (
  business_code text primary key references public.ara_businesses(code) on delete cascade,
  display_name text not null default '',
  phone text not null default '',
  address text not null default '',
  avatar text not null default ''
);
alter table public.ara_pending_signup enable row level security;
alter table public.ara_user_profiles enable row level security;
revoke all on public.ara_pending_signup, public.ara_user_profiles from anon, authenticated;
grant all on public.ara_pending_signup, public.ara_user_profiles to service_role;
create or replace function public.ara_finish_signup(p_id text,p_hash text)
returns text language plpgsql security definer set search_path=public as $$
declare p public.ara_pending_signup; c text;
begin
  select * into p from public.ara_pending_signup where id=p_id for update;
  if not found or p.expires_at <= now() or p.attempts >= 5 then return null; end if;
  if p.code_hash <> p_hash then
    update public.ara_pending_signup set attempts=attempts+1 where id=p_id;
    return null;
  end if;
  c := p.payload->>'code';
  perform public.ara_create_business(c,p.email,p.payload->>'salt',p.payload->>'hash',p.payload->>'business',p.payload->'fiscal');
  insert into public.ara_user_profiles(business_code,display_name,phone) values(c,p.payload->>'legalName',p.payload->>'phone');
  delete from public.ara_pending_signup where id=p_id;
  return p.email;
end;
$$;
revoke all on function public.ara_finish_signup(text,text) from public,anon,authenticated;
grant execute on function public.ara_finish_signup(text,text) to service_role;
create table if not exists public.ara_email_changes (
  id text primary key,
  business_code text not null references public.ara_businesses(code) on delete cascade,
  new_email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0
);
alter table public.ara_email_changes enable row level security;
revoke all on public.ara_email_changes from anon, authenticated;
grant all on public.ara_email_changes to service_role;
create or replace function public.ara_finish_email(p_id text,p_hash text,p_business text)
returns boolean language plpgsql security definer set search_path=public as $$
declare c public.ara_email_changes;
begin
  select * into c from public.ara_email_changes where id=p_id and business_code=p_business for update;
  if not found or c.expires_at <= now() or c.attempts >= 5 then return false; end if;
  if c.code_hash <> p_hash then update public.ara_email_changes set attempts=attempts+1 where id=p_id; return false; end if;
  delete from public.ara_sessions where email=(select email from public.ara_businesses where code=p_business);
  delete from public.ara_login_challenges where email=(select email from public.ara_businesses where code=p_business);
  update public.ara_businesses set email=c.new_email, google_uid=null where code=p_business;
  delete from public.ara_email_changes where id=p_id;
  return true;
end;
$$;
revoke all on function public.ara_finish_email(text,text,text) from public,anon,authenticated;
grant execute on function public.ara_finish_email(text,text,text) to service_role;

