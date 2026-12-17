import { cardShadow, theme } from '../lib/theme';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import MediFlowBrand from './MediFlowBrand';

export default function RecoveryLayout({ title, description, children, centered = false }: {
  title: string;
  description: string;
  children: ReactNode;
  centered?: boolean;
}) {
  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.content, centered && styles.centeredContent]}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
          <View style={styles.body}>
            <MediFlowBrand compact />
            <View style={centered ? styles.centeredIntroduction : undefined}>
              {centered ? <View style={styles.lockBadge} accessible={false}>
                <Svg width={30} height={30} viewBox="0 0 24 24">
                  <Rect x={5} y={10} width={14} height={11} rx={2} fill="none"
                    stroke={theme.accent} strokeWidth={1.5} />
                  <Path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none"
                    stroke={theme.accent} strokeWidth={1.5} strokeLinecap="round" />
                  <Circle cx={12} cy={15} r={1} fill={theme.accent} />
                  <Path d="M12 16v2" stroke={theme.accent} strokeWidth={1.5} strokeLinecap="round" />
                </Svg>
              </View> : null}
              <Text style={[styles.title, centered && styles.centeredTitle]} accessibilityRole="header">{title}</Text>
              <Text style={[styles.description, centered && styles.centeredDescription]}>{description}</Text>
            </View>
            <View style={[styles.form, centered && styles.centeredForm]}>{children}</View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const recoveryStyles = StyleSheet.create({
  error: { color: theme.error, fontSize: 14, lineHeight: 21 },
  success: { color: '#18533B', fontSize: 15, lineHeight: 22 },
  hint: { color: theme.ink, fontSize: 14, lineHeight: 21 },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { flexGrow: 1, alignItems: 'center', padding: 24 },
  centeredContent: { paddingTop: 56, paddingHorizontal: 16, paddingBottom: 40 },
  body: { width: '100%', maxWidth: 410 },
  title: { marginTop: 36, color: theme.ink, fontSize: 29, fontWeight: '900', letterSpacing: -0.7 },
  description: { marginTop: 12, color: theme.ink, fontSize: 15, lineHeight: 22 },
  form: { marginTop: 24, gap: 16, padding: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 24, boxShadow: cardShadow },
  centeredIntroduction: { marginTop: 40, alignItems: 'center' },
  lockBadge: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: theme.lavender, alignItems: 'center', justifyContent: 'center',
  },
  centeredTitle: { marginTop: 12, fontSize: 20, textAlign: 'center' },
  centeredDescription: { marginTop: 10, fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 330 },
  centeredForm: { marginTop: 24, gap: 16 },
});
