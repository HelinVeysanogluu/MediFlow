begin;

create table if not exists public.mediflow_pending_appointment_owners (
  appointment_id uuid primary key references public.appointments(id) on delete cascade,
  email text not null check (
    email = lower(btrim(email)) and length(email) <= 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  )
);
alter table public.mediflow_pending_appointment_owners enable row level security;
revoke all on public.mediflow_pending_appointment_owners from public, anon, authenticated;
grant select, insert, delete on public.mediflow_pending_appointment_owners to service_role;
create index if not exists mediflow_pending_appointment_email_idx
  on public.mediflow_pending_appointment_owners (email);

create or replace function public.mediflow_register_appointment(
  p_patient_name text, p_patient_email text, p_appointment_date date,
  p_appointment_time time, p_doctor_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.appointments (patient_name, appointment_date, appointment_time, doctor_id)
  values (btrim(p_patient_name), p_appointment_date, p_appointment_time, p_doctor_id)
  returning id into new_id;

  insert into public.mediflow_pending_appointment_owners (appointment_id, email)
  values (new_id, lower(btrim(p_patient_email)));
  return new_id;
end;
$$;

create or replace function public.mediflow_claim_dashboard(
  p_firebase_uid text, p_verified_email text, p_hospital text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_firebase_uid is null or length(p_firebase_uid) not between 1 and 128
    or p_verified_email is null or length(p_verified_email) > 254 then
    raise exception 'Verified account required' using errcode = '22023';
  end if;

  with linked as (
    update public.appointments a
    set firebase_uid = p_firebase_uid
    from public.mediflow_pending_appointment_owners pending
    where pending.appointment_id = a.id and pending.email = lower(btrim(p_verified_email))
      and a.firebase_uid is null
    returning a.id
  )
  delete from public.mediflow_pending_appointment_owners pending
  using linked
  where pending.appointment_id = linked.id;

  return public.mediflow_mobile_dashboard(p_firebase_uid, p_hospital);
end;
$$;

revoke execute on function public.mediflow_register_appointment(text, text, date, time, uuid) from public, anon, authenticated;
grant execute on function public.mediflow_register_appointment(text, text, date, time, uuid) to service_role;
revoke execute on function public.mediflow_claim_dashboard(text, text, text) from public, anon, authenticated;
grant execute on function public.mediflow_claim_dashboard(text, text, text) to service_role;

commit;
