import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, shadows, spacing } from '@/theme/theme';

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

/** Large white rounded option row for sheets, with a bold green label. */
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
          <Text style={[styles.icon, destructive && { color: colors.danger }]}>{icon}</Text>
        </View>
      ) : null}
      <View style={styles.textWrap}>
        <Text style={[styles.label, destructive && { color: colors.danger }]}>{label}</Text>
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
    borderRadius: radii.button,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    marginBottom: spacing.sm + 2,
  },
  destructive: {
    backgroundColor: '#FFF8F6',
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    transform: [{ scale: 0.985 }, { translateY: 1 }],
    backgroundColor: '#F3FBF7',
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  iconWrapDanger: {
    backgroundColor: colors.dangerSoft,
  },
  icon: {
    fontSize: 17,
    color: colors.accentDark,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 21,
  },
  textWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  label: {
    color: colors.accentDark,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '900',
  },
  detail: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    marginTop: 2,
  },
  rightPill: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    backgroundColor: colors.accentSoft,
    marginLeft: spacing.xs,
  },
  rightText: {
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: '900',
  },
  chevron: {
    color: colors.muted,
    fontSize: 25,
    lineHeight: 27,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
});
