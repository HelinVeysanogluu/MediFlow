import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

type AuthButtonProps = {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  loading?: boolean;
};

export default function AuthButton({
  title,
  onPress,
  secondary = false,
  disabled = false,
  loading = false,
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
        isDisabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {loading ? <ActivityIndicator color={secondary ? '#101057' : '#FFFFFF'} /> : null}
      <Text style={[styles.text, secondary && styles.secondaryText]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#66668D',
    backgroundColor: '#5BA5ED',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
    boxShadow: '0 3px 3px rgba(0, 0, 0, 0.22)',
  },
  secondaryButton: { backgroundColor: '#FAFAFA' },
  text: { fontSize: 20, fontWeight: '600', color: '#FFFFFF' },
  secondaryText: { color: '#101057' },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.65 },
});
