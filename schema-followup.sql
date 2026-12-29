create table public.ara_chat_sessions (
  phone text primary key,
  code text not null references public.ara_businesses(code) on delete cascade,
  last_at timestamptz not null default now()
);
create table public.ara_settings (
  id integer primary key default 1 check (id = 1),
  public_whatsapp_number text not null default '',
  meta_verify_token text not null default '',
  meta_app_secret text not null default '',
  meta_access_token text not null default '',
  meta_phone_number_id text not null default ''
);
insert into public.ara_settings(id,public_whatsapp_number) values (1,'');
alter table public.ara_chat_sessions enable row level security;
alter table public.ara_settings enable row level security;
revoke all on public.ara_chat_sessions, public.ara_settings from anon, authenticated;

