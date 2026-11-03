import { router } from 'expo-router';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AuthButton from '../components/AuthButton';
import MediFlowBrand from '../components/MediFlowBrand';

export default function WelcomeScreen() {
  const { height } = useWindowDimensions();

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={[styles.introduction, { paddingTop: height * 0.1 }]}>
          <MediFlowBrand />
          <Text style={styles.subtitle} accessibilityRole="header">Akıllı Hastane Sistemi</Text>
          <Text style={styles.description}>
            Sıranı anlık olarak takip et, bekleme süreni öğren ve polikliniğine kolayca ulaş.
          </Text>
        </View>

        <View style={[styles.actions, { marginTop: height * 0.16 }]}>
          <AuthButton title="Giriş Yap" onPress={() => router.push('/giris')} />
          <AuthButton
            title="Kayıt Ol"
            secondary
            onPress={() => router.push('/kayit')}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#CEE0F3',
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingBottom: 48,
  },
  introduction: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
  },
  subtitle: {
    marginTop: 24,
    fontSize: 20,
    fontWeight: '600',
    color: '#101057',
    textAlign: 'center',
  },
  description: {
    marginTop: 20,
    fontSize: 14,
    lineHeight: 20,
    color: '#161616',
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    maxWidth: 312,
    gap: 44,
  },
});
