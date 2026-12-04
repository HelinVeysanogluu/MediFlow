const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const result = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../lib/hospital-guide.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: result });
const quote = value => "'" + value.replaceAll("'", "''") + "'";
const rows = result.fallbackGuide.map(row => `(${quote(row.id)}, ${quote(row.name)}, ${quote(row.block_group)}, ${row.floor}, ${quote(JSON.stringify(row.aliases))}::jsonb)`).join(',\n');
fs.writeFileSync(require('node:path').join(__dirname, 'hospital-guide.sql'), `begin;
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
${rows}
on conflict (id) do update set name=excluded.name, block_group=excluded.block_group, floor=excluded.floor, aliases=excluded.aliases;
commit;
`);
console.log('Public hospital guide SQL generated: ' + result.fallbackGuide.length + ' entries.');
