begin;

alter table public.appointments add column if not exists firebase_uid text;

create index if not exists appointments_firebase_uid_date_idx
  on public.appointments (firebase_uid, appointment_date)
  where firebase_uid is not null;

create table if not exists public.mediflow_queue_owners (
  patient_id uuid primary key references public.patients(id) on delete cascade,
  firebase_uid text not null check (length(firebase_uid) between 1 and 128)
);
alter table public.mediflow_queue_owners enable row level security;
revoke all on public.mediflow_queue_owners from anon, authenticated, public;
grant select, insert, update, delete on public.mediflow_queue_owners to service_role;
create index if not exists mediflow_queue_owners_uid_idx on public.mediflow_queue_owners (firebase_uid);

create or replace function public.mediflow_mobile_dashboard(p_firebase_uid text, p_hospital text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with hospital_clock as (
    select now() at time zone 'Europe/Istanbul' as local_time
  ), own_appointments as (
    select a.id, a.appointment_date, a.patient_id,
           a.appointment_date + a.appointment_time::time as starts_at,
           c.name as clinic, d.room,
           coalesce(p.status = 'Tamamlandı', false) as completed
    from public.appointments a
    join public.doctors d on d.id = a.doctor_id
    join public.clinics c on c.id = d.clinic_id
    left join public.patients p on p.id = a.patient_id
    where a.firebase_uid = nullif(p_firebase_uid, '')
  ), appointment_details as (
    select a.id, a.starts_at, a.completed, jsonb_build_object(
      'id', a.id::text,
      'clinic', a.clinic,
      'hospital', p_hospital,
      'startsAt', to_char(
        (a.starts_at at time zone 'Europe/Istanbul') at time zone 'UTC',
        'YYYY-MM-DD"T"HH24:MI:SS"Z"'
      ),
      'room', nullif(trim(a.room::text), '')
    ) as details
    from own_appointments a
  ), own_queue as (
    select p.id, p.doctor_id, p.queue_date, p.queue_number, p.status, c.name as clinic
    from public.patients p
    join public.doctors d on d.id = p.doctor_id
    join public.clinics c on c.id = d.clinic_id
    left join public.mediflow_queue_owners owner on owner.patient_id = p.id
    where p.queue_date = (select local_time::date from hospital_clock)
      and p.queue_number > 0
      and p.status in ('Bekliyor', 'Muayenede', 'Tamamlandı')
      and (
        owner.firebase_uid = nullif(p_firebase_uid, '')
        or (owner.patient_id is null and exists (
          select from own_appointments a
          where a.patient_id = p.id and a.appointment_date >= p.queue_date
        ))
      )
    order by case p.status when 'Muayenede' then 0 when 'Bekliyor' then 1 else 2 end,
             p.examination_finished_at desc nulls last, p.queue_number, p.id
    limit 1
  ), queue_ahead as (
    select count(*) filter (where p.status = 'Bekliyor') as waiting,
           count(*) filter (where p.status = 'Muayenede') as in_consultation,
           coalesce(sum(greatest(extract(epoch from (now() - p.examination_started_at)), 0))
             filter (where p.status = 'Muayenede'), 0) as elapsed_seconds
    from own_queue q
    join public.patients p on p.doctor_id = q.doctor_id and p.queue_date = q.queue_date and p.id <> q.id
    where q.status = 'Bekliyor'
      and (p.status = 'Muayenede' or (p.status = 'Bekliyor' and p.queue_number < q.queue_number))
  ), history as (
    select avg(extract(epoch from (p.examination_finished_at - p.examination_started_at))) as average_seconds
    from own_queue q
    join public.patients p on p.doctor_id = q.doctor_id
    where q.status = 'Bekliyor'
      and p.queue_date between q.queue_date - 30 and q.queue_date
      and p.status = 'Tamamlandı'
      and p.examination_finished_at > p.examination_started_at
    having count(*) >= 1
  )
  select jsonb_build_object(
    'appointments', coalesce((
      select jsonb_agg(a.details order by a.starts_at, a.id)
      from appointment_details a
      where not a.completed and a.starts_at >= (select local_time from hospital_clock)
    ), '[]'::jsonb),
    'pastAppointments', coalesce((
      select jsonb_agg(a.details order by a.starts_at desc, a.id desc)
      from (
        select id, starts_at, details
        from appointment_details
        where completed or starts_at < (select local_time from hospital_clock)
        order by starts_at desc, id desc
        limit 2
      ) a
    ), '[]'::jsonb),
    'queue', (
      select jsonb_build_object(
        'id', q.id::text,
        'date', q.queue_date::text,
        'number', q.queue_number,
        'status', q.status,
        'clinic', q.clinic,
        'peopleAhead', case when q.status = 'Bekliyor' then a.waiting + a.in_consultation end,
        'estimatedWaitMinutes', case
          when q.status <> 'Bekliyor' then null
          when a.waiting + a.in_consultation = 0 then 0
          when h.average_seconds is not null then ceil((
            a.waiting * h.average_seconds + greatest(a.in_consultation * h.average_seconds - a.elapsed_seconds, 0)
          ) / 60)
        end
      )
      from own_queue q cross join queue_ahead a left join history h on true
    )
  );
$$;

revoke execute on function public.mediflow_mobile_dashboard(text, text) from public, anon, authenticated;
grant execute on function public.mediflow_mobile_dashboard(text, text) to service_role;

commit;
