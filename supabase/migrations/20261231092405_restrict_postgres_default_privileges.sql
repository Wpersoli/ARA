-- Restringe os privilégios padrão do owner efetivamente usado nas migrations.
-- supabase_admin não pode ser alterado pelo papel postgres neste projeto.
begin;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
commit;
