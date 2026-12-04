import { router } from 'expo-router';
import AuthButton from '../components/AuthButton';
import RecoveryLayout from '../components/RecoveryLayout';
import { useSession } from '../providers/SessionProvider';

export default function LegacyResetPasswordScreen() {
  const { user } = useSession();

  return (
    <RecoveryLayout centered title="Şifre Yenileme"
      description="Bu bağlantı eski şifre yenileme akışına ait. Yeni şifre belirlemek için MediFlow’dan yeni bir bağlantı iste.">
      {user ? (
        <AuthButton title="Ana Sayfaya Dön" onPress={() => router.replace('/ana-sayfa')} />
      ) : (
        <AuthButton title="Yeni Bağlantı İste" onPress={() => router.replace('/sifremi-unuttum')} />
      )}
    </RecoveryLayout>
  );
}
