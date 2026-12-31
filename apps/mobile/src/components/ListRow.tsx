import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from './ui/Icon';
import { colors, fonts, spacing } from '@/theme/theme';

export interface ListRowProps {
  title: string;
  detail?: string;
  /** Text glyph shown in the icon circle (kept for older callers). */
  icon?: string;
  /** Material Symbols name shown in the icon circle, for example "help". */
  iconName?: string;
  right?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
  last?: boolean;
}

export function ListRow({ title, detail, icon, iconName, right, onPress, destructive = false, last = false }: ListRowProps) {
  const content = (
    <>
      {iconName || icon ? (
        <View style={[styles.iconWrap, destructive && styles.iconWrapDanger]}>
          {iconName ? (
            <Icon name={iconName} size={20} color={destructive ? colors.terracotta : colors.zambeziDeep} />
          ) : (
            <Text style={[styles.icon, destructive && { color: colors.terracotta }]}>{icon}</Text>
          )}
        </View>
      ) : null}
      <View style={styles.textWrap}>
        <Text style={[styles.title, destructive && { color: colors.terracotta }]}>{title}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron_right" size={22} color={colors.zambezi} /> : null)}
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
    opacity: 0.7,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.zambeziSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  iconWrapDanger: {
    backgroundColor: colors.terracottaSoft,
  },
  icon: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 22,
    color: colors.zambeziDeep,
    textAlign: 'center',
  },
  textWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  detail: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.inkSoft,
    marginTop: 2,
  },
});
