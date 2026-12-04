const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const modules = new Map();
function load(name) {
  if (modules.has(name)) return modules.get(name);
  const exports = {};
  modules.set(name, exports);
  const source = fs.readFileSync(require.resolve(`../lib/${name}.ts`), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  vm.runInNewContext(outputText, { exports, require: relative => load(relative.slice(2)) });
  return exports;
}

const { fallbackGuide, matchDepartment } = load('hospital-guide');
const { destinationKey, findIndoorRoute, routeSteps } = load('indoor-routing');
const { buildDemoMap, destinationInfo, verifiedIndoorMap, wayfindingEntries } = load('malatya-wayfinding');
const entries = wayfindingEntries(fallbackGuide);
const demo = buildDemoMap(entries);
const entry = name => matchDepartment(entries, name)[0];
const target = name => demo.destinations[destinationKey(entry(name))];

test('campus overlay uses the original JPEG dimensions', () => {
  const jpg = fs.readFileSync(require.resolve('../assets/maps/malatya-campus.jpg'));
  assert.equal(jpg.readUInt16BE(0), 0xffd8);
  const plan = fs.readFileSync(require.resolve('../components/CompactHospitalMap.tsx'), 'utf8');
  const image = /<SvgImage\s+href=\{campus\}[^>]*width=\{(\d+)\}[^>]*height=\{(\d+)\}/.exec(plan);
  assert.ok(image);
  for (let offset = 2; offset < jpg.length; offset += 2 + jpg.readUInt16BE(offset + 2)) {
    if ([0xffc0, 0xffc1, 0xffc2].includes(jpg.readUInt16BE(offset))) {
      assert.equal(jpg.readUInt16BE(offset + 7), Number(image[1]));
      assert.equal(jpg.readUInt16BE(offset + 5), Number(image[2]));
      return;
    }
  }
  assert.fail('JPEG size marker missing');
});

test('every listed demo destination is reachable from each entry with stairs excluded', () => {
  assert.ok(demo.starts.length > 1);
  for (const start of demo.starts) {
    for (const destination of entries) {
      const route = findIndoorRoute(demo, start, demo.destinations[destinationKey(destination)], true);
      assert.equal(route.start.id, start);
      assert.equal(route.target.label, destination.name);
      assert.equal(route.target.floor, destination.floor);
      assert.ok(route.legs.every(leg => leg.kind !== 'stairs'));
    }
  }
  const laboratories = matchDepartment(entries, 'Laboratuvar');
  assert.equal(laboratories.length, 2);
  assert.notEqual(demo.destinations[destinationKey(laboratories[0])], demo.destinations[destinationKey(laboratories[1])]);
});

test('route steps preserve the correct travel direction and floor on each end', () => {
  const start = demo.starts[0];
  const ground = findIndoorRoute(demo, start, target('Kardiyoloji'), true);
  assert.ok(ground.legs.every(leg => leg.kind === 'walk'));
  assert.ok(routeSteps(ground).some(step => /Sola dön|Sağa dön/.test(step.text)));
  const upper = routeSteps(findIndoorRoute(demo, start, target('KBB'), true));
  assert.ok(upper.some(step => step.point.floor === 0 && /2\. kat seviyesine çık/.test(step.text)));
  assert.equal(upper.at(-1).point.floor, 2);
  const basement = routeSteps(findIndoorRoute(demo, start, target('İç Hastalıkları'), true));
  assert.ok(basement.some(step => /bodrum kat seviyesine in/.test(step.text)));
  assert.equal(basement.at(-1).point.floor, -1);
});

test('the solver picks the cheaper valid path and rejects a stairs-only option when requested', () => {
  const points = [
    { id: 'start', floor: 0, x: 0, y: 0 }, { id: 'lift', floor: 0, x: 5, y: 0 },
    { id: 'target', floor: 1, x: 5, y: 0 },
  ];
  const stairs = { from: 'start', to: 'target', kind: 'stairs', cost: 1 };
  const map = { points, starts: ['start'], destinations: {}, links: [stairs,
    { from: 'start', to: 'lift', kind: 'walk', cost: 5 }, { from: 'lift', to: 'target', kind: 'lift', cost: 2 },
    { from: 'start', to: 'target', kind: 'walk', cost: 0.5 },
  ] };
  assert.equal(findIndoorRoute(map, 'start', 'target').legs[0].kind, 'stairs');
  assert.equal(findIndoorRoute(map, 'start', 'target', true).legs.at(-1).kind, 'lift');
  assert.equal(findIndoorRoute({ ...map, links: [stairs] }, 'start', 'target', true), null);
  assert.equal(findIndoorRoute(map, 'start', 'unknown', true), null);
});

test('demo door coordinates are stable across directory order', () => {
  const reordered = buildDemoMap([...entries].reverse());
  for (const { id, x, y } of demo.points) {
    const other = reordered.points.find(point => point.id === id);
    assert.equal(other.x, x);
    assert.equal(other.y, y);
  }
});

test('published locations and disagreements stay independent from the demo graph', () => {
  assert.match(destinationInfo(entry('İç Hastalıkları')).location, /^E Blok/);
  assert.match(destinationInfo(entry('İntaniye')).location, /^F Blok/);
  assert.match(destinationInfo(entry('Endokrinoloji')).location, /^A Blok/);
  assert.match(destinationInfo(entry('Kardiyoloji')).location, /^A–B–C blokları/);
  assert.equal(entry('Tıbbi Onkoloji').name, 'Onkoloji');
  assert.equal(entry('Plastik, Rekonstrüktif ve Estetik Cerrahi').name, 'Plastik Cerrahi');
  assert.equal(destinationInfo(entry('Genel Cerrahi')).sources.length, 2);
  assert.match(destinationInfo(entry('Genel Cerrahi')).conflict, /D–E–F.+A–B–C/);
  assert.equal(verifiedIndoorMap.destinations[destinationKey(entry('Kardiyoloji'))], undefined);
});
