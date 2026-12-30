import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadFlags } from '@/lib/flags';
import { colors, radii, shadows, spacing } from '@/theme/theme';

interface GameRowProps {
  glyph: string;
  tone: string;
  title: string;
  detail: string;
  action: [string, string];
  onPress: () => void;
  featured?: boolean;
}

function GameRow({ glyph, tone, title, detail, action, onPress, featured = false }: GameRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}. ${action.filter(Boolean).join(' ')}`}
      style={({ pressed }) => [styles.row, shadows.card, featured && styles.rowFeatured, pressed && styles.pressed]}
    >
      <View style={styles.rowLeft}>
        <View style={[styles.avatar, { backgroundColor: tone }]}>
          <Text style={styles.avatarGlyph}>{glyph}</Text>
          <View style={styles.avatarTile}>
            <Text style={styles.avatarTileText}>{glyph.slice(0, 1)}</Text>
          </View>
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.rowDetail}>{detail}</Text>
        </View>
      </View>
      <View style={styles.rowAction}>
        <View style={styles.rowChevronCircle}>
          <Text style={styles.rowChevron}>›</Text>
        </View>
        <Text style={styles.rowActionText}>{action[0]}</Text>
        {action[1] ? <Text style={styles.rowActionText}>{action[1]}</Text> : null}
      </View>
    </Pressable>
  );
}

/** S-05 New Game: local game hub styled after the reference New Game screen. */
export default function PlayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [opening, setOpening] = useState(false);
  const [query, setQuery] = useState('');

  const openLocalMode = async (href: '/setup' | '/setup?mode=bot') => {
    if (opening) return;
    setOpening(true);
    try {
      const flags = await loadFlags();
      if (!flags.tourSeen) {
        router.push('/how-to-play?from=play');
        return;
      }
      router.push(href);
    } catch {
      router.push(href);
    } finally {
      setOpening(false);
    }
  };

  const needle = query.trim().toLowerCase();
  const modes = [
    {
      key: 'bot',
      title: 'Practice with Muku',
      detail: 'You choose the difficulty.',
      search: 'practice with muku bot computer easy medium hard',
      href: '/setup?mode=bot' as const,
      glyph: 'M',
      tone: '#2D9FB8',
      section: 'Play vs the Computer',
      action: ['PLAY', 'NOW'] as [string, string],
    },
    {
      key: 'pass',
      title: 'Pass & Play',
      detail: '2–4 players on one device.',
      search: 'pass and play player local friends device multiplayer',
      href: '/setup' as const,
      glyph: '♟',
      tone: '#F7941D',
      section: 'Play vs Player',
      action: ['PLAY', 'NOW'] as [string, string],
    },
  ];
  const visible = modes.filter(
    (mode) =>
      !needle ||
      mode.title.toLowerCase().includes(needle) ||
      mode.detail.toLowerCase().includes(needle) ||
      mode.search.includes(needle),
  );

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable
          onPress={() => {
            if ((router as { canGoBack?: () => boolean }).canGoBack?.()) router.back();
            else router.replace('/home');
          }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={10}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <Text style={styles.backGlyph}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>New Game</Text>
        <Pressable
          onPress={() => void openLocalMode('/setup')}
          accessibilityRole="button"
          accessibilityLabel="Open Player Selection"
          hitSlop={10}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <Text style={styles.peopleGlyph}>👥</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.searchWrap}>
          <Text style={styles.searchGlyph}>⌕</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search game modes"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            accessibilityLabel="Search game modes"
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>

        {visible.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>No game modes match your search.</Text>
          </View>
        ) : (
          ['Play vs the Computer', 'Play vs Player'].map((section) => {
            const rows = visible.filter((mode) => mode.section === section);
            if (rows.length === 0) return null;
            return (
              <View key={section}>
                <View style={styles.band}>
                  <Text style={styles.bandText}>{section}</Text>
                </View>
                <View style={styles.sectionBody}>
                  {rows.map((mode, index) => (
                    <GameRow
                      key={mode.key}
                      glyph={mode.glyph}
                      tone={mode.tone}
                      title={mode.title}
                      detail={mode.detail}
                      action={mode.action}
                      featured={index === 0 && section === 'Play vs the Computer'}
                      onPress={() => void openLocalMode(mode.href)}
                    />
                  ))}
                </View>
              </View>
            );
          })
        )}

        <View style={styles.band}>
          <Text style={styles.bandText}>Others</Text>
        </View>
        <View style={styles.sectionBody}>
          <View style={styles.othersRow}>
            <Pressable
              onPress={() => void openLocalMode('/setup')}
              accessibilityRole="button"
              accessibilityLabel="Multiplayer. Pick local players."
              style={({ pressed }) => [styles.otherButton, shadows.card, pressed && styles.pressed]}
            >
              <View style={styles.otherIcon}>
                <Text style={styles.otherIconText}>👥</Text>
              </View>
              <View style={styles.otherText}>
                <Text style={styles.otherTitle}>Multiplayer</Text>
                <Text style={styles.otherDetail}>Pick local players</Text>
              </View>
            </Pressable>
            <Pressable
              onPress={() => router.push('/stats')}
              accessibilityRole="button"
              accessibilityLabel="My Stats. See your games and words."
              style={({ pressed }) => [styles.otherButton, shadows.card, pressed && styles.pressed]}
            >
              <View style={[styles.otherIcon, styles.otherIconAlt]}>
                <Text style={styles.otherIconText}>★</Text>
              </View>
              <View style={styles.otherText}>
                <Text style={styles.otherTitle}>My Stats</Text>
                <Text style={styles.otherDetail}>Games and words</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.feltDark,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.18)',
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backGlyph: {
    color: colors.white,
    fontSize: 29,
    lineHeight: 31,
    fontWeight: '700',
    marginTop: -2,
  },
  peopleGlyph: {
    fontSize: 18,
    lineHeight: 22,
  },
  headerTitle: {
    flex: 1,
    color: colors.white,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingTop: spacing.md,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: '#C9D6EA',
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.md,
    height: 48,
    marginBottom: spacing.md,
    ...shadows.card,
  },
  searchGlyph: {
    color: colors.pageInk,
    fontSize: 22,
    fontWeight: '700',
    marginRight: spacing.sm,
  },
  searchInput: {
    flex: 1,
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
    height: '100%',
  },
  band: {
    backgroundColor: colors.band,
    paddingVertical: 8,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  bandText: {
    color: colors.white,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '900',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    textShadowColor: 'rgba(9, 47, 34, 0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  sectionBody: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#F8FAFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#DCE4F2',
    overflow: 'hidden',
    marginBottom: spacing.md,
    minHeight: 86,
  },
  rowFeatured: {
    backgroundColor: '#FFF9E8',
    borderColor: '#F3D9A4',
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minWidth: 0,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 3,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
    ...shadows.card,
  },
  avatarGlyph: {
    color: colors.white,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '900',
  },
  avatarTile: {
    position: 'absolute',
    right: -6,
    bottom: -5,
    width: 22,
    height: 24,
    borderRadius: 5,
    backgroundColor: colors.tileFace,
    borderWidth: 1,
    borderColor: colors.tileEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTileText: {
    color: colors.tileInk,
    fontSize: 12,
    fontWeight: '900',
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    color: colors.pageInk,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '900',
  },
  rowDetail: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    marginTop: 2,
  },
  rowAction: {
    width: 84,
    backgroundColor: colors.tabCream,
    borderLeftWidth: 1,
    borderLeftColor: '#EBE2C4',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  rowChevronCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(36,60,107,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  rowChevron: {
    color: colors.pageInk,
    fontSize: 18,
    lineHeight: 20,
    fontWeight: '900',
    marginTop: -1,
  },
  rowActionText: {
    color: colors.pageInk,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '900',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  othersRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  otherButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#DCE4F2',
    padding: spacing.sm,
    minHeight: 64,
  },
  otherIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E4EEFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  otherIconAlt: {
    backgroundColor: colors.orangeSoft,
  },
  otherIconText: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.pageInk,
  },
  otherText: {
    flex: 1,
    minWidth: 0,
  },
  otherTitle: {
    color: colors.pageInk,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '900',
  },
  otherDetail: {
    color: colors.inkSoft,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '600',
    marginTop: 1,
  },
  emptyWrap: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.inkSoft,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
});
