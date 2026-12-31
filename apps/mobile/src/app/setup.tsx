import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { ChevronRibbon } from '@/components/ChevronRibbon';
import { Button, Icon, OptionButton, Sheet } from '@/components/ui';
import { BOT_DIFFICULTIES, BOT_DIFFICULTY_LABELS, preloadBotTrie, type BotDifficulty } from '@/engine/bot-runtime';
import { CURRENT_VERSIONS, TILESET } from '@/engine/lexicon';
import { loadActiveGame, saveActiveGame, type SavedGame } from '@/engine/game-storage';
import { checkResumeCompatibility, createGame } from '../../../../packages/engine/src/index.ts';
import { colors, fonts, radii, shadows, spacing } from '@/theme/theme';

interface PlayerOption {
  id: string;
  name: string;
  detail: string;
  isBot: boolean;
  color: string;
  glyph: string;
  glyphColor?: string;
}

const OPTIONS: PlayerOption[] = [
  { id: 'muku', name: 'Muku', detail: 'Bot · You choose the difficulty', isBot: true, color: colors.matobo, glyph: 'M' },
  {
    id: 'you',
    name: 'You',
    detail: 'This device',
    isBot: false,
    color: colors.marigold,
    glyph: 'Y',
    glyphColor: colors.onMarigold,
  },
  { id: 'tendai', name: 'Tendai', detail: 'Local player', isBot: false, color: colors.zambezi, glyph: 'T' },
  { id: 'rudo', name: 'Rudo', detail: 'Local player', isBot: false, color: colors.terracotta, glyph: 'R' },
  { id: 'moyo', name: 'Moyo', detail: 'Local player', isBot: false, color: colors.zambeziDeep, glyph: 'M' },
  { id: 'chipo', name: 'Chipo', detail: 'Local player', isBot: false, color: colors.marigoldDeep, glyph: 'C' },
  { id: 'tafara', name: 'Tafara', detail: 'Local player', isBot: false, color: colors.matobo, glyph: 'T' },
  { id: 'nyasha', name: 'Nyasha', detail: 'Local player', isBot: false, color: colors.terracotta, glyph: 'N' },
  { id: 'kudzai', name: 'Kudzai', detail: 'Local player', isBot: false, color: colors.zambezi, glyph: 'K' },
  { id: 'tinashe', name: 'Tinashe', detail: 'Local player', isBot: false, color: colors.marigoldDeep, glyph: 'T' },
];

const MAX_PLAYERS = 4;

function Band({ label, tone }: { label: string; tone: string }) {
  return (
    <View style={[styles.band, { backgroundColor: tone }]}>
      <Text style={styles.bandText}>{label}</Text>
      <ChevronRibbon style={styles.bandRibbon} height={9} opacity={0.34} />
    </View>
  );
}

/** S-07 Player Selection: pick 2-4 local players, including Muku, then start the match. */
export default function SetupScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const initialBotMode = params.mode === 'bot';
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialBotMode ? ['you', 'muku'] : ['you', 'tendai'],
  );
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [savedGame, setSavedGame] = useState<SavedGame | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);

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

  const selected = selectedIds
    .map((id) => OPTIONS.find((option) => option.id === id))
    .filter((option): option is PlayerOption => Boolean(option));
  const hasBot = selected.some((option) => option.isBot);

  useEffect(() => {
    if (hasBot) preloadBotTrie();
  }, [hasBot]);

  const savedCompatibility = savedGame ? checkResumeCompatibility(savedGame.state, CURRENT_VERSIONS) : null;
  const canResumeSaved = savedCompatibility?.canResume === true;

  const addPlayer = (id: string) => {
    if (selectedIds.includes(id)) return;
    if (selectedIds.length >= MAX_PLAYERS) {
      setError('You can have at most 4 players.');
      return;
    }
    setSelectedIds((previous) => [...previous, id]);
    setError(null);
  };

  const removePlayer = (id: string) => {
    setSelectedIds((previous) => previous.filter((item) => item !== id));
    setError(null);
  };

  const startNewGame = async () => {
    setConfirmNew(false);
    if (selected.length < 2) {
      setError('Add at least 2 players to start a match.');
      return;
    }
    setStarting(true);
    setError(null);
    try {
      const players = selected.map((option, index) => ({
        id: `p${index + 1}`,
        name: option.name,
        isBot: option.isBot,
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
      await saveActiveGame(state, false, {
        difficulty: hasBot ? difficulty : undefined,
        mode: hasBot ? 'bot' : 'pass',
      });
      if (hasBot) preloadBotTrie();
      router.replace('/game');
    } catch {
      setError('Could not start the game. Try again.');
      setStarting(false);
    }
  };

  const handleStart = () => {
    if (selected.length < 2) {
      setError('Add at least 2 players to start a match.');
      return;
    }
    if (savedGame) {
      setConfirmNew(true);
      return;
    }
    void startNewGame();
  };

  const needle = query.trim().toLowerCase();
  const visibleOptions = OPTIONS.filter(
    (option) => !needle || option.name.toLowerCase().includes(needle) || option.detail.toLowerCase().includes(needle),
  );

  return (
    <AppScreen
      title="Player Selection"
      contentStyle={styles.content}
      footer={
        <View style={styles.dock}>
          <Text style={styles.footerHint}>
            {selected.length} of {MAX_PLAYERS} players · {hasBot ? 'Play vs Muku' : 'Pass & Play'}
          </Text>
          <Button
            label="Start Match"
            variant="amber"
            size="lg"
            disabled={starting || selected.length < 2}
            onPress={handleStart}
            style={styles.startButton}
          />
        </View>
      }
    >
      <View style={styles.selectedArea}>
        <View style={styles.selectedRow}>
          {selected.map((option) => (
            <View key={option.id} style={styles.selectedSlot}>
              <View style={[styles.avatar, { backgroundColor: option.color }]}>
                <Text style={[styles.avatarGlyph, option.glyphColor ? { color: option.glyphColor } : null]}>
                  {option.glyph}
                </Text>
                <Pressable
                  onPress={() => removePlayer(option.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${option.name}`}
                  hitSlop={8}
                  style={styles.removeButton}
                >
                  <Icon name="close" size={14} color={colors.onTerracotta} />
                </Pressable>
                <View style={styles.avatarTile}>
                  <Text style={styles.avatarTileText}>{option.glyph}</Text>
                </View>
              </View>
              <View style={styles.namePill}>
                <Text style={styles.namePillText} numberOfLines={1}>
                  {option.name}
                </Text>
              </View>
            </View>
          ))}
          {selected.length < MAX_PLAYERS ? (
            <Pressable
              onPress={() => searchRef.current?.focus()}
              accessibilityRole="button"
              accessibilityLabel="Add Player"
              style={styles.selectedSlot}
            >
              <View style={styles.addCircle}>
                <Icon name="add" size={28} color={colors.zambezi} />
              </View>
              <View style={[styles.namePill, styles.namePillMuted]}>
                <Text style={[styles.namePillText, styles.namePillTextMuted]} numberOfLines={1}>
                  Add Player
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
      </View>

      {hasBot ? (
        <View style={styles.difficultyCard}>
          <Text style={styles.difficultyLabel}>Muku difficulty</Text>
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
        </View>
      ) : null}

      <Band label="Add Players" tone={colors.zambezi} />
      <View style={styles.searchWrap}>
        <View style={styles.searchField}>
          <Icon name="search" size={19} color={colors.inkSoft} />
          <TextInput
            ref={searchRef}
            value={query}
            onChangeText={setQuery}
            placeholder="Search by name"
            placeholderTextColor={colors.inkSoft}
            style={styles.searchInput}
            accessibilityLabel="Search by name"
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
      </View>

      <Band label="Play Someone New" tone={colors.terracotta} />
      <View style={styles.list}>
        {visibleOptions.length === 0 ? (
          <Text style={styles.emptyText}>No players match your search.</Text>
        ) : (
          visibleOptions.map((option) => {
            const isSelected = selectedIds.includes(option.id);
            const atLimit = !isSelected && selectedIds.length >= MAX_PLAYERS;
            return (
              <View key={option.id} style={[styles.optionCard, shadows.card]}>
                <View style={[styles.optionAvatar, { backgroundColor: option.color }]}>
                  <Text style={[styles.optionAvatarGlyph, option.glyphColor ? { color: option.glyphColor } : null]}>
                    {option.glyph}
                  </Text>
                </View>
                <View style={styles.optionText}>
                  <Text style={styles.optionName}>{option.name}</Text>
                  <Text style={styles.optionDetail}>{option.detail}</Text>
                </View>
                <Pressable
                  onPress={() => addPlayer(option.id)}
                  disabled={isSelected || atLimit}
                  accessibilityRole="button"
                  accessibilityLabel={isSelected ? `${option.name} selected` : `Select ${option.name}`}
                  accessibilityState={{ disabled: isSelected || atLimit, selected: isSelected }}
                  style={({ pressed }) => [
                    styles.selectButton,
                    (isSelected || atLimit) && styles.selectButtonDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.selectText, (isSelected || atLimit) && styles.selectTextDisabled]}>
                    {isSelected ? 'Added' : 'Select'}
                  </Text>
                </Pressable>
              </View>
            );
          })
        )}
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
  content: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: spacing.xl,
  },
  selectedArea: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  selectedRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: spacing.lg,
  },
  selectedSlot: {
    width: 92,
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
  removeButton: {
    position: 'absolute',
    top: -4,
    right: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.terracotta,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  avatarTile: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 24,
    height: 24,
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
  namePill: {
    marginTop: spacing.sm,
    maxWidth: 92,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  namePillMuted: {
    backgroundColor: colors.surfaceContainer,
  },
  namePillText: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
  },
  namePillTextMuted: {
    color: colors.inkSoft,
  },
  addCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
  },
  difficultyLabel: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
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
  searchWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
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
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm + 2,
    minHeight: 76,
    gap: spacing.md,
  },
  optionAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionAvatarGlyph: {
    fontFamily: fonts.display,
    color: colors.white,
    fontSize: 22,
    lineHeight: 26,
  },
  optionText: {
    flex: 1,
    minWidth: 0,
  },
  optionName: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 21,
  },
  optionDetail: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  selectButton: {
    minWidth: 84,
    minHeight: 42,
    borderRadius: radii.pill,
    backgroundColor: colors.marigold,
    borderWidth: 2,
    borderColor: colors.marigoldDeep,
    borderBottomWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  selectButtonDisabled: {
    backgroundColor: colors.zambeziSoft,
    borderColor: colors.border,
    borderBottomWidth: 2,
  },
  selectText: {
    fontFamily: fonts.display,
    color: colors.onMarigold,
    fontSize: 16,
    lineHeight: 20,
  },
  selectTextDisabled: {
    fontFamily: fonts.body,
    color: colors.zambeziDeep,
    fontSize: 12,
    lineHeight: 16,
  },
  emptyText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    paddingVertical: spacing.xl,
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
  pressed: {
    opacity: 0.9,
    transform: [{ translateY: 1 }],
  },
});
