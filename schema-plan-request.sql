alter table public.ara_businesses
  add column if not exists requested_plan text
  check (requested_plan in ('lite', 'business'));

