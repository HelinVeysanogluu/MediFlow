import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Text } from 'react-native';
import AuthButton from '../components/AuthButton';
import AuthField from '../components/AuthField';
import RecoveryLayout, { recoveryStyles as styles } from '../components/RecoveryLayout';
import { firebaseAuth } from '../lib/firebase-auth';
import { requestPasswordReset } from '../lib/password-recovery';

export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const submitting = useRef(false);

  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function sendEmail() {
    if (submitting.current || cooldown > 0) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Lütfen geçerli bir e-posta adresi gir.');
      return;
    }
    Keyboard.dismiss();
    submitting.current = true;
    setLoading(true);
    setError(null);
    setSent(false);
    try {
      const result = await requestPasswordReset(firebaseAuth, email.trim());
      if (result !== 'sent') {
        if (result === 'rate-limited') {
          setCooldown(60);
          setError('Çok fazla istek gönderildi. Bir süre bekleyip tekrar dene.');
        } else {
          setError('E-posta gönderilemedi. Bağlantını kontrol edip daha sonra tekrar dene.');
        }
        return;
      }
      setSent(true);
      setCooldown(60);
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <RecoveryLayout centered title="Şifremi Unuttum"
      description="E-posta adresinizi girin; şifrenizi sıfırlamanız için size bir bağlantı gönderelim.">
      <AuthField label="E-posta" icon="email" value={email} editable={!loading}
        onChangeText={(value) => { setEmail(value); setSent(false); setError(null); }}
        placeholder="ornek@mail.com" keyboardType="email-address" autoCapitalize="none"
        autoCorrect={false} autoComplete="email" textContentType="emailAddress" maxLength={254}
        returnKeyType="send" onSubmitEditing={sendEmail} />
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      {sent ? <Text style={styles.success} accessibilityLiveRegion="polite">
        Bu adresle kayıtlı bir hesap varsa şifre yenileme bağlantısı gönderildi. Bağlantıyı tarayıcıda açıp yeni şifreni belirle, ardından MediFlow’a dönüp giriş yap.
      </Text> : null}
      <AuthButton title={loading ? 'Gönderiliyor…' : cooldown ? `Tekrar gönder (${cooldown} sn)` : 'Bağlantı Gönder'}
        loading={loading} disabled={cooldown > 0} onPress={sendEmail} />
      <AuthButton title="Girişe Dön" secondary disabled={loading} onPress={() => router.replace('/giris')} />
    </RecoveryLayout>
  );
}
