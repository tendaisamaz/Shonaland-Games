import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '@/theme/theme';

export function OfflineBanner({ message = 'Offline — local play only' }: { message?: string }) {
  return (
    <View accessible accessibilityLiveRegion="polite" style={styles.banner}>
      <View style={styles.dot} />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.warnSoft,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(229, 138, 31, 0.35)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.warn,
    marginRight: spacing.sm,
  },
  text: {
    color: '#7A4A12',
    fontSize: 13,
    fontWeight: '800',
  },
});
