import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { FeltBackground } from '@/components/FeltBackground';
import { Button, OptionButton, Sheet, Tile } from '@/components/ui';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { CURRENT_VERSIONS } from '@/engine/lexicon';
import { preloadBotTrie } from '@/engine/bot-runtime';
import { clearActiveGame, loadActiveGame, type SavedGame } from '@/engine/game-storage';
import { checkResumeCompatibility } from '../../../../packages/engine/src/index.ts';
import { loadVocabulary } from '@/lib/vocabulary';
import { loadStats } from '@/lib/stats';
import { loadFlags, markFirstRunDone } from '@/lib/flags';
import { timeAgo } from '@/lib/sound';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { colors, radii, shadows, spacing, type as typography } from '@/theme/theme';

/** S-04 Home: silent guest on green felt, glossy logo tiles, orange Play button and green bottom bar. */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const online = useOnlineStatus();
  const [tourDismissed, setTourDismissed] = useState(false);
  const [tourSeen, setTourSeen] = useState(true);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [savedGame, setSavedGame] = useState<SavedGame | null>(null);
  const [resumePromptVisible, setResumePromptVisible] = useState(false);
  const [discardStep, setDiscardStep] = useState(false);
  const resumePromptShown = useRef(false);
  const [learnedCount, setLearnedCount] = useState(0);
  const [gamesFinished, setGamesFinished] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      preloadBotTrie();
      loadActiveGame()
        .then((saved) => {
          if (!active) return;
          if (!saved || saved.state.status !== 'IN_PROGRESS') {
            setSavedGame(null);
            return;
          }
          setSavedGame(saved);
          if (!resumePromptShown.current) {
            resumePromptShown.current = true;
            setResumePromptVisible(true);
          }
        })
        .catch(() => undefined);
      loadVocabulary()
        .then((entries) => {
          if (active) setLearnedCount(entries.length);
        })
        .catch(() => undefined);
      loadStats()
        .then((stats) => {
          if (active) setGamesFinished(stats.gamesFinished);
        })
        .catch(() => undefined);
      loadFlags()
        .then((flags) => {
          if (!active) return;
          setTourSeen(flags.tourSeen);
          if (!flags.firstRunDone) void markFirstRunDone();
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  const compatibility = savedGame ? checkResumeCompatibility(savedGame.state, CURRENT_VERSIONS) : null;
  const canResume = compatibility?.canResume === true;

  const closeResumePrompt = () => {
    setResumePromptVisible(false);
    setDiscardStep(false);
  };

  const discardSavedGame = async () => {
    try {
      await clearActiveGame();
    } catch {
      // The saved game may already be gone.
    }
    setSavedGame(null);
    closeResumePrompt();
  };

  const shortcuts = [
    { label: 'Learn', detail: `${learnedCount} ${learnedCount === 1 ? 'word' : 'words'}`, glyph: 'Aa', href: '/learn' as const },
    { label: 'Stats', detail: `${gamesFinished} ${gamesFinished === 1 ? 'game' : 'games'}`, glyph: '▤', href: '/stats' as const },
    { label: 'Games', detail: 'Online later', glyph: '◎', href: '/active-games' as const },
  ];

  return (
    <View style={styles.root}>
      <FeltBackground />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <BrandMark size={42} onDark />
          <View style={styles.topActions}>
            <Pressable
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel="Settings"
              style={({ pressed }) => [styles.gear, pressed && styles.pressed]}
            >
              <Text style={styles.gearGlyph}>⚙</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.hero}>
          <View style={styles.logoWrap}>
            <Text allowFontScaling={false} style={styles.logoKicker}>
              SHONA
            </Text>
            <View style={styles.logoTiles}>
              <View style={[styles.logoTileBack, { transform: [{ rotate: '7deg' }] }]}>
                <Tile unit="W" points={SAMPLE_TILESET_POINTS.w} size={74} />
              </View>
              <View style={[styles.logoTileFront, { transform: [{ rotate: '-8deg' }] }]}>
                <Tile unit="S" points={SAMPLE_TILESET_POINTS.s} size={74} />
              </View>
            </View>
            <Text allowFontScaling={false} style={styles.logoTitle}>
              WORD WARS
            </Text>
          </View>
          <Text style={styles.heroTitle}>Make words. Learn Shona.</Text>
          <Text style={styles.heroText}>
            A warm tile game for everyday Shona words. Play with friends on one device.
          </Text>
        </View>

        {!online ? <OfflineBanner style={styles.offlineWrap} /> : null}

        {!tourSeen && !tourDismissed ? (
          <View style={[styles.tourCard, shadows.card]}>
            <View style={styles.tourTop}>
              <View style={styles.tourIcon}>
                <Text style={styles.tourIconText}>?</Text>
              </View>
              <View style={styles.tourTextWrap}>
                <Text style={styles.tourTitle}>New to Shona tiles?</Text>
                <Text style={styles.tourText}>Take the 1-minute tour. Skip it any time.</Text>
              </View>
              <Pressable
                onPress={() => setTourDismissed(true)}
                accessibilityRole="button"
                accessibilityLabel="Dismiss tour card"
                hitSlop={10}
                style={styles.closeCircle}
              >
                <Text style={styles.closeCircleText}>✕</Text>
              </Pressable>
            </View>
            <Button
              label="Take the tour"
              variant="amber"
              size="sm"
              fullWidth={false}
              onPress={() => router.push('/how-to-play')}
              style={styles.tourButton}
            />
          </View>
        ) : null}

        <View style={styles.spacer} />

        <View style={styles.playWrap}>
          {savedGame ? (
            <View style={[styles.continueCard, shadows.card]}>
              <View style={styles.continueText}>
                <Text style={styles.continueTitle} numberOfLines={1}>
                  Continue saved game
                </Text>
                <Text style={styles.continueDetail} numberOfLines={2}>
                  {savedGame.state.players.map((player) => `${player.name} ${player.score}`).join(' · ')} · Turn{' '}
                  {savedGame.state.turnNumber} · Saved {timeAgo(savedGame.savedAt)}
                </Text>
                {!canResume ? (
                  <Text style={styles.continueWarning}>This saved game uses an older tile set and cannot resume.</Text>
                ) : savedGame.state.lexiconVersion !== CURRENT_VERSIONS.lexiconVersion ? (
                  <Text style={styles.continueWarning}>Word list changed. This saved game stays playable.</Text>
                ) : null}
              </View>
              {canResume ? (
                <Button
                  label="Continue"
                  icon="▶"
                  variant="secondary"
                  size="sm"
                  fullWidth={false}
                  onPress={() => router.push('/game')}
                />
              ) : null}
            </View>
          ) : null}
          <Button
            label="Play"
            icon="▶"
            variant="amber"
            size="lg"
            onPress={() => router.push('/play')}
            style={styles.playButton}
          />
          <Text style={styles.playHint}>Pass & Play or vs Bot · 2–4 players · Free</Text>
        </View>

        {!bannerDismissed ? (
          <View style={[styles.banner, shadows.card]}>
            <Pressable
              onPress={() => router.push('/about')}
              accessibilityRole="button"
              accessibilityLabel="Learn more Shona"
              style={({ pressed }) => [styles.bannerMain, pressed && styles.pressed]}
            >
              <View style={styles.bannerStarWrap}>
                <Text style={styles.bannerStar}>✦</Text>
              </View>
              <View style={styles.bannerTextWrap}>
                <Text style={styles.bannerTitle}>Learn more Shona</Text>
                <Text style={styles.bannerDetail}>Words, culture and more from Shonaland.</Text>
              </View>
            </Pressable>
            <Pressable
              onPress={() => setBannerDismissed(true)}
              accessibilityRole="button"
              accessibilityLabel="Dismiss banner"
              hitSlop={10}
              style={styles.bannerClose}
            >
              <Text style={styles.bannerCloseText}>✕</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <Sheet
        visible={resumePromptVisible && Boolean(savedGame)}
        onClose={closeResumePrompt}
        title={canResume ? 'Welcome back' : 'Saved game cannot resume'}
        subtitle={
          savedGame
            ? `${savedGame.state.players.map((player) => `${player.name} ${player.score}`).join(' · ')} · Turn ${savedGame.state.turnNumber} · Saved ${timeAgo(savedGame.savedAt)}`
            : ''
        }
        footer={<Button label="Later" variant="ghost" onPress={closeResumePrompt} />}
      >
        {discardStep ? (
          <>
            <Text style={[typography.body, styles.resumeText]}>
              Discard this saved game? Scores and moves in it will be lost. This cannot be undone.
            </Text>
            <Button label="Yes, discard saved game" variant="danger" onPress={() => void discardSavedGame()} />
            <Button label="Keep saved game" variant="secondary" onPress={() => setDiscardStep(false)} />
          </>
        ) : !canResume && compatibility ? (
          <>
            {compatibility.warnings.map((warning) => (
              <Text key={warning} style={[typography.small, styles.resumeText]}>
                • {warning}
              </Text>
            ))}
            <Text style={[typography.small, styles.resumeText]}>
              The tile set changed, so this game cannot continue safely. Discard it to start a new game.
            </Text>
            <OptionButton
              icon="✕"
              label="Discard saved game"
              detail="Remove it from this device"
              destructive
              onPress={() => setDiscardStep(true)}
              style={styles.lastOption}
            />
          </>
        ) : (
          <>
            <OptionButton
              icon="▶"
              label="Resume game"
              detail={`${savedGame?.state.players[savedGame.state.currentPlayerIndex]?.name ?? 'Player'}'s turn`}
              onPress={() => {
                closeResumePrompt();
                router.push('/game');
              }}
            />
            {savedGame?.state.lexiconVersion !== CURRENT_VERSIONS.lexiconVersion ? (
              <Text style={[typography.caption, styles.resumeText]}>
                The word list changed. Tiles and words already on the board stay as they are.
              </Text>
            ) : null}
            <OptionButton
              icon="✕"
              label="Discard saved game"
              detail="Remove it from this device"
              destructive
              onPress={() => setDiscardStep(true)}
              style={styles.lastOption}
            />
          </>
        )}
      </Sheet>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        {shortcuts.map((item) => (
          <Pressable
            key={item.label}
            onPress={() => router.push(item.href)}
            accessibilityRole="button"
            accessibilityLabel={`${item.label}, ${item.detail}`}
            style={({ pressed }) => [styles.shortcut, pressed && styles.shortcutPressed]}
          >
            <View style={styles.shortcutCircle}>
              <Text style={styles.shortcutGlyph}>{item.glyph}</Text>
            </View>
            <Text style={styles.shortcutLabel}>{item.label}</Text>
            <Text style={styles.shortcutDetail}>{item.detail}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  offlineWrap: {
    marginBottom: spacing.xs,
  },
  resumeText: {
    marginBottom: spacing.xs,
  },
  lastOption: {
    marginBottom: 0,
  },
  continueWarning: {
    color: '#8A5A00',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  root: {
    flex: 1,
    backgroundColor: colors.felt,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tokenChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
    marginRight: spacing.sm,
    ...shadows.buttonWhite,
  },
  tokenStar: {
    color: colors.gold,
    fontSize: 17,
    fontWeight: '900',
    marginRight: 5,
  },
  tokenCount: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '900',
  },
  gear: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gearGlyph: {
    fontSize: 20,
    color: colors.white,
    lineHeight: 23,
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
  hero: {
    alignItems: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  logoWrap: {
    alignItems: 'center',
  },
  logoKicker: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '900',
    letterSpacing: 8,
    marginLeft: 8,
    marginBottom: 8,
  },
  logoTiles: {
    width: 184,
    height: 98,
    alignSelf: 'center',
  },
  logoTileBack: {
    position: 'absolute',
    left: 94,
    top: 14,
  },
  logoTileFront: {
    position: 'absolute',
    left: 34,
    top: 8,
  },
  logoTitle: {
    color: colors.white,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '900',
    letterSpacing: 2.4,
    marginTop: 8,
    textShadowColor: 'rgba(9, 47, 34, 0.4)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  heroTitle: {
    color: colors.white,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: spacing.lg,
    textShadowColor: 'rgba(9, 47, 34, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  heroText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 5,
    maxWidth: 330,
  },
  tourCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    padding: spacing.md,
    marginTop: spacing.xs,
  },
  tourTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  tourIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.orangeSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  tourIconText: {
    color: colors.orange,
    fontSize: 20,
    fontWeight: '900',
  },
  tourTextWrap: {
    flex: 1,
  },
  tourTitle: {
    color: colors.ink,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '900',
    marginBottom: 1,
  },
  tourText: {
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  closeCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#6C7F77',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.xs,
  },
  closeCircleText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '900',
    lineHeight: 15,
  },
  tourButton: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
  },
  spacer: {
    flexGrow: 1,
    minHeight: spacing.lg,
  },
  playWrap: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  continueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: radii.button,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  continueText: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  continueTitle: {
    color: colors.accentDark,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '900',
  },
  continueDetail: {
    color: colors.inkSoft,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  playButton: {
    minHeight: 64,
    borderRadius: radii.pill,
  },
  playHint: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: spacing.sm,
    letterSpacing: 0.2,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: radii.card,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.md,
    marginBottom: spacing.xs,
  },
  bannerMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  bannerStarWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.orangeSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm + 2,
  },
  bannerStar: {
    color: colors.orange,
    fontSize: 18,
    fontWeight: '900',
  },
  bannerTextWrap: {
    flex: 1,
  },
  bannerTitle: {
    color: colors.accentDark,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '900',
  },
  bannerDetail: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    marginTop: 1,
  },
  bannerClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerCloseText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '800',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.feltDark,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    boxShadow: '0 -5px 14px rgba(9, 47, 34, 0.22)',
  },
  shortcut: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  shortcutPressed: {
    opacity: 0.7,
  },
  shortcutCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  shortcutGlyph: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '900',
  },
  shortcutLabel: {
    color: colors.white,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '900',
  },
  shortcutDetail: {
    color: 'rgba(255,255,255,0.74)',
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '600',
    marginTop: 1,
  },
});
