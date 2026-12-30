import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme/theme';

export type TabKey = 'home' | 'learn' | 'stats' | 'settings';

const TABS: Array<{ key: TabKey; label: string; glyph: string; href: Href }> = [
  { key: 'home', label: 'Home', glyph: '⌂', href: '/home' },
  { key: 'learn', label: 'Learn', glyph: 'Aa', href: '/learn' },
  { key: 'stats', label: 'Stats', glyph: '▤', href: '/stats' },
  { key: 'settings', label: 'Settings', glyph: '⚙', href: '/settings' },
];

/** Bottom page tabs shared by Home, Learn, Stats and Settings. */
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
              <Text style={[styles.glyph, selected && styles.glyphActive]}>{tab.glyph}</Text>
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
    backgroundColor: colors.feltDark,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    boxShadow: '0 -5px 14px rgba(9, 47, 34, 0.22)',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  pressed: {
    opacity: 0.75,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  circleActive: {
    backgroundColor: colors.surface,
    borderColor: colors.surface,
  },
  glyph: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '900',
  },
  glyphActive: {
    color: colors.accentDark,
  },
  label: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '800',
  },
  labelActive: {
    color: colors.white,
    fontWeight: '900',
  },
});
