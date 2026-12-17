import { Accuracy, getCurrentPositionAsync, requestForegroundPermissionsAsync } from 'expo-location';
import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { campusMapHtml, fetchCampusRoute, googleCampusDirections, mapAttributionLinks, mapBaseUrl, type CampusRoute, type MapPoint, type TravelMode } from '../lib/campus-travel';
import { cardShadow, theme } from '../lib/theme';

const numberFormat = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
const travelModes = [{ id: 'driving', label: 'Araçla' }, { id: 'walking', label: 'Yürüyerek' }] as const;

async function deviceOrigin(): Promise<MapPoint> {
  const permission = await requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Rota çizmek için telefon ayarlarından konum iznini açabilirsin.');

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const position = await Promise.race([
      getCurrentPositionAsync({ accuracy: Accuracy.Balanced }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error()), 15000); }),
    ]);
    return [position.coords.latitude, position.coords.longitude];
  } catch {
    throw new Error('Konum alınamadı. Konum hizmetlerini kontrol edip tekrar dene.');
  } finally {
    clearTimeout(timer);
  }
}

function Action({ label, run, primary, selected, disabled }: {
  label: string; run: () => void; primary?: boolean; selected?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={run}
      style={({ pressed }) => [s.action, primary && s.primary, selected && s.selected, (pressed || disabled) && s.dim]}>
      <Text style={[s.actionText, primary && s.primaryText]}>{label}</Text>
    </Pressable>
  );
}

function CampusStreetMap({ origin, route }: { origin: MapPoint | null; route: CampusRoute | null }) {
  const html = useMemo(() => campusMapHtml(origin, route), [origin, route]);
  const [loadError, setLoadError] = useState(false);

  function openAttribution(url: string) {
    if (mapAttributionLinks.includes(url)) void Linking.openURL(url).catch(() => setLoadError(true));
  }

  return (
    <View style={s.map}>
      {Platform.OS === 'web' ? createElement('iframe', {
        title: 'Malatya Eğitim ve Araştırma Hastanesine ulaşım haritası', srcDoc: html,
        sandbox: 'allow-scripts allow-popups allow-popups-to-escape-sandbox', style: { width: '100%', height: '100%', border: 0 },
      }) : <WebView originWhitelist={['*']} source={{ html, baseUrl: mapBaseUrl }} applicationNameForUserAgent="MediFlow/1.0"
        accessibilityLabel="Malatya Eğitim ve Araştırma Hastanesine ulaşım haritası" setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={({ url }) => {
          if (url === 'about:blank' || url === mapBaseUrl) return true;
          openAttribution(url);
          return false;
        }}
        onOpenWindow={({ nativeEvent }) => openAttribution(nativeEvent.targetUrl)}
        onError={() => setLoadError(true)} />}
      {loadError ? <Text style={s.mapError}>Harita açılamadı. Google Haritalar bağlantısını kullanabilirsin.</Text> : null}
    </View>
  );
}

export default function CampusTravel({ onShowEntrance }: { onShowEntrance: () => void }) {
  const [mode, setMode] = useState<TravelMode>('driving');
  const [origin, setOrigin] = useState<MapPoint | null>(null);
  const [route, setRoute] = useState<CampusRoute | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => { request.current?.abort(); request.current = null; }, []);

  async function calculate(source: MapPoint | 'device', travelMode = mode) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setMode(travelMode);
    setError(null);
    setOrigin(source === 'device' ? null : source);
    setRoute(null);
    setBusy(source === 'device' ? 'Konum alınıyor…' : 'Rota hesaplanıyor…');
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const start = source === 'device' ? await deviceOrigin() : source;
      if (controller.signal.aborted) return;
      setOrigin(start);
      setBusy('Rota hesaplanıyor…');
      timer = setTimeout(() => controller.abort(), 12000);
      const result = await fetchCampusRoute(start, travelMode, controller.signal, Platform.OS !== 'web');
      if (!controller.signal.aborted) setRoute(result);
    } catch (failure) {
      if (request.current === controller) {
        setError(controller.signal.aborted ? 'Rota isteği zaman aşımına uğradı. Tekrar deneyebilirsin.' :
          failure instanceof Error ? failure.message : 'Rota hesaplanamadı.');
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setBusy(null);
      }
    }
  }

  function selectMode(nextMode: TravelMode) {
    if (nextMode === mode) return;
    if (origin) void calculate(origin, nextMode);
    else setMode(nextMode);
  }

  const distance = route && (route.distance < 1000 ? `${Math.round(route.distance)} m` : `${numberFormat.format(route.distance / 1000)} km`);
  const duration = route && `${Math.max(1, Math.round(route.duration / 60))} dk`;
  return (
    <View style={s.content}>
      <View style={s.destination}>
        <Text style={s.name}>Merkez Kampüs</Text>
        <Text style={s.caption}>Özalper Mah. Turgut Özal Bulvarı No:4, Malatya</Text>
      </View>
      <View style={s.row}>
        {travelModes.map(option => <Action key={option.id} label={option.label} selected={mode === option.id} disabled={Boolean(busy)} run={() => selectMode(option.id)} />)}
      </View>
      <View style={s.row}>
        <Action label="Konumumdan rota çiz" primary disabled={Boolean(busy)} run={() => { void calculate('device'); }} />
      </View>
      {busy ? <View style={s.row} accessibilityLiveRegion="polite"><ActivityIndicator color="#414DD2" /><Text style={s.caption}>{busy}</Text></View> : null}
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
      <CampusStreetMap origin={origin} route={route} />
      {route ? <View style={s.details} accessibilityLiveRegion="polite">
        <Text style={s.detailsTitle}>Konumundan hastaneye</Text>
        <Text style={s.detailsTitle}>{distance} · Yaklaşık {duration}</Text>
        <Text style={s.caption}>Tahmini süreye canlı trafik dahil değildir.</Text>
      </View> : null}
      <Action label="Google Haritalar'da aç" run={() => {
        setError(null);
        void Linking.openURL(googleCampusDirections(mode)).catch(() => setError('Google Haritalar bağlantısı açılamadı.'));
      }} />
      <Action label="Poliklinik girişini göster" run={onShowEntrance} />
    </View>
  );
}

const s = StyleSheet.create({
  content: { gap: 10 },
  destination: { backgroundColor: theme.surface, padding: 15, borderRadius: 18, gap: 4, borderWidth: 1, borderColor: theme.border, boxShadow: cardShadow },
  name: { color: theme.ink, fontSize: 20, fontWeight: '900' },
  caption: { color: theme.muted, fontSize: 13, lineHeight: 19 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  map: { height: 340, overflow: 'hidden', backgroundColor: theme.lavender, borderRadius: 20, borderColor: theme.border, borderWidth: 1, boxShadow: cardShadow },
  mapError: { position: 'absolute', top: '40%', left: 12, right: 12, padding: 10, backgroundColor: '#FFF', color: '#862425', borderRadius: 8, textAlign: 'center' },
  details: { borderRadius: 16, padding: 13, backgroundColor: theme.lavender, gap: 4, borderWidth: 1, borderColor: theme.border, borderTopColor: theme.white, boxShadow: cardShadow },
  detailsTitle: { color: theme.ink, fontSize: 15, fontWeight: '800' },
  action: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 6, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14 },
  actionText: { color: theme.ink, fontSize: 14, fontWeight: '700' },
  primary: { backgroundColor: theme.accent, borderColor: theme.accent, flexGrow: 1 },
  primaryText: { color: '#FFF' },
  selected: { backgroundColor: theme.lavender, borderColor: theme.accent },
  dim: { opacity: 0.45 },
  error: { color: '#862425', fontSize: 14, lineHeight: 20 },
});
