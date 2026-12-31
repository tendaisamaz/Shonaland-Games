import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabs } from '@/components/BottomTabs';
import { ChevronRibbon } from '@/components/ChevronRibbon';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Button, Icon, OptionButton, Sheet, Tile } from '@/components/ui';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { CURRENT_VERSIONS } from '@/engine/lexicon';
import { preloadBotTrie } from '@/engine/bot-runtime';
import { clearActiveGame, loadActiveGame, type SavedGame } from '@/engine/game-storage';
import { checkResumeCompatibility } from '../../../../packages/engine/src/index.ts';
import { useAuthSession } from '@/lib/auth';
import { loadFlags, markFirstRunDone } from '@/lib/flags';
import { listOnlineGames } from '@/lib/online';
import {
  onlineGameScoreLine,
  onlineGameTitle,
  splitOnlineGames,
  type OnlineGameSummary,
} from '@/lib/online-core';
import { syncPushToken } from '@/lib/push';
import { timeAgo } from '@/lib/sound';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { colors, fonts, radii, shadows, spacing, type as typography } from '@/theme/theme';

function savedGameSummary(saved: SavedGame): string {
  return `${saved.state.players.map((player) => `${player.name} ${player.score}`).join(' · ')} · Turn ${saved.state.turnNumber} · Saved ${timeAgo(saved.savedAt)}`;
}

function SplitCard({
  glyph,
  tone,
  glyphLight = false,
  title,
  detail,
  action,
  onPress,
  warning,
}: {
  glyph: string;
  tone: string;
  glyphLight?: boolean;
  title: string;
  detail: string;
  action?: [string, string];
  onPress?: () => void;
  warning?: string | null;
}) {
  const content = (
    <>
      <View style={styles.cardLeft}>
        <View style={[styles.cardAvatar, { backgroundColor: tone }]}>
          <Text style={[styles.cardAvatarGlyph, glyphLight && styles.cardAvatarGlyphLight]}>{glyph}</Text>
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
            <Icon name="chevron_right" size={18} color={colors.onMarigold} />
          </View>
          <Text style={styles.cardActionText}>{action[0]}</Text>
          {action[1] ? <Text style={styles.cardActionText}>{action[1]}</Text> : null}
        </View>
      ) : null}
    </>
  );

  if (!onPress) {
    return <View style={[styles.splitCard, shadows.card]}>{content}</View>;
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
      <ChevronRibbon style={styles.bandRibbon} height={9} opacity={0.34} />
    </View>
  );
}

/** S-04 Home: Zambezi header, soapstone hero card, tour card and turn sections. */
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
  const [onlineGames, setOnlineGames] = useState<OnlineGameSummary[]>([]);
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
      listOnlineGames()
        .then((result) => {
          if (!active || !result.ok) return;
          setOnlineGames(result.data);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  // Turn notices need this phone's token, but only for a player with an online account.
  useEffect(() => {
    if (session) void syncPushToken();
  }, [session]);

  const compatibility = savedGame ? checkResumeCompatibility(savedGame.state, CURRENT_VERSIONS) : null;
  const canResume = compatibility?.canResume === true;
  const currentPlayer = savedGame ? savedGame.state.players[savedGame.state.currentPlayerIndex] : null;
  const isYourTurn = canResume && Boolean(currentPlayer && !currentPlayer.isBot);
  const isNotYourTurn = canResume && Boolean(currentPlayer && currentPlayer.isBot);
  const savedModeLabel = savedGame?.mode === 'bot' ? 'vs Muku' : 'Pass & Play';
  const savedTitle = savedGame?.state.players.map((player) => player.name).join(' vs ') ?? '';
  const onlineSections = splitOnlineGames(onlineGames);
  const openOnlineGame = (game: OnlineGameSummary) => {
    if (game.status === 'lobby') router.push({ pathname: '/lobby', params: { gameId: game.id } });
    else router.push({ pathname: '/game', params: { gameId: game.id } });
  };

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
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.profile}>
          <View style={styles.profileAvatar}>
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
          <Icon name="settings" size={20} color={colors.onZambezi} />
        </Pressable>
        <ChevronRibbon style={styles.topRibbon} height={10} opacity={0.34} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!online ? (
          <View style={styles.offlineWrap}>
            <OfflineBanner />
          </View>
        ) : null}

        <View style={styles.hero}>
          <View style={styles.logoPill}>
            <Text allowFontScaling={false} style={styles.logoKicker}>
              SHONA
            </Text>
          </View>
          <View style={styles.logoTiles}>
            <View style={styles.logoTileFront}>
              <Tile unit="S" points={SAMPLE_TILESET_POINTS.s} size={64} />
            </View>
            <View style={styles.logoTileBack}>
              <Tile unit="W" points={SAMPLE_TILESET_POINTS.w} size={64} />
            </View>
          </View>
          <Text allowFontScaling={false} style={styles.logoTitle}>
            WORD WARS
          </Text>
          <Button
            label="NEW GAME"
            iconName="play_arrow"
            size="lg"
            onPress={() => router.push('/play')}
            style={styles.newGameButton}
          />
          <Text style={styles.playHint}>Pass &amp; Play or practice against Muku · Free</Text>
        </View>

        {!tourSeen && !tourDismissed ? (
          <View style={styles.tourCard}>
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
                hitSlop={8}
                style={styles.closeCircle}
              >
                <Icon name="close" size={18} color={colors.inkSoft} />
              </Pressable>
            </View>
            <Button
              label="Take the tour"
              variant="danger"
              size="sm"
              fullWidth={false}
              onPress={() => router.push('/how-to-play')}
              style={styles.tourButton}
            />
          </View>
        ) : null}

        <SectionBand label="Your Turn" />
        <View style={styles.sectionBody}>
          {onlineSections.yourTurn.map((onlineGame) => (
            <SplitCard
              key={onlineGame.id}
              glyph={onlineGameTitle(onlineGame).slice(0, 1).toUpperCase() || 'G'}
              tone={colors.zambezi}
              title={onlineGameTitle(onlineGame)}
              detail={`${onlineGameScoreLine(onlineGame)} · Turn ${onlineGame.turn_number} · Online`}
              action={['Your', 'Turn']}
              onPress={() => openOnlineGame(onlineGame)}
            />
          ))}
          {isYourTurn && savedGame ? (
            <SplitCard
              glyph={currentPlayer?.name.slice(0, 1).toUpperCase() ?? 'Y'}
              tone={colors.zambezi}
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
          ) : null}
          {savedGame && !canResume ? (
            <SplitCard
              glyph="!"
              tone={colors.terracotta}
              title={savedTitle}
              detail={savedGameSummary(savedGame)}
              action={['Manage', '']}
              onPress={() => setResumePromptVisible(true)}
              warning="This saved game uses an older tile set and cannot resume."
            />
          ) : null}
          {onlineSections.yourTurn.length === 0 && !(isYourTurn && savedGame) && !(savedGame && !canResume) ? (
            <SplitCard
              glyph="+"
              tone={colors.zambeziSoft}
              glyphLight
              title="No games where it is your turn"
              detail="Start a local match against Muku or a friend."
              action={['New', 'Game']}
              onPress={() => router.push('/play')}
            />
          ) : null}
        </View>

        <SectionBand label="Not Your Turn" />
        <View style={styles.sectionBody}>
          {onlineSections.waiting.map((onlineGame) => (
            <SplitCard
              key={onlineGame.id}
              glyph={onlineGameTitle(onlineGame).slice(0, 1).toUpperCase() || 'G'}
              tone={colors.matobo}
              title={onlineGameTitle(onlineGame)}
              detail={`${onlineGameScoreLine(onlineGame)} · Turn ${onlineGame.turn_number} · Online`}
              action={['Waiting', '']}
              onPress={() => openOnlineGame(onlineGame)}
            />
          ))}
          {onlineSections.lobbies.map((onlineGame) => (
            <SplitCard
              key={onlineGame.id}
              glyph="+"
              tone={colors.zambeziSoft}
              glyphLight
              title={onlineGameTitle(onlineGame)}
              detail={`Lobby · ${onlineGame.players.length} of ${onlineGame.seat_count} joined · Code ${onlineGame.invite_code ?? ''}`}
              action={['Open', 'Lobby']}
              onPress={() => openOnlineGame(onlineGame)}
            />
          ))}
          {isNotYourTurn && savedGame ? (
            <SplitCard
              glyph={currentPlayer?.name.slice(0, 1).toUpperCase() ?? 'M'}
              tone={colors.matobo}
              title={savedTitle}
              detail={`${savedGameSummary(savedGame)} · ${currentPlayer?.name ?? 'Bot'} to play`}
              action={['Waiting', '']}
              onPress={() => router.push('/game')}
            />
          ) : null}
          {onlineSections.waiting.length === 0 && onlineSections.lobbies.length === 0 && !(isNotYourTurn && savedGame) ? (
            <SplitCard
              glyph="…"
              tone={colors.zambeziSoft}
              glyphLight
              title="No games waiting"
              detail="Turns for Muku or other players show here."
            />
          ) : null}
        </View>

        <SectionBand label="Game Invitations" />
        <View style={styles.sectionBody}>
          <SplitCard
            glyph="✉"
            tone={colors.matobo}
            title="Invite friends with a code"
            detail="Start a Friend Game, then share the code or link from the Lobby."
            action={['New', 'Game']}
            onPress={() => router.push('/play')}
          />
        </View>

        <SectionBand label="Others" />
        <View style={styles.sectionBody}>
          <SplitCard
            glyph="◎"
            tone={colors.zambezi}
            title="Active Games"
            detail="All your online lobbies and games in play."
            action={['View', '']}
            onPress={() => router.push('/active-games')}
          />
          <SplitCard
            glyph="?"
            tone={colors.terracotta}
            title="How to Play"
            detail="One-minute tour of Shona tiles."
            action={['View', '']}
            onPress={() => router.push('/how-to-play')}
          />
          <SplitCard
            glyph="✦"
            tone={colors.zambezi}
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
    backgroundColor: colors.zambezi,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg + 4,
    position: 'relative',
  },
  topRibbon: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  profile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    marginRight: spacing.sm,
  },
  profileAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.marigold,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  profileAvatarText: {
    fontFamily: fonts.display,
    color: colors.onMarigold,
    fontSize: 20,
    lineHeight: 24,
  },
  profileText: {
    flexShrink: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  profileName: {
    fontFamily: fonts.body,
    color: colors.onZambezi,
    fontSize: 16,
    lineHeight: 21,
  },
  profileDetail: {
    fontFamily: fonts.body,
    color: colors.zambeziSoft,
    fontSize: 12,
    lineHeight: 16,
  },
  gear: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.zambeziDeep,
    borderWidth: 2,
    borderColor: colors.inversePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingBottom: spacing.xl,
  },
  offlineWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  hero: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.border,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  logoPill: {
    backgroundColor: colors.marigoldSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  logoKicker: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 3,
  },
  logoTiles: {
    width: 146,
    height: 76,
    alignSelf: 'center',
  },
  logoTileFront: {
    position: 'absolute',
    left: 18,
    top: 4,
    transform: [{ rotate: '-6deg' }],
    zIndex: 2,
  },
  logoTileBack: {
    position: 'absolute',
    left: 72,
    top: 8,
    transform: [{ rotate: '6deg' }],
  },
  logoTitle: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: 1,
  },
  newGameButton: {
    alignSelf: 'stretch',
  },
  playHint: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  tourCard: {
    backgroundColor: colors.surfaceLow,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.lg,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
  },
  tourTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  tourIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  tourIconText: {
    fontFamily: fonts.display,
    color: colors.onTerracotta,
    fontSize: 22,
    lineHeight: 26,
  },
  tourTextWrap: {
    flex: 1,
    paddingRight: spacing.xs,
  },
  tourTitle: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 22,
  },
  tourText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  closeCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.xs,
  },
  tourButton: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xl,
  },
  band: {
    backgroundColor: colors.zambezi,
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
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  splitCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    overflow: 'hidden',
    minHeight: 86,
    marginBottom: spacing.xs,
  },
  cardLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    minWidth: 0,
  },
  cardAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  cardAvatarGlyph: {
    fontFamily: fonts.display,
    color: colors.white,
    fontSize: 22,
    lineHeight: 26,
  },
  cardAvatarGlyphLight: {
    color: colors.zambezi,
  },
  cardAvatarTile: {
    position: 'absolute',
    right: -6,
    bottom: -5,
    width: 20,
    height: 22,
    borderRadius: 5,
    backgroundColor: colors.tileFace,
    borderWidth: 1,
    borderColor: colors.tileBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardAvatarTileText: {
    fontFamily: fonts.display,
    color: colors.tileInk,
    fontSize: 12,
    lineHeight: 14,
  },
  cardText: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 21,
  },
  cardDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  cardWarning: {
    fontFamily: fonts.body,
    color: colors.marigoldDeep,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 3,
  },
  cardAction: {
    width: 84,
    backgroundColor: colors.marigoldSoft,
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cardChevronCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.marigold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  cardActionText: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.9,
    transform: [{ translateY: 1 }],
  },
  resumeText: {
    marginBottom: spacing.xs,
  },
  lastOption: {
    marginBottom: 0,
  },
});
