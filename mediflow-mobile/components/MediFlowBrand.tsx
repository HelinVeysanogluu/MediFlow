import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { theme } from '../lib/theme';
import BrandGradient from './BrandGradient';

export default function MediFlowBrand({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <View style={[styles.brand, compact && styles.inline]}>
      <View style={[styles.logo, compact && styles.compactLogo]} accessible={false}>
        <BrandGradient />
        <Svg width={compact ? 31 : 52} height={compact ? 31 : 52} viewBox="0 0 64 64">
          <Path
            d="M32 54C26 51 8 40 8 23C8 10 23 6 32 17C41 6 56 10 56 23C56 40 38 51 32 54Z"
            fill="none" stroke="#FFFFFF" strokeWidth={4} strokeLinejoin="round"
          />
          <Path
            d="M15 32H22L27 22L34 42L39 28L43 35H49"
            fill="none" stroke="#FFFFFF" strokeWidth={3.5}
            strokeLinecap="round" strokeLinejoin="round"
          />
        </Svg>
      </View>
      <Text style={[styles.title, compact && styles.compactTitle, light && styles.light]}>MediFlow</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: 12 },
  inline: { flexDirection: 'row' },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 23,
    overflow: 'hidden',
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactLogo: { width: 42, height: 42, borderRadius: 14 },
  title: { fontSize: 34, fontWeight: '900', color: theme.ink, letterSpacing: -1.2 },
  compactTitle: { fontSize: 24, letterSpacing: -0.7 },
  light: { color: theme.white },
});
