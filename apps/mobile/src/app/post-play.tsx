import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet, Tile } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { colors, fonts, spacing, type as typography } from '@/theme/theme';

/** S-16 Post-Play Card shell. */
export default function PostPlayScreen() {
  const router = useRouter();
  const [added, setAdded] = useState(false);

  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.back()}
        title="Nice play!"
        subtitle="Post-play card example"
        footer={
          <View style={styles.footer}>
            <Button
              label={added ? '✓ Added to vocabulary' : 'Add to vocabulary'}
              variant="secondary"
              onPress={() => setAdded(true)}
            />
            <Button label="Next" onPress={() => router.back()} />
          </View>
        }
      >
        <View style={styles.wordRow} accessibilityLabel="Played word chikoro">
          {['ch', 'i', 'k', 'o', 'r', 'o'].map((unit, index) => (
            <Tile key={`${unit}-${index}`} unit={unit} points={SAMPLE_TILESET_POINTS[unit]} size={44} />
          ))}
        </View>
        <View style={styles.wordHeader}>
          <View style={styles.wordText}>
            <Text style={styles.word}>chikoro</Text>
            <Text style={styles.gloss}>school</Text>
          </View>
          <View style={styles.points}>
            <Text style={styles.pointsText}>+18</Text>
          </View>
        </View>
        <Text style={styles.example}>
          The card stays until you tap Next. In pass-and-play the handoff comes next.
        </Text>
        <View style={styles.chips}>
          <View style={styles.chip}>
            <Text style={styles.chipText}>chikoro · main word</Text>
          </View>
        </View>
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  wordRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  wordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  wordText: {
    flex: 1,
    minWidth: 0,
  },
  word: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    color: colors.zambezi,
  },
  gloss: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
    marginTop: 2,
  },
  points: {
    backgroundColor: colors.marigoldSoft,
    borderRadius: 999,
    paddingHorizontal: spacing.lg,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.tileBorder,
  },
  pointsText: {
    fontFamily: fonts.mono,
    color: colors.onMarigold,
    fontSize: 20,
    lineHeight: 24,
  },
  example: {
    ...typography.bodyMd,
    color: colors.inkSoft,
    marginTop: spacing.md,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipText: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 12,
    lineHeight: 16,
  },
  footer: {
    gap: spacing.sm,
  },
});
