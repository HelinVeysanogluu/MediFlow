import { type AuthError } from '@supabase/supabase-js';
import { router } from 'expo-router';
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
import { supabase } from '../lib/supabase';

function registrationErrorMessage(error: AuthError) {
  switch (error.code) {
    case 'user_already_exists':
    case 'email_exists':
      return 'Bu e-posta adresiyle kayıtlı bir hesap var. Giriş yapmayı deneyebilirsin.';
    case 'email_address_invalid':
      return 'Bu e-posta adresi kabul edilmedi. Örnek veya deneme adresi yerine erişebildiğin gerçek bir e-posta adresi kullan.';
    case 'validation_failed':
      return 'Kayıt bilgileri kabul edilmedi. E-posta adresini ve formdaki bilgileri kontrol et.';
    case 'weak_password':
      return 'Şifren yeterince güçlü değil. Daha uzun ve farklı karakterler içeren bir şifre dene.';
    case 'password_too_long':
      return 'Şifren çok uzun. Daha kısa bir şifre dene.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Çok fazla istek gönderildi. Bir süre bekleyip tekrar dene.';
    case 'email_address_not_authorized':
      return 'Bu adrese doğrulama e-postası gönderilemiyor. E-posta gönderim ayarlarının kontrol edilmesi gerekiyor.';
    case 'signup_disabled':
      return 'Yeni hesap kaydı şu anda kapalı.';
    default:
      return error.status === 0 || error.name === 'AuthRetryableFetchError'
        ? 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.'
        : 'Kayıt işlemi tamamlanamadı. Lütfen daha sonra tekrar dene.';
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
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() } },
      });

      if (signUpError) {
        setError(registrationErrorMessage(signUpError));
        return;
      }
      if (!data.user) {
        setError('Kayıt işlemi tamamlanamadı. Lütfen tekrar dene.');
        return;
      }

      setPassword('');
      setPasswordRepeat('');
      setSuccess(data.session
        ? 'Hesabın oluşturuldu.'
        : 'Kayıt isteğin alındı. Doğrulama için e-posta kutunu kontrol et. Bu adresle zaten hesabın varsa giriş yapabilirsin.');
    } catch {
      setError('Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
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
                <Path d="M15 5L8 12L15 19" fill="none" stroke="#101057" strokeWidth={2}
                  strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              <Text style={styles.backText}>Geri</Text>
            </Pressable>

            <MediFlowBrand />

            <View style={styles.introduction}>
              <Text style={styles.heading} accessibilityRole="header">Hesap Oluştur</Text>
              <Text style={styles.description}>Siz de MediFlow’a katılın.</Text>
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
  screen: { flex: 1, backgroundColor: '#CEE0F3' },
  keyboardContainer: { flex: 1 },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  body: { width: '100%', maxWidth: 360 },
  backButton: {
    minHeight: 44,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  backText: { fontSize: 15, color: '#101057' },
  introduction: { marginTop: 24 },
  heading: { fontSize: 22, fontWeight: '700', color: '#101057' },
  description: { marginTop: 8, fontSize: 14, lineHeight: 20, color: '#161616' },
  form: { marginTop: 28, gap: 20 },
  error: { color: '#A52030', fontSize: 14, lineHeight: 20 },
  success: { color: '#18533B', fontSize: 15, lineHeight: 22 },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    gap: 4,
  },
  footerText: { fontSize: 16, color: '#6F6F6F' },
  loginButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  linkText: { fontSize: 16, fontWeight: '600', color: '#4947E8' },
  pressed: { opacity: 0.7 },
});
