import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Image as SvgImage, Line, Rect, Text as SvgText } from 'react-native-svg';
import type { Appointment } from '../lib/dashboard';
import { fallbackGuide, fetchHospitalGuide, floorLabel, matchDepartment, normalizeDepartment, type BlockGroup, type GuideEntry } from '../lib/hospital-guide';
import { destinationKey, findIndoorRoute, routeSteps, type IndoorMap } from '../lib/indoor-routing';
import { buildDemoMap, destinationInfo, verifiedIndoorMap, wayfindingEntries } from '../lib/malatya-wayfinding';
import DashboardIcon from './DashboardIcon';

const campus = require('../assets/maps/malatya-campus.jpg');
const colors = { ink: '#172552', accent: '#414DD2', pale: '#E9EDFF', muted: '#51627C', line: '#D9E3F0' };

function Button({ label, onPress, primary, selected, disabled }: {
  label: string; onPress: () => void; primary?: boolean; selected?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.button, primary && s.primary, selected && s.selected, (pressed || disabled) && s.dim]}>
      <Text style={[s.buttonText, primary && s.primaryText]}>{label}</Text>
    </Pressable>
  );
}

function CampusPlan() {
  const [overview, setOverview] = useState(false);
  return (
    <>
      <Text style={s.body}>Poliklinik girişi, krokide K blok önündeki yuvarlak araç dönüş alanında işaretli.</Text>
      <View style={[s.canvas, overview && s.overview]}>
        <Svg width="100%" height="100%" viewBox={overview ? '0 0 1742 2000' : '710 1360 730 525'}
          accessible accessibilityLabel="Yerleşke krokisi. İşaret, K blok önündeki poliklinik girişini gösteriyor.">
          <SvgImage href={campus} x={0} y={0} width={1742} height={2000} />
          <Circle cx={1074} cy={1779} r={overview ? 69 : 54} fill="#414DD223" stroke={colors.accent} strokeWidth={overview ? 12 : 7} />
        </Svg>
      </View>
      <Button label={overview ? 'Girişe yakınlaş' : 'Tüm yerleşkeyi göster'} onPress={() => setOverview(value => !value)} />
    </>
  );
}

type Route = NonNullable<ReturnType<typeof findIndoorRoute>>;

function RoutePlan({ map, route, step, demo }: { map: IndoorMap; route: Route; step: ReturnType<typeof routeSteps>[number]; demo: boolean }) {
  const { floor } = step.point;
  const points = new Map(map.points.filter(point => point.floor === floor).map(point => [point.id, point]));
  const doors = new Set(Object.values(map.destinations));
  const legs = route.legs.filter(leg => leg.kind === 'walk' && leg.from.floor === floor);
  return (
    <View style={s.canvas}>
      <Svg width="100%" height="100%" viewBox="0 0 360 261" accessible
        accessibilityLabel={`${floorLabel(floor)} rota çizimi. ${step.text}`}>
        <Rect x={7} y={8} width={346} height={245} rx={14} fill="#F5F7FD" stroke="#D8E2F1" />
        {demo ? <>
          <Rect x={17} y={46} width={145} height={29} rx={6} fill="#E6EBFF" />
          <Rect x={198} y={46} width={145} height={29} rx={6} fill="#E6EBFF" />
          <SvgText x={89} y={64} textAnchor="middle" fill={colors.muted} fontSize={11}>A–B–C</SvgText>
          <SvgText x={270} y={64} textAnchor="middle" fill={colors.muted} fontSize={11}>D–E–F</SvgText>
        </> : null}
        {map.links.filter(link => link.kind === 'walk' && !doors.has(link.from) && !doors.has(link.to)).map(link => {
          const from = points.get(link.from);
          const to = points.get(link.to);
          return from && to ? <Line key={`${link.from}/${link.to}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
            stroke="#DBE5F3" strokeWidth={16} strokeLinecap="round" /> : null;
        })}
        {legs.map(({ from, to }) => <Line key={`${from.id}/${to.id}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
          stroke={colors.accent} strokeWidth={5} strokeLinecap="round" />)}
        {[...points.values()].filter(point => point.label && !doors.has(point.id)).map(point => (
          <Circle key={point.id} cx={point.x} cy={point.y} r={5} fill="#FFF" stroke={colors.muted} strokeWidth={2} />
        ))}
        {[...points.values()].filter(point => point.label && !doors.has(point.id)).map(point => (
          <SvgText key={point.id} x={Math.min(315, point.x)} y={point.y + 16} textAnchor="middle" fill={colors.muted} fontSize={9}>{point.label}</SvgText>
        ))}
        {route.target.floor === floor ? (
          <Circle cx={route.target.x} cy={route.target.y} r={8} fill="#07806A" stroke="#FFF" strokeWidth={2} />
        ) : null}
        <SvgText x={180} y={33} textAnchor="middle" fill={colors.ink} fontSize={13} fontWeight="700">{floorLabel(floor)}</SvgText>
        <Circle cx={step.point.x} cy={step.point.y} r={12} fill="none" stroke={colors.accent} strokeWidth={2.5} />
      </Svg>
    </View>
  );
}

function RouteGuide({ map, destination, demo }: { map: IndoorMap; destination: GuideEntry; demo: boolean }) {
  const [start, setStart] = useState(map.starts[0]);
  const [avoidStairs, setAvoidStairs] = useState(true);
  const [stepIndex, setStepIndex] = useState(0);
  const target = map.destinations[destinationKey(destination)];
  const route = findIndoorRoute(map, start, target, avoidStairs);
  const steps = route ? routeSteps(route) : [];
  const step = steps[stepIndex];
  return (
    <>
      {demo ? <Text style={s.warning}>Şematik rota · Koridor ve kat geçişlerini temsil eder.</Text> : null}
      <Text style={s.label}>Başlangıç noktanı seç</Text>
      <View style={s.row}>
        {map.starts.map(id => <Button key={id} label={map.points.find(point => point.id === id)?.label ?? id}
          selected={id === start} onPress={() => { setStart(id); setStepIndex(0); }} />)}
        <Button label="Merdivensiz rota" selected={avoidStairs} onPress={() => { setAvoidStairs(!avoidStairs); setStepIndex(0); }} />
      </View>
      {route && step ? (
        <>
          <RoutePlan map={map} route={route} step={step} demo={demo} />
          <View style={s.step} accessibilityLiveRegion="polite">
            <Text style={s.label}>Adım {stepIndex + 1}/{steps.length} · {floorLabel(step.point.floor)}</Text>
            <Text style={s.stepText}>{step.text}</Text>
          </View>
          <View style={s.row}>
            <Button label="Önceki adım" disabled={stepIndex === 0} onPress={() => setStepIndex(stepIndex - 1)} />
            <Button label="Sonraki adım" primary disabled={stepIndex === steps.length - 1} onPress={() => setStepIndex(stepIndex + 1)} />
          </View>
        </>
      ) : <Text style={s.body}>Bu başlangıç noktası ve tercihle ulaşılabilen bir rota bulunamadı.</Text>}
    </>
  );
}

export default function CompactHospitalMap({ appointment }: { appointment?: Appointment }) {
  const [entries, setEntries] = useState(fallbackGuide);
  const [offline, setOffline] = useState(false);
  const [query, setQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [group, setGroup] = useState<BlockGroup | null>(null);
  const [floor, setFloor] = useState<number | null>(null);
  const [destination, setDestination] = useState<GuideEntry | null>(null);
  const [showCampus, setShowCampus] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [linkError, setLinkError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    const timeout = setTimeout(() => controller.abort(), 10000);
    fetchHospitalGuide(controller.signal).then(rows => { if (mounted) setEntries(rows); })
      .catch(() => { if (mounted) setOffline(true); }).finally(() => clearTimeout(timeout));
    return () => { mounted = false; clearTimeout(timeout); controller.abort(); };
  }, []);

  const directory = useMemo(() => wayfindingEntries(entries), [entries]);
  const demoMap = useMemo(() => {
    if (!showDemo || !destination) return null;
    const present = directory.some(row => destinationKey(row) === destinationKey(destination));
    return buildDemoMap(present ? directory : [...directory, destination]);
  }, [directory, destination, showDemo]);
  const search = normalizeDepartment(query);
  const availableFloors = [...new Set(directory.filter(entry => !group || entry.block_group === group).map(entry => entry.floor))].sort((a, b) => a - b);
  const results = directory.filter(entry => (!group || entry.block_group === group) && (floor === null || entry.floor === floor)
    && [entry.name, ...entry.aliases].some(name => normalizeDepartment(name).includes(search)))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr') || a.floor - b.floor);
  const appointmentMatches = appointment ? matchDepartment(directory, appointment.clinic) : [];
  const info = destination ? destinationInfo(destination) : null;
  const verified = destination && !info?.conflict && verifiedIndoorMap.starts.length > 0 && Boolean(verifiedIndoorMap.destinations[destinationKey(destination)]);

  function choose(entry: GuideEntry) {
    Keyboard.dismiss();
    setDestination(entry);
    setShowDemo(false);
    setLinkError(false);
  }

  function closePanel() {
    if (showCampus) setShowCampus(false);
    else if (showDemo) setShowDemo(false);
    else setDestination(null);
  }

  return (
    <View style={s.screen}>
      <View style={s.header}>
        <View style={s.icon}><DashboardIcon name="map" color={colors.accent} /></View>
        <View style={s.flex}><Text style={s.title}>Hastane yol tarifi</Text><Text style={s.caption}>Malatya Eğitim ve Araştırma Hastanesi</Text></View>
      </View>
      <View style={s.search}>
        <DashboardIcon name="search" color={colors.muted} size={19} />
        <TextInput value={query} onChangeText={setQuery} style={s.input} autoCorrect={false} placeholder="Poliklinik veya bölüm ara"
          placeholderTextColor={colors.muted} accessibilityLabel="Poliklinik veya bölüm ara" />
        {query ? <Button label="Temizle" onPress={() => setQuery('')} /> : null}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        {!query.trim() ? (
          <>
            {appointmentMatches.length === 1 ? <Button label={`Randevuma git · ${appointmentMatches[0].name}`} primary onPress={() => choose(appointmentMatches[0])} /> : null}
            <Button label="Yerleşke krokisini aç" onPress={() => { Keyboard.dismiss(); setShowCampus(true); }} />
          </>
        ) : null}
        <Button label={filtersOpen ? 'Blok ve kat filtrelerini gizle' : group || floor !== null ? 'Blok ve kat filtrelerini düzenle' : 'Blok veya kata göre filtrele'}
          selected={Boolean(group) || floor !== null} onPress={() => setFiltersOpen(!filtersOpen)} />
        {filtersOpen ? (
          <View style={s.step}>
            <Text style={s.label}>Blok grubu</Text>
            <View style={s.row}>
              <Button label="Tümü" selected={!group} onPress={() => { setGroup(null); setFloor(null); }} />
              <Button label="A–B–C" selected={group === 'ABC'} onPress={() => { setGroup('ABC'); setFloor(null); }} />
              <Button label="D–E–F" selected={group === 'DEF'} onPress={() => { setGroup('DEF'); setFloor(null); }} />
            </View>
            <Text style={s.label}>Kat</Text>
            <View style={s.row}>
              <Button label="Tümü" selected={floor === null} onPress={() => setFloor(null)} />
              {availableFloors.map(level => <Button key={level} label={floorLabel(level)} selected={floor === level} onPress={() => setFloor(level)} />)}
            </View>
          </View>
        ) : null}
        <View style={s.list}>
          {results.map(entry => (
            <Pressable key={entry.id} onPress={() => choose(entry)} accessibilityRole="button" style={({ pressed }) => [s.result, pressed && s.dim]}>
              <DashboardIcon name="pin" color={colors.accent} size={18} />
              <View style={s.flex}><Text style={s.label}>{entry.name}</Text><Text style={s.caption}>{destinationInfo(entry).location}</Text></View>
              <Text style={s.chevron}>›</Text>
            </Pressable>
          ))}
          {!results.length ? <Text style={s.empty}>Aramaya ve filtrelere uyan bir bölüm bulunamadı.</Text> : null}
        </View>
        {offline ? <Text style={s.caption}>Kayıtlı bölüm listesi gösteriliyor.</Text> : null}
      </ScrollView>

      <Modal visible={Boolean(destination) || showCampus} animationType="slide" onRequestClose={closePanel}>
        <SafeAreaView style={s.modal}>
          <View style={s.header}>
            <View style={s.flex}><Text style={s.title}>{showCampus ? 'Yerleşke krokisi' : destination?.name}</Text>
              {!showCampus && info ? <Text style={s.caption}>{info.location}</Text> : null}</View>
            <Button label={showDemo || (destination && showCampus) ? 'Geri' : 'Kapat'} onPress={closePanel} />
          </View>
          <ScrollView key={showCampus ? 'campus' : showDemo ? 'demo' : 'details'} contentContainerStyle={s.content}>
            {showCampus ? <CampusPlan /> : destination && info ? (
              <>
                {verified || demoMap ? <RouteGuide key={destinationKey(destination)} map={demoMap ?? verifiedIndoorMap} destination={destination} demo={Boolean(demoMap)} /> : (
                  <>
                    <View style={s.step}>
                      <Text style={s.label}>Hastanede nasıl bulurum?</Text>
                      <Text style={s.body}>Dışarıdaysan krokideki K blok önü poliklinik girişini bul.</Text>
                      <Text style={s.body}>{info.conflict ?? `Bina içinde tabelalarda ${info.location.replace(' · ', ', ')} bilgisini ara. ${destination.name} için girişte görevliye oda veya kayıt noktasını sorabilirsin.`}</Text>
                      <Text style={s.caption}>Koridor ve oda konumu için saha doğrulaması gerekiyor.</Text>
                    </View>
                    <Button label="Krokide girişi göster" primary onPress={() => setShowCampus(true)} />
                    <View style={s.row}>
                      {info.sources.map((url, index) => <Button key={url} label={info.sources.length === 1 ? 'Hastanenin sayfası' : index === 0 ? 'Ulaşım sayfası' : 'Klinik sayfası'}
                        onPress={() => { setLinkError(false); Linking.openURL(url).catch(() => setLinkError(true)); }} />)}
                    </View>
                    {linkError ? <Text style={s.caption}>Hastanenin sayfası açılamadı.</Text> : null}
                    <Button label="Rotayı göster" onPress={() => setShowDemo(true)} />
                  </>
                )}
              </>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, paddingTop: 10, gap: 12 },
  modal: { flex: 1, backgroundColor: '#F4F7FC', paddingHorizontal: 16, paddingTop: 12 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 3 },
  icon: { backgroundColor: colors.pale, padding: 10, borderRadius: 14 },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  caption: { fontSize: 13, lineHeight: 19, color: colors.muted },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#FFF', borderWidth: 1, borderColor: colors.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 3 },
  input: { flex: 1, minHeight: 44, fontSize: 15, color: colors.ink },
  content: { gap: 12, paddingTop: 6, paddingBottom: 20 },
  list: { backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  empty: { padding: 15, color: colors.muted },
  chevron: { fontSize: 24, color: colors.accent },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#FFF', borderWidth: 1, borderColor: colors.line, borderRadius: 10 },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  selected: { backgroundColor: colors.pale, borderColor: colors.accent },
  buttonText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  primaryText: { color: '#FFF' },
  dim: { opacity: 0.45 },
  canvas: { height: 244, overflow: 'hidden', backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  overview: { height: 390 },
  step: { gap: 8, backgroundColor: colors.pale, padding: 16, borderRadius: 14 },
  stepText: { fontSize: 17, lineHeight: 24, color: colors.ink, fontWeight: '700' },
  warning: { color: '#714003', backgroundColor: '#FFF2D6', padding: 12, borderRadius: 10, fontWeight: '700' },
});
