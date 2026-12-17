import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { theme } from '../lib/theme';
import BrandGradient from './BrandGradient';

type AuthButtonProps = {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  loading?: boolean;
  light?: boolean;
};

export default function AuthButton({
  title,
  onPress,
  secondary = false,
  disabled = false,
  loading = false,
  light = false,
}: AuthButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        light && styles.lightButton,
        isDisabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {!secondary && !light ? <BrandGradient /> : null}
      {loading ? <ActivityIndicator color={secondary && !light ? theme.accent : theme.white} /> : null}
      <Text style={[styles.text, secondary && !light && styles.secondaryText]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 17,
    overflow: 'hidden',
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  secondaryButton: { backgroundColor: theme.lavender, borderWidth: 1, borderColor: theme.border },
  lightButton: { backgroundColor: '#FFFFFF18', borderColor: '#FFFFFF56' },
  text: { fontSize: 16, fontWeight: '800', color: theme.white, textAlign: 'center', flexShrink: 1 },
  secondaryText: { color: theme.accent },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.65 },
});
