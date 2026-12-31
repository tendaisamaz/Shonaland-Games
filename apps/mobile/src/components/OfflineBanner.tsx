import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radii, spacing } from '@/theme/theme';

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
    borderWidth: 2,
    borderColor: colors.tileBorder,
    backgroundColor: colors.marigoldSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  icon: {
    color: colors.terracotta,
    fontSize: 14,
    fontWeight: '900',
    marginRight: spacing.sm,
  },
  text: {
    flex: 1,
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
    lineHeight: 17,
  },
});
