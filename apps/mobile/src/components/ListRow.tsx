import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, type as typography } from '@/theme/theme';

export interface ListRowProps {
  title: string;
  detail?: string;
  icon?: string;
  right?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
  last?: boolean;
}

export function ListRow({ title, detail, icon, right, onPress, destructive = false, last = false }: ListRowProps) {
  const content = (
    <>
      {icon ? (
        <View style={[styles.iconWrap, destructive && styles.iconWrapDanger]}>
          <Text style={[styles.icon, destructive && { color: colors.danger }]}>{icon}</Text>
        </View>
      ) : null}
      <View style={styles.textWrap}>
        <Text style={[styles.title, destructive && { color: colors.danger }]}>{title}</Text>
        {detail ? <Text style={[typography.small, styles.detail]}>{detail}</Text> : null}
      </View>
      {right ?? (onPress ? <Text style={styles.chevron}>›</Text> : null)}
    </>
  );

  if (!onPress) {
    return <View style={[styles.row, !last && styles.divider]}>{content}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    minHeight: 56,
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pressed: {
    opacity: 0.65,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  iconWrapDanger: {
    backgroundColor: colors.dangerSoft,
  },
  icon: {
    fontSize: 16,
    color: colors.accentDark,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 20,
  },
  textWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  title: {
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
    fontWeight: '800',
  },
  detail: {
    marginTop: 2,
  },
  chevron: {
    fontSize: 24,
    color: colors.muted,
    fontWeight: '700',
    marginLeft: spacing.xs,
  },
});
