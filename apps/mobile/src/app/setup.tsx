import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, OptionButton, Sheet } from '@/components/ui';
import { BOT_DIFFICULTIES, BOT_DIFFICULTY_LABELS, preloadBotTrie, type BotDifficulty } from '@/engine/bot-runtime';
import { CURRENT_VERSIONS, TILESET } from '@/engine/lexicon';
import { loadActiveGame, saveActiveGame, type SavedGame } from '@/engine/game-storage';
import { checkResumeCompatibility, createGame } from '../../../../packages/engine/src/index.ts';
import { colors, radii, shadows, spacing } from '@/theme/theme';

interface PlayerOption {
  id: string;
  name: string;
  detail: string;
  isBot: boolean;
  color: string;
  glyph: string;
}

const OPTIONS: PlayerOption[] = [
  { id: 'muku', name: 'Muku', detail: 'Bot · You choose the difficulty', isBot: true, color: '#2D9FB8', glyph: 'M' },
  { id: 'you', name: 'You', detail: 'This device', isBot: false, color: '#F7941D', glyph: 'Y' },
  { id: 'tendai', name: 'Tendai', detail: 'Local player', isBot: false, color: '#3E9B6C', glyph: 'T' },
  { id: 'rudo', name: 'Rudo', detail: 'Local player', isBot: false, color: '#D64B3F', glyph: 'R' },
  { id: 'moyo', name: 'Moyo', detail: 'Local player', isBot: false, color: '#7B5AB8', glyph: 'M' },
  { id: 'chipo', name: 'Chipo', detail: 'Local player', isBot: false, color: '#C06A2B', glyph: 'C' },
  { id: 'tafara', name: 'Tafara', detail: 'Local player', isBot: false, color: '#2F6FB0', glyph: 'T' },
  { id: 'nyasha', name: 'Nyasha', detail: 'Local player', isBot: false, color: '#8A5A9E', glyph: 'N' },
  { id: 'kudzai', name: 'Kudzai', detail: 'Local player', isBot: false, color: '#2F8F8A', glyph: 'K' },
  { id: 'tinashe', name: 'Tinashe', detail: 'Local player', isBot: false, color: '#B0574B', glyph: 'T' },
];

const MAX_PLAYERS = 4;

/** S-07 Player Selection: pick 2-4 local players, including Muku, then start the match. */
export default function SetupScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable
          onPress={() => {
            if ((router as { canGoBack?: () => boolean }).canGoBack?.()) router.back();
            else router.replace('/play');
          }}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={10}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <Text style={styles.backGlyph}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Player Selection</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.selectedArea}>
          <View style={styles.selectedRow}>
            {selected.map((option) => (
              <View key={option.id} style={styles.selectedSlot}>
                <View style={[styles.avatar, { backgroundColor: option.color }]}>
                  <Text style={styles.avatarGlyph}>{option.glyph}</Text>
                  <View style={styles.avatarTile}>
                    <Text style={styles.avatarTileText}>{option.glyph}</Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => removePlayer(option.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${option.name}`}
                  hitSlop={8}
                  style={styles.removeButton}
                >
                  <Text style={styles.removeText}>✕</Text>
                </Pressable>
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
                  <Text style={styles.addGlyph}>+</Text>
                </View>
                <View style={[styles.namePill, styles.namePillMuted]}>
                  <Text style={styles.namePillText} numberOfLines={1}>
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

        <View style={styles.band}>
          <Text style={styles.bandText}>Add Players</Text>
        </View>
        <View style={styles.searchWrap}>
          <Text style={styles.searchGlyph}>⌕</Text>
          <TextInput
            ref={searchRef}
            value={query}
            onChangeText={setQuery}
            placeholder="Search by name"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            accessibilityLabel="Search by name"
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>

        <View style={styles.band}>
          <Text style={styles.bandText}>Play Someone New</Text>
        </View>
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
                    <Text style={styles.optionAvatarGlyph}>{option.glyph}</Text>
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
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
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
  headerSpacer: {
    width: 42,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingBottom: spacing.xl,
  },
  selectedArea: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  selectedRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  selectedSlot: {
    width: 82,
    alignItems: 'center',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 3,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  avatarGlyph: {
    color: colors.white,
    fontSize: 26,
    lineHeight: 31,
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
  removeButton: {
    position: 'absolute',
    top: -4,
    right: 2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#D64B3F',
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  removeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '900',
    lineHeight: 13,
  },
  addCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EAF1FC',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#9FB6D6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addGlyph: {
    color: colors.pageInk,
    fontSize: 32,
    lineHeight: 36,
    fontWeight: '700',
  },
  namePill: {
    marginTop: spacing.sm,
    maxWidth: 82,
    borderRadius: 6,
    backgroundColor: '#8E9AAE',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  namePillMuted: {
    backgroundColor: '#7C8AA0',
  },
  namePillText: {
    color: colors.white,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  difficultyCard: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#DCE4F2',
    padding: spacing.md,
  },
  difficultyLabel: {
    color: colors.pageInk,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '900',
    letterSpacing: 0.7,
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
    borderRadius: radii.button,
    borderWidth: 1.5,
    borderColor: '#D4E8DE',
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
  difficultyNote: {
    marginTop: spacing.sm,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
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
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: '#C9D6EA',
    marginHorizontal: spacing.md,
    paddingHorizontal: spacing.md,
    height: 46,
    marginTop: spacing.md,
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
  list: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#DCE4F2',
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    marginBottom: spacing.sm,
    minHeight: 76,
  },
  optionAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  optionAvatarGlyph: {
    color: colors.white,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '900',
  },
  optionText: {
    flex: 1,
    minWidth: 0,
    paddingRight: spacing.sm,
  },
  optionName: {
    color: colors.pageInk,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '900',
  },
  optionDetail: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    marginTop: 2,
  },
  selectButton: {
    minWidth: 88,
    minHeight: 38,
    borderRadius: radii.pill,
    backgroundColor: colors.orange,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    ...shadows.buttonOrange,
  },
  selectButtonDisabled: {
    backgroundColor: '#C9D4E4',
    borderColor: 'rgba(255,255,255,0.7)',
    shadowOpacity: 0,
    elevation: 0,
  },
  selectText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '900',
  },
  selectTextDisabled: {
    color: '#5D6E86',
  },
  emptyText: {
    color: colors.inkSoft,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  footer: {
    backgroundColor: '#F2F6FC',
    borderTopWidth: 1,
    borderTopColor: '#D4DFEF',
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
  },
  footerHint: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  startButton: {
    width: '100%',
    maxWidth: 260,
    borderRadius: radii.pill,
    minHeight: 54,
  },
  lastOption: {
    marginBottom: 0,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
});
