create or replace function public.ara_reserve_lite_send_id(p_code text)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare v_daily integer; v_global integer; v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('ara-lite-quota'));
  select count(*) into v_daily from public.ara_lite_sends
    where code=p_code and (created_at at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date;
  select count(*) into v_global from public.ara_lite_sends where created_at > now() - interval '31 days';
  if v_daily >= 10 or v_global >= 900 then return null; end if;
  insert into public.ara_lite_sends(code) values (p_code) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.ara_reserve_lite_send_id(text) from public, anon, authenticated;
grant execute on function public.ara_reserve_lite_send_id(text) to service_role;
