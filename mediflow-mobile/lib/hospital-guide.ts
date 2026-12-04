export type BlockGroup = 'ABC' | 'DEF';
export type GuideEntry = { id: string; name: string; block_group: BlockGroup; floor: number; aliases: string[] };
export const guideSource = 'https://malatyaeah.saglik.gov.tr/TR-1426779/ulasim.html';

const sections: [BlockGroup, number, string[]][] = [
  ['ABC', 0, ['Ortopedi', 'Göğüs Hastalıkları', 'Kardiyoloji']],
  ['ABC', -1, ['Endokrinoloji', 'Gastroenteroloji', 'Kalp ve Damar Cerrahisi', 'Üroloji', 'Beyin Cerrahisi', 'Nükleer Tıp', 'Kan Alma', 'Laboratuvar', 'Hiperbarik']],
  ['DEF', 2, ['KBB', 'Göz', 'Hematoloji', 'Onkoloji', 'Odiyometri']],
  ['DEF', 0, ['Heyet Polikliniği', 'Diyaliz', 'Psikiyatri']],
  ['DEF', -1, ['Dahiliye', 'Nöroloji', 'Genel Cerrahi', 'İntaniye', 'Askerî Heyet', 'Laboratuvar']],
  ...(['ABC', 'DEF'] as const).flatMap(group => [
    [group, 1, ['Yoğun Bakımlar']] as [BlockGroup, number, string[]],
    ...Array.from({ length: group === 'ABC' ? 7 : 6 }, (_, i) => [group, i + (group === 'ABC' ? 2 : 3), ['Servisler']] as [BlockGroup, number, string[]]),
  ]),
];
const aliases: Record<string, string[]> = {
  Ortopedi: ['Ortopedi ve Travmatoloji'], KBB: ['Kulak Burun Boğaz'], Göz: ['Göz Hastalıkları'],
  Dahiliye: ['İç Hastalıkları'], İntaniye: ['Enfeksiyon Hastalıkları', 'Enfeksiyon Hastalıkları ve Klinik Mikrobiyoloji'],
  'Beyin Cerrahisi': ['Beyin ve Sinir Cerrahisi'], 'Kalp ve Damar Cerrahisi': ['Kalp Damar Cerrahisi'],
  Endokrinoloji: ['Endokrinoloji ve Metabolizma Hastalıkları'], Odiyometri: ['Odyometri'],
  Psikiyatri: ['Ruh Sağlığı ve Hastalıkları'], Hiperbarik: ['Sualtı Hekimliği ve Hiperbarik Tıp'],
};
export const fallbackGuide: GuideEntry[] = sections.flatMap(([block_group, floor, names]) =>
  names.map((name, index) => ({ id: `${block_group}-${floor}-${index}`, name, block_group, floor, aliases: aliases[name] ?? [] })));

export function normalizeDepartment(value: string) {
  return value.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/poliklinigi|poliklinik|klinigi/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
export function matchDepartment(entries: GuideEntry[], clinic: string) {
  const target = normalizeDepartment(clinic);
  return entries.filter(entry => [entry.name, ...entry.aliases].some(name => normalizeDepartment(name) === target));
}
export function floorLabel(floor: number) {
  return floor === -1 ? 'Bodrum kat' : floor === 0 ? 'Zemin kat' : `${floor}. kat`;
}
export function groupLabel(group: BlockGroup) { return group === 'ABC' ? 'A–B–C blokları' : 'D–E–F blokları'; }

export async function fetchHospitalGuide(signal: AbortSignal): Promise<GuideEntry[]> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Rehber bağlantısı yok.');
  const response = await fetch(`${url}/rest/v1/mediflow_hospital_guide?select=id,name,block_group,floor,aliases&order=floor.asc,name.asc`, {
    headers: { apikey: key }, signal,
  });
  if (!response.ok) throw new Error('Rehber alınamadı.');
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows.length || !rows.every(row => row && typeof row.id === 'string' && typeof row.name === 'string'
    && ['ABC', 'DEF'].includes(row.block_group) && Number.isInteger(row.floor) && row.floor >= -1 && row.floor <= 8
    && Array.isArray(row.aliases) && row.aliases.every((alias: unknown) => typeof alias === 'string'))) throw new Error('Geçersiz rehber.');
  return rows as GuideEntry[];
}
