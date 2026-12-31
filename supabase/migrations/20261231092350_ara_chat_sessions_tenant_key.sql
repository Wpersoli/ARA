-- A sessão Lite pertence a um par negócio/telefone, não ao telefone global.
-- O roteamento ativo por telefone é mantido separadamente.
begin;
lock table public.ara_chat_sessions in access exclusive mode;
alter table public.ara_chat_sessions drop constraint if exists ara_chat_sessions_pkey;
alter table public.ara_chat_sessions add constraint ara_chat_sessions_pkey primary key (code, phone);
create index if not exists ara_chat_sessions_phone_last_at_idx on public.ara_chat_sessions (phone, last_at desc);
commit;
