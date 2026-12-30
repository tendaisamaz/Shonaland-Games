import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabs } from '@/components/BottomTabs';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Button, OptionButton, Sheet, Tile } from '@/components/ui';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { CURRENT_VERSIONS } from '@/engine/lexicon';
import { preloadBotTrie } from '@/engine/bot-runtime';
import { clearActiveGame, loadActiveGame, type SavedGame } from '@/engine/game-storage';
import { checkResumeCompatibility } from '../../../../packages/engine/src/index.ts';
import { useAuthSession } from '@/lib/auth';
import { loadFlags, markFirstRunDone } from '@/lib/flags';
import { timeAgo } from '@/lib/sound';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { colors, radii, shadows, spacing, type as typography } from '@/theme/theme';

function savedGameSummary(saved: SavedGame): string {
  return `${saved.state.players.map((player) => `${player.name} ${player.score}`).join(' · ')} · Turn ${saved.state.turnNumber} · Saved ${timeAgo(saved.savedAt)}`;
}

function SplitCard({
  glyph,
  tone,
  title,
  detail,
  action,
  onPress,
  warning,
  muted = false,
}: {
  glyph: string;
  tone: string;
  title: string;
  detail: string;
  action?: [string, string];
  onPress?: () => void;
  warning?: string | null;
  muted?: boolean;
}) {
  const content = (
    <>
      <View style={styles.cardLeft}>
        <View style={[styles.cardAvatar, { backgroundColor: tone }, muted && styles.cardAvatarMuted]}>
          <Text style={styles.cardAvatarGlyph}>{glyph}</Text>
          <View style={styles.cardAvatarTile}>
            <Text style={styles.cardAvatarTileText}>{glyph}</Text>
          </View>
        </View>
        <View style={styles.cardText}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.cardDetail} numberOfLines={2}>
            {detail}
          </Text>
          {warning ? (
            <Text style={styles.cardWarning} numberOfLines={2}>
              {warning}
            </Text>
          ) : null}
        </View>
      </View>
      {action ? (
        <View style={styles.cardAction}>
          <View style={styles.cardChevronCircle}>
            <Text style={styles.cardChevron}>›</Text>
          </View>
          <Text style={styles.cardActionText}>{action[0]}</Text>
          {action[1] ? <Text style={styles.cardActionText}>{action[1]}</Text> : null}
        </View>
      ) : null}
    </>
  );

  if (!onPress) {
    return <View style={[styles.splitCard, muted && styles.splitCardMuted]}>{content}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}${action ? `. ${action.filter(Boolean).join(' ')}` : ''}`}
      style={({ pressed }) => [styles.splitCard, shadows.card, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

function SectionBand({ label }: { label: string }) {
  return (
    <View style={styles.band}>
      <Text style={styles.bandText}>{label}</Text>
    </View>
  );
}

/** S-04 Home: reference-style light home with New Game, Your Turn, Not Your Turn and invitations. */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const online = useOnlineStatus();
  const { session } = useAuthSession();
  const signedInEmail = session?.user.email ?? '';
  const profileName = signedInEmail || 'Guest';
  const profileDetail = session ? 'Signed in' : 'Local player';
  const profileInitial = profileName.slice(0, 1).toUpperCase();
  const [tourDismissed, setTourDismissed] = useState(false);
  const [tourSeen, setTourSeen] = useState(true);
  const [savedGame, setSavedGame] = useState<SavedGame | null>(null);
  const [resumePromptVisible, setResumePromptVisible] = useState(false);
  const [discardStep, setDiscardStep] = useState(false);
  const resumePromptShown = useRef(false);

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
  const currentPlayer = savedGame ? savedGame.state.players[savedGame.state.currentPlayerIndex] : null;
  const isYourTurn = canResume && Boolean(currentPlayer && !currentPlayer.isBot);
  const isNotYourTurn = canResume && Boolean(currentPlayer && currentPlayer.isBot);
  const savedModeLabel = savedGame?.mode === 'bot' ? 'vs Muku' : 'Pass & Play';
  const savedTitle = savedGame?.state.players.map((player) => player.name).join(' vs ') ?? '';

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

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
        <View style={styles.profile}>
          <View style={[styles.profileAvatar, session && styles.profileAvatarSignedIn]}>
            <Text style={styles.profileAvatarText}>{profileInitial}</Text>
          </View>
          <View style={styles.profileText}>
            <Text style={styles.profileName} numberOfLines={1}>
              {profileName}
            </Text>
            <Text style={styles.profileDetail}>{profileDetail}</Text>
          </View>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Settings"
          hitSlop={8}
          style={({ pressed }) => [styles.gear, pressed && styles.pressed]}
        >
          <Text style={styles.gearGlyph}>⚙</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!online ? (
          <View style={styles.offlineWrap}>
            <OfflineBanner />
          </View>
        ) : null}

        <View style={styles.hero}>
          <Text allowFontScaling={false} style={styles.logoKicker}>
            SHONA
          </Text>
          <View style={styles.logoTiles}>
            <View style={[styles.logoTileBack, { transform: [{ rotate: '7deg' }] }]}>
              <Tile unit="W" points={SAMPLE_TILESET_POINTS.w} size={64} />
            </View>
            <View style={[styles.logoTileFront, { transform: [{ rotate: '-8deg' }] }]}>
              <Tile unit="S" points={SAMPLE_TILESET_POINTS.s} size={64} />
            </View>
          </View>
          <Text allowFontScaling={false} style={styles.logoTitle}>
            WORD WARS
          </Text>
          <Button
            label="NEW GAME"
            icon="▶"
            variant="amber"
            size="lg"
            onPress={() => router.push('/play')}
            style={styles.newGameButton}
          />
          <Text style={styles.playHint}>Pass &amp; Play or practice against Muku · Free</Text>
        </View>

        {!tourSeen && !tourDismissed ? (
          <View style={styles.paddedBlock}>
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
          </View>
        ) : null}

        <SectionBand label="Your Turn" />
        <View style={styles.sectionBody}>
          {isYourTurn && savedGame ? (
            <SplitCard
              glyph={currentPlayer?.name.slice(0, 1).toUpperCase() ?? 'Y'}
              tone="#2D9FB8"
              title={savedTitle}
              detail={`${savedGameSummary(savedGame)} · ${savedModeLabel}`}
              action={['Your', 'Turn']}
              onPress={() => router.push('/game')}
              warning={
                savedGame.state.lexiconVersion !== CURRENT_VERSIONS.lexiconVersion
                  ? 'Word list changed. This saved game stays playable.'
                  : null
              }
            />
          ) : savedGame && !canResume ? (
            <SplitCard
              glyph="!"
              tone="#D64B3F"
              title={savedTitle}
              detail={savedGameSummary(savedGame)}
              action={['Manage', '']}
              onPress={() => setResumePromptVisible(true)}
              warning="This saved game uses an older tile set and cannot resume."
            />
          ) : (
            <SplitCard
              glyph="+"
              tone="#9FB6D6"
              title="No games where it is your turn"
              detail="Start a local match against Muku or a friend."
              action={['New', 'Game']}
              onPress={() => router.push('/play')}
              muted
            />
          )}
        </View>

        <SectionBand label="Not Your Turn" />
        <View style={styles.sectionBody}>
          {isNotYourTurn && savedGame ? (
            <SplitCard
              glyph={currentPlayer?.name.slice(0, 1).toUpperCase() ?? 'M'}
              tone="#7B5AB8"
              title={savedTitle}
              detail={`${savedGameSummary(savedGame)} · ${currentPlayer?.name ?? 'Bot'} to play`}
              action={['Waiting', '']}
              onPress={() => router.push('/game')}
            />
          ) : (
            <SplitCard
              glyph="…"
              tone="#9FB6D6"
              title="No games waiting"
              detail="Turns for Muku or other players show here."
              muted
            />
          )}
        </View>

        <SectionBand label="Game Invitations" />
        <View style={styles.sectionBody}>
          <SplitCard
            glyph="✉"
            tone="#7B5AB8"
            title="No invitations yet"
            detail="Invitations appear here when online play arrives."
            muted
          />
        </View>

        <SectionBand label="Others" />
        <View style={styles.sectionBody}>
          <SplitCard
            glyph="?"
            tone="#F7941D"
            title="How to Play"
            detail="One-minute tour of Shona tiles."
            action={['View', '']}
            onPress={() => router.push('/how-to-play')}
          />
          <SplitCard
            glyph="✦"
            tone="#3E9B6C"
            title="Learn more Shona"
            detail="Words, culture and more from Shonaland."
            action={['View', '']}
            onPress={() => router.push('/about')}
          />
        </View>
      </ScrollView>

      <Sheet
        visible={resumePromptVisible && Boolean(savedGame)}
        onClose={closeResumePrompt}
        title={canResume ? 'Welcome back' : 'Saved game cannot resume'}
        subtitle={savedGame ? savedGameSummary(savedGame) : ''}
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
              detail={
                savedGame?.state.players[savedGame.state.currentPlayerIndex]?.name === 'You'
                  ? 'Your turn'
                  : `${savedGame?.state.players[savedGame.state.currentPlayerIndex]?.name ?? 'Player'}'s turn`
              }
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

      <BottomTabs active="home" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.feltDark,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.18)',
  },
  profile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    marginRight: spacing.sm,
  },
  profileAvatarSignedIn: {
    backgroundColor: colors.accent,
  },
  profileAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.orange,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  profileAvatarText: {
    color: colors.white,
    fontSize: 19,
    fontWeight: '900',
  },
  profileText: {
    flexShrink: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  profileName: {
    color: colors.white,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '900',
  },
  profileDetail: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  gear: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gearGlyph: {
    fontSize: 19,
    color: colors.white,
    lineHeight: 22,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingBottom: spacing.xl,
  },
  offlineWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  hero: {
    alignItems: 'center',
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  logoKicker: {
    color: colors.pageInk,
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '900',
    letterSpacing: 8,
    marginLeft: 8,
    marginBottom: 8,
  },
  logoTiles: {
    width: 156,
    height: 84,
    alignSelf: 'center',
  },
  logoTileBack: {
    position: 'absolute',
    left: 80,
    top: 12,
  },
  logoTileFront: {
    position: 'absolute',
    left: 28,
    top: 6,
  },
  logoTitle: {
    color: colors.pageInk,
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '900',
    letterSpacing: 2.4,
    marginTop: 4,
    marginBottom: spacing.md,
  },
  newGameButton: {
    minHeight: 58,
    width: '100%',
    maxWidth: 270,
    borderRadius: radii.pill,
  },
  playHint: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  paddedBlock: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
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
  splitCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#F8FAFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#DCE4F2',
    overflow: 'hidden',
    minHeight: 82,
  },
  splitCardMuted: {
    backgroundColor: 'rgba(248,250,255,0.82)',
  },
  cardLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minWidth: 0,
  },
  cardAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
    ...shadows.card,
  },
  cardAvatarMuted: {
    opacity: 0.65,
  },
  cardAvatarGlyph: {
    color: colors.white,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '900',
  },
  cardAvatarTile: {
    position: 'absolute',
    right: -6,
    bottom: -5,
    width: 21,
    height: 23,
    borderRadius: 5,
    backgroundColor: colors.tileFace,
    borderWidth: 1,
    borderColor: colors.tileEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardAvatarTileText: {
    color: colors.tileInk,
    fontSize: 11,
    fontWeight: '900',
  },
  cardText: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    color: colors.pageInk,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '900',
  },
  cardDetail: {
    color: colors.inkSoft,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    marginTop: 2,
  },
  cardWarning: {
    color: '#8A5A00',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  cardAction: {
    width: 84,
    backgroundColor: colors.tabCream,
    borderLeftWidth: 1,
    borderLeftColor: '#EBE2C4',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cardChevronCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(36,60,107,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  cardChevron: {
    color: colors.pageInk,
    fontSize: 18,
    lineHeight: 20,
    fontWeight: '900',
    marginTop: -1,
  },
  cardActionText: {
    color: colors.pageInk,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '900',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  tourCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1.5,
    borderColor: '#DCE4F2',
    padding: spacing.md,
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
    color: colors.pageInk,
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
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  resumeText: {
    marginBottom: spacing.xs,
  },
  lastOption: {
    marginBottom: 0,
  },
});
