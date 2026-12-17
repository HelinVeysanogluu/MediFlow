import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { theme } from '../lib/theme';

export default function BrandGradient({ dark = false }: { dark?: boolean }) {
  const id = `mediflow-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" accessible={false}>
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={dark ? theme.navy : theme.accent} />
            <Stop offset="100%" stopColor={dark ? '#3A2B6C' : theme.violet} />
          </LinearGradient>
          {dark ? <RadialGradient id={`${id}-glow`} cx="87%" cy="8%" rx="62%" ry="94%">
            <Stop offset="0%" stopColor="#A38AF2" stopOpacity={0.21} />
            <Stop offset="100%" stopColor="#A38AF2" stopOpacity={0} />
          </RadialGradient> : null}
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
        {dark ? <Rect width={100} height={100} fill={`url(#${id}-glow)`} /> : null}
      </Svg>
    </View>
  );
}
