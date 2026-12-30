import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { loadStats, type AppStats } from '@/lib/stats';
import { loadVocabulary } from '@/lib/vocabulary';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

/** S-25 Stats: real local numbers from finished games and the vocabulary list. */
export default function StatsScreen() {
  const router = useRouter();
  const [stats, setStats] = useState<AppStats | null>(null);
  const [wordsLearned, setWordsLearned] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([loadStats(), loadVocabulary()])
        .then(([loadedStats, vocabulary]) => {
          if (!active) return;
          setStats(loadedStats);
          setWordsLearned(vocabulary.length);
        })
        .catch(() => {
          if (active) setStats({ gamesFinished: 0, firstPlayerWins: 0, bestPlay: 0, bestWord: '', wordsPlayed: 0 });
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const games = stats?.gamesFinished ?? 0;
  const winRate = games > 0 ? `${Math.round(((stats?.firstPlayerWins ?? 0) / games) * 100)}%` : '—';
  const cards = [
    { label: 'Games', value: String(games), detail: 'Finished local games' },
    {
      label: 'Win rate',
      value: winRate,
      detail: 'Player 1 wins in local Pass & Play',
    },
    {
      label: 'Best play',
      value: stats && stats.bestPlay > 0 ? String(stats.bestPlay) : '—',
      detail: stats?.bestWord ? `Word: ${stats.bestWord}` : 'One move score',
    },
    { label: 'Words learned', value: String(wordsLearned), detail: 'In your vocabulary' },
  ];

  return (
    <AppScreen title="Stats" subtitle="Your Shona Word Wars journey">
      <View style={styles.grid}>
        {cards.map((stat) => (
          <Card key={stat.label} style={styles.statCard}>
            <Text style={styles.statValue}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
            <Text style={[typography.caption, styles.statDetail]}>{stat.detail}</Text>
          </Card>
        ))}
      </View>

      <Card style={styles.moreCard}>
        <View style={styles.row}>
          <Text style={typography.bodySoft}>Words played in finished games</Text>
          <Text style={styles.rowValue}>{stats?.wordsPlayed ?? 0}</Text>
        </View>
        <View style={[styles.row, styles.lastRow]}>
          <Text style={typography.bodySoft}>Player 1 wins (Pass &amp; Play only)</Text>
          <Text style={styles.rowValue}>
            {stats?.firstPlayerWins ?? 0} of {games}
          </Text>
        </View>
      </Card>

      {stats && games === 0 ? (
        <Card style={styles.note}>
          <Text style={[typography.body, styles.noteTitle]}>No finished games yet</Text>
          <Text style={typography.small}>
            Start a game and finish it. Final scores, your best play and words learned will show here.
          </Text>
        </Card>
      ) : (
        <Text style={[typography.caption, styles.noteText]}>
          Win rate tracks Player 1 in local Pass &amp; Play games only. Games against a bot count toward Games, Best play and Words learned, but not the win rate. Online stats will arrive with online play.
        </Text>
      )}

      <Button label="Back to Home" variant="secondary" onPress={() => router.replace('/home')} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  statCard: {
    width: '47%',
    flexGrow: 1,
    borderRadius: radii.card,
    paddingVertical: spacing.xl,
    alignItems: 'flex-start',
  },
  statValue: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '900',
    color: colors.ink,
    marginBottom: 2,
  },
  statLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    color: colors.inkSoft,
  },
  statDetail: {
    marginTop: 2,
  },
  moreCard: {
    paddingVertical: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  rowValue: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '900',
  },
  note: {
    backgroundColor: colors.surfaceAlt,
  },
  noteTitle: {
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
  noteText: {
    color: 'rgba(255,255,255,0.86)',
    textAlign: 'center',
    fontWeight: '600',
  },
});
