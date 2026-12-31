import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, shadows, spacing, type as typography } from '@/theme/theme';

export type ToastKind = 'error' | 'success' | 'info';

export interface ToastProps {
  message: string;
  kind?: ToastKind;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Dark pill toast for rejection messages and short confirmations. */
const ICONS: Record<ToastKind, { glyph: string; background: string }> = {
  error: { glyph: '!', background: colors.terracotta },
  success: { glyph: '✓', background: colors.zambezi },
  info: { glyph: 'i', background: colors.matobo },
};

export function Toast({ message, kind = 'error', actionLabel, onAction, onDismiss, style }: ToastProps) {
  const icon = ICONS[kind];
  return (
    <View accessible accessibilityLiveRegion="polite" style={[styles.toast, shadows.card, style]}>
      <View style={[styles.icon, { backgroundColor: icon.background }]}>
        <Text allowFontScaling={false} style={styles.iconText}>
          {icon.glyph}
        </Text>
      </View>
      <Text style={[typography.small, styles.message]}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8} style={styles.action}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
      {onDismiss ? (
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={10} style={styles.dismiss}>
          <Text style={styles.dismissText}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.toast,
    borderRadius: radii.button,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
  },
  icon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  iconText: {
    color: colors.white,
    fontWeight: '900',
    fontSize: 13,
    lineHeight: 16,
  },
  message: {
    flex: 1,
    color: colors.toastText,
  },
  action: {
    marginLeft: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.tiny,
    backgroundColor: 'rgba(255,255,255,0.12)',
    minHeight: 44,
    justifyContent: 'center',
  },
  actionText: {
    color: colors.gold,
    fontSize: 12,
    fontWeight: '800',
  },
  dismiss: {
    marginLeft: spacing.sm,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: {
    color: 'rgba(255,248,235,0.65)',
    fontSize: 13,
    fontWeight: '700',
  },
});
