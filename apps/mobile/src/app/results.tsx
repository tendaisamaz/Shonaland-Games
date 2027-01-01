import { useEffect, useRef, useState } from 'react';
import { Platform, Share, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { AddEmailSheet } from '@/components/online/AddEmailSheet';
import { Avatar, Button, Card, Icon } from '@/components/ui';
import { useAuthSession } from '@/lib/auth';
import { loadLastResult, saveActiveGame, type SavedGame } from '@/engine/game-storage';
import { BOT_DIFFICULTY_LABELS, preloadBotTrie } from '@/engine/bot-runtime';
import { CURRENT_VERSIONS, TILESET } from '@/engine/lexicon';
import { createGame } from '../../../../packages/engine/src/index.ts';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, fonts, radii, spacing, type as typography } from '@/theme/theme';

function CountUp({ value, style }: { value: number; style?: TextStyle }) {
  const reduceMotion = useReduceMotion();
  const [display, setDisplay] = useState(reduceMotion ? value : 0);
  useEffect(() => {
    if (reduceMotion) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    const start = Date.now();
    const duration = 600;
    const tick = () => {
      const progress = Math.min(1, (Date.now() - start) / duration);
      setDisplay(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion]);
  return <Text style={style}>{display}</Text>;
}

const BOOST_SUMMARY_LABELS: Record<string, string> = {
  HINT: 'Hint',
  SHOW_WHERE: 'Show where',
  QUICK_WORD: 'Quick Word',
  WORD_SPY: 'Word Spy',
  SWAP_TILE: 'Swap a Tile',
};

/** Short end-of-game list of boosts used by one player, for example "1 Hint, 1 Swap a Tile". */
function boostsSummaryFor(state: SavedGame['state'], playerId: string): string | null {
  const uses = Array.isArray(state.boostsUsed) ? state.boostsUsed : [];
  const counts = new Map<string, number>();
  for (const use of uses) {
    if (use.playerId !== playerId) continue;
    counts.set(use.boost, (counts.get(use.boost) ?? 0) + 1);
  }
  if (counts.size === 0) return null;
  return Array.from(counts.entries())
    .map(([boost, count]) => `${count} ${BOOST_SUMMARY_LABELS[boost] ?? boost}`)
    .join(', ');
}

/** S-21 Results: final scores and words from the local game that just ended. */
export default function ResultsScreen() {
  const router = useRouter();
  const [saved, setSaved] = useState<SavedGame | null>(null);
  const [loading, setLoading] = useState(true);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [rematching, setRematching] = useState(false);
  const { session } = useAuthSession();
  const [emailPromptOpen, setEmailPromptOpen] = useState(false);
  const [emailAdded, setEmailAdded] = useState(false);
  const emailPromptShown = useRef(false);
  const onlineGuestFinished =
    saved?.mode === 'online' && saved.state.status === 'FINISHED' && session?.user.is_anonymous === true;

  // Ask a guest to add an email only after a finished online game, never before play.
  useEffect(() => {
    if (!onlineGuestFinished || emailPromptShown.current) return;
    emailPromptShown.current = true;
    setEmailPromptOpen(true);
  }, [onlineGuestFinished]);

  useEffect(() => {
    let active = true;
    loadLastResult()
      .then((result) => {
        if (!active) return;
        setSaved(result);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <AppScreen title="Game over" showBack={false}>
        <Card>
          <Text style={typography.small}>Loading results…</Text>
        </Card>
      </AppScreen>
    );
  }

  if (!saved || saved.state.status !== 'FINISHED') {
    return (
      <AppScreen title="Game over" showBack={false}>
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No finished game yet</Text>
          <Text style={styles.emptyText}>
            Practice with Muku and finish a game to see final scores here.
          </Text>
        </Card>
        <View style={styles.actions}>
          <Button label="Play" onPress={() => router.replace('/play')} />
          <Button label="Home" variant="secondary" onPress={() => router.replace('/home')} />
        </View>
      </AppScreen>
    );
  }

  const { state } = saved;
  const endgame = state.endgame;
  const breakdown =
    endgame?.breakdown ??
    state.players.map((player) => ({
      playerId: player.id,
      name: player.name,
      gameScore: player.score,
      rackValue: 0,
      rackBonus: 0,
      finalScore: player.score,
    }));
  const winnerNames = breakdown.filter((entry) => endgame?.winnerIds.includes(entry.playerId)).map((entry) => entry.name);
  const winners = winnerNames.length > 0 ? winnerNames : breakdown.slice().sort((a, b) => b.finalScore - a.finalScore).map((entry) => entry.name).slice(0, 1);
  const topScore = Math.max(...breakdown.map((entry) => entry.finalScore));
  const winnerTitle =
    winners.length > 1
      ? `${winners.join(' and ')} tie!`
      : winners[0] === 'You'
        ? 'You win!'
        : `${winners[0] ?? 'Player'} wins!`;
  const reasonText =
    endgame?.reason === 'SCORELESS_TURNS'
      ? 'Six scoreless turns'
      : endgame?.reason === 'RACK_OUT'
        ? 'Rack emptied'
        : endgame?.reason === 'FORFEIT'
          ? 'Forfeit'
          : 'Game over';

  const words = Array.from(
    new Set(
      state.moveLog.flatMap((move) => (move.type === 'PLAY' ? move.words.map((word) => word.text) : [])),
    ),
  );
  const modeLabel =
    saved.mode === 'bot'
      ? `vs Muku · ${BOT_DIFFICULTY_LABELS[saved.difficulty ?? 'medium']}`
      : saved.mode === 'online'
        ? 'Online game'
        : 'Practice';
  const shareText = [
    `Shona Word Wars — ${winnerTitle}`,
    breakdown.map((entry) => `${entry.name} ${entry.finalScore}`).join(' · '),
    `${modeLabel} · ${reasonText} · ${words.length} words played`,
  ].join('\n');

  const handleRematch = async () => {
    if (rematching || saved.mode !== 'bot') return;
    setRematching(true);
    setShareNote(null);
    try {
      const state = createGame(
        {
          gameId: `local-${Date.now()}`,
          seed: Math.floor(Math.random() * 0x100000000) >>> 0,
          players: saved.state.players.map((player) => ({
            id: player.id,
            name: player.name,
            isBot: player.isBot,
          })),
          lexiconVersion: CURRENT_VERSIONS.lexiconVersion,
          tileSetVersion: CURRENT_VERSIONS.tileSetVersion,
        },
        TILESET,
      );
      await saveActiveGame(state, saved.boosts, {
        difficulty: saved.difficulty ?? 'medium',
        mode: 'bot',
      });
      if (state.players.some((player) => player.isBot)) preloadBotTrie();
      router.replace('/game');
    } catch {
      setShareNote('Could not start the rematch. Try again.');
      setRematching(false);
    }
  };

  const handleShare = async () => {
    setShareNote(null);
    try {
      await Share.share({ message: shareText, title: 'Shona Word Wars result' });
    } catch {
      try {
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(shareText);
          setShareNote('Result copied to the clipboard.');
          return;
        }
      } catch {
        // Fall through to the plain note.
      }
      setShareNote(shareText);
    }
  };

  return (
    <AppScreen title="Game over" showBack={false}>
      <Card style={styles.winnerCard}>
        <View style={styles.laurel}>
          <Icon name="emoji_events" size={28} color={colors.onMarigold} filled />
        </View>
        <Text style={styles.winnerName}>{winnerTitle}</Text>
        <Text style={styles.winnerDetail}>
          Final score <CountUp value={topScore} /> · {modeLabel} · {reasonText}
        </Text>
      </Card>

      <Card>
        <Text style={styles.sectionLabel}>Final scores</Text>
        {breakdown.map((entry, index) => {
          const baseDetail =
            entry.rackBonus > 0
              ? `Game ${entry.gameScore} · Rack bonus +${entry.rackBonus}`
              : entry.rackValue > 0
                ? `Game ${entry.gameScore} · Rack penalty −${entry.rackValue}`
                : `Game ${entry.gameScore} · No rack tiles left`;
          const detail = baseDetail;
          const active = endgame?.winnerIds.includes(entry.playerId) ?? entry.finalScore === topScore;
          return (
            <View key={entry.playerId} style={[styles.scoreRow, index === breakdown.length - 1 && styles.lastRow]}>
              <Avatar name={entry.name} size={40} active={active} />
              <View style={styles.scoreText}>
                <Text style={styles.playerName}>{entry.name}</Text>
                <Text style={typography.caption}>{detail}</Text>
                {boostsSummaryFor(state, entry.playerId) ? (
                  <Text style={typography.caption}>Boosts: {boostsSummaryFor(state, entry.playerId)}</Text>
                ) : null}
              </View>
              <CountUp value={entry.finalScore} style={styles.finalScore} />
            </View>
          );
        })}
      </Card>

      <Card style={styles.wordsCard}>
        <Text style={styles.sectionLabel}>Words played</Text>
        {words.length > 0 ? (
          <View style={styles.wordChips}>
            {words.map((word) => (
              <View key={word} style={styles.wordChip}>
                <Text style={styles.wordChipText}>{word}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={typography.small}>No words were played in this game.</Text>
        )}
        <Text style={styles.demoNote}>Final scores include endgame rack penalties and bonuses.</Text>
      </Card>

      {shareNote ? (
        <Card style={styles.shareCard}>
          <Text style={styles.shareNote} selectable>
            {shareNote}
          </Text>
        </Card>
      ) : null}

      {emailAdded ? (
        <Card style={styles.shareCard}>
          <Text style={styles.shareNote}>Email added. Your online games are safe.</Text>
        </Card>
      ) : null}

      <View style={styles.actions}>
        <Button label="Share result" variant="secondary" onPress={() => void handleShare()} />
        {saved.mode === 'bot' ? (
          <Button label="Play Again" disabled={rematching} onPress={() => void handleRematch()} />
        ) : null}
        <Button label="Home" variant={saved.mode === 'online' ? 'primary' : 'secondary'} onPress={() => router.replace('/home')} />
      </View>
      <AddEmailSheet
        visible={emailPromptOpen}
        onClose={() => setEmailPromptOpen(false)}
        onDone={() => {
          setEmailPromptOpen(false);
          setEmailAdded(true);
        }}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  emptyCard: {
    borderRadius: 28,
    padding: spacing.xxl,
    gap: spacing.sm,
  },
  emptyTitle: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: 0.2,
    color: colors.ink,
  },
  emptyText: {
    ...typography.bodyMd,
  },
  actions: {
    gap: spacing.md,
  },
  winnerCard: {
    alignItems: 'center',
    borderRadius: 28,
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  laurel: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.marigold,
    borderWidth: 2,
    borderColor: colors.marigoldDeep,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  winnerName: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    color: colors.zambezi,
    textAlign: 'center',
  },
  winnerDetail: {
    ...typography.bodyMd,
    textAlign: 'center',
  },
  sectionLabel: {
    ...typography.label,
    color: colors.zambezi,
    marginBottom: spacing.sm,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  scoreText: {
    flex: 1,
    marginLeft: spacing.md,
  },
  playerName: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  finalScore: {
    fontFamily: fonts.mono,
    fontSize: 24,
    lineHeight: 28,
    color: colors.zambezi,
  },
  wordsCard: {
    paddingBottom: spacing.lg,
  },
  wordChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  wordChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.marigoldSoft,
    borderWidth: 1,
    borderColor: colors.tileBorder,
  },
  wordChipText: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 13,
    lineHeight: 18,
  },
  demoNote: {
    ...typography.caption,
    marginTop: spacing.md,
  },
  shareCard: {
    backgroundColor: colors.surfaceLow,
    paddingVertical: spacing.md,
  },
  shareNote: {
    ...typography.caption,
    color: colors.inkSoft,
  },
});
