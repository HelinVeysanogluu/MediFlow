const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const exportsObject = {};
const source = fs.readFileSync(require.resolve('../lib/campus-travel.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
vm.runInNewContext(outputText, { exports: exportsObject });

const { campusMapHtml, campusRouteUrl, googleCampusDirections, parseCampusRoute } = exportsObject;
const start = [38.352, 38.291];

test('driving and walking select distinct routing profiles and use longitude first', () => {
  const car = new URL(campusRouteUrl(start, 'driving'));
  const foot = new URL(campusRouteUrl(start, 'walking'));
  assert.match(car.pathname, /^\/routed-car\/route\/v1\/driving\/38\.291000,38\.352000;/);
  assert.match(foot.pathname, /^\/routed-foot\/route\/v1\/driving\/38\.291000,38\.352000;/);
  assert.equal(foot.searchParams.get('geometries'), 'geojson');
  assert.throws(() => campusRouteUrl([91, 0], 'walking'), /geçersiz/);
});

test('route geometries are converted to Leaflet coordinates and invalid or missing routes are rejected', () => {
  const geometry = { type: 'LineString', coordinates: [[38.291, 38.352], [38.28165, 38.348965]] };
  const payload = { code: 'Ok', routes: [{ distance: 1261, duration: 128.2, geometry }] };
  const route = parseCampusRoute(payload);
  assert.equal(route.points[1][0], 38.348965);
  assert.equal(route.points[1][1], 38.28165);
  assert.equal(route.distance, 1261);
  assert.equal(route.duration, 128.2);
  assert.throws(() => parseCampusRoute({ code: 'NoSegment' }), /yol bulunamadı/);
  assert.throws(() => parseCampusRoute({ ...payload, routes: [{ distance: 0, duration: 0, geometry: { ...geometry, coordinates: [[1, 2], [181, 90]] } }] }), /geçerli/);
  const script = campusMapHtml(start, route).match(/<script>([\s\S]+)<\/script>/)[1];
  assert.doesNotThrow(() => new vm.Script(script));
  assert.match(script, /L\.polyline/);
  assert.match(script, /Konumun/);
});

test('Google fallback leaves the starting point to Google Maps and preserves the travel mode', () => {
  const url = new URL(googleCampusDirections('walking'));
  assert.equal(url.hostname, 'www.google.com');
  assert.equal(url.searchParams.has('origin'), false);
  assert.match(url.searchParams.get('destination'), /Malatya Eğitim ve Araştırma Hastanesi/);
  assert.equal(url.searchParams.get('travelmode'), 'walking');
});
