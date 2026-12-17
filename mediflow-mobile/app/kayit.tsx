import { cardShadow, theme } from '../lib/theme';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, signOut, updateProfile } from 'firebase/auth';
import { type ComponentRef, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import AuthButton from '../components/AuthButton';
import AuthField from '../components/AuthField';
import MediFlowBrand from '../components/MediFlowBrand';
import { authErrorCode } from '../lib/auth-errors';
import { firebaseAuth } from '../lib/firebase-auth';

function registrationErrorMessage(error: unknown) {
  switch (authErrorCode(error)) {
    case 'auth/email-already-in-use':
      return 'Bu e-posta adresiyle kayıtlı bir hesap var. Giriş yapmayı deneyebilirsin.';
    case 'auth/invalid-email':
      return 'Bu e-posta adresi kabul edilmedi. Örnek veya deneme adresi yerine erişebildiğin gerçek bir e-posta adresi kullan.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Şifren yeterince güçlü değil. Daha uzun ve farklı karakterler içeren bir şifre dene.';
    case 'auth/too-many-requests':
      return 'Çok fazla istek gönderildi. Bir süre bekleyip tekrar dene.';
    case 'auth/operation-not-allowed':
      return 'Yeni hesap kaydı şu anda kapalı.';
    case 'auth/network-request-failed':
      return 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.';
    default:
      return 'Kayıt işlemi tamamlanamadı. Lütfen daha sonra tekrar dene.';
  }
}

export default function RegisterScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordRepeat, setPasswordRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const createdEmail = useRef<string | null>(null);
  const emailInput = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRepeatInput = useRef<ComponentRef<typeof TextInput>>(null);

  async function handleRegister() {
    if (submitting.current || success) return;

    if (!fullName.trim() || !email.trim() || !password || !passwordRepeat) {
      setError('Lütfen tüm alanları doldur.');
      return;
    }
    if (fullName.trim().length > 100) {
      setError('Ad soyad en fazla 100 karakter olabilir.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Lütfen geçerli bir e-posta adresi gir.');
      return;
    }
    if (password.length < 8) {
      setError('Şifren en az 8 karakter olmalı.');
      return;
    }
    if (password !== passwordRepeat) {
      setError('Şifreler eşleşmiyor. Lütfen kontrol et.');
      return;
    }

    setError(null);
    Keyboard.dismiss();
    submitting.current = true;
    setLoading(true);

    try {
      const address = email.trim().toLowerCase();
      const { user } = createdEmail.current === address
        ? await signInWithEmailAndPassword(firebaseAuth, address, password)
        : await createUserWithEmailAndPassword(firebaseAuth, address, password);
      createdEmail.current = address;

      try {
        await updateProfile(user, { displayName: fullName.trim() });
        if (!user.emailVerified) await sendEmailVerification(user);
      } finally {
        if (!user.emailVerified) await signOut(firebaseAuth);
      }

      setPassword('');
      setPasswordRepeat('');
      setSuccess('Hesabın oluşturuldu. Gelen e-postadaki bağlantıyla adresini doğrula, ardından giriş yap.');
    } catch (registrationError) {
      setError(createdEmail.current === email.trim().toLowerCase()
        ? 'Hesabın oluşturuldu ancak kayıt işlemi tamamlanamadı. Aynı e-posta ve şifreyle tekrar dene.'
        : registrationErrorMessage(registrationError));
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.body}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Önceki ekrana dön"
              disabled={loading}
              accessibilityState={{ disabled: loading }}
              hitSlop={8}
              onPress={() => router.canGoBack() ? router.back() : router.replace('/')}
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            >
              <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}>
                <Path d="M15 5L8 12L15 19" fill="none" stroke={theme.ink} strokeWidth={2}
                  strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              <Text style={styles.backText}>Geri</Text>
            </Pressable>

            <MediFlowBrand compact />

            <View style={styles.introduction}>
              <Text style={styles.heading} accessibilityRole="header">Hesap Oluştur</Text>
              <Text style={styles.description}>Randevularını ve sıra durumunu tek yerden takip et.</Text>
            </View>

            <View style={styles.form}>
              <AuthField
                label="Ad Soyad"
                editable={!loading && !success}
                maxLength={100}
                value={fullName}
                onChangeText={(value) => { setFullName(value); setError(null); }}
                placeholder="Adınız ve Soyadınız"
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                autoCorrect={false}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => emailInput.current?.focus()}
              />
              <AuthField
                label="E-posta"
                editable={!loading && !success}
                maxLength={254}
                icon="email"
                inputRef={emailInput}
                value={email}
                onChangeText={(value) => { setEmail(value); setError(null); }}
                placeholder="ornek@mail.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordInput.current?.focus()}
              />
              <AuthField
                label="Şifre"
                editable={!loading && !success}
                icon="password"
                inputRef={passwordInput}
                value={password}
                onChangeText={(value) => { setPassword(value); setError(null); }}
                placeholder="En az 8 karakter"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordRepeatInput.current?.focus()}
              />
              <AuthField
                label="Şifre Tekrarı"
                editable={!loading && !success}
                icon="password"
                inputRef={passwordRepeatInput}
                value={passwordRepeat}
                onChangeText={(value) => { setPasswordRepeat(value); setError(null); }}
                placeholder="Şifrenizi tekrar girin"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="done"
                onSubmitEditing={handleRegister}
              />

              {error ? (
                <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
                  {error}
                </Text>
              ) : null}

              {success ? (
                <Text style={styles.success} accessibilityRole="alert" accessibilityLiveRegion="polite">
                  {success}
                </Text>
              ) : null}

              <AuthButton
                title={loading ? 'Kaydediliyor…' : success ? 'İstek Alındı' : 'Kayıt Ol'}
                onPress={handleRegister}
                loading={loading}
                disabled={Boolean(success)}
              />
            </View>

            <View style={styles.footer}>
              <Text style={styles.footerText}>Zaten hesabınız var mı?</Text>
              <Pressable
                accessibilityRole="button"
                disabled={loading}
                accessibilityState={{ disabled: loading }}
                onPress={() => router.dismissTo('/giris')}
                style={({ pressed }) => [styles.loginButton, pressed && styles.pressed]}
              >
                <Text style={styles.linkText}>Giriş Yap</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  keyboardContainer: { flex: 1 },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  body: { width: '100%', maxWidth: 410 },
  backButton: {
    minHeight: 44,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  backText: { fontSize: 15, color: theme.ink },
  introduction: { marginTop: 34, paddingHorizontal: 2 },
  heading: { fontSize: 32, fontWeight: '900', letterSpacing: -1, color: theme.ink },
  description: { marginTop: 8, fontSize: 14, lineHeight: 20, color: theme.ink },
  form: { marginTop: 20, padding: 16, backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: 24, boxShadow: cardShadow, gap: 15 },
  error: { color: theme.error, fontSize: 14, lineHeight: 20 },
  success: { color: '#18533B', fontSize: 15, lineHeight: 22 },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    gap: 4,
  },
  footerText: { fontSize: 16, color: theme.muted },
  loginButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  linkText: { fontSize: 16, fontWeight: '600', color: theme.accent },
  pressed: { opacity: 0.7 },
});
