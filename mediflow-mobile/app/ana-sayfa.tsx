import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AuthButton from '../components/AuthButton';
import MediFlowBrand from '../components/MediFlowBrand';
import { supabase } from '../lib/supabase';
import { useSession } from '../providers/SessionProvider';

type ProfileResult = {
  userId: string;
  fullName: string | null;
  error: string | null;
};

export default function HomeScreen() {
  const { session } = useSession();
  const userId = session?.user.id;
  const [profile, setProfile] = useState<ProfileResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    async function loadProfile(id: string) {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', id)
          .single();

        if (!active) return;
        if (error || !data?.full_name?.trim()) {
          setProfile({ userId: id, fullName: null, error: 'Ad soyad bilgin alınamadı. Lütfen tekrar dene.' });
          return;
        }

        setProfile({ userId: id, fullName: data.full_name, error: null });
      } catch {
        if (active) {
          setProfile({ userId: id, fullName: null, error: 'Profilin yüklenemedi. İnternet bağlantını kontrol et.' });
        }
      }
    }

    void loadProfile(userId);
    return () => { active = false; };
  }, [userId, attempt]);

  async function handleSignOut() {
    if (submitting.current) return;
    submitting.current = true;
    setSigningOut(true);
    setSignOutError(null);

    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) setSignOutError('Çıkış yapılamadı. Lütfen tekrar dene.');
    } catch {
      setSignOutError('Çıkış yapılamadı. İnternet bağlantını kontrol et.');
    } finally {
      submitting.current = false;
      setSigningOut(false);
    }
  }

  if (!session) return null;
  const currentProfile = profile?.userId === userId ? profile : null;

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.body}>
          <MediFlowBrand />
          <View style={styles.card}>
            <Text style={styles.heading} accessibilityRole="header">Hoş geldiniz</Text>
            {!currentProfile ? (
              <ActivityIndicator size="large" color="#4566FF" accessibilityLabel="Profil yükleniyor" />
            ) : currentProfile.error ? (
              <>
                <Text style={styles.error} accessibilityRole="alert">{currentProfile.error}</Text>
                <AuthButton
                  title="Tekrar Dene"
                  secondary
                  disabled={signingOut}
                  onPress={() => { setProfile(null); setAttempt((value) => value + 1); }}
                />
              </>
            ) : (
              <Text style={styles.fullName}>{currentProfile.fullName}</Text>
            )}
          </View>

          {signOutError ? <Text style={styles.error} accessibilityRole="alert">{signOutError}</Text> : null}
          <AuthButton
            title={signingOut ? 'Çıkış yapılıyor…' : 'Çıkış Yap'}
            secondary
            loading={signingOut}
            onPress={handleSignOut}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#CEE0F3' },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 28 },
  body: { width: '100%', maxWidth: 360, gap: 32 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 28,
    gap: 20,
    alignItems: 'center',
  },
  heading: { fontSize: 22, color: '#101057', textAlign: 'center' },
  fullName: { fontSize: 28, fontWeight: '700', color: '#101057', textAlign: 'center' },
  error: { fontSize: 15, lineHeight: 22, color: '#A52030', textAlign: 'center' },
});
