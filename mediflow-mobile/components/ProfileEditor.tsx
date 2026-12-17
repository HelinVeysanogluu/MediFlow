import { updateProfile, type User } from 'firebase/auth';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ageFromBirthDate, displayBirthDate, parseBirthDate, requestProfile, ProfileRequestError } from '../lib/profile';
import { cardShadow, raisedCardShadow, theme } from '../lib/theme';
import AuthButton from './AuthButton';
import BrandGradient from './BrandGradient';
import DashboardIcon from './DashboardIcon';

type Props = { user: User; onNameChange: (name: string) => void };

export default function ProfileEditor({ user, onNameChange }: Props) {
  const [fullName, setFullName] = useState(user.displayName ?? '');
  const [savedName, setSavedName] = useState(user.displayName ?? '');
  const [editing, setEditing] = useState(false);
  const [savedDate, setSavedDate] = useState<string | null>();
  const [draftDate, setDraftDate] = useState<string | null>();
  const [dateFields, setDateFields] = useState<string[] | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 12000);
    requestProfile(user, 'GET', controller.signal)
      .then(value => { if (active) { setSavedDate(value); setLoadError(null); } })
      .catch(failure => { if (active) setLoadError(failure instanceof ProfileRequestError ? failure.message : 'Kayıtlı doğum tarihi yüklenemedi.'); })
      .finally(() => { clearTimeout(timeout); if (active) setLoading(false); });
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [user, attempt]);

  const birthDate = draftDate === undefined ? savedDate : draftDate;
  const age = birthDate ? ageFromBirthDate(birthDate) : null;
  const summaryAge = savedDate ? ageFromBirthDate(savedDate) : null;
  const nameParts = savedName.trim().split(/\s+/);
  const initials = (nameParts.length > 1 ? `${nameParts[0][0]}${nameParts.at(-1)?.[0]}` : nameParts[0].slice(0, 1) || 'M').toLocaleUpperCase('tr-TR');
  const nameChanged = fullName.trim() !== savedName;
  const dateChanged = draftDate !== undefined && draftDate !== savedDate;

  function cancelEditing() {
    setFullName(savedName);
    setDraftDate(undefined);
    setError(null);
    setSaved(null);
    setEditing(false);
    Keyboard.dismiss();
  }

  function openDatePicker() {
    Keyboard.dismiss();
    setDateError(null);
    setDateFields(birthDate ? displayBirthDate(birthDate).split('.') : ['', '', '']);
  }

  function chooseDate(value: string | null) {
    setDraftDate(value);
    setDateFields(null);
    setError(null);
    setSaved(null);
    Keyboard.dismiss();
  }

  function confirmDate() {
    if (!dateFields) return;
    const [day, month, year] = dateFields;
    if (!day || !month || year.length !== 4) {
      setDateError('Gün, ay ve dört haneli yılı gir.');
      return;
    }
    try { chooseDate(parseBirthDate(`${day.padStart(2, '0')}.${month.padStart(2, '0')}.${year}`)); }
    catch (failure) { setDateError(failure instanceof Error ? failure.message : 'Doğum tarihini kontrol et.'); }
  }

  async function save() {
    if (inFlight.current || (dateChanged && loading) || (!nameChanged && !dateChanged)) return;
    const name = fullName.trim();
    if (nameChanged && (!name || name.length > 100)) { setError('Ad soyad 1–100 karakter olmalı.'); return; }

    inFlight.current = true;
    setSaving(true);
    setError(null);
    setSaved(null);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const [nameResult, dateResult] = await Promise.allSettled([
        nameChanged ? updateProfile(user, { displayName: name }) : undefined,
        dateChanged ? requestProfile(user, 'PUT', controller.signal, draftDate) : undefined,
      ]);
      if (!mounted.current) return;
      if (nameChanged && nameResult.status === 'fulfilled') {
        setFullName(name);
        setSavedName(name);
        onNameChange(name);
      }
      if (dateChanged && dateResult.status === 'fulfilled') {
        setSavedDate(dateResult.value);
        setDraftDate(undefined);
        setLoadError(null);
      }
      if (nameResult.status === 'rejected' || dateResult.status === 'rejected') {
        const failed = nameResult.status === 'rejected' && dateResult.status === 'rejected' ? 'Ad soyad ve doğum tarihi'
          : nameResult.status === 'rejected' ? 'Ad soyad' : 'Doğum tarihi';
        setError(dateResult.status === 'rejected' && nameResult.status !== 'rejected' && dateResult.reason instanceof ProfileRequestError
          ? dateResult.reason.message : `${failed} kaydedilemedi. Tekrar deneyebilirsin.`);
        if (nameChanged && nameResult.status === 'fulfilled') setSaved('Ad soyadın güncellendi.');
        if (dateChanged && dateResult.status === 'fulfilled') setSaved('Doğum tarihi güncellendi.');
      } else {
        setSaved('Profilin güncellendi.');
        setEditing(false);
        Keyboard.dismiss();
      }
    } finally {
      clearTimeout(timeout);
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <View>
      <View style={styles.header}>
        <BrandGradient dark />
        <View style={styles.avatar}><Text style={styles.initials}>{initials}</Text></View>
        <View style={styles.identity}>
          <Text style={styles.accountName}>{savedName || 'MediFlow hesabı'}</Text>
          {user.email ? <Text style={styles.accountEmail}>{user.email}</Text> : null}
          {user.email ? <View style={[styles.badge, user.emailVerified && styles.verifiedBadge]}>
            {user.emailVerified ? <DashboardIcon name="check" size={13} color={theme.teal} /> : null}
            <Text style={[styles.badgeText, user.emailVerified && styles.verifiedText]}>
              {user.emailVerified ? 'E-posta doğrulandı' : 'E-posta doğrulaması bekleniyor'}
            </Text>
          </View> : null}
        </View>
      </View>
      <View style={styles.card}>
        <View style={styles.sectionHead}>
          <Text style={styles.heading} accessibilityRole="header">Kişisel Bilgiler</Text>
          {!editing ? <Pressable accessibilityRole="button" accessibilityLabel="Kişisel bilgileri düzenle"
            onPress={() => { setSaved(null); setEditing(true); }} style={({ pressed }) => [styles.editAction, pressed && styles.pressed]}>
            <Text style={styles.editText}>Düzenle</Text>
          </Pressable> : null}
        </View>
        {editing ? <>
          <View style={styles.field}>
            <Text style={styles.label}>Ad Soyad</Text>
            <TextInput style={styles.input} accessibilityLabel="Ad Soyad" value={fullName} maxLength={100}
              editable={!saving} autoCapitalize="words" autoComplete="name"
              onChangeText={value => { setFullName(value); setSaved(null); setError(null); }} />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Doğum Tarihi <Text style={styles.muted}>(isteğe bağlı)</Text></Text>
            <Pressable accessibilityRole="button" accessibilityLabel={birthDate ? `Doğum tarihini düzenle, ${displayBirthDate(birthDate)}` : 'Doğum tarihi seç'}
              accessibilityState={{ disabled: saving }} disabled={saving} onPress={openDatePicker}
              style={({ pressed }) => [styles.input, styles.dateButton, pressed && styles.pressed]}>
              <Text style={birthDate ? styles.dateValue : styles.muted}>{birthDate ? displayBirthDate(birthDate) : 'Tarih seç'}</Text>
              <DashboardIcon name="calendar" color={theme.accent} />
            </Pressable>
          </View>
          {age !== null ? <View style={styles.ageRow}><Text style={styles.label}>Yaş</Text><Text style={styles.age}>{age} yaş</Text></View> : null}
        </> : <View style={styles.summary}>
          {([
            { label: 'Doğum tarihi', icon: 'calendar', value: savedDate ? displayBirthDate(savedDate) : loading ? 'Yükleniyor…' : loadError ? 'Yüklenemedi' : 'Eklenmedi' },
            { label: 'Yaş', icon: 'profile', value: summaryAge === null ? '—' : `${summaryAge} yaş` },
          ] as const).map(row => <View key={row.label} style={styles.summaryRow}>
            <View style={styles.summaryIcon}><DashboardIcon name={row.icon} color={theme.accent} size={18} /></View>
            <View style={styles.identity}><Text style={styles.muted}>{row.label}</Text><Text style={styles.summaryValue}>{row.value}</Text></View>
          </View>)}
        </View>}
        {editing && loading ? <ActivityIndicator color={theme.accent} accessibilityLabel="Doğum tarihi yükleniyor" /> : null}
        {loadError ? <View style={styles.feedback}>
          <Text style={styles.error} accessibilityRole="alert">{loadError}</Text>
          <AuthButton title="Tekrar Yükle" secondary disabled={saving} onPress={() => { setLoading(true); setLoadError(null); setAttempt(value => value + 1); }} />
        </View> : null}
        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        {saved ? <Text style={styles.success} accessibilityLiveRegion="polite">{saved}</Text> : null}
        {editing ? <>
          <AuthButton title={saving ? 'Kaydediliyor…' : 'Değişiklikleri Kaydet'} loading={saving}
            disabled={(!nameChanged && !dateChanged) || (dateChanged && loading)} onPress={save} />
          <AuthButton title="Düzenlemeden Vazgeç" secondary disabled={saving} onPress={cancelEditing} />
        </> : null}
      </View>
      <Modal visible={dateFields !== null} transparent animationType="fade" onRequestClose={() => setDateFields(null)}>
        {dateFields ? <KeyboardAvoidingView style={styles.shade} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.sheetContainer} keyboardShouldPersistTaps="handled">
            <View style={styles.card} accessibilityViewIsModal>
              <Text style={styles.heading}>Doğum tarihi</Text>
              <View style={styles.dateFields}>
                {['Gün', 'Ay', 'Yıl'].map((label, index) => <View style={styles.dateField} key={label}>
                  <Text style={styles.label}>{label}</Text>
                  <TextInput style={styles.input} accessibilityLabel={label} placeholder={['GG', 'AA', 'YYYY'][index]} placeholderTextColor="#718096"
                    keyboardType="number-pad" maxLength={index === 2 ? 4 : 2} value={dateFields[index]}
                    onChangeText={value => {
                      setDateFields(fields => fields?.map((field, position) => position === index ? value.replace(/\D/g, '') : field) ?? null);
                      setDateError(null);
                    }} />
                </View>)}
              </View>
              {dateError ? <Text style={styles.error} accessibilityRole="alert">{dateError}</Text> : null}
              <AuthButton title="Tarihi Seç" onPress={confirmDate} />
              {birthDate ? <AuthButton title="Tarihi Kaldır" secondary onPress={() => chooseDate(null)} /> : null}
              <AuthButton title="Vazgeç" secondary onPress={() => setDateFields(null)} />
            </View>
          </ScrollView>
        </KeyboardAvoidingView> : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.surface, borderRadius: 24, borderWidth: 1, borderColor: theme.border, padding: 18, gap: 18, marginBottom: 16, boxShadow: cardShadow },
  header: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 13, padding: 17, marginBottom: 14, borderRadius: 23, backgroundColor: theme.navy, overflow: 'hidden', boxShadow: raisedCardShadow },
  avatar: { width: 63, height: 63, borderRadius: 19, borderWidth: 1, borderColor: '#FFFFFF50', backgroundColor: '#FFFFFF25', alignItems: 'center', justifyContent: 'center' },
  initials: { color: theme.white, fontSize: 26, fontWeight: '800' },
  identity: { flex: 1, gap: 4 },
  accountName: { color: theme.white, fontSize: 22, fontWeight: '900' },
  accountEmail: { color: '#E9DEFF', fontSize: 13, lineHeight: 18 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 10, backgroundColor: '#FFFFFF20', paddingHorizontal: 8, paddingVertical: 5, marginTop: 3, maxWidth: '100%' },
  verifiedBadge: { backgroundColor: theme.mint },
  badgeText: { color: theme.white, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  verifiedText: { color: theme.teal },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  editAction: { minHeight: 44, justifyContent: 'center', borderRadius: 12, paddingHorizontal: 12, backgroundColor: theme.lavender },
  editText: { color: theme.accent, fontSize: 14, fontWeight: '800' },
  summary: { gap: 8 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 57, padding: 10, backgroundColor: theme.field, borderRadius: 13, borderWidth: 1, borderColor: theme.border },
  summaryIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.lavender },
  summaryValue: { color: theme.ink, fontSize: 16, fontWeight: '800' },
  heading: { fontSize: 20, fontWeight: '800', color: theme.ink },
  muted: { fontSize: 13, color: theme.muted, lineHeight: 20 },
  label: { fontSize: 15, fontWeight: '700', color: theme.ink },
  field: { gap: 8 },
  input: { minHeight: 52, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 12, backgroundColor: theme.field, color: theme.ink, fontSize: 16 },
  dateButton: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dateValue: { color: theme.ink, fontSize: 16 },
  pressed: { opacity: 0.7 },
  shade: { flex: 1, backgroundColor: '#14194F70' },
  sheetContainer: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 36 },
  dateFields: { flexDirection: 'row', gap: 8 },
  dateField: { flex: 1, gap: 6 },
  ageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 13, backgroundColor: theme.lavender },
  age: { fontSize: 18, color: theme.accent, fontWeight: '800' },
  feedback: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: theme.rose },
  error: { color: theme.error, fontSize: 14, lineHeight: 21 },
  success: { color: '#18533B', fontSize: 14 },
});
