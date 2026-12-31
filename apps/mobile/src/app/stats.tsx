import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { BottomTabs } from '@/components/BottomTabs';
import { Card } from '@/components/ui';
import { loadStats, type AppStats } from '@/lib/stats';
import { loadVocabulary } from '@/lib/vocabulary';
import { colors, fonts, spacing, type as typography } from '@/theme/theme';

/** S-25 Stats: real local numbers from finished games and the vocabulary list. */
export default function StatsScreen() {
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
    { label: 'Games', value: String(games), detail: 'Finished local games', tone: colors.zambezi },
    {
      label: 'Win rate',
      value: winRate,
      detail: 'Player 1 wins in local Pass & Play',
      tone: colors.terracotta,
    },
    {
      label: 'Best play',
      value: stats && stats.bestPlay > 0 ? String(stats.bestPlay) : '—',
      detail: stats?.bestWord ? `Word: ${stats.bestWord}` : 'One move score',
      tone: colors.marigoldDeep,
    },
    { label: 'Words learned', value: String(wordsLearned), detail: 'In your vocabulary', tone: colors.matobo },
  ];

  return (
    <AppScreen title="Stats" subtitle="Your Shona Word Wars journey" showBack={false} tabs={<BottomTabs active="stats" />}>
      <View style={styles.grid}>
        {cards.map((stat) => (
          <Card key={stat.label} style={styles.statCard}>
            <Text style={[styles.statValue, { color: stat.tone }]}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
            <Text style={styles.statDetail}>{stat.detail}</Text>
          </Card>
        ))}
      </View>

      <Card style={styles.moreCard}>
        <View style={[styles.row, styles.rowDivider]}>
          <Text style={styles.rowLabel}>Words played in finished games</Text>
          <Text style={styles.rowValue}>{stats?.wordsPlayed ?? 0}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Player 1 wins (Pass &amp; Play only)</Text>
          <Text style={styles.rowValue}>
            {stats?.firstPlayerWins ?? 0} of {games}
          </Text>
        </View>
      </Card>

      {stats && games === 0 ? (
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>No finished games yet</Text>
          <Text style={styles.noticeText}>
            Start a game and finish it. Final scores, your best play and words learned will show here.
          </Text>
        </View>
      ) : (
        <Text style={styles.noteText}>
          Win rate tracks Player 1 in local Pass &amp; Play games only. Games against a bot count toward Games, Best
          play and Words learned, but not the win rate. Online stats will arrive with online play.
        </Text>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    gap: spacing.md,
  },
  statCard: {
    width: '47%',
    flexGrow: 1,
    borderRadius: 20,
    paddingVertical: spacing.lg,
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: 0.25,
  },
  statLabel: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  statDetail: {
    ...typography.bodyMd,
  },
  moreCard: {
    paddingVertical: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowLabel: {
    ...typography.bodyMd,
    flex: 1,
    paddingRight: spacing.sm,
  },
  rowValue: {
    fontFamily: fonts.mono,
    fontSize: 20,
    lineHeight: 24,
    color: colors.ink,
  },
  notice: {
    backgroundColor: colors.surfaceLow,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  noticeTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  noticeText: {
    ...typography.bodyMd,
  },
  noteText: {
    ...typography.caption,
    color: colors.inkSoft,
    textAlign: 'center',
  },
});
