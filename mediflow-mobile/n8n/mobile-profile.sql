begin;

create table if not exists public.mediflow_user_profiles (
  firebase_uid text primary key check (length(firebase_uid) between 1 and 128),
  birth_date date,
  updated_at timestamptz not null default now()
);
alter table public.mediflow_user_profiles enable row level security;
revoke all on public.mediflow_user_profiles from public, anon, authenticated;
grant select, insert, update on public.mediflow_user_profiles to service_role;

create or replace function public.mediflow_read_profile(p_firebase_uid text)
returns jsonb language sql security invoker set search_path = '' as $$
  select jsonb_build_object('birthDate', (
    select birth_date from public.mediflow_user_profiles where firebase_uid = p_firebase_uid
  ));
$$;

create or replace function public.mediflow_save_profile(p_firebase_uid text, p_birth_date date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Istanbul')::date;
begin
  if p_firebase_uid is null or length(p_firebase_uid) not between 1 and 128
    or p_birth_date > today or p_birth_date <= (today - interval '131 years')::date then
    raise exception 'Invalid profile' using errcode = '22023';
  end if;
  insert into public.mediflow_user_profiles (firebase_uid, birth_date)
  values (p_firebase_uid, p_birth_date)
  on conflict (firebase_uid) do update
    set birth_date = excluded.birth_date, updated_at = now();
  return jsonb_build_object('birthDate', p_birth_date);
end;
$$;

revoke execute on function public.mediflow_read_profile(text) from public, anon, authenticated;
revoke execute on function public.mediflow_save_profile(text, date) from public, anon, authenticated;
grant execute on function public.mediflow_read_profile(text) to service_role;
grant execute on function public.mediflow_save_profile(text, date) to service_role;

commit;
