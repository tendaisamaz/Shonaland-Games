import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { ChevronRibbon } from '@/components/ChevronRibbon';
import { Button, Icon, OptionButton, Sheet } from '@/components/ui';
import { BOT_DIFFICULTIES, BOT_DIFFICULTY_LABELS, preloadBotTrie, type BotDifficulty } from '@/engine/bot-runtime';
import { CURRENT_VERSIONS, TILESET } from '@/engine/lexicon';
import { loadActiveGame, saveActiveGame, type SavedGame } from '@/engine/game-storage';
import { checkResumeCompatibility, createGame } from '../../../../packages/engine/src/index.ts';
import { colors, fonts, radii, spacing } from '@/theme/theme';

const MUKU_PLAYERS = [
  { id: 'p1', name: 'You', isBot: false },
  { id: 'p2', name: 'Muku', isBot: true },
];

function Band({ label, tone }: { label: string; tone: string }) {
  return (
    <View style={[styles.band, { backgroundColor: tone }]}>
      <Text style={styles.bandText}>{label}</Text>
      <ChevronRibbon style={styles.bandRibbon} height={9} opacity={0.34} />
    </View>
  );
}

/** Practice with Muku: one player on this phone against the bot. */
export default function SetupScreen() {
  const router = useRouter();
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [boostsOn, setBoostsOn] = useState(true);
  const [showValidity, setShowValidity] = useState(true);
  const [savedGame, setSavedGame] = useState<SavedGame | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    preloadBotTrie();
    loadActiveGame()
      .then((saved) => {
        if (!active) return;
        setSavedGame(saved && saved.mode === 'bot' && saved.state.status === 'IN_PROGRESS' ? saved : null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const savedCompatibility = savedGame ? checkResumeCompatibility(savedGame.state, CURRENT_VERSIONS) : null;
  const canResumeSaved = savedCompatibility?.canResume === true;

  const startNewGame = async () => {
    setConfirmNew(false);
    setStarting(true);
    setError(null);
    try {
      const state = createGame(
        {
          gameId: `local-${Date.now()}`,
          seed: Math.floor(Math.random() * 0x100000000) >>> 0,
          players: MUKU_PLAYERS,
          lexiconVersion: CURRENT_VERSIONS.lexiconVersion,
          tileSetVersion: CURRENT_VERSIONS.tileSetVersion,
          showValidity,
        },
        TILESET,
      );
      await saveActiveGame(state, boostsOn, { difficulty, mode: 'bot' });
      preloadBotTrie();
      router.replace('/game');
    } catch {
      setError('Could not start the game. Try again.');
      setStarting(false);
    }
  };

  const handleStart = () => {
    if (savedGame) {
      setConfirmNew(true);
      return;
    }
    void startNewGame();
  };

  return (
    <AppScreen
      title="Practice with Muku"
      subtitle="You play against Muku on this phone"
      contentStyle={styles.content}
      footer={
        <View style={styles.dock}>
          <Text style={styles.footerHint}>You vs Muku · {BOT_DIFFICULTY_LABELS[difficulty]} bot</Text>
          <Button
            label="Start Match"
            variant="amber"
            size="lg"
            disabled={starting}
            onPress={handleStart}
            style={styles.startButton}
          />
        </View>
      }
    >
      <View style={styles.matchup}>
        <View style={styles.player}>
          <View style={[styles.avatar, { backgroundColor: colors.marigold }]}>
            <Text style={[styles.avatarGlyph, { color: colors.onMarigold }]}>Y</Text>
          </View>
          <Text style={styles.playerName}>You</Text>
          <Text style={styles.playerDetail}>This device</Text>
        </View>
        <Text style={styles.vs}>VS</Text>
        <View style={styles.player}>
          <View style={[styles.avatar, { backgroundColor: colors.zambezi }]}>
            <Text style={styles.avatarGlyph}>M</Text>
          </View>
          <Text style={styles.playerName}>Muku</Text>
          <Text style={styles.playerDetail}>Bot</Text>
        </View>
      </View>

      <Band label="Muku difficulty" tone={colors.zambezi} />
      <View style={styles.difficultyWrap}>
        <View style={styles.difficultyRow}>
          {BOT_DIFFICULTIES.map((level) => {
            const active = difficulty === level;
            return (
              <Pressable
                key={level}
                onPress={() => setDifficulty(level)}
                accessibilityRole="button"
                accessibilityLabel={`${BOT_DIFFICULTY_LABELS[level]} bot`}
                accessibilityState={{ selected: active }}
                style={[styles.difficultyButton, active && styles.difficultyActive]}
              >
                <Text style={[styles.difficultyText, active && styles.difficultyTextActive]}>
                  {BOT_DIFFICULTY_LABELS[level]}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.difficultyNote}>
          {difficulty === 'easy'
            ? 'Easy picks from the top 5 plays and passes 20% of the time.'
            : difficulty === 'medium'
              ? 'Medium chooses common words from the top 30% by frequency rank.'
              : 'Hard plays the highest-scoring legal move it can find.'}{' '}
          Muku uses the same word list and rules as you.
        </Text>
        <Text style={styles.note}>Friend games are online. Start one from New Game.</Text>
      </View>
      <View style={styles.boostCard}>
        <View style={styles.boostHeader}>
          <Text style={styles.boostTitle}>Boosts</Text>
          <View style={styles.boostChoice}>
            {([true, false] as const).map((value) => {
              const active = boostsOn === value;
              return (
                <Pressable
                  key={String(value)}
                  onPress={() => setBoostsOn(value)}
                  accessibilityRole="button"
                  accessibilityLabel={value ? 'Boosts on' : 'Boosts off'}
                  accessibilityState={{ selected: active }}
                  style={[styles.boostOption, active && styles.boostOptionActive]}
                >
                  <Text style={[styles.boostOptionText, active && styles.boostOptionTextActive]}>
                    {value ? 'On' : 'Off'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Text style={styles.boostNote}>
          {boostsOn
            ? 'On: you can use Hint, Quick Word, Word Spy and Swap a Tile on your turn. Your first try of each is free. After that, each use costs Ngoda (diamonds).'
            : 'Off: the boost buttons are hidden for this game.'}
        </Text>
      </View>
      <View style={styles.boostCard}>
        <View style={styles.boostHeader}>
          <Text style={styles.boostTitle}>Show word validity before submitting</Text>
          <View style={styles.boostChoice}>
            {([true, false] as const).map((value) => {
              const active = showValidity === value;
              return (
                <Pressable
                  key={String(value)}
                  onPress={() => setShowValidity(value)}
                  accessibilityRole="button"
                  accessibilityLabel={value ? 'Word check on' : 'Word check off'}
                  accessibilityState={{ selected: active }}
                  style={[styles.boostOption, active && styles.boostOptionActive]}
                >
                  <Text style={[styles.boostOptionText, active && styles.boostOptionTextActive]}>
                    {value ? 'On' : 'Off'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Text style={styles.boostNote}>
          {showValidity
            ? 'On: you see points and green or red hints while you place tiles.'
            : 'Off: you see only the points while you place tiles. The word check runs on submit.'}{' '}
          This setting cannot change after the start.
        </Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Sheet
        visible={confirmNew}
        onClose={() => setConfirmNew(false)}
        title="Game in progress"
        subtitle="Resume it, or discard and start new?"
      >
        {canResumeSaved ? (
          <OptionButton
            icon="▶"
            label="Resume saved game"
            detail={`Turn ${savedGame?.state.turnNumber ?? 1} · You vs Muku`}
            onPress={() => router.replace('/game')}
          />
        ) : null}
        <OptionButton
          icon="✕"
          label="Discard and start new"
          detail={canResumeSaved ? 'The saved game will be lost' : 'Replace the old saved game'}
          destructive
          onPress={() => void startNewGame()}
          style={styles.lastOption}
        />
      </Sheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 0,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
  },
  matchup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  player: {
    flex: 1,
    alignItems: 'center',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarGlyph: {
    fontFamily: fonts.display,
    color: colors.white,
    fontSize: 30,
    lineHeight: 34,
  },
  playerName: {
    marginTop: spacing.xs,
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 15,
    lineHeight: 20,
  },
  playerDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
  },
  vs: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 22,
    lineHeight: 26,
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
  difficultyWrap: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
  },
  difficultyRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  difficultyButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyActive: {
    backgroundColor: colors.zambezi,
    borderColor: colors.zambezi,
  },
  difficultyText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 18,
  },
  difficultyTextActive: {
    color: colors.onZambezi,
  },
  difficultyNote: {
    marginTop: spacing.sm,
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 17,
  },
  note: {
    marginTop: spacing.sm,
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 17,
  },
  boostCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
  },
  boostHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  boostTitle: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 15,
    lineHeight: 20,
  },
  boostChoice: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  boostOption: {
    minWidth: 56,
    minHeight: 44,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boostOptionActive: {
    backgroundColor: colors.zambezi,
    borderColor: colors.zambezi,
  },
  boostOptionText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 18,
  },
  boostOptionTextActive: {
    color: colors.onZambezi,
  },
  boostNote: {
    marginTop: spacing.sm,
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 17,
  },
  error: {
    fontFamily: fonts.body,
    color: colors.terracotta,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  dock: {
    backgroundColor: colors.surface,
    borderTopWidth: 2,
    borderTopColor: colors.border,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    alignItems: 'center',
    gap: spacing.sm,
  },
  footerHint: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  startButton: {
    alignSelf: 'stretch',
  },
  lastOption: {
    marginBottom: 0,
  },
});
