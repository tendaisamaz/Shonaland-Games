import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { ChevronRibbon } from '@/components/ChevronRibbon';
import { Icon } from '@/components/ui';
import { loadFlags } from '@/lib/flags';
import { colors, fonts, radii, shadows, spacing } from '@/theme/theme';

interface GameRowProps {
  glyph?: string;
  icon?: string;
  tone: string;
  glyphColor?: string;
  tile: string;
  title: string;
  detail: string;
  action: [string, string];
  onPress: () => void;
}

function SectionBand({ label, tone }: { label: string; tone: string }) {
  return (
    <View style={[styles.band, { backgroundColor: tone }]}>
      <Text style={styles.bandText}>{label}</Text>
      <ChevronRibbon style={styles.bandRibbon} height={9} opacity={0.34} />
    </View>
  );
}

function GameRow({ glyph, icon, tone, glyphColor = colors.white, tile, title, detail, action, onPress }: GameRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}. ${action.filter(Boolean).join(' ')}`}
      style={({ pressed }) => [styles.row, shadows.card, pressed && styles.pressed]}
    >
      <View style={styles.rowLeft}>
        <View style={[styles.avatar, { backgroundColor: tone }]}>
          {icon ? (
            <Icon name={icon} size={22} color={glyphColor} filled />
          ) : (
            <Text style={[styles.avatarGlyph, { color: glyphColor }]}>{glyph}</Text>
          )}
          <View style={styles.avatarTile}>
            <Text style={styles.avatarTileText}>{tile}</Text>
          </View>
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.rowDetail}>{detail}</Text>
        </View>
      </View>
      <View style={styles.rowAction}>
        <View style={styles.rowChevronCircle}>
          <Icon name="chevron_right" size={18} color={colors.onMarigold} />
        </View>
        <Text style={styles.rowActionText}>{action[0]}</Text>
        {action[1] ? <Text style={styles.rowActionText}>{action[1]}</Text> : null}
      </View>
    </Pressable>
  );
}

/** S-05 New Game: local game hub styled with Zambezi & Msasa bands and cards. */
export default function PlayScreen() {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [query, setQuery] = useState('');

  type ModeHref = '/setup' | '/setup?mode=bot' | '/online-setup' | '/join';
  const openMode = async (href: ModeHref) => {
    if (opening) return;
    setOpening(true);
    try {
      if (href === '/online-setup' || href === '/join') {
        router.push(href);
        return;
      }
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
      icon: undefined as string | undefined,
      tone: colors.zambezi,
      glyphColor: colors.white,
      tile: 'M',
      section: 'Play vs the Computer',
      action: ['PLAY', 'NOW'] as [string, string],
    },
    {
      key: 'pass',
      title: 'Pass & Play',
      detail: '2–4 players on one device.',
      search: 'pass and play player local friends device multiplayer',
      href: '/setup' as const,
      glyph: undefined as string | undefined,
      icon: 'person' as string | undefined,
      tone: colors.terracotta,
      glyphColor: colors.white,
      tile: '2+',
      section: 'Play vs Player',
      action: ['PLAY', 'NOW'] as [string, string],
    },
    {
      key: 'friend',
      title: 'Friend Game',
      detail: 'Play online with a code.',
      search: 'friend online invite code share create lobby',
      href: '/online-setup' as const,
      glyph: undefined as string | undefined,
      icon: 'group' as string | undefined,
      tone: colors.matobo,
      glyphColor: colors.white,
      tile: 'F',
      section: 'Play Online',
      action: ['CREATE', 'GAME'] as [string, string],
    },
    {
      key: 'join',
      title: 'Join with Code',
      detail: 'Enter a 6-character code.',
      search: 'join online invite code friend enter link',
      href: '/join' as const,
      glyph: '#' as string | undefined,
      icon: undefined as string | undefined,
      tone: colors.zambezi,
      glyphColor: colors.white,
      tile: '6',
      section: 'Play Online',
      action: ['JOIN', 'GAME'] as [string, string],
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
    <AppScreen
      title="New Game"
      contentStyle={styles.content}
      right={
        <Pressable
          onPress={() => void openMode('/setup')}
          accessibilityRole="button"
          accessibilityLabel="Open Player Selection"
          hitSlop={8}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <Icon name="group" size={20} color={colors.onZambezi} />
        </Pressable>
      }
    >
      <View style={styles.searchWrap}>
        <View style={styles.searchField}>
          <Icon name="search" size={19} color={colors.inkSoft} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search game modes"
            placeholderTextColor={colors.inkSoft}
            style={styles.searchInput}
            accessibilityLabel="Search game modes"
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
      </View>

      {visible.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>No game modes match your search.</Text>
        </View>
      ) : (
        ['Play vs the Computer', 'Play vs Player', 'Play Online'].map((section) => {
          const rows = visible.filter((mode) => mode.section === section);
          if (rows.length === 0) return null;
          const tone =
            section === 'Play vs the Computer'
              ? colors.zambezi
              : section === 'Play vs Player'
                ? colors.terracotta
                : colors.matobo;
          return (
            <View key={section} style={styles.section}>
              <SectionBand label={section} tone={tone} />
              <View style={styles.sectionBody}>
                {rows.map((mode) => (
                  <GameRow
                    key={mode.key}
                    glyph={mode.glyph}
                    icon={mode.icon}
                    tone={mode.tone}
                    glyphColor={mode.glyphColor}
                    tile={mode.tile}
                    title={mode.title}
                    detail={mode.detail}
                    action={mode.action}
                    onPress={() => void openMode(mode.href)}
                  />
                ))}
              </View>
            </View>
          );
        })
      )}

      <View style={styles.section}>
        <SectionBand label="Others" tone={colors.matobo} />
        <View style={styles.othersRow}>
          <Pressable
            onPress={() => void openMode('/setup')}
            accessibilityRole="button"
            accessibilityLabel="Multiplayer. Pick local players."
            style={({ pressed }) => [styles.otherButton, shadows.card, pressed && styles.pressed]}
          >
            <View style={[styles.otherIcon, { backgroundColor: colors.matoboSoft }]}>
              <Icon name="group" size={20} color={colors.matobo} filled />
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
            <View style={[styles.otherIcon, { backgroundColor: colors.marigoldSoft }]}>
              <Icon name="star" size={20} color={colors.onMarigold} filled />
            </View>
            <View style={styles.otherText}>
              <Text style={styles.otherTitle}>My Stats</Text>
              <Text style={styles.otherDetail}>Games and words</Text>
            </View>
          </Pressable>
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 0,
    paddingBottom: spacing.xxl,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.zambeziDeep,
    borderWidth: 2,
    borderColor: colors.inversePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    paddingHorizontal: spacing.lg,
  },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
    minHeight: 44,
  },
  section: {
    gap: spacing.md,
  },
  band: {
    paddingVertical: spacing.sm,
    paddingBottom: spacing.sm + 4,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  bandRibbon: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  bandText: {
    fontFamily: fonts.display,
    color: colors.onZambezi,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  sectionBody: {
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    overflow: 'hidden',
    minHeight: 88,
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    gap: spacing.md,
    minWidth: 0,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarGlyph: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
  },
  avatarTile: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: colors.tileFace,
    borderWidth: 1,
    borderColor: colors.tileBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTileText: {
    fontFamily: fonts.display,
    color: colors.tileInk,
    fontSize: 12,
    lineHeight: 14,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 21,
  },
  rowDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  rowAction: {
    width: 86,
    backgroundColor: colors.marigoldSoft,
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    gap: 4,
  },
  rowChevronCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.marigold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowActionText: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  othersRow: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  otherButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    padding: spacing.md,
    minHeight: 70,
  },
  otherIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otherText: {
    flex: 1,
    minWidth: 0,
  },
  otherTitle: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 14,
    lineHeight: 19,
  },
  otherDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
  },
  emptyWrap: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.9,
    transform: [{ translateY: 1 }],
  },
});
