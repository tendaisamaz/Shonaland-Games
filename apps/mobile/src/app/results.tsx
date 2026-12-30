import { useEffect, useState } from 'react';
import { Platform, Share, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Avatar, Button, Card } from '@/components/ui';
import { loadLastResult, saveActiveGame, type SavedGame } from '@/engine/game-storage';
import { BOT_DIFFICULTY_LABELS, preloadBotTrie } from '@/engine/bot-runtime';
import { CURRENT_VERSIONS, TILESET } from '@/engine/lexicon';
import { createGame } from '../../../../packages/engine/src/index.ts';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

function CountUp({ value, style }: { value: number; style?: StyleProp<TextStyle> }) {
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

/** S-21 Results: final scores and words from the local game that just ended. */
export default function ResultsScreen() {
  const router = useRouter();
  const [saved, setSaved] = useState<SavedGame | null>(null);
  const [loading, setLoading] = useState(true);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [rematching, setRematching] = useState(false);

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
        <Card>
          <Text style={[typography.heading, styles.emptyTitle]}>No finished game yet</Text>
          <Text style={[typography.small, styles.emptyText]}>
            Start a Pass &amp; Play game or practice with Muku and finish it to see final scores here.
          </Text>
        </Card>
        <View style={styles.actions}>
          <Button label="Play" variant="amber" onPress={() => router.replace('/play')} />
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
    endgame?.reason === 'SCORELESS_TURNS' ? 'Six scoreless turns' : endgame?.reason === 'RACK_OUT' ? 'Rack emptied' : 'Game over';

  const words = Array.from(
    new Set(
      state.moveLog.flatMap((move) => (move.type === 'PLAY' ? move.words.map((word) => word.text) : [])),
    ),
  );
  const modeLabel =
    saved.mode === 'bot'
      ? `vs Muku · ${BOT_DIFFICULTY_LABELS[saved.difficulty ?? 'medium']}`
      : 'Pass & Play';
  const shareText = [
    `Shona Word Wars — ${winnerTitle}`,
    breakdown.map((entry) => `${entry.name} ${entry.finalScore}`).join(' · '),
    `${modeLabel} · ${reasonText} · ${words.length} words played`,
  ].join('\n');

  const handleRematch = async () => {
    if (rematching) return;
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
      await saveActiveGame(state, false, {
        difficulty: saved.mode === 'bot' ? (saved.difficulty ?? 'medium') : undefined,
        mode: saved.mode ?? (state.players.some((player) => player.isBot) ? 'bot' : 'pass'),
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
          <Text style={styles.laurelGlyph}>★</Text>
        </View>
        <Text style={[typography.heading, styles.winnerName]}>{winnerTitle}</Text>
        <Text style={typography.small}>
          Final score <CountUp value={topScore} /> · {modeLabel} · {reasonText}
        </Text>
      </Card>

      <Card>
        <Text style={[typography.label, styles.sectionLabel]}>Final scores</Text>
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
              <Avatar name={entry.name} size={38} active={active} />
              <View style={styles.scoreText}>
                <Text style={[typography.body, styles.playerName]}>{entry.name}</Text>
                <Text style={typography.caption}>{detail}</Text>
              </View>
              <CountUp value={entry.finalScore} style={styles.finalScore as TextStyle} />
            </View>
          );
        })}
      </Card>

      <Card style={styles.wordsCard}>
        <Text style={[typography.label, styles.sectionLabel]}>Words played</Text>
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
        <Text style={[typography.caption, styles.demoNote]}>
          Final scores include endgame rack penalties and bonuses.
        </Text>
      </Card>

      {shareNote ? (
        <Card style={styles.shareCard}>
          <Text style={[typography.caption, styles.shareNote]} selectable>
            {shareNote}
          </Text>
        </Card>
      ) : null}

      <View style={styles.actions}>
        <Button label="Share result" variant="secondary" onPress={() => void handleShare()} />
        <Button
          label="Play Again"
          variant="amber"
          disabled={rematching}
          onPress={() => void handleRematch()}
        />
        <Button label="Home" variant="secondary" onPress={() => router.replace('/home')} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  shareCard: {
    backgroundColor: colors.surfaceAlt,
    paddingVertical: spacing.sm,
  },
  shareNote: {
    color: colors.inkSoft,
    fontWeight: '600',
  },
  winnerCard: {
    alignItems: 'center',
    backgroundColor: colors.accentSoft,
    borderColor: 'rgba(29,106,75,0.16)',
  },
  laurel: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  laurelGlyph: {
    color: colors.gold,
    fontSize: 28,
    fontWeight: '900',
  },
  winnerName: {
    fontSize: 23,
    textAlign: 'center',
  },
  sectionLabel: {
    marginBottom: spacing.sm,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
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
    fontWeight: '800',
  },
  finalScore: {
    fontSize: 24,
    fontWeight: '900',
    color: colors.ink,
  },
  wordsCard: {
    paddingBottom: spacing.md,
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
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  wordChipText: {
    color: colors.ink,
    fontWeight: '700',
    fontSize: 13,
  },
  demoNote: {
    marginTop: spacing.md,
  },
  emptyTitle: {
    marginBottom: spacing.xs,
  },
  emptyText: {
    marginBottom: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
  },
});
