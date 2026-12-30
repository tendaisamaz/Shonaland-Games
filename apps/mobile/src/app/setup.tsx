import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, OptionButton, Sheet } from '@/components/ui';
import { BOT_DIFFICULTIES, BOT_DIFFICULTY_LABELS, preloadBotTrie, type BotDifficulty } from '@/engine/bot-runtime';
import { CURRENT_VERSIONS, TILESET } from '@/engine/lexicon';
import { loadActiveGame, saveActiveGame, type SavedGame } from '@/engine/game-storage';
import { checkResumeCompatibility, createGame } from '../../../../packages/engine/src/index.ts';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

const DEFAULT_NAMES = ['Tendai', 'Rudo', 'Moyo', 'Chipo'];

/** S-07 Local Game Setup: 2-4 players, names, bot seats, difficulty, Boosts toggle, and saved-game guard. */
export default function SetupScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [botMode, setBotMode] = useState(params.mode === 'bot');
  const [playerCount, setPlayerCount] = useState(2);
  const [names, setNames] = useState<string[]>(DEFAULT_NAMES);
  const [bots, setBots] = useState<boolean[]>([false, true, false, false]);
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [boosts, setBoosts] = useState(params.mode === 'bot');
  const [savedGame, setSavedGame] = useState<SavedGame | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadActiveGame()
      .then((saved) => {
        if (!active) return;
        setSavedGame(saved && saved.state.status === 'IN_PROGRESS' ? saved : null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (botMode) preloadBotTrie();
  }, [botMode]);

  const updateName = (index: number, value: string) => {
    setNames((previous) => previous.map((name, i) => (i === index ? value : name)));
  };

  const updateBot = (index: number, value: boolean) => {
    setBots((previous) => previous.map((seat, i) => (i === index ? value : seat)));
    setError(null);
  };

  const hasBotSeat = botMode && bots.slice(0, playerCount).some(Boolean);
  const savedCompatibility = savedGame ? checkResumeCompatibility(savedGame.state, CURRENT_VERSIONS) : null;
  const canResumeSaved = savedCompatibility?.canResume === true;

  const switchMode = (nextBotMode: boolean) => {
    setBotMode(nextBotMode);
    setBoosts(nextBotMode);
    setError(null);
  };

  const startNewGame = async () => {
    setConfirmNew(false);
    if (botMode && !hasBotSeat) {
      setError('Add at least one bot, or switch to Pass & Play.');
      return;
    }
    setStarting(true);
    setError(null);
    try {
      const players = Array.from({ length: playerCount }, (_, index) => ({
        id: `p${index + 1}`,
        name: names[index]?.trim() || DEFAULT_NAMES[index],
        isBot: botMode ? bots[index] === true : false,
      }));
      const state = createGame(
        {
          gameId: `local-${Date.now()}`,
          seed: Math.floor(Math.random() * 0x100000000) >>> 0,
          players,
          lexiconVersion: CURRENT_VERSIONS.lexiconVersion,
          tileSetVersion: CURRENT_VERSIONS.tileSetVersion,
        },
        TILESET,
      );
      await saveActiveGame(state, boosts, {
        difficulty: botMode ? difficulty : undefined,
        mode: botMode ? 'bot' : 'pass',
      });
      if (botMode) preloadBotTrie();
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
    <AppScreen title={botMode ? 'Play vs Bot' : 'Pass & Play'} subtitle="Local game setup">
      {savedGame ? (
        <Card style={styles.savedCard}>
          <Text style={typography.label}>Saved game</Text>
          <Text style={[typography.body, styles.savedTitle]}>
            {savedGame.state.players.map((player) => `${player.name} ${player.score}`).join(' · ')}
          </Text>
          <Text style={[typography.caption, styles.savedDetail]}>
            Turn {savedGame.state.turnNumber} · One game in progress
          </Text>
          {canResumeSaved ? (
            <Button label="Resume saved game" onPress={() => router.replace('/game')} />
          ) : (
            <Text style={[typography.caption, styles.inlineError]}>
              This saved game uses an older tile set and cannot resume. Start a new game to replace it.
            </Text>
          )}
        </Card>
      ) : null}

      <Card>
        <Text style={typography.label}>Players</Text>
        <View style={styles.countRow}>
          {[2, 3, 4].map((count) => {
            const active = count === playerCount;
            return (
              <Pressable
                key={count}
                onPress={() => {
                  setPlayerCount(count);
                  setError(null);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${count} players`}
                accessibilityState={{ selected: active }}
                style={[styles.countButton, active && styles.countActive]}
              >
                <Text style={[styles.countNumber, active && styles.countNumberActive]}>{count}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.players}>
          {Array.from({ length: playerCount }, (_, index) => (
            <View key={index} style={styles.playerRow}>
              <View style={styles.playerDot}>
                <Text style={styles.playerDotText}>{index + 1}</Text>
              </View>
              <View style={styles.playerText}>
                <View style={styles.playerLabelRow}>
                  <Text style={[typography.label, styles.playerLabel]}>Player {index + 1}</Text>
                  {botMode ? (
                    <View style={styles.botToggle}>
                      <Text style={styles.botToggleLabel}>Bot</Text>
                      <Switch
                        value={bots[index] === true}
                        onValueChange={(value) => updateBot(index, value)}
                        trackColor={{ false: '#A9C4B8', true: colors.accent }}
                        thumbColor={colors.surface}
                        accessibilityLabel={`Player ${index + 1} is a bot`}
                      />
                    </View>
                  ) : null}
                </View>
                <TextInput
                  value={names[index]}
                  onChangeText={(value) => updateName(index, value)}
                  placeholder={DEFAULT_NAMES[index]}
                  placeholderTextColor={colors.muted}
                  maxLength={18}
                  autoCorrect={false}
                  accessibilityLabel={`Name for player ${index + 1}`}
                  style={styles.input}
                />
              </View>
            </View>
          ))}
        </View>
      </Card>

      {botMode ? (
        <Card>
          <Text style={typography.label}>Bot difficulty</Text>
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
          <Text style={[typography.caption, styles.botNote]}>
            {difficulty === 'easy'
              ? 'Easy picks from the top 5 plays and passes 20% of the time.'
              : difficulty === 'medium'
                ? 'Medium chooses common words from the top 30% by frequency rank.'
                : 'Hard plays the highest-scoring legal move it can find.'}{' '}
            Every bot move uses the same word list and rules as yours.
          </Text>
          {!hasBotSeat ? (
            <Text style={styles.inlineError}>Turn on the Bot switch for at least one player.</Text>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <View style={styles.boostRow}>
          <View style={styles.boostText}>
            <Text style={[typography.body, styles.boostTitle]}>Boosts</Text>
            <Text style={typography.caption}>Hints and extras, equal for every player.</Text>
          </View>
          <Switch
            value={boosts}
            onValueChange={setBoosts}
            trackColor={{ false: '#A9C4B8', true: colors.accent }}
            thumbColor={colors.surface}
            accessibilityLabel="Boosts"
          />
        </View>
        <Text style={[typography.caption, styles.boostNote]}>
          {boosts
            ? 'Boosts are on. Boost offers are not available in this build, so only the placeholder strip shows.'
            : 'Boosts are off for this game.'}
        </Text>
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.actions}>
        <Button label="Start Game" onPress={handleStart} disabled={starting || (botMode && !hasBotSeat)} />
        {botMode ? (
          <Button label="Switch to Pass & Play" variant="ghost" onPress={() => switchMode(false)} />
        ) : (
          <Button label="Play vs Bot instead" variant="ghost" onPress={() => switchMode(true)} />
        )}
        <Button label="Back to modes" variant="secondary" onPress={() => router.back()} />
      </View>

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
            detail={`Turn ${savedGame?.state.turnNumber ?? 1} · ${savedGame?.state.players.map((player) => player.name).join(', ') ?? ''}`}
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
  countRow: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  countButton: {
    width: 54,
    height: 48,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  countActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  countNumber: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.inkSoft,
  },
  countNumberActive: {
    color: colors.white,
  },
  players: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  playerDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accentSoft,
    borderWidth: 2,
    borderColor: colors.surface,
    marginRight: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerDotText: {
    color: colors.accentDark,
    fontWeight: '900',
    fontSize: 14,
  },
  playerText: {
    flex: 1,
  },
  playerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  playerLabel: {
    flex: 1,
  },
  botToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  botToggleLabel: {
    color: colors.inkSoft,
    fontSize: 12,
    fontWeight: '800',
  },
  input: {
    minHeight: 44,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing.md,
    color: colors.ink,
    fontSize: 16,
    fontWeight: '700',
  },
  difficultyRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  difficultyButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.button,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  difficultyText: {
    color: colors.inkSoft,
    fontSize: 14,
    fontWeight: '800',
  },
  difficultyTextActive: {
    color: colors.white,
  },
  botNote: {
    marginTop: spacing.sm,
  },
  inlineError: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '800',
    marginTop: spacing.sm,
  },
  boostRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  boostText: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  boostTitle: {
    fontWeight: '800',
  },
  boostNote: {
    marginTop: spacing.sm,
  },
  savedCard: {
    backgroundColor: colors.accentSoft,
    borderColor: 'rgba(29,106,75,0.16)',
    gap: spacing.xs,
  },
  savedTitle: {
    fontWeight: '800',
    marginTop: spacing.xs,
  },
  savedDetail: {
    marginBottom: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
  },
  lastOption: {
    marginBottom: 0,
  },
  error: {
    color: colors.danger,
    fontWeight: '700',
    fontSize: 13,
    marginBottom: spacing.sm,
  },
});
