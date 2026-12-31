import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './ui/Icon';
import { colors, fonts, spacing } from '@/theme/theme';

export type TabKey = 'home' | 'learn' | 'stats' | 'settings';

const TABS: Array<{ key: TabKey; label: string; icon?: string; glyph?: string; href: Href }> = [
  { key: 'home', label: 'Home', icon: 'home', href: '/home' },
  { key: 'learn', label: 'Learn', glyph: 'Aa', href: '/learn' },
  { key: 'stats', label: 'Stats', icon: 'bar_chart', href: '/stats' },
  { key: 'settings', label: 'Settings', icon: 'settings', href: '/settings' },
];

/** Teal bottom page tabs shared by Home, Learn, Stats and Settings. Active tab gets a marigold circle. */
export function BottomTabs({ active }: { active: TabKey }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      {TABS.map((tab) => {
        const selected = tab.key === active;
        return (
          <Pressable
            key={tab.key}
            onPress={() => {
              if (!selected) router.replace(tab.href);
            }}
            accessibilityRole="button"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
          >
            <View style={[styles.circle, selected && styles.circleActive]}>
              {tab.icon ? (
                <Icon name={tab.icon} size={21} color={selected ? colors.onMarigold : colors.onZambezi} filled={selected} />
              ) : (
                <Text style={[styles.glyph, selected && styles.glyphActive]}>{tab.glyph}</Text>
              )}
            </View>
            <Text style={[styles.label, selected && styles.labelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.zambezi,
    borderTopWidth: 2,
    borderTopColor: colors.zambeziDeep,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  pressed: {
    opacity: 0.8,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.zambeziDeep,
    borderWidth: 1.5,
    borderColor: 'rgba(140, 211, 212, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  circleActive: {
    backgroundColor: colors.marigold,
    borderColor: colors.surface,
    borderWidth: 2,
  },
  glyph: {
    fontFamily: fonts.display,
    color: colors.onZambezi,
    fontSize: 19,
    lineHeight: 22,
  },
  glyphActive: {
    color: colors.onMarigold,
  },
  label: {
    fontFamily: fonts.body,
    color: colors.zambeziSoft,
    fontSize: 12,
    lineHeight: 15,
  },
  labelActive: {
    color: colors.onZambezi,
  },
});
