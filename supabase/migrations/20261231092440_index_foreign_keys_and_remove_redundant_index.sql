-- Índices para FKs consultadas e remoção do índice redundante coberto pela PK.
begin;
create index if not exists ara_email_changes_business_code_idx on public.ara_email_changes (business_code);
create index if not exists ara_login_challenges_email_idx on public.ara_login_challenges (email);
drop index if exists public.ara_chat_sessions_code_idx;
commit;
