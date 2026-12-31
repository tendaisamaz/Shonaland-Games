import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme/theme';

/** Warm soapstone cream backdrop used behind every screen. */
export function FeltBackground() {
  return (
    <View pointerEvents="none" style={styles.root}>
      <View style={styles.base} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  base: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.page,
  },
});
