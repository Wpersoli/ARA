create table public.ara_businesses (
  code text primary key check (code ~ '^[A-F0-9]{8}$'),
  email text not null unique,
  salt text not null,
  password_hash text not null,
  plan text not null default 'pending' check (plan in ('pending','lite','business')),
  business text not null,
  hours text not null default '',
  services text not null default '',
  faq text not null default '',
  greeting text not null default '',
  whatsapp_number text not null default '',
  meta_phone_number_id text not null default '',
  meta_access_token text not null default '',
  meta_app_secret text not null default '',
  meta_verify_token text not null default '',
  created_at timestamptz not null default now()
);
create table public.ara_sessions (
  token_hash text primary key,
  email text not null references public.ara_businesses(email) on delete cascade,
  expires_at timestamptz not null
);
create index ara_sessions_email_idx on public.ara_sessions(email);
create table public.ara_contacts (
  code text not null references public.ara_businesses(code) on delete cascade,
  phone text not null,
  started_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  messages jsonb not null default '[]'::jsonb,
  primary key (code,phone)
);
create table public.ara_lite_sends (
  id bigint generated always as identity primary key,
  code text not null references public.ara_businesses(code) on delete cascade,
  created_at timestamptz not null default now()
);
create index ara_lite_sends_code_time_idx on public.ara_lite_sends(code,created_at);
create table public.ara_seen_messages (
  message_id text primary key,
  created_at timestamptz not null default now()
);
alter table public.ara_businesses enable row level security;
alter table public.ara_sessions enable row level security;
alter table public.ara_contacts enable row level security;
alter table public.ara_lite_sends enable row level security;
alter table public.ara_seen_messages enable row level security;
revoke all on public.ara_businesses, public.ara_sessions, public.ara_contacts, public.ara_lite_sends, public.ara_seen_messages from anon, authenticated;
create or replace function public.ara_record_message(p_code text, p_phone text, p_direction text, p_text text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_phone !~ '^\d{7,15}$' or p_direction not in ('cliente','ara') then return; end if;
  insert into public.ara_contacts(code,phone,messages)
    values (p_code,p_phone,jsonb_build_array(jsonb_build_object('at',now(),'direction',p_direction,'text',left(p_text,2000))))
  on conflict (code,phone) do update set
    last_seen = now(),
    messages = (select coalesce(jsonb_agg(value order by ord),'[]'::jsonb)
      from (select value,ord from jsonb_array_elements(public.ara_contacts.messages || excluded.messages) with ordinality as e(value,ord)
      order by ord desc limit 50) last_messages);
end;
$$;
create or replace function public.ara_reserve_lite_send(p_code text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_daily integer; v_global integer;
begin
  perform pg_advisory_xact_lock(hashtext('ara-lite-quota'));
  select count(*) into v_daily from public.ara_lite_sends
    where code=p_code and (created_at at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date;
  select count(*) into v_global from public.ara_lite_sends where created_at > now() - interval '31 days';
  if v_daily >= 10 or v_global >= 900 then return false; end if;
  insert into public.ara_lite_sends(code) values (p_code);
  return true;
end;
$$;
revoke all on function public.ara_record_message(text,text,text,text) from public, anon, authenticated;
revoke all on function public.ara_reserve_lite_send(text) from public, anon, authenticated;
grant execute on function public.ara_record_message(text,text,text,text) to service_role;
grant execute on function public.ara_reserve_lite_send(text) to service_role;

