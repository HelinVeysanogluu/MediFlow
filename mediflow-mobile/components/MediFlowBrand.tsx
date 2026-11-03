import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export default function MediFlowBrand() {
  return (
    <View style={styles.brand}>
      <View style={styles.logo} accessible={false}>
        <Svg width={64} height={64} viewBox="0 0 64 64">
          <Path
            d="M32 54C26 51 8 40 8 23C8 10 23 6 32 17C41 6 56 10 56 23C56 40 38 51 32 54Z"
            fill="none" stroke="#4566FF" strokeWidth={4} strokeLinejoin="round"
          />
          <Path
            d="M15 32H22L27 22L34 42L39 28L43 35H49"
            fill="none" stroke="#4566FF" strokeWidth={3.5}
            strokeLinecap="round" strokeLinejoin="round"
          />
        </Svg>
      </View>
      <Text style={styles.title}>MediFlow</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center' },
  logo: {
    width: 78,
    height: 78,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 3px 3px rgba(0, 0, 0, 0.22)',
  },
  title: { marginTop: 20, fontSize: 28, fontWeight: '700', color: '#101057' },
});
