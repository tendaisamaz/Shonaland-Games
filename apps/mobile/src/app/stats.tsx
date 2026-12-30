import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card } from '@/components/ui';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

const STATS = [
  { label: 'Games', value: '0' },
  { label: 'Win rate', value: '—' },
  { label: 'Best play', value: '—' },
  { label: 'Words learned', value: '0' },
];

/** S-25 Stats shell. Real numbers arrive in Phase 8. */
export default function StatsScreen() {
  const router = useRouter();
  return (
    <AppScreen title="Stats" subtitle="Your Shona Word Wars journey">
      <View style={styles.grid}>
        {STATS.map((stat) => (
          <Card key={stat.label} style={styles.statCard}>
            <Text style={styles.statValue}>{stat.value}</Text>
            <Text style={typography.caption}>{stat.label}</Text>
          </Card>
        ))}
      </View>
      <Card style={styles.note}>
        <Text style={[typography.body, styles.noteTitle]}>No games yet</Text>
        <Text style={typography.small}>
          Stats fill in as you play. Finished games, best words and learned words will be counted in Phase 8.
        </Text>
      </Card>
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
  note: {
    backgroundColor: colors.surfaceAlt,
  },
  noteTitle: {
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
});
