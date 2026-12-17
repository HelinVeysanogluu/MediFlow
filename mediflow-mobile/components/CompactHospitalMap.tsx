import { memo, useEffect, useMemo, useState } from 'react';
import { Keyboard, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Image as SvgImage } from 'react-native-svg';
import type { Appointment } from '../lib/dashboard';
import { fallbackGuide, fetchHospitalGuide, floorLabel, matchDepartment, normalizeDepartment, type BlockGroup, type GuideEntry } from '../lib/hospital-guide';
import { destinationKey } from '../lib/indoor-routing';
import { buildDemoMap, destinationInfo, verifiedIndoorMap, wayfindingEntries } from '../lib/malatya-wayfinding';
import DashboardIcon from './DashboardIcon';
import CampusTravel from './CampusTravel';
import BrandGradient from './BrandGradient';
import RouteGuide from './IndoorRouteGuide';
import { cardShadow, raisedCardShadow, theme } from '../lib/theme';

const campus = require('../assets/maps/malatya-campus.jpg');
const colors = { ink: theme.ink, accent: theme.accent, pale: theme.lavender, muted: theme.muted, line: theme.border };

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

let cachedGuideEntries: GuideEntry[] | null = null;

function CompactHospitalMap({ appointment }: { appointment?: Appointment }) {
  const [entries, setEntries] = useState(cachedGuideEntries ?? fallbackGuide);
  const [offline, setOffline] = useState(false);
  const [query, setQuery] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [group, setGroup] = useState<BlockGroup | null>(null);
  const [floor, setFloor] = useState<number | null>(null);
  const [destination, setDestination] = useState<GuideEntry | null>(null);
  const [showCampus, setShowCampus] = useState(false);
  const [showTravel, setShowTravel] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [linkError, setLinkError] = useState(false);

  useEffect(() => {
    if (cachedGuideEntries) return;
    const controller = new AbortController();
    let mounted = true;
    const timeout = setTimeout(() => controller.abort(), 10000);
    fetchHospitalGuide(controller.signal).then(rows => {
      cachedGuideEntries = rows;
      if (mounted) setEntries(rows);
    })
      .catch(() => { if (mounted) setOffline(true); }).finally(() => clearTimeout(timeout));
    return () => { mounted = false; clearTimeout(timeout); controller.abort(); };
  }, []);

  const directory = useMemo(() => wayfindingEntries(entries), [entries]);
  const demoMap = useMemo(() => {
    if (!showDemo || !destination) return null;
    const present = directory.some(row => destinationKey(row) === destinationKey(destination));
    return buildDemoMap(present ? directory : [...directory, destination]);
  }, [directory, destination, showDemo]);
  const search = useMemo(() => normalizeDepartment(query), [query]);
  const availableFloors = useMemo(
    () => [...new Set(directory.filter(entry => !group || entry.block_group === group).map(entry => entry.floor))].sort((a, b) => a - b),
    [directory, group],
  );
  const results = useMemo(
    () => directory.filter(entry => (!group || entry.block_group === group) && (floor === null || entry.floor === floor)
      && [entry.name, ...entry.aliases].some(name => normalizeDepartment(name).includes(search)))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr') || a.floor - b.floor),
    [directory, group, floor, search],
  );
  const appointmentMatches = useMemo(() => (appointment ? matchDepartment(directory, appointment.clinic) : []), [appointment, directory]);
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
    else if (showTravel) setShowTravel(false);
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
            <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setShowTravel(true); }}
              style={({ pressed }) => [s.travelCard, pressed && s.dim]}>
              <BrandGradient dark />
              <View style={s.travelIcon}><DashboardIcon name="pin" color={theme.white} size={23} /></View>
              <View style={s.flex}>
                <Text style={s.travelTitle}>Hastaneye yol tarifi</Text>
                <Text style={s.travelCaption}>Konumundan Merkez Kampüs’e</Text>
              </View>
              <DashboardIcon name="arrow" color={theme.white} size={20} />
            </Pressable>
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

      <Modal visible={Boolean(destination) || showCampus || showTravel} animationType="slide" onRequestClose={closePanel}>
        <SafeAreaView style={s.modal}>
          <View style={s.header}>
            <View style={s.flex}><Text style={s.title}>{showCampus ? 'Yerleşke krokisi' : showTravel ? 'Hastaneye yol tarifi' : destination?.name}</Text>
              {!showCampus && !showTravel && info ? <Text style={s.caption}>{info.location}</Text> : null}</View>
            <Button label={showDemo || (showCampus && (destination || showTravel)) || (showTravel && destination) ? 'Geri' : 'Kapat'} onPress={closePanel} />
          </View>
          <ScrollView key={showTravel ? 'travel' : showCampus ? 'campus' : showDemo ? 'demo' : 'details'} contentContainerStyle={s.content}>
            {showTravel ? <View style={showCampus ? s.hidden : undefined}><CampusTravel onShowEntrance={() => setShowCampus(true)} /></View> : null}
            {showCampus ? <CampusPlan /> : !showTravel && destination && info ? (
              <>
                {verified || demoMap ? <RouteGuide key={destinationKey(destination)} map={demoMap ?? verifiedIndoorMap} destination={destination} demo={Boolean(demoMap)} /> : (
                  <>
                    <View style={s.step}>
                      <Text style={s.label}>Hastanede nasıl bulurum?</Text>
                      <Text style={s.body}>Dışarıdaysan krokideki K blok önü poliklinik girişini bul.</Text>
                      <Text style={s.body}>{info.conflict ?? `Bina içinde tabelalarda ${info.location.replace(' · ', ', ')} bilgisini ara. ${destination.name} için girişte görevliye oda veya kayıt noktasını sorabilirsin.`}</Text>
                      <Text style={s.caption}>Koridor ve oda konumu için saha doğrulaması gerekiyor.</Text>
                    </View>
                    <Button label="Rotayı göster" primary onPress={() => setShowDemo(true)} />
                    <Button label="Hastaneye yol tarifi" onPress={() => setShowTravel(true)} />
                    <View style={s.row}>
                      {info.sources.map((url, index) => <Button key={url} label={info.sources.length === 1 ? 'Hastanenin sayfası' : index === 0 ? 'Ulaşım sayfası' : 'Klinik sayfası'}
                        onPress={() => { setLinkError(false); Linking.openURL(url).catch(() => setLinkError(true)); }} />)}
                    </View>
                    {linkError ? <Text style={s.caption}>Hastanenin sayfası açılamadı.</Text> : null}
                    <Button label="Krokide girişi göster" onPress={() => setShowCampus(true)} />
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

export default memo(CompactHospitalMap);

const s = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 16, paddingTop: 10, gap: 12 },
  modal: { flex: 1, backgroundColor: theme.background, paddingHorizontal: 17, paddingTop: 12 },
  travelCard: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 15, minHeight: 77, overflow: 'hidden', borderRadius: 20, backgroundColor: theme.navy, borderWidth: 1, borderColor: '#5A4883', boxShadow: raisedCardShadow },
  travelIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#FFFFFF21', alignItems: 'center', justifyContent: 'center' },
  travelTitle: { fontSize: 17, fontWeight: '800', color: theme.white },
  travelCaption: { fontSize: 13, lineHeight: 19, color: '#E9DCFF' },
  flex: { flex: 1 },
  hidden: { display: 'none' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 3 },
  icon: { backgroundColor: colors.pale, padding: 10, borderRadius: 14 },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  caption: { fontSize: 13, lineHeight: 19, color: colors.muted },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: theme.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 17, paddingHorizontal: 12, paddingVertical: 3 },
  input: { flex: 1, minHeight: 44, fontSize: 15, color: colors.ink },
  content: { gap: 12, paddingTop: 6, paddingBottom: 20 },
  list: { backgroundColor: theme.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', boxShadow: cardShadow },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  empty: { padding: 15, color: colors.muted },
  chevron: { fontSize: 24, color: colors.accent },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, backgroundColor: theme.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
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
