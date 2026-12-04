import { floorLabel, groupLabel, guideSource, normalizeDepartment, type GuideEntry } from './hospital-guide';
import { destinationKey, type IndoorMap, type RoutePoint } from './indoor-routing';

const endocrineSource = 'https://malatyaeah.saglik.gov.tr/TR-1425975/klinik-hakkinda.html';
const surgerySource = 'https://malatyaeah.saglik.gov.tr/TR-1426073/genel-cerrahi.html';
const entSource = 'https://malatyaeah.saglik.gov.tr/TR-1426143/klinik-hakkinda.html';

const individualBlocks = [
  { name: 'Endokrinoloji', group: 'ABC', floor: -1, block: 'A', source: endocrineSource },
  { name: 'Gastroenteroloji', group: 'ABC', floor: -1, block: 'A', source: endocrineSource },
  { name: 'Dahiliye', group: 'DEF', floor: -1, block: 'E', source: 'https://malatyaeah.saglik.gov.tr/TR-1426105/ic-hastaliklari.html' },
  { name: 'İntaniye', group: 'DEF', floor: -1, block: 'F', source: 'https://malatyaeah.saglik.gov.tr/TR-1425979/klinik-hakkinda.html' },
];

export function wayfindingEntries(entries: GuideEntry[]): GuideEntry[] {
  const plastic: GuideEntry = { id: 'official-plastic-surgery', name: 'Plastik Cerrahi', block_group: 'ABC', floor: -1,
    aliases: ['Plastik, Rekonstrüktif ve Estetik Cerrahi'] };
  const rows = entries.map(entry => {
    const name = normalizeDepartment(entry.name);
    if (name === 'onkoloji') return { ...entry, aliases: [...new Set([...entry.aliases, 'Tıbbi Onkoloji'])] };
    if (name === 'plastik cerrahi') return { ...entry, aliases: [...new Set([...entry.aliases, ...plastic.aliases])] };
    return entry;
  });
  return rows.some(entry => normalizeDepartment(entry.name) === 'plastik cerrahi') ? rows : [...rows, plastic];
}

export function destinationInfo(entry: GuideEntry) {
  const name = normalizeDepartment(entry.name);
  const floor = floorLabel(entry.floor);
  const location = `${groupLabel(entry.block_group)} · ${floor}`;
  const exact = individualBlocks.find(row => name === normalizeDepartment(row.name) && entry.block_group === row.group && entry.floor === row.floor);
  if (name === 'genel cerrahi' && entry.floor === -1) {
    return { location: `Blok teyidi gerekli · ${floor}`, sources: [guideSource, surgerySource],
      conflict: 'Ulaşım sayfası D–E–F, Genel Cerrahi sayfası A–B–C grubunu gösteriyor. Girişte randevunu gösterip doğru bloğu teyit et.' };
  }
  const source = name === 'plastik cerrahi' && entry.block_group === 'ABC' && entry.floor === -1 ? entSource : guideSource;
  return { location: exact ? `${exact.block} Blok · ${floor}` : location, sources: [exact?.source ?? source], conflict: null };
}

export const verifiedIndoorMap: IndoorMap = { points: [], links: [], starts: [], destinations: {} };

export function buildDemoMap(entries: GuideEntry[]): IndoorMap {
  const map: IndoorMap = { points: [], links: [], starts: [], destinations: {} };
  const floors = [...new Set([0, ...entries.map(entry => entry.floor)])].sort((a, b) => a - b);
  const liftLabels = ['A–B–C asansörü', 'D–E–F asansörü'];
  const liftX = [54, 306];

  for (const floor of floors) {
    function addPoint(id: string, x: number, y: number, label?: string): RoutePoint {
      const point = { id: `${floor}:${id}`, floor, x, y, label };
      map.points.push(point);
      return point;
    }

    const floorEntries = entries.filter(entry => entry.floor === floor);
    const roomPositions = (['ABC', 'DEF'] as const).flatMap(group => {
      const groupEntries = floorEntries.filter(entry => entry.block_group === group).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
      const left = group === 'ABC' ? 25 : 207;
      return groupEntries.map((entry, index) => ({ entry, x: left + Math.round(126 * index / Math.max(1, groupEntries.length - 1)) }));
    });
    const spine = [...new Set([25, ...liftX, 180, 231, 335, ...roomPositions.map(room => room.x)])].sort((a, b) => a - b);
    const hallway = new Map(spine.map(x => [x, addPoint(`hall-${x}`, x, 117)]));
    function walk(from: RoutePoint, to: RoutePoint) {
      map.links.push({ from: from.id, to: to.id, kind: 'walk', cost: Math.hypot(to.x - from.x, to.y - from.y) });
    }

    spine.slice(1).forEach((x, i) => walk(hallway.get(spine[i])!, hallway.get(x)!));
    liftX.forEach((x, i) => walk(hallway.get(x)!, addPoint(`lift-${i}`, x, 176, liftLabels[i])));
    walk(hallway.get(231)!, addPoint('stairs', 231, 176, 'Merdiven'));
    if (floor === 0) {
      const entrance = addPoint('main', 180, 231, 'Ana giriş');
      const side = addPoint('side', 335, 231, 'Yan giriş');
      map.starts.push(entrance.id, side.id);
      walk(entrance, hallway.get(180)!);
      walk(side, hallway.get(335)!);
    }
    for (const { entry, x } of roomPositions) {
      const key = destinationKey(entry);
      const door = addPoint(key, x, 72, entry.name);
      walk(hallway.get(x)!, door);
      map.destinations[key] = door.id;
    }
  }

  for (const [index, floor] of floors.entries()) {
    for (const higher of floors.slice(index + 1)) {
      for (const lift of ['lift-0', 'lift-1']) {
        map.links.push({ from: `${floor}:${lift}`, to: `${higher}:${lift}`, kind: 'lift', cost: 110 + (higher - floor) * 30 });
      }
      if (higher === floor + 1) {
        map.links.push({ from: `${floor}:stairs`, to: `${higher}:stairs`, kind: 'stairs', cost: 60 });
      }
    }
  }
  return map;
}
