-- Fixa resolução de objetos nas funções SECURITY DEFINER.
begin;
alter function public.ara_record_message(text, text, text, text) set search_path = pg_catalog, public, pg_temp;
alter function public.ara_reserve_lite_send(text) set search_path = pg_catalog, public, pg_temp;
alter function public.ara_reserve_lite_send_id(text) set search_path = pg_catalog, public, pg_temp;
alter function public.ara_auth_allowed(text, integer) set search_path = pg_catalog, public, pg_temp;
alter function public.ara_verify_challenge(text, text) set search_path = pg_catalog, public, pg_temp;
alter function public.ara_create_business(text, text, text, text, text, jsonb) set search_path = pg_catalog, public, pg_temp;
alter function public.ara_create_google_business(text, text, text, text, text, jsonb, uuid) set search_path = pg_catalog, public, pg_temp;
alter function public.ara_finish_password_reset(text, text, text, text) set search_path = pg_catalog, public, pg_temp;
alter function public.ara_finish_signup(text, text) set search_path = pg_catalog, public, pg_temp;
alter function public.ara_finish_email(text, text, text) set search_path = pg_catalog, public, pg_temp;
commit;
