import { updateProfile, type User } from 'firebase/auth';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ageFromBirthDate, displayBirthDate, parseBirthDate, requestProfile } from '../lib/profile';
import AuthButton from './AuthButton';
import DashboardIcon from './DashboardIcon';

type Props = { user: User; onNameChange: (name: string) => void };

export default function ProfileEditor({ user, onNameChange }: Props) {
  const [fullName, setFullName] = useState(user.displayName ?? '');
  const [savedName, setSavedName] = useState(user.displayName ?? '');
  const [savedDate, setSavedDate] = useState<string | null>();
  const [draftDate, setDraftDate] = useState<string | null>();
  const [dateFields, setDateFields] = useState<string[] | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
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
      .then(value => { if (active) { setSavedDate(value); setLoadError(false); } })
      .catch(() => { if (active) setLoadError(true); })
      .finally(() => { clearTimeout(timeout); if (active) setLoading(false); });
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [user, attempt]);

  const birthDate = draftDate === undefined ? savedDate : draftDate;
  const age = birthDate ? ageFromBirthDate(birthDate) : null;
  const nameChanged = fullName.trim() !== savedName;
  const dateChanged = draftDate !== undefined && draftDate !== savedDate;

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
        setLoadError(false);
      }
      if (nameResult.status === 'rejected' || dateResult.status === 'rejected') {
        const failed = nameResult.status === 'rejected' && dateResult.status === 'rejected' ? 'Ad soyad ve doğum tarihi'
          : nameResult.status === 'rejected' ? 'Ad soyad' : 'Doğum tarihi';
        setError(`${failed} kaydedilemedi. Tekrar deneyebilirsin.`);
        if (nameChanged && nameResult.status === 'fulfilled') setSaved('Ad soyadın güncellendi.');
        if (dateChanged && dateResult.status === 'fulfilled') setSaved('Doğum tarihi güncellendi.');
      } else setSaved('Profilin güncellendi.');
    } finally {
      clearTimeout(timeout);
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.avatar}><Text style={styles.initials}>{fullName.trim().slice(0, 1).toLocaleUpperCase('tr-TR') || 'M'}</Text></View>
        <View style={styles.identity}>
          <Text style={styles.heading}>Kişisel Bilgiler</Text>
          <Text style={styles.muted}>{user.email}</Text>
          {user.email ? <Text style={user.emailVerified ? styles.success : styles.muted}>
            {user.emailVerified ? 'E-posta doğrulandı' : 'E-posta doğrulaması bekleniyor'}
          </Text> : null}
        </View>
      </View>
      {loading ? <ActivityIndicator color="#414CE2" accessibilityLabel="Profil yükleniyor" /> : null}
      {loadError ? (
        <>
          <Text style={styles.error} accessibilityRole="alert">Kayıtlı doğum tarihi yüklenemedi.</Text>
          <AuthButton title="Tekrar Yükle" secondary disabled={saving} onPress={() => { setLoading(true); setLoadError(false); setAttempt(value => value + 1); }} />
        </>
      ) : null}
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
          <DashboardIcon name="calendar" color="#414CE2" />
        </Pressable>
      </View>
      <View style={styles.ageRow}><Text style={styles.label}>Yaş</Text><Text style={styles.age}>{age === null ? '—' : `${age} yaş`}</Text></View>
      <Text style={styles.muted}>Yaşın doğum tarihinden otomatik hesaplanır.</Text>
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      {saved ? <Text style={styles.success} accessibilityLiveRegion="polite">{saved}</Text> : null}
      <AuthButton title={saving ? 'Kaydediliyor…' : 'Değişiklikleri Kaydet'} loading={saving}
        disabled={(!nameChanged && !dateChanged) || (dateChanged && loading)} onPress={save} />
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
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#D7E1E8', padding: 18, gap: 18, marginBottom: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#D6E7F8', alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#414CE2', fontSize: 26, fontWeight: '800' },
  identity: { flex: 1, gap: 4 },
  heading: { fontSize: 20, fontWeight: '700', color: '#14194F' },
  muted: { fontSize: 13, color: '#526272', lineHeight: 20 },
  label: { fontSize: 15, fontWeight: '600', color: '#14194F' },
  field: { gap: 8 },
  input: { minHeight: 50, borderWidth: 1, borderColor: '#D7E1E8', borderRadius: 12, padding: 12, backgroundColor: '#F7FAFC', color: '#14194F', fontSize: 16 },
  dateButton: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dateValue: { color: '#14194F', fontSize: 16 },
  pressed: { opacity: 0.7 },
  shade: { flex: 1, backgroundColor: '#14194F70' },
  sheetContainer: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 36 },
  dateFields: { flexDirection: 'row', gap: 8 },
  dateField: { flex: 1, gap: 6 },
  ageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  age: { fontSize: 18, color: '#414CE2', fontWeight: '700' },
  error: { color: '#A52030', fontSize: 14, lineHeight: 21 },
  success: { color: '#18533B', fontSize: 14 },
});
