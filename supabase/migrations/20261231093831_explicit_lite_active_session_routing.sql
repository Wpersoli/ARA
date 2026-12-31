create table if not exists public.ara_chat_active_sessions (
  phone text primary key,
  code text not null references public.ara_businesses(code) on delete cascade,
  last_at timestamptz not null default now()
);
alter table public.ara_chat_active_sessions enable row level security;
revoke all on public.ara_chat_active_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.ara_chat_active_sessions to service_role;
create index if not exists ara_chat_active_sessions_code_last_at_idx
  on public.ara_chat_active_sessions(code,last_at desc);
