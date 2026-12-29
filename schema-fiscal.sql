create table if not exists public.ara_fiscal_profiles (
  business_code text primary key references public.ara_businesses(code) on delete cascade,
  document text not null unique,
  legal_name text not null,
  postal_code text not null,
  street text not null,
  address_number text not null,
  district text not null,
  city text not null,
  state text not null,
  updated_at timestamptz not null default now()
);
alter table public.ara_fiscal_profiles enable row level security;
revoke all on public.ara_fiscal_profiles from anon, authenticated;
grant all on public.ara_fiscal_profiles to service_role;

create or replace function public.ara_create_business(p_code text, p_email text, p_salt text, p_hash text, p_business text, p_fiscal jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.ara_businesses(code,email,salt,password_hash,business)
    values(p_code,p_email,p_salt,p_hash,p_business);
  insert into public.ara_fiscal_profiles(business_code,document,legal_name,postal_code,street,address_number,district,city,state)
    values(p_code,p_fiscal->>'document',p_fiscal->>'legalName',p_fiscal->>'postalCode',p_fiscal->>'street',p_fiscal->>'number',p_fiscal->>'district',p_fiscal->>'city',p_fiscal->>'state');
end;
$$;
revoke all on function public.ara_create_business(text,text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.ara_create_business(text,text,text,text,text,jsonb) to service_role;
alter table public.ara_businesses add column if not exists google_uid uuid unique;
create or replace function public.ara_create_google_business(p_code text,p_email text,p_salt text,p_hash text,p_business text,p_fiscal jsonb,p_uid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.ara_create_business(p_code,p_email,p_salt,p_hash,p_business,p_fiscal);
  update public.ara_businesses set google_uid=p_uid where code=p_code;
end;
$$;
revoke all on function public.ara_create_google_business(text,text,text,text,text,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.ara_create_google_business(text,text,text,text,text,jsonb,uuid) to service_role;

