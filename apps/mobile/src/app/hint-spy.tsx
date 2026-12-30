import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet, Tile } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { colors, spacing, type as typography } from '@/theme/theme';

/** S-19 Hint & Spy Reveal shell. */
export default function HintSpyScreen() {
  const router = useRouter();
  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.back()}
        title="Hint"
        subtitle="A word you can build from your rack"
        footer={<Button label="Close" onPress={() => router.back()} />}
      >
        <View style={styles.tiles}>
          {['ch', 'i', 'k', 'o', 'r', 'o'].map((unit, index) => (
            <Tile key={`${unit}-${index}`} unit={unit} points={SAMPLE_TILESET_POINTS[unit]} size={40} />
          ))}
        </View>
        <View style={styles.wordRow}>
          <Text style={styles.word}>chikoro</Text>
          <Text style={styles.gloss}>school</Text>
        </View>
        <Text style={[typography.small, styles.location]}>
          Fits across row 8 near the centre star. Use "Show where" to highlight the anchor square.
        </Text>
        <Button label="Show where" variant="secondary" onPress={() => {}} style={styles.showWhere} />
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  tiles: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: spacing.md,
  },
  wordRow: {
    marginBottom: spacing.sm,
  },
  word: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '900',
    color: colors.ink,
  },
  gloss: {
    fontSize: 16,
    color: colors.inkSoft,
    fontWeight: '600',
    marginTop: 2,
  },
  location: {
    marginBottom: spacing.sm,
  },
  showWhere: {
    marginTop: spacing.xs,
  },
});
