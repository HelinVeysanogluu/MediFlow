import { theme } from '../lib/theme';
import { type ComponentRef, type Ref, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type AuthFieldProps = TextInputProps & {
  label: string;
  icon?: 'email' | 'password';
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
};

export default function AuthField({ label, icon, inputRef, ...inputProps }: AuthFieldProps) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const isPassword = icon === 'password';

  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.container}>
        {icon ? (
          <Svg width={20} height={20} viewBox="0 0 24 24" accessible={false}>
            {icon === 'email' ? (
              <>
                <Rect x={3} y={5} width={18} height={14} rx={2} fill="none" stroke={theme.muted} strokeWidth={1.5} />
                <Path d="M4 7L12 13L20 7" fill="none" stroke={theme.muted} strokeWidth={1.5} />
              </>
            ) : (
              <>
                <Rect x={5} y={10} width={14} height={11} rx={2} fill="none" stroke={theme.muted} strokeWidth={1.5} />
                <Path d="M8 10V7A4 4 0 0 1 16 7V10" fill="none" stroke={theme.muted} strokeWidth={1.5} />
                <Circle cx={12} cy={15} r={1.2} fill={theme.muted} />
              </>
            )}
          </Svg>
        ) : null}
        <TextInput
          {...inputProps}
          ref={inputRef}
          accessibilityLabel={label}
          style={[styles.input, inputProps.style]}
          placeholderTextColor={theme.muted}
          secureTextEntry={isPassword ? !passwordVisible : inputProps.secureTextEntry}
        />
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            disabled={inputProps.editable === false}
            accessibilityState={{ disabled: inputProps.editable === false }}
            accessibilityLabel={`${label} ${passwordVisible ? 'gizle' : 'göster'}`}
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
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 7, fontSize: 14, color: theme.ink, fontWeight: '700' },
  container: {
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
  pressed: { opacity: 0.7 },
});
