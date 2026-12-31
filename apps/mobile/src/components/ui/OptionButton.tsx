import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radii, shadows, spacing } from '@/theme/theme';

export interface OptionButtonProps {
  label: string;
  detail?: string;
  icon?: string;
  rightLabel?: string;
  onPress?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Raised white option card for sheets, with a teal Boogaloo label. */
export function OptionButton({
  label,
  detail,
  icon,
  rightLabel,
  onPress,
  destructive = false,
  disabled = false,
  style,
}: OptionButtonProps) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      style={({ pressed }) => [
        styles.row,
        shadows.row,
        destructive && styles.destructive,
        disabled && styles.disabled,
        pressed && !disabled ? styles.pressed : null,
        style,
      ]}
    >
      {icon ? (
        <View style={[styles.iconWrap, destructive && styles.iconWrapDanger]}>
          <Text style={[styles.icon, destructive && { color: colors.terracotta }]}>{icon}</Text>
        </View>
      ) : null}
      <View style={styles.textWrap}>
        <Text style={[styles.label, destructive && { color: colors.terracotta }]}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {rightLabel ? (
        <View style={styles.rightPill}>
          <Text style={styles.rightText}>{rightLabel}</Text>
        </View>
      ) : onPress ? (
        <Text style={styles.chevron}>›</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 62,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    marginBottom: spacing.sm + 2,
  },
  destructive: {
    backgroundColor: colors.terracottaSoft,
    borderColor: '#E9B3A8',
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    transform: [{ translateY: 2 }],
    borderBottomWidth: 2,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.zambeziSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  iconWrapDanger: {
    backgroundColor: '#FFD3C8',
  },
  icon: {
    fontFamily: fonts.display,
    fontSize: 19,
    color: colors.zambeziDeep,
    textAlign: 'center',
    lineHeight: 23,
  },
  textWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  label: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 19,
    lineHeight: 23,
  },
  detail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  rightPill: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    backgroundColor: colors.marigoldSoft,
    marginLeft: spacing.xs,
  },
  rightText: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
  },
  chevron: {
    color: colors.zambezi,
    fontSize: 26,
    lineHeight: 28,
    fontWeight: '600',
    marginLeft: spacing.xs,
  },
});
