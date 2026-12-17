import { signOut, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AuthButton from '../components/AuthButton';
import BrandGradient from '../components/BrandGradient';
import DashboardIcon, { type DashboardIconName } from '../components/DashboardIcon';
import HospitalMap from '../components/CompactHospitalMap';
import ProfileEditor from '../components/ProfileEditor';
import useQueueNotifications from '../hooks/useQueueNotifications';
import { dashboardUrl, fetchDashboard, type Appointment, type Dashboard } from '../lib/dashboard';
import { estimateQueueWait, updateQueuePace, type QueuePace } from '../lib/queue-wait';
import { firebaseAuth } from '../lib/firebase-auth';
import { cardShadow, raisedCardShadow, theme } from '../lib/theme';
import { useSession } from '../providers/SessionProvider';

const colors = {
  background: theme.background, navy: theme.ink, muted: theme.muted, accent: theme.accent,
  tile: theme.lavender, blue: theme.navy, border: theme.border, white: theme.white,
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
  { id: 'queue', label: 'Sıra Takibi', icon: 'queue', detail: 'Güncel sıra durumun', tint: theme.lavender, ink: theme.accent },
  { id: 'appointments', label: 'Randevularım', icon: 'calendar', detail: 'Yaklaşan ve geçmiş', tint: theme.blue, ink: '#2D58A5' },
  { id: 'map', label: 'Hastane Haritası', icon: 'map', detail: 'Yol tarifi ve poliklinikler', tint: theme.mint, ink: theme.teal },
  { id: 'notifications', label: 'Bildirimler', icon: 'bell', detail: 'Sıra uyarıların', tint: theme.rose, ink: theme.berry },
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
          <View style={styles.noticeHeading}>
            <View style={styles.appointmentIcon}><DashboardIcon name="calendar" color={colors.accent} size={19} /></View>
            <Text style={[styles.panelTitle, styles.noticeTitle]}>{appointment.clinic}</Text>
          </View>
          <AppointmentDetails appointment={appointment} color={colors.muted} />
        </View>
      )) : <View style={styles.panel}><Text style={styles.panelText}>{emptyMessage}</Text></View>}
    </View>
  );
}

function Shortcut({ label, icon, detail, tint, ink, onPress }: {
  label: string; icon: DashboardIconName; detail: string; tint: string; ink: string; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.shortcut, { backgroundColor: tint }, pressed && styles.shortcutPressed]}>
      <View style={styles.iconTile}><DashboardIcon name={icon} size={22} color={ink} /></View>
      <Text style={styles.shortcutText}>{label}</Text>
      <Text style={styles.shortcutDetail}>{detail}</Text>
    </Pressable>
  );
}

function PatientDashboard({ user }: { user: User }) {
  const [section, setSection] = useState<Section>('home');
  const [snapshot, setSnapshot] = useState<{ data: Dashboard; receivedAt: number } | null>(null);
  const [queuePace, setQueuePace] = useState<QueuePace | null>(null);
  const [loading, setLoading] = useState(Boolean(dashboardUrl));
  const [error, setError] = useState(false);
  const refreshDashboard = useRef<((manual?: boolean) => Promise<void>) | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [displayName, setDisplayName] = useState(user.displayName ?? '');
  const [noticeFilter, setNoticeFilter] = useState<(typeof noticeFilters)[number]>(noticeFilters[0]);
  const [returnToProfile, setReturnToProfile] = useState(false);
  const openNotifications = useCallback(() => {
    setReturnToProfile(false);
    setSection('notifications');
  }, []);
  const reminders = useQueueNotifications(user.uid, error ? undefined : snapshot?.data.queue, snapshot?.data.notifications ?? [], openNotifications);
  const notices = reminders.notices.filter(notice => noticeFilter.id === 'all' || notice.read === (noticeFilter.id === 'read'));
  const backSection = section === 'notifications' && returnToProfile ? 'profile' : 'home';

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
          const receivedAt = Date.now();
          setSnapshot({ data: result, receivedAt });
          setQueuePace((previous) => updateQueuePace(previous, result.queue, receivedAt));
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
      setSection(backSection);
      return true;
    });
    return () => subscription.remove();
  }, [section, backSection]);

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
  const wait = estimateQueueWait(queue, queuePace);
  const queueDetails = queue && (
    <View style={styles.queueDetails}>
      <Text style={styles.panelTitle} accessibilityLiveRegion="polite">{queue.status}</Text>
      {queue.status === 'Bekliyor' && queue.peopleAhead !== undefined ? (
        <Text style={styles.panelText}>{queue.peopleAhead === 0 ? 'Önünde kimse yok.' : `Önünde ${queue.peopleAhead} kişi var.`}</Text>
      ) : null}
      {queue.status === 'Bekliyor' ? (
        <Text style={styles.panelText}>
          {wait ? wait.long : 'Tahmini süre için henüz yeterli veri yok.'}
        </Text>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.frame}>
        <View style={[styles.mapWrap, section !== 'map' && styles.hidden]}>
          <HospitalMap appointment={upcoming} />
        </View>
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
                <BrandGradient dark />
                <View style={styles.headerText}>
                  <Text style={styles.greeting}>MediFlow</Text>
                  <Text style={styles.brand} accessibilityRole="header">{name ? `Merhaba, ${name}` : 'Hoş geldin'}</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Bildirimler, ${reminders.unread} okunmamış`}
                  onPress={openNotifications} style={({ pressed }) => [styles.bell, pressed && styles.pressed]}>
                  <DashboardIcon name="bell" color={colors.white} />
                  {reminders.unread ? <View style={styles.badge}><Text style={styles.badgeText}>{reminders.unread}</Text></View> : null}
                </Pressable>
              </View>

              <Text style={styles.sectionHeading} accessibilityRole="header">Hızlı İşlemler</Text>
              <View style={styles.grid}>
                {shortcuts.map(({ id, ...shortcut }) => (
                  <View key={id} style={styles.gridCell}>
                    <Shortcut {...shortcut} onPress={id === 'notifications' ? openNotifications : () => setSection(id)} />
                  </View>
                ))}
              </View>

              <View style={styles.hero}>
                <BrandGradient dark />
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
                <Pressable accessibilityRole="button" onPress={error ? refresh : () => setSection('appointments')}
                  style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}>
                  <Text style={styles.heroButtonText}>{error ? 'Tekrar Dene' : 'Randevuları Gör'}</Text>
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

            </>
          ) : (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={`${titles[backSection]} ekranına dön`} onPress={() => setSection(backSection)}
                style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
                <DashboardIcon name="back" color={colors.accent} />
                <Text style={styles.link}>{titles[backSection]}</Text>
              </Pressable>
              <Text style={styles.pageHeading} accessibilityRole="header">{titles[section]}</Text>
              {section === 'profile' ? (
                <>
                  <ProfileEditor user={user} onNameChange={setDisplayName} />
                  <View style={styles.panel}>
                    <Text style={styles.panelTitle} accessibilityRole="header">Hesap Ayarları</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="Bildirim tercihlerini aç"
                      onPress={() => { setReturnToProfile(true); setSection('notifications'); }}
                      style={({ pressed }) => [styles.accountSetting, pressed && styles.pressed]}>
                      <View style={styles.appointmentIcon}><DashboardIcon name="bell" color={colors.accent} size={19} /></View>
                      <View style={styles.noticeTitle}>
                        <Text style={styles.accountSettingTitle}>Bildirim tercihleri</Text>
                        <Text style={styles.noticeDate}>{reminders.phoneEnabled ? 'Telefon bildirimleri açık' : 'Telefon bildirimleri kapalı'}</Text>
                      </View>
                      <DashboardIcon name="arrow" color={colors.accent} size={17} />
                    </Pressable>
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
                  </View>
                  {!reminders.ready ? <ActivityIndicator color={colors.accent} accessibilityLabel="Bildirimler yükleniyor" /> : notices.length ? notices.map(notice => (
                    <View key={`${notice.source}-${notice.id}`} style={[styles.panel, !notice.read && styles.unreadNotice]}>
                      <View style={styles.noticeHeading}>
                        <View style={styles.appointmentIcon}><DashboardIcon name="bell" color={colors.accent} size={18} /></View>
                        <Text style={[styles.panelTitle, styles.noticeTitle]}>{notice.title}</Text>
                        {!notice.read ? <Text style={styles.unreadNoticeLabel}>Okunmadı</Text> : null}
                      </View>
                      <Text style={styles.panelText}>{notice.message}</Text>
                      {notice.createdAt ? <Text style={styles.noticeDate}>{dateFormat.format(new Date(notice.createdAt))}</Text> : null}
                      <View style={styles.noticeActions}>
                        {!notice.read ? <Pressable accessibilityRole="button" accessibilityLabel={`${notice.title}, okundu olarak işaretle`}
                          onPress={() => reminders.markNoticeRead(notice)} style={({ pressed }) => [styles.noticeButton, pressed && styles.pressed]}>
                          <Text style={styles.noticeButtonText}>Okundu olarak işaretle</Text>
                        </Pressable> : null}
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
                      {queue.clinic ? <Text style={styles.panelTitle}>{queue.clinic}</Text> : null}
                      <View style={styles.queueRing}>
                        <Text style={styles.panelText}>Sıra Numaran</Text>
                        <Text style={styles.queueNumber} adjustsFontSizeToFit numberOfLines={1}>{queue.number}</Text>
                      </View>
                      <Text style={styles.queueStatus} accessibilityLiveRegion="polite">{queue.status}</Text>
                      {queue.status === 'Bekliyor' ? <View style={styles.queueMetrics}>
                        <View style={styles.queueMetric}>
                          <View style={styles.metricIcon}><DashboardIcon name="people" color={colors.accent} size={19} /></View>
                          <View style={styles.metricText}><Text style={styles.noticeDate}>Önündeki kişi</Text>
                            <Text style={styles.metricValue}>{queue.peopleAhead ?? '—'}</Text></View>
                        </View>
                        <View style={styles.queueMetric}>
                          <View style={styles.metricIcon}><DashboardIcon name="clock" color={colors.accent} size={19} /></View>
                          <View style={styles.metricText}><Text style={styles.noticeDate}>Tahmini süre</Text>
                            <Text style={styles.metricValue}>{wait ? wait.short : '—'}</Text></View>
                        </View>
                      </View> : null}
                      {queue.status === 'Bekliyor' && !wait ? <Text style={styles.noticeDate}>Tahmini süre için henüz yeterli veri yok.</Text> : null}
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
                <View style={[styles.tabIcon, selected && styles.tabIconSelected]}><DashboardIcon name={icon} size={20} color={color} /></View>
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
  mapWrap: { flex: 1 },
  hidden: { display: 'none' },
  content: { paddingHorizontal: 18, paddingTop: 15, paddingBottom: 22 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 23, padding: 20, borderRadius: 25, overflow: 'hidden', backgroundColor: colors.blue, borderWidth: 1, borderColor: '#5A4883', boxShadow: raisedCardShadow },
  headerText: { flex: 1, gap: 6 },
  greeting: { fontSize: 14, color: '#E5D9FF', fontWeight: '800', lineHeight: 20 },
  brand: { color: colors.white, fontSize: 27, fontWeight: '900', lineHeight: 33, letterSpacing: -0.8 },
  bell: { width: 46, height: 46, borderRadius: 15, backgroundColor: '#FFFFFF20', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, backgroundColor: '#BD314B', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  hero: { backgroundColor: colors.blue, borderRadius: 23, overflow: 'hidden', padding: 17, gap: 7, marginBottom: 15, marginTop: 8, borderWidth: 1, borderColor: '#5A4883', boxShadow: raisedCardShadow },
  heroLabel: { fontSize: 14, lineHeight: 20, color: '#E7DBFC', fontWeight: '800' },
  heroTitle: { fontSize: 24, lineHeight: 30, color: colors.white, fontWeight: '800' },
  heroEmpty: { minHeight: 43, justifyContent: 'center', alignItems: 'flex-start', gap: 6 },
  heroMessage: { color: colors.white, fontSize: 16, lineHeight: 22 },
  details: { gap: 10, marginVertical: 5 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  detailText: { flex: 1, fontSize: 15, lineHeight: 21 },
  heroButton: {
    minHeight: 46, alignSelf: 'stretch', flexDirection: 'row', gap: 7, justifyContent: 'center',
    alignItems: 'center', backgroundColor: colors.white, borderRadius: 14, marginTop: 5, paddingHorizontal: 8, boxShadow: cardShadow,
  },
  heroButtonText: { color: colors.navy, fontSize: 16, fontWeight: '800', flexShrink: 1, textAlign: 'center' },
  sectionHeading: { color: colors.navy, fontSize: 19, fontWeight: '900', marginBottom: 11, letterSpacing: -0.3 },
  appointmentGroup: { marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  gridCell: { width: '50%', paddingHorizontal: 5, paddingBottom: 10 },
  shortcut: {
    flex: 1, minHeight: 114, alignItems: 'flex-start', gap: 4,
    borderRadius: 20, padding: 12, borderWidth: 1, borderColor: '#49356714', boxShadow: cardShadow,
  },
  shortcutPressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  iconTile: { width: 35, height: 35, borderRadius: 11, backgroundColor: '#FFFFFFE0', alignItems: 'center', justifyContent: 'center', marginBottom: 2, boxShadow: '0 2px 5px rgba(48, 28, 96, 0.12)' },
  shortcutText: { fontSize: 15, color: colors.navy, fontWeight: '800' },
  shortcutDetail: { fontSize: 12, color: colors.muted, lineHeight: 16 },
  tabBar: { flexDirection: 'row', marginHorizontal: 13, marginTop: 6, marginBottom: 4, borderRadius: 22, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, boxShadow: cardShadow },
  tab: { flex: 1, minHeight: 64, justifyContent: 'center', alignItems: 'center', gap: 5, paddingHorizontal: 2, paddingVertical: 8 },
  tabIcon: { minWidth: 38, height: 28, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabIconSelected: { backgroundColor: colors.tile },
  tabLabel: { fontSize: 11, lineHeight: 15, textAlign: 'center' },
  selectedTab: { fontWeight: '800' },
  pressed: { opacity: 0.73 },
  backButton: { minHeight: 44, flexDirection: 'row', gap: 5, alignItems: 'center', alignSelf: 'flex-start', marginBottom: 8 },
  link: { color: colors.accent, fontSize: 15, fontWeight: '700' },
  pageHeading: { color: colors.navy, fontSize: 30, fontWeight: '900', letterSpacing: -0.8, marginBottom: 18 },
  panel: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 16, gap: 10, marginBottom: 12, boxShadow: cardShadow },
  panelTitle: { color: colors.navy, fontSize: 19, fontWeight: '800' },
  panelText: { color: colors.muted, fontSize: 16, lineHeight: 22 },
  noticeControls: { gap: 8, marginBottom: 12, alignItems: 'flex-start' },
  noticeActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  appointmentIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tile },
  accountSetting: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, padding: 9, borderRadius: 13, backgroundColor: theme.field, borderWidth: 1, borderColor: colors.border },
  accountSettingTitle: { fontSize: 15, color: colors.navy, fontWeight: '800', marginBottom: 2 },
  noticeButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.field, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 11 },
  noticeButtonSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  noticeButtonText: { color: colors.navy, fontSize: 13, fontWeight: '700' },
  noticeFilterSelectedText: { color: colors.white },
  noticeHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noticeTitle: { flex: 1 },
  unreadNotice: { borderColor: '#EAC9DE', backgroundColor: '#FFF6FA' },
  unreadNoticeLabel: { color: theme.berry, fontSize: 12, fontWeight: '800' },
  noticeDate: { color: colors.muted, fontSize: 13 },
  noticeDelete: { color: '#A52030' },
  queueRing: { width: 152, height: 152, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderWidth: 8, borderColor: colors.tile, borderTopColor: theme.violet, borderRightColor: theme.violet, borderRadius: 76, marginTop: 4, padding: 4, backgroundColor: colors.white, boxShadow: cardShadow },
  queueNumber: { color: colors.navy, fontSize: 46, fontWeight: '900' },
  queueStatus: { alignSelf: 'center', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 5, backgroundColor: colors.tile, color: colors.accent, fontWeight: '800' },
  queueMetrics: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  queueMetric: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.field, padding: 9, borderWidth: 1, borderColor: colors.border, borderRadius: 13 },
  metricIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  metricText: { flex: 1, gap: 2 },
  metricValue: { color: colors.navy, fontSize: 18, fontWeight: '800' },
  queueDetails: { gap: 4 },
  refreshError: { color: '#A52030', fontSize: 14, marginBottom: 12 },
  error: { color: '#A52030', fontSize: 15 },
});
