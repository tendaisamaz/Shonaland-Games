import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Avatar, Button, Card, Tile } from '@/components/ui';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

/** S-21 Results shell with sample score breakdown. */
export default function ResultsScreen() {
  const router = useRouter();
  return (
    <AppScreen title="Game over" showBack={false}>
      <Card style={styles.winnerCard}>
        <View style={styles.laurel}>
          <Text style={styles.laurelGlyph}>★</Text>
        </View>
        <Text style={[typography.heading, styles.winnerName]}>Tendai wins!</Text>
        <Text style={typography.small}>Final score 67 · Pass & Play</Text>
        <View style={styles.winnerTiles}>
          <Tile unit="ch" points={3} size={40} />
          <Tile unit="i" points={1} size={40} />
          <Tile unit="k" points={4} size={40} />
          <Tile unit="o" points={1} size={40} />
        </View>
      </Card>

      <Card>
        <Text style={[typography.label, styles.sectionLabel]}>Final scores</Text>
        <View style={styles.scoreRow}>
          <Avatar name="Tendai" size={38} active />
          <View style={styles.scoreText}>
            <Text style={[typography.body, styles.playerName]}>Tendai</Text>
            <Text style={typography.caption}>Game 62 · Rack bonus +5</Text>
          </View>
          <Text style={styles.finalScore}>67</Text>
        </View>
        <View style={[styles.scoreRow, styles.lastRow]}>
          <Avatar name="Rudo" size={38} />
          <View style={styles.scoreText}>
            <Text style={[typography.body, styles.playerName]}>Rudo</Text>
            <Text style={typography.caption}>Game 45 · Rack penalty −5</Text>
          </View>
          <Text style={styles.finalScore}>40</Text>
        </View>
      </Card>

      <Card style={styles.wordsCard}>
        <Text style={[typography.label, styles.sectionLabel]}>Words played</Text>
        <View style={styles.wordChips}>
          {['chikoro', 'ngoma', 'mpeni', "n'anga"].map((word) => (
            <View key={word} style={styles.wordChip}>
              <Text style={styles.wordChipText}>{word}</Text>
            </View>
          ))}
        </View>
        <Text style={[typography.caption, styles.demoNote]}>
          Sample results. Full results, share card and boost summary arrive in Phase 7.
        </Text>
      </Card>

      <View style={styles.actions}>
        <Button label="Play Again" variant="amber" onPress={() => router.push('/play')} />
        <Button label="Home" variant="secondary" onPress={() => router.replace('/home')} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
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
  },
  winnerTiles: {
    flexDirection: 'row',
    marginTop: spacing.md,
    gap: 6,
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
  actions: {
    gap: spacing.sm,
  },
});
