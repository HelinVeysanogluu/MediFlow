import { theme } from '../lib/theme';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '../providers/SessionProvider';

function AppNavigator() {
  const { user, loading } = useSession();

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={theme.accent} />
        <Text style={styles.loadingText} accessibilityLiveRegion="polite">Oturum kontrol ediliyor…</Text>
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="index" />
        <Stack.Screen name="giris" />
        <Stack.Screen name="kayit" />
        <Stack.Screen name="sifremi-unuttum" />
      </Stack.Protected>
      <Stack.Screen name="sifre-yenile" />
      <Stack.Protected guard={Boolean(user)}>
        <Stack.Screen name="ana-sayfa" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SessionProvider>
        <AppNavigator />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
    gap: 16,
  },
  loadingText: { fontSize: 16, color: theme.ink },
});
