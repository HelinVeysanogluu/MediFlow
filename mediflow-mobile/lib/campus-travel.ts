export type TravelMode = 'driving' | 'walking';
export type MapPoint = readonly [latitude: number, longitude: number];
export type CampusRoute = { points: MapPoint[]; distance: number; duration: number };

export const campusPoint: MapPoint = [38.348965, 38.28165];
export const mapBaseUrl = 'https://github.com/HelinVeysanogluu/MediFlow/';
export const mapAttributionLinks = ['https://www.openstreetmap.org/copyright', 'https://www.openstreetmap.org/fixthemap', 'https://routing.openstreetmap.de/about.html'];

const router = 'https://routing.openstreetmap.de';
let lastRequestAt = 0;

function isPoint(value: unknown): value is MapPoint {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
    && Math.abs(value[0]) <= 90 && Math.abs(value[1]) <= 180;
}

export function campusRouteUrl(start: MapPoint, mode: TravelMode) {
  if (!isPoint(start)) throw new Error('Başlangıç konumu geçersiz.');
  const coordinates = [start, campusPoint].map(([lat, lng]) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(';');
  return `${router}/routed-${mode === 'walking' ? 'foot' : 'car'}/route/v1/driving/${coordinates}?geometries=geojson&overview=simplified&generate_hints=false`;
}

export function googleCampusDirections(mode: TravelMode) {
  const destination = 'Malatya Eğitim ve Araştırma Hastanesi, Özalper, Turgut Özal Bulvarı No:4, Malatya';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=${mode}&dir_action=navigate`;
}

export function parseCampusRoute(payload: unknown): CampusRoute {
  if (payload && typeof payload === 'object' && 'code' in payload) {
    if (payload.code === 'NoRoute' || payload.code === 'NoSegment') throw new Error('Bu başlangıçtan hastaneye yol bulunamadı.');
    if (payload.code === 'Ok' && 'routes' in payload && Array.isArray(payload.routes)) {
      const route = payload.routes[0];
      const coordinates: unknown = route?.geometry?.coordinates;
      if (route?.geometry?.type === 'LineString' && Array.isArray(coordinates) && coordinates.length >= 2
        && Number.isFinite(route.distance) && route.distance >= 0 && Number.isFinite(route.duration) && route.duration >= 0) {
        const points: unknown[] = coordinates.map(pair => Array.isArray(pair) ? [pair[1], pair[0]] : null);
        if (points.every(isPoint)) return { points, distance: route.distance, duration: route.duration };
      }
    }
  }
  throw new Error('Rota hizmetinden geçerli bir yol bilgisi alınamadı.');
}

export async function fetchCampusRoute(start: MapPoint, mode: TravelMode, signal: AbortSignal, native: boolean) {
  const url = campusRouteUrl(start, mode);
  const delay = 1000 - (Date.now() - lastRequestAt);
  if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
  if (signal.aborted) throw new Error('Rota isteği sona erdi.');
  lastRequestAt = Date.now();
  const response = await fetch(url, {
    signal,
    headers: native ? { 'User-Agent': `MediFlow/1.0 (+${mapBaseUrl})`, Accept: 'application/json' } : { Accept: 'application/json' },
  }).catch(() => { throw new Error('Rota hizmetine ulaşılamadı. İnternet bağlantını kontrol et.'); });
  if (!response.ok && response.status !== 400) throw new Error('Rota hizmeti şu anda yanıt vermiyor. Tekrar deneyebilirsin.');
  return parseCampusRoute(await response.json().catch(() => null));
}

export function campusMapHtml(start: MapPoint | null, route: CampusRoute | null) {
  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src https://unpkg.com 'unsafe-inline'; style-src https://unpkg.com 'unsafe-inline'; img-src https://tile.openstreetmap.org data:">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>
<style>
html,body,#map{height:100%;margin:0} #map{background:#e9eef7} #status{position:absolute;left:50%;top:45%;transform:translate(-50%,-50%);z-index:1000;background:white;border-radius:8px;padding:10px;font:14px system-ui;color:#172552;text-align:center;} #status[hidden]{display:none}
.leaflet-tooltip{font:600 12px system-ui;border-radius:7px;padding:4px 8px}
</style></head><body><div id="map" aria-label="Hastaneye ulaşım haritası"></div><div id="status" role="status">Harita yükleniyor…</div>
<script>
const message = document.getElementById('status');
if (typeof L === 'undefined') {
  message.textContent = 'Harita yüklenemedi. Google Haritalar bağlantısını kullanabilirsin.';
} else {
  const hospital = ${JSON.stringify(campusPoint)};
  const start = ${JSON.stringify(start)};
  const points = ${JSON.stringify(route?.points ?? [])};
  const map = L.map('map', { scrollWheelZoom: false, attributionControl: false }).setView(hospital, 15);
  L.control.attribution({prefix:'Leaflet'}).addTo(map);
  let tileLoaded = false;
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, attribution:'© <a href="${mapAttributionLinks[0]}" target="_blank" rel="noopener">OpenStreetMap</a> · <a href="${mapAttributionLinks[2]}" target="_blank" rel="noopener">FOSSGIS</a> · <a href="${mapAttributionLinks[1]}" target="_blank" rel="noopener">Haritayı düzelt</a>'});
  tiles.on('tileload', () => { tileLoaded = true; message.hidden = true; });
  tiles.on('tileerror', () => { if (!tileLoaded) message.textContent = 'Harita zemini yüklenemedi.'; });
  tiles.addTo(map);
  L.circleMarker(hospital, {radius:9, color:'#fff', weight:3, fillColor:'#138570', fillOpacity:1}).addTo(map).bindTooltip('Merkez Kampüs', {permanent:true,direction:'top',offset:[0,-8]});
  if (start) L.circleMarker(start, {radius:8,color:'#fff',weight:3,fillColor:'#5935c7',fillOpacity:1}).addTo(map).bindTooltip('Konumun', {direction:'top'});
  if (points.length) {
    const line = L.polyline(points, {color:'#5935c7',weight:5,opacity:0.9}).addTo(map);
    map.fitBounds(line.getBounds().extend(start).extend(hospital), {padding:[35,35],maxZoom:16});
  }
}
</script></body></html>`;
}
