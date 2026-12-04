import { floorLabel, normalizeDepartment, type GuideEntry } from './hospital-guide';

export type RoutePoint = {
  id: string;
  floor: number;
  x: number;
  y: number;
  label?: string;
};

export type RouteLink = {
  from: string;
  to: string;
  kind: 'walk' | 'lift' | 'stairs';
  cost: number;
};

export type IndoorMap = {
  points: RoutePoint[];
  links: RouteLink[];
  starts: string[];
  destinations: Record<string, string>;
};

export type RouteLeg = { from: RoutePoint; to: RoutePoint; kind: RouteLink['kind'] };
export type RouteStep = { point: RoutePoint; text: string };

export function destinationKey(entry: GuideEntry) {
  return `${entry.block_group}/${entry.floor}/${normalizeDepartment(entry.name)}`;
}

export function findIndoorRoute(map: IndoorMap, startId: string, targetId: string, avoidStairs = false) {
  const points = new Map(map.points.map(point => [point.id, point]));
  const start = points.get(startId);
  const target = points.get(targetId);
  if (!start || !target) return null;

  const neighbors = new Map(map.points.map(point => [point.id, [] as (RouteLeg & { cost: number })[]]));
  for (const link of map.links) {
    const from = points.get(link.from);
    const to = points.get(link.to);
    if (!from || !to || !Number.isFinite(link.cost) || link.cost <= 0) continue;
    if ((link.kind === 'walk') !== (from.floor === to.floor)) continue;
    if (avoidStairs && link.kind === 'stairs') continue;
    neighbors.get(from.id)?.push({ from, to, kind: link.kind, cost: link.cost });
    neighbors.get(to.id)?.push({ from: to, to: from, kind: link.kind, cost: link.cost });
  }

  const costs = new Map([[start.id, 0]]);
  const previous = new Map<string, RouteLeg>();
  const pending = new Set([start.id]);
  while (pending.size) {
    const current = [...pending].reduce((best, id) => costs.get(id)! < costs.get(best)! ? id : best);
    if (current === target.id) break;
    pending.delete(current);
    for (const leg of neighbors.get(current) ?? []) {
      const cost = costs.get(current)! + leg.cost;
      if (cost >= (costs.get(leg.to.id) ?? Infinity)) continue;
      costs.set(leg.to.id, cost);
      previous.set(leg.to.id, leg);
      pending.add(leg.to.id);
    }
  }
  if (!costs.has(target.id)) return null;

  const legs: RouteLeg[] = [];
  for (let leg = previous.get(target.id); leg; leg = previous.get(leg.from.id)) legs.push(leg);
  legs.reverse();
  return { start, target, legs };
}

function turn(incoming: RouteLeg, outgoing: RouteLeg) {
  const a = { x: incoming.to.x - incoming.from.x, y: incoming.to.y - incoming.from.y };
  const b = { x: outgoing.to.x - outgoing.from.x, y: outgoing.to.y - outgoing.from.y };
  const angle = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
  if (Math.abs(angle) < Math.PI / 8) return null;
  return angle > 0 ? 'Sağa dön' : 'Sola dön';
}

export function routeSteps(route: NonNullable<ReturnType<typeof findIndoorRoute>>): RouteStep[] {
  const steps: RouteStep[] = [];
  const { legs, start, target } = route;
  if (legs.length) steps.push({ point: start, text: `${start.label ?? floorLabel(start.floor)} noktasından başla.` });
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const incoming = legs[i - 1];
    if (leg.kind === 'walk') {
      if (!incoming || incoming.kind !== 'walk') {
        steps.push({ point: leg.from, text: 'Koridoru takip et.' });
      } else {
        const direction = turn(incoming, leg);
        if (direction) steps.push({ point: leg.from, text: `${direction} ve koridoru takip et.` });
      }
      continue;
    }

    let landing = leg.to;
    while (legs[i + 1]?.kind === leg.kind && legs[i + 1].from.label === leg.from.label) {
      landing = legs[++i].to;
    }
    const connector = leg.from.label ?? (leg.kind === 'lift' ? 'Asansör' : 'Merdiven');
    steps.push({ point: leg.from, text: `${connector} ile ${floorLabel(landing.floor).toLocaleLowerCase('tr-TR')} seviyesine ${landing.floor > leg.from.floor ? 'çık' : 'in'}.` });
  }
  steps.push({ point: target, text: `${target.label ?? 'Hedef nokta'} önündesin.` });
  return steps;
}
