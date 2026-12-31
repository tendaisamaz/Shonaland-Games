import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet, Tile } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { colors, fonts, spacing, type as typography } from '@/theme/theme';

/** S-19 Hint & Spy Reveal shell. */
export default function HintSpyScreen() {
  const router = useRouter();
  return (
    <OverlayBackground>
      <Sheet onClose={() => router.back()} title="Hint" subtitle="A word you can build from your rack">
        <View style={styles.tiles}>
          {['ch', 'i', 'k', 'o', 'r', 'o'].map((unit, index) => (
            <Tile key={`${unit}-${index}`} unit={unit} points={SAMPLE_TILESET_POINTS[unit]} size={46} />
          ))}
        </View>
        <View style={styles.wordRow}>
          <Text style={styles.word}>chikoro</Text>
          <Text style={styles.gloss}>school</Text>
        </View>
        <Text style={styles.location}>
          Fits across row 8 near the centre star. Use &quot;Show where&quot; to highlight the anchor square.
        </Text>
        <View style={styles.actions}>
          <Button label="Show where" variant="secondary" onPress={() => {}} />
          <Button label="Close" onPress={() => router.back()} />
        </View>
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  tiles: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  wordRow: {
    marginBottom: spacing.sm,
  },
  word: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 30,
    lineHeight: 34,
  },
  gloss: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 16,
    lineHeight: 22,
    marginTop: 2,
  },
  location: {
    ...typography.bodyMd,
    color: colors.inkSoft,
    marginBottom: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
});
