begin;
create table if not exists public.mediflow_hospital_guide (
  id text primary key,
  name text not null,
  block_group text not null check (block_group in ('ABC', 'DEF')),
  floor integer not null check (floor between -1 and 8),
  aliases jsonb not null default '[]'::jsonb check (jsonb_typeof(aliases) = 'array')
);
alter table public.mediflow_hospital_guide enable row level security;
revoke all on public.mediflow_hospital_guide from anon, authenticated;
grant select on public.mediflow_hospital_guide to anon, authenticated;
grant all on public.mediflow_hospital_guide to service_role;
drop policy if exists hospital_guide_public_read on public.mediflow_hospital_guide;
create policy hospital_guide_public_read on public.mediflow_hospital_guide for select to anon, authenticated using (true);
comment on table public.mediflow_hospital_guide is 'Public department directory only. Source: supplied hospital website floor list, 2026-12-03. No patient data or precise room coordinates.';
insert into public.mediflow_hospital_guide (id, name, block_group, floor, aliases) values
('ABC-0-0', 'Ortopedi', 'ABC', 0, '["Ortopedi ve Travmatoloji"]'::jsonb),
('ABC-0-1', 'Göğüs Hastalıkları', 'ABC', 0, '[]'::jsonb),
('ABC-0-2', 'Kardiyoloji', 'ABC', 0, '[]'::jsonb),
('ABC--1-0', 'Endokrinoloji', 'ABC', -1, '["Endokrinoloji ve Metabolizma Hastalıkları"]'::jsonb),
('ABC--1-1', 'Gastroenteroloji', 'ABC', -1, '[]'::jsonb),
('ABC--1-2', 'Kalp ve Damar Cerrahisi', 'ABC', -1, '["Kalp Damar Cerrahisi"]'::jsonb),
('ABC--1-3', 'Üroloji', 'ABC', -1, '[]'::jsonb),
('ABC--1-4', 'Beyin Cerrahisi', 'ABC', -1, '["Beyin ve Sinir Cerrahisi"]'::jsonb),
('ABC--1-5', 'Nükleer Tıp', 'ABC', -1, '[]'::jsonb),
('ABC--1-6', 'Kan Alma', 'ABC', -1, '[]'::jsonb),
('ABC--1-7', 'Laboratuvar', 'ABC', -1, '[]'::jsonb),
('ABC--1-8', 'Hiperbarik', 'ABC', -1, '["Sualtı Hekimliği ve Hiperbarik Tıp"]'::jsonb),
('DEF-2-0', 'KBB', 'DEF', 2, '["Kulak Burun Boğaz"]'::jsonb),
('DEF-2-1', 'Göz', 'DEF', 2, '["Göz Hastalıkları"]'::jsonb),
('DEF-2-2', 'Hematoloji', 'DEF', 2, '[]'::jsonb),
('DEF-2-3', 'Onkoloji', 'DEF', 2, '[]'::jsonb),
('DEF-2-4', 'Odiyometri', 'DEF', 2, '["Odyometri"]'::jsonb),
('DEF-0-0', 'Heyet Polikliniği', 'DEF', 0, '[]'::jsonb),
('DEF-0-1', 'Diyaliz', 'DEF', 0, '[]'::jsonb),
('DEF-0-2', 'Psikiyatri', 'DEF', 0, '["Ruh Sağlığı ve Hastalıkları"]'::jsonb),
('DEF--1-0', 'Dahiliye', 'DEF', -1, '["İç Hastalıkları"]'::jsonb),
('DEF--1-1', 'Nöroloji', 'DEF', -1, '[]'::jsonb),
('DEF--1-2', 'Genel Cerrahi', 'DEF', -1, '[]'::jsonb),
('DEF--1-3', 'İntaniye', 'DEF', -1, '["Enfeksiyon Hastalıkları","Enfeksiyon Hastalıkları ve Klinik Mikrobiyoloji"]'::jsonb),
('DEF--1-4', 'Askerî Heyet', 'DEF', -1, '[]'::jsonb),
('DEF--1-5', 'Laboratuvar', 'DEF', -1, '[]'::jsonb),
('ABC-1-0', 'Yoğun Bakımlar', 'ABC', 1, '[]'::jsonb),
('ABC-2-0', 'Servisler', 'ABC', 2, '[]'::jsonb),
('ABC-3-0', 'Servisler', 'ABC', 3, '[]'::jsonb),
('ABC-4-0', 'Servisler', 'ABC', 4, '[]'::jsonb),
('ABC-5-0', 'Servisler', 'ABC', 5, '[]'::jsonb),
('ABC-6-0', 'Servisler', 'ABC', 6, '[]'::jsonb),
('ABC-7-0', 'Servisler', 'ABC', 7, '[]'::jsonb),
('ABC-8-0', 'Servisler', 'ABC', 8, '[]'::jsonb),
('DEF-1-0', 'Yoğun Bakımlar', 'DEF', 1, '[]'::jsonb),
('DEF-3-0', 'Servisler', 'DEF', 3, '[]'::jsonb),
('DEF-4-0', 'Servisler', 'DEF', 4, '[]'::jsonb),
('DEF-5-0', 'Servisler', 'DEF', 5, '[]'::jsonb),
('DEF-6-0', 'Servisler', 'DEF', 6, '[]'::jsonb),
('DEF-7-0', 'Servisler', 'DEF', 7, '[]'::jsonb),
('DEF-8-0', 'Servisler', 'DEF', 8, '[]'::jsonb)
on conflict (id) do update set name=excluded.name, block_group=excluded.block_group, floor=excluded.floor, aliases=excluded.aliases;
commit;
