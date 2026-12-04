import { signOut, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AuthButton from '../components/AuthButton';
import DashboardIcon, { type DashboardIconName } from '../components/DashboardIcon';
import HospitalMap from '../components/CompactHospitalMap';
import ProfileEditor from '../components/ProfileEditor';
import useQueueNotifications from '../hooks/useQueueNotifications';
import { dashboardUrl, fetchDashboard, type Appointment, type Dashboard } from '../lib/dashboard';
import { firebaseAuth } from '../lib/firebase-auth';
import { useSession } from '../providers/SessionProvider';

const colors = {
  background: '#E8F3F8',
  navy: '#14194F',
  muted: '#526272',
  accent: '#414CE2',
  tile: '#D6E7F8',
  blue: '#286DAA',
  border: '#D7E1E8',
  white: '#FFFFFF',
};
const dateFormat = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

const tabs = [
  { id: 'home', label: 'Ana Sayfa', icon: 'home' },
  { id: 'appointments', label: 'Randevular', icon: 'calendar' },
  { id: 'map', label: 'Harita', icon: 'map' },
  { id: 'profile', label: 'Profil', icon: 'profile' },
] as const;
const shortcuts = [
  { id: 'queue', label: 'Sıra Takibi', icon: 'queue' },
  { id: 'appointments', label: 'Randevularım', icon: 'calendar' },
  { id: 'map', label: 'Hastane Haritası', icon: 'map' },
  { id: 'notifications', label: 'Bildirimler', icon: 'bell' },
] as const;
type Section = (typeof tabs)[number]['id'] | (typeof shortcuts)[number]['id'];
const titles: Record<Section, string> = {
  home: 'Ana Sayfa', appointments: 'Randevularım', map: 'Hastane Haritası',
  profile: 'Profil', queue: 'Sıra Takibi', notifications: 'Bildirimler',
};
const noticeFilters = [
  { id: 'all', label: 'Tümü', empty: 'Bildirimin bulunmuyor.' },
  { id: 'unread', label: 'Okunmayanlar', empty: 'Okunmamış bildirimin yok.' },
  { id: 'read', label: 'Okunanlar', empty: 'Okundu olarak işaretlenen bildirimin yok.' },
] as const;

function AppointmentDetails({ appointment, color }: { appointment: Appointment; color: string }) {
  return (
    <View style={styles.details}>
      <View style={styles.detailRow}>
        <DashboardIcon name="calendar" size={18} color={color} />
        <Text style={[styles.detailText, { color }]}>{dateFormat.format(new Date(appointment.startsAt))}</Text>
      </View>
      <View style={styles.detailRow}>
        <DashboardIcon name="pin" size={18} color={color} />
        <Text style={[styles.detailText, { color }]}>{appointment.hospital}</Text>
      </View>
    </View>
  );
}

function AppointmentGroup({ title, appointments, emptyMessage }: {
  title: string;
  appointments: Appointment[];
  emptyMessage: string;
}) {
  return (
    <View style={styles.appointmentGroup}>
      <Text style={styles.sectionHeading} accessibilityRole="header">{title}</Text>
      {appointments.length ? appointments.map((appointment) => (
        <View key={appointment.id} style={styles.panel}>
          <Text style={styles.panelTitle}>{appointment.clinic}</Text>
          <AppointmentDetails appointment={appointment} color={colors.muted} />
        </View>
      )) : <View style={styles.panel}><Text style={styles.panelText}>{emptyMessage}</Text></View>}
    </View>
  );
}

function Shortcut({ label, icon, onPress }: { label: string; icon: DashboardIconName; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
      <View style={styles.iconTile}><DashboardIcon name={icon} size={24} color={colors.accent} /></View>
      <Text style={styles.shortcutText}>{label}</Text>
    </Pressable>
  );
}

function PatientDashboard({ user }: { user: User }) {
  const [section, setSection] = useState<Section>('home');
  const [snapshot, setSnapshot] = useState<{ data: Dashboard; receivedAt: number } | null>(null);
  const [loading, setLoading] = useState(Boolean(dashboardUrl));
  const [error, setError] = useState(false);
  const refreshDashboard = useRef<((manual?: boolean) => Promise<void>) | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [displayName, setDisplayName] = useState(user.displayName ?? '');
  const [noticeFilter, setNoticeFilter] = useState<(typeof noticeFilters)[number]>(noticeFilters[0]);
  const openNotifications = useCallback(() => setSection('notifications'), []);
  const reminders = useQueueNotifications(user.uid, error ? undefined : snapshot?.data.queue, snapshot?.data.notifications ?? [], openNotifications);
  const notices = reminders.notices.filter(notice => noticeFilter.id === 'all' || notice.read === (noticeFilter.id === 'read'));

  useEffect(() => {
    const url = dashboardUrl;
    if (!url) return;
    const endpoint = url;
    const refreshInterval = 10000;
    let pending: AbortController | null = null;
    let foreground = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

    function cancelRequest() {
      const request = pending;
      pending = null;
      request?.abort();
    }

    async function loadDashboard(manual = false) {
      if (!foreground || pending) return;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      pending = controller;
      if (manual) {
        setError(false);
        setLoading(true);
      }
      try {
        const token = await user.getIdToken();
        if (controller.signal.aborted) throw new Error('İstek zaman aşımına uğradı.');
        const result = await fetchDashboard(endpoint, token, controller.signal);
        if (pending === controller) {
          setSnapshot({ data: result, receivedAt: Date.now() });
          setError(false);
        }
      } catch {
        if (pending === controller) setError(true);
      } finally {
        clearTimeout(timeout);
        if (pending === controller) {
          pending = null;
          setLoading(false);
        }
      }
    }

    refreshDashboard.current = loadDashboard;
    void loadDashboard();
    const interval = refreshInterval ? setInterval(() => void loadDashboard(), refreshInterval) : undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      foreground = state === 'active';
      if (foreground) void loadDashboard();
      else cancelRequest();
    });
    return () => {
      refreshDashboard.current = null;
      clearInterval(interval);
      subscription.remove();
      cancelRequest();
    };
  }, [user]);

  useEffect(() => {
    if (section === 'home') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSection('home');
      return true;
    });
    return () => subscription.remove();
  }, [section]);

  function refresh() {
    void refreshDashboard.current?.(true);
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(false);
    try {
      await signOut(firebaseAuth);
    } catch {
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  }

  const data = snapshot?.data;
  const upcoming = snapshot?.data.appointments.find((appointment) => Date.parse(appointment.startsAt) >= snapshot.receivedAt);
  const dataMessage = loading ? 'Bilgiler yükleniyor…' : error
    ? 'Bilgiler alınamadı. Tekrar deneyebilirsin.'
    : 'Randevu ve sıra bağlantısı henüz kurulmadı.';
  const name = displayName.trim();
  const queue = data?.queue;
  const queueDetails = queue && (
    <View style={styles.queueDetails}>
      <Text style={styles.panelTitle} accessibilityLiveRegion="polite">{queue.status}</Text>
      {queue.status === 'Bekliyor' && queue.peopleAhead !== undefined ? (
        <Text style={styles.panelText}>{queue.peopleAhead === 0 ? 'Önünde kimse yok.' : `Önünde ${queue.peopleAhead} kişi var.`}</Text>
      ) : null}
      {queue.status === 'Bekliyor' ? (
        <Text style={styles.panelText}>
          {queue.estimatedWaitMinutes === undefined ? 'Tahmini süre için henüz yeterli veri yok.'
            : queue.estimatedWaitMinutes === 0 ? 'Tahmini bekleme: 1 dakikadan az'
              : `Tahmini bekleme: ${queue.estimatedWaitMinutes} dk`}
        </Text>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.frame}>
        {section === 'map' ? <HospitalMap appointment={upcoming} /> : null}
        <ScrollView key={section} style={section === 'map' ? { display: 'none' } : undefined} contentContainerStyle={styles.content} nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          refreshControl={dashboardUrl && section !== 'profile' && section !== 'map'
            ? <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.accent} />
            : undefined}>
          {error && data && section !== 'profile' ? (
            <Text style={styles.refreshError} accessibilityLiveRegion="polite">
              Bilgiler yenilenemedi. Son alınan bilgiler gösteriliyor.
            </Text>
          ) : null}
          {section === 'home' ? (
            <>
              <View style={styles.header}>
                <View style={styles.headerText}>
                  <Text style={styles.greeting}>{name ? `Hoş geldin, ${name}` : 'Hoş geldiniz!'}</Text>
                  <Text style={styles.brand} accessibilityRole="header">MediFlow</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Bildirimler, ${reminders.unread} okunmamış`}
                  onPress={() => setSection('notifications')} style={({ pressed }) => [styles.bell, pressed && styles.pressed]}>
                  <DashboardIcon name="bell" color={colors.accent} />
                  {reminders.unread ? <View style={styles.badge}><Text style={styles.badgeText}>{reminders.unread}</Text></View> : null}
                </Pressable>
              </View>

              <View style={styles.hero}>
                <Text style={styles.heroLabel}>Yaklaşan Randevunuz</Text>
                {upcoming ? (
                  <>
                    <Text style={styles.heroTitle}>{upcoming.clinic}</Text>
                    <AppointmentDetails appointment={upcoming} color={colors.white} />
                  </>
                ) : (
                  <View style={styles.heroEmpty}>
                    {loading ? <ActivityIndicator color={colors.white} accessibilityLabel="Bilgiler yükleniyor" /> : null}
                    <Text style={styles.heroMessage} accessibilityLiveRegion="polite">
                      {data ? 'Yaklaşan randevun bulunmuyor.' : dataMessage}
                    </Text>
                  </View>
                )}
                <Pressable accessibilityRole="button" onPress={error ? refresh : () => setSection('queue')}
                  style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}>
                  <Text style={styles.heroButtonText}>{error ? 'Tekrar Dene' : 'Sıramı Takip Et'}</Text>
                  <DashboardIcon name="arrow" size={18} color={colors.navy} />
                </Pressable>
              </View>

              {queueDetails ? (
                <Pressable accessibilityRole="button" onPress={() => setSection('queue')}
                  style={({ pressed }) => [styles.panel, pressed && styles.pressed]}>
                  <Text style={styles.panelText}>Sıra Numaran · {queue?.number}</Text>
                  {queueDetails}
                </Pressable>
              ) : null}

              <Text style={styles.sectionHeading} accessibilityRole="header">Hızlı İşlemler</Text>
              <View style={styles.grid}>
                {shortcuts.map(({ id, label, icon }) => (
                  <View key={id} style={styles.gridCell}>
                    <Shortcut label={label} icon={icon} onPress={() => setSection(id)} />
                  </View>
                ))}
              </View>
            </>
          ) : (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="Ana sayfaya dön" onPress={() => setSection('home')}
                style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
                <DashboardIcon name="back" color={colors.accent} />
                <Text style={styles.link}>Ana Sayfa</Text>
              </Pressable>
              <Text style={styles.pageHeading} accessibilityRole="header">{titles[section]}</Text>
              {section === 'profile' ? (
                <>
                  <ProfileEditor user={user} onNameChange={setDisplayName} />
                  <View style={styles.panel}>
                    {signOutError ? <Text accessibilityRole="alert" style={styles.error}>Çıkış yapılamadı. Tekrar dene.</Text> : null}
                    <AuthButton title={signingOut ? 'Çıkış yapılıyor…' : 'Çıkış Yap'}
                      secondary loading={signingOut} onPress={handleSignOut} />
                  </View>
                </>
              ) : section === 'map' ? (
                null
              ) : section === 'notifications' ? (
                <>
                  <View style={styles.panel}>
                    <Text style={styles.panelTitle}>Sıra Hatırlatmaları</Text>
                    <Text style={styles.panelText}>Önünde 4 veya daha az kişi kaldığında haber verilir. Sıra kontrolü uygulama açıkken yapılır.</Text>
                    {reminders.phoneEnabled ? <Text style={styles.panelText}>Telefon bildirimleri açık.</Text> : (
                      <AuthButton title="Telefon Bildirimlerini Aç" secondary loading={reminders.requesting} onPress={reminders.enablePhone} />
                    )}
                    {reminders.message ? <Text style={styles.panelText} accessibilityLiveRegion="polite">{reminders.message}</Text> : null}
                  </View>
                  <View style={styles.noticeControls}>
                    <View style={styles.noticeActions}>
                      {noticeFilters.map(filter => {
                        const selected = noticeFilter.id === filter.id;
                        return <Pressable key={filter.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setNoticeFilter(filter)}
                          style={({ pressed }) => [styles.noticeButton, selected && styles.noticeButtonSelected, pressed && styles.pressed]}>
                          <Text style={[styles.noticeButtonText, selected && styles.noticeFilterSelectedText]}>
                            {filter.id === 'unread' && reminders.unread ? `${filter.label} (${reminders.unread})` : filter.label}
                          </Text>
                        </Pressable>;
                      })}
                    </View>
                    {reminders.unread ? <Pressable accessibilityRole="button" onPress={reminders.markAllRead}
                      style={({ pressed }) => [styles.noticeButton, pressed && styles.pressed]}>
                      <Text style={styles.noticeButtonText}>Tümünü okundu işaretle</Text>
                    </Pressable> : null}
                  </View>
                  {!reminders.ready ? <ActivityIndicator color={colors.accent} accessibilityLabel="Bildirimler yükleniyor" /> : notices.length ? notices.map(notice => (
                    <View key={`${notice.source}-${notice.id}`} style={[styles.panel, !notice.read && styles.unreadNotice]}>
                      <View style={styles.noticeHeading}>
                        <Text style={[styles.panelTitle, styles.noticeTitle]}>{notice.title}</Text>
                        {!notice.read ? <Text style={styles.unreadNoticeLabel}>Okunmadı</Text> : null}
                      </View>
                      <Text style={styles.panelText}>{notice.message}</Text>
                      {notice.createdAt ? <Text style={styles.noticeDate}>{dateFormat.format(new Date(notice.createdAt))}</Text> : null}
                      <View style={styles.noticeActions}>
                        <Pressable accessibilityRole="button" accessibilityLabel={`${notice.title}, ${notice.read ? 'okunmadı' : 'okundu'} işaretle`}
                          onPress={() => reminders.setNoticeRead(notice, !notice.read)} style={({ pressed }) => [styles.noticeButton, pressed && styles.pressed]}>
                          <Text style={styles.noticeButtonText}>{notice.read ? 'Okunmadı işaretle' : 'Okundu işaretle'}</Text>
                        </Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel={`${notice.title} bildirimini sil`}
                          onPress={() => reminders.removeNotice(notice)} style={({ pressed }) => [styles.noticeButton, pressed && styles.pressed]}>
                          <Text style={[styles.noticeButtonText, styles.noticeDelete]}>Sil</Text>
                        </Pressable>
                      </View>
                    </View>
                  )) : <View style={styles.panel}><Text style={styles.panelText}>{noticeFilter.empty}</Text></View>}
                </>
              ) : !data ? (
                <View style={styles.panel}>
                  <Text style={styles.panelText} accessibilityLiveRegion="polite">{dataMessage}</Text>
                  {error ? <AuthButton title="Tekrar Dene" secondary onPress={refresh} /> : null}
                </View>
              ) : section === 'appointments' ? (
                <>
                  <AppointmentGroup title="Yaklaşan Randevular" appointments={data.appointments}
                    emptyMessage="Hesabına bağlı yaklaşan randevu bulunmuyor." />
                  <AppointmentGroup title="Geçmiş Randevular" appointments={data.pastAppointments}
                    emptyMessage="Hesabına bağlı geçmiş randevu bulunmuyor." />
                </>
              ) : section === 'queue' ? (
                <View style={styles.panel}>
                  {queue ? (
                    <>
                      <Text style={styles.panelText}>Sıra Numaran</Text>
                      <Text style={styles.queueNumber}>{queue.number}</Text>
                      {queueDetails}
                      {queue.clinic ? <Text style={styles.panelText}>{queue.clinic}</Text> : null}
                    </>
                  ) : <Text style={styles.panelText}>Şu anda aktif bir sıra kaydın bulunmuyor.</Text>}
                  <AuthButton title="Yenile" secondary loading={loading} onPress={refresh} />
                </View>
              ) : null}
            </>
          )}
        </ScrollView>

        <View style={styles.tabBar} accessibilityRole="tablist">
          {tabs.map(({ id, label, icon }) => {
            const selected = section === id;
            const color = selected ? colors.accent : colors.muted;
            return (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected }}
                onPress={() => setSection(id)} style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
                <DashboardIcon name={icon} size={21} color={color} />
                <Text style={[styles.tabLabel, { color }, selected && styles.selectedTab]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

export default function HomeScreen() {
  const { user } = useSession();
  return user ? <PatientDashboard key={user.uid} user={user} /> : null;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  frame: { flex: 1, width: '100%', maxWidth: 490, alignSelf: 'center' },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 30 },
  headerText: { flex: 1 },
  greeting: { fontSize: 15, color: colors.muted, lineHeight: 22 },
  brand: { color: colors.navy, fontSize: 23, fontWeight: '800', lineHeight: 29 },
  bell: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, backgroundColor: '#BD314B', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  hero: { backgroundColor: colors.blue, borderRadius: 24, padding: 18, gap: 7, marginBottom: 28 },
  heroLabel: { fontSize: 14, lineHeight: 20, color: colors.white, fontWeight: '500' },
  heroTitle: { fontSize: 24, lineHeight: 30, color: colors.white, fontWeight: '800' },
  heroEmpty: { minHeight: 68, justifyContent: 'center', alignItems: 'flex-start', gap: 6 },
  heroMessage: { color: colors.white, fontSize: 16, lineHeight: 22 },
  details: { gap: 10, marginVertical: 5 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  detailText: { flex: 1, fontSize: 15, lineHeight: 21 },
  heroButton: {
    minHeight: 46, alignSelf: 'stretch', flexDirection: 'row', gap: 7, justifyContent: 'center',
    alignItems: 'center', backgroundColor: colors.white, borderRadius: 14, marginHorizontal: 12, marginTop: 5, paddingHorizontal: 8,
  },
  heroButtonText: { color: colors.navy, fontSize: 16, fontWeight: '800', flexShrink: 1, textAlign: 'center' },
  sectionHeading: { color: colors.navy, fontSize: 18, fontWeight: '800', marginBottom: 15 },
  appointmentGroup: { marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  gridCell: { width: '50%', paddingHorizontal: 5, paddingBottom: 10 },
  shortcut: {
    flex: 1, minHeight: 90, justifyContent: 'center', alignItems: 'center', gap: 7,
    backgroundColor: colors.white, borderRadius: 15, borderWidth: 1, borderColor: colors.border, padding: 8,
  },
  iconTile: { width: 39, height: 39, borderRadius: 11, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  shortcutText: { fontSize: 15, color: colors.navy, fontWeight: '600', textAlign: 'center' },
  tabBar: { flexDirection: 'row', marginHorizontal: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#7B8D98' },
  tab: { flex: 1, minHeight: 64, justifyContent: 'center', alignItems: 'center', gap: 5, paddingHorizontal: 2, paddingVertical: 8 },
  tabLabel: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  selectedTab: { fontWeight: '800' },
  pressed: { opacity: 0.73 },
  backButton: { minHeight: 44, flexDirection: 'row', gap: 5, alignItems: 'center', alignSelf: 'flex-start', marginBottom: 8 },
  link: { color: colors.accent, fontSize: 15, fontWeight: '700' },
  pageHeading: { color: colors.navy, fontSize: 28, fontWeight: '800', marginBottom: 20 },
  panel: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 17, gap: 10, marginBottom: 12 },
  panelTitle: { color: colors.navy, fontSize: 19, fontWeight: '800' },
  panelText: { color: colors.muted, fontSize: 16, lineHeight: 22 },
  noticeControls: { gap: 8, marginBottom: 12, alignItems: 'flex-start' },
  noticeActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  noticeButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 10 },
  noticeButtonSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  noticeButtonText: { color: colors.navy, fontSize: 13, fontWeight: '700' },
  noticeFilterSelectedText: { color: colors.white },
  noticeHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  noticeTitle: { flex: 1 },
  unreadNotice: { borderColor: '#8490EB' },
  unreadNoticeLabel: { color: colors.accent, fontSize: 12, fontWeight: '700', paddingTop: 4 },
  noticeDate: { color: colors.muted, fontSize: 13 },
  noticeDelete: { color: '#A52030' },
  queueNumber: { color: colors.accent, fontSize: 46, fontWeight: '800' },
  queueDetails: { gap: 4 },
  refreshError: { color: '#A52030', fontSize: 14, marginBottom: 12 },
  error: { color: '#A52030', fontSize: 15 },
});
