import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '@/theme/theme';

/** S-32 Offline banner: shown only when the browser reports it is offline. */
export function OfflineBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.wrap, style]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Text style={styles.icon}>⚡</Text>
      <Text style={styles.text}>You are offline. Saved games and learning still work.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'rgba(120, 74, 12, 0.82)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  icon: {
    color: colors.gold,
    fontSize: 14,
    fontWeight: '900',
    marginRight: spacing.sm,
  },
  text: {
    flex: 1,
    color: colors.white,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
});
