import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ImageBackground, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AuthButton from '../components/AuthButton';
import MediFlowBrand from '../components/MediFlowBrand';
import { theme } from '../lib/theme';

const welcomeImage = require('../assets/welcome-hospital.png');

export default function WelcomeScreen() {
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ImageBackground source={welcomeImage} style={styles.hero} resizeMode="cover">
        <SafeAreaView style={styles.safeArea}>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} bounces={false}>
            <View style={styles.intro}>
              <MediFlowBrand light />
              <Text style={styles.title} accessibilityRole="header">Hastane ziyaretini planla</Text>
              <Text style={styles.description}>Randevularına bak, sıranı takip et ve hastaneye yol tarifi al.</Text>
            </View>
            <View style={styles.actions}>
              <AuthButton title="Giriş Yap" onPress={() => router.push('/giris')} />
              <AuthButton title="Kayıt Ol" secondary light onPress={() => router.push('/kayit')} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.navy, alignItems: 'center' },
  hero: { flex: 1, width: '100%', maxWidth: 520 },
  safeArea: { flex: 1, backgroundColor: '#17153D24' },
  content: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 42, paddingBottom: 18, gap: 200 },
  intro: { alignItems: 'center', paddingHorizontal: 8, gap: 10 },
  title: { color: theme.white, fontSize: 26, lineHeight: 32, fontWeight: '800', textAlign: 'center', letterSpacing: -0.7 },
  description: { color: '#EEE8FC', fontSize: 15, lineHeight: 23, textAlign: 'center', maxWidth: 290 },
  actions: { backgroundColor: '#181537D6', borderColor: '#FFFFFF30', borderWidth: 1, borderRadius: 25, padding: 13, gap: 9 },
});
