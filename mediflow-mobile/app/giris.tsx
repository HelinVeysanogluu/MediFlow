import { cardShadow, theme } from '../lib/theme';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { sendEmailVerification, signInWithEmailAndPassword, signOut } from 'firebase/auth';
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
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import AuthButton from '../components/AuthButton';
import MediFlowBrand from '../components/MediFlowBrand';
import { authErrorCode } from '../lib/auth-errors';
import { firebaseAuth } from '../lib/firebase-auth';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [canResend, setCanResend] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const submitting = useRef(false);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);

  async function handleLogin(resendVerification = false) {
    if (submitting.current) return;

    if (!email.trim() || !password) {
      setError('Lütfen e-posta adresini ve şifreni gir.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Lütfen geçerli bir e-posta adresi gir.');
      return;
    }

    setError(null);
    setNotice(null);
    setCanResend(false);
    Keyboard.dismiss();
    submitting.current = true;
    setLoading(true);

    try {
      const { user } = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
      if (!user.emailVerified) {
        try {
          if (resendVerification) {
            await sendEmailVerification(user);
            setNotice('Doğrulama e-postası gönderildi. Gelen kutunu ve spam klasörünü kontrol et.');
          } else {
            setError('E-posta adresin henüz doğrulanmamış. Gelen e-postadaki doğrulama bağlantısını aç.');
          }
        } finally {
          await signOut(firebaseAuth);
          setCanResend(true);
        }
        return;
      }

      setPassword('');
    } catch (loginError) {
      switch (authErrorCode(loginError)) {
        case 'auth/invalid-credential':
        case 'auth/user-not-found':
        case 'auth/wrong-password':
          setError('E-posta adresi veya şifre hatalı.');
          break;
        case 'auth/too-many-requests':
          setError('Çok fazla istek gönderildi. Bir süre bekleyip tekrar dene.');
          break;
        case 'auth/network-request-failed':
          setError('Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.');
          break;
        default:
          setError(resendVerification
            ? 'Doğrulama e-postası gönderilemedi. Daha sonra tekrar dene.'
            : 'Giriş yapılamadı. Daha sonra tekrar dene.');
      }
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
              accessibilityLabel="Karşılama ekranına dön"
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
              <Text style={styles.heading} accessibilityRole="header">Hoş geldin</Text>
              <Text style={styles.description}>
                MediFlow hesabına giriş yap.
              </Text>
            </View>

            <View style={styles.form}>
              <View style={styles.field}>
                <Text style={styles.label} nativeID="email-label">E-posta</Text>
                <View style={styles.inputContainer}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" accessible={false}>
                    <Rect x={3} y={5} width={18} height={14} rx={2} fill="none"
                      stroke={theme.muted} strokeWidth={1.5} />
                    <Path d="M4 7L12 13L20 7" fill="none" stroke={theme.muted}
                      strokeWidth={1.5} strokeLinejoin="round" />
                  </Svg>
                  <TextInput
                    accessibilityLabel="E-posta adresi"
                    editable={!loading}
                    accessibilityLabelledBy="email-label"
                    style={styles.input}
                    value={email}
                    onChangeText={(value) => { setEmail(value); setError(null); setNotice(null); setCanResend(false); }}
                    placeholder="ornek@mail.com"
                    placeholderTextColor={theme.muted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => passwordInput.current?.focus()}
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label} nativeID="password-label">Şifre</Text>
                <View style={styles.inputContainer}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" accessible={false}>
                    <Rect x={5} y={10} width={14} height={11} rx={2} fill="none"
                      stroke={theme.muted} strokeWidth={1.5} />
                    <Path d="M8 10V7A4 4 0 0 1 16 7V10" fill="none"
                      stroke={theme.muted} strokeWidth={1.5} />
                    <Circle cx={12} cy={15} r={1.2} fill={theme.muted} />
                  </Svg>
                  <TextInput
                    ref={passwordInput}
                    accessibilityLabel="Şifre"
                    editable={!loading}
                    accessibilityLabelledBy="password-label"
                    style={styles.input}
                    value={password}
                    onChangeText={(value) => { setPassword(value); setError(null); setCanResend(false); }}
                    placeholder="••••••"
                    placeholderTextColor={theme.muted}
                    secureTextEntry={!passwordVisible}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="current-password"
                    textContentType="password"
                    returnKeyType="go"
                    onSubmitEditing={() => void handleLogin()}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={passwordVisible ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    disabled={loading}
                    accessibilityState={{ disabled: loading }}
                    onPress={() => setPasswordVisible((visible) => !visible)}
                    style={({ pressed }) => [styles.eyeButton, pressed && styles.pressed]}
                  >
                    <Svg width={22} height={22} viewBox="0 0 24 24" accessible={false}>
                      <Path d="M2 12S5.5 5 12 5S22 12 22 12S18.5 19 12 19S2 12 2 12Z"
                        fill="none" stroke={theme.muted} strokeWidth={1.5} />
                      <Circle cx={12} cy={12} r={3} fill="none" stroke={theme.muted} strokeWidth={1.5} />
                      {passwordVisible ? (
                        <Path d="M3 3L21 21" stroke={theme.muted} strokeWidth={1.5} strokeLinecap="round" />
                      ) : null}
                    </Svg>
                  </Pressable>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/sifremi-unuttum', params: { email: email.trim() } })}
                disabled={loading}
                accessibilityState={{ disabled: loading }}
                style={({ pressed }) => [styles.forgotButton, pressed && styles.pressed]}
              >
                <Text style={styles.linkText}>Şifremi Unuttum?</Text>
              </Pressable>

              {error ? (
                <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
                  {error}
                </Text>
              ) : null}

              {notice ? (
                <Text style={styles.notice} accessibilityLiveRegion="polite">{notice}</Text>
              ) : null}
              {canResend ? (
                <Pressable accessibilityRole="button" disabled={loading}
                  onPress={() => void handleLogin(true)} style={({ pressed }) => [styles.forgotButton, pressed && styles.pressed]}>
                  <Text style={styles.linkText}>Doğrulama E-postasını Tekrar Gönder</Text>
                </Pressable>
              ) : null}

              <AuthButton
                title={loading ? 'Giriş yapılıyor…' : 'Giriş Yap'}
                onPress={() => void handleLogin()}
                loading={loading}
              />

              <View style={styles.footer}>
                <Text style={styles.footerText}>Hesabınız yok mu?</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/kayit')}
                  disabled={loading}
                  accessibilityState={{ disabled: loading }}
                  style={({ pressed }) => [styles.registerButton, pressed && styles.pressed]}
                >
                  <Text style={styles.linkText}>Kayıt Ol</Text>
                </Pressable>
              </View>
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
  form: { marginTop: 20, padding: 16, backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: 24, boxShadow: cardShadow },
  field: { marginBottom: 19 },
  label: { marginBottom: 7, fontSize: 14, color: theme.ink, fontWeight: '700' },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingLeft: 14,
    paddingRight: 6,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 15,
    backgroundColor: theme.field,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 14,
    fontSize: 16,
    color: theme.ink,
  },
  eyeButton: { width: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  forgotButton: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    marginTop: -16,
    marginBottom: 16,
  },
  linkText: { fontSize: 16, fontWeight: '600', color: theme.accent },
  error: { marginBottom: 16, color: theme.error, fontSize: 14, lineHeight: 20 },
  notice: { marginBottom: 16, color: '#18533B', fontSize: 14, lineHeight: 20 },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    gap: 4,
  },
  footerText: { fontSize: 16, color: theme.muted },
  registerButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  pressed: { opacity: 0.7 },
});
