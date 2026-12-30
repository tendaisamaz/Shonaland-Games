import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet, Tile } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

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
        <View style={styles.wordRow}>
          {['ch', 'i', 'k', 'o', 'r', 'o'].map((unit, index) => (
            <Tile key={`${unit}-${index}`} unit={unit} points={SAMPLE_TILESET_POINTS[unit]} size={42} />
          ))}
        </View>
        <View style={styles.wordHeader}>
          <Text style={styles.word}>chikoro</Text>
          <View style={styles.points}>
            <Text style={styles.pointsText}>+18</Text>
          </View>
        </View>
        <Text style={[typography.body, styles.gloss]}>school</Text>
        <Text style={[typography.small, styles.example]}>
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
    gap: 5,
    marginBottom: spacing.md,
  },
  wordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  word: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900',
    color: colors.ink,
  },
  points: {
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(29,106,75,0.24)',
  },
  pointsText: {
    color: colors.accent,
    fontWeight: '900',
    fontSize: 15,
  },
  gloss: {
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  example: {
    marginTop: spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#BEDCCE',
  },
  chipText: {
    color: colors.inkSoft,
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    gap: spacing.xs,
  },
});
