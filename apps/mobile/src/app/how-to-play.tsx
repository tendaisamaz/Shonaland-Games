import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Card, Tile } from '@/components/ui';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { colors, radii, shadows, spacing, type as typography } from '@/theme/theme';

const STEPS = [
  {
    title: 'Tiles are sounds',
    text: 'A tile can hold one sound, like a, or a cluster, like ch or dzv. Put them together to make words.',
  },
  {
    title: 'Cover the centre star',
    text: 'The first word must cover the star in the middle of the board. Later words must connect to a tile already on the board.',
  },
  {
    title: 'Use words from our list',
    text: 'Every word you build must be in our Shona word list. If a word is missing, you can suggest it.',
  },
  {
    title: 'Tap a word to learn it',
    text: 'Tap any word on the board to see its meaning. Words you play are saved in the Learn tab for review.',
  },
];

/** S-02 How to Play shell. The interactive tour arrives in Phase 7. */
export default function HowToPlayScreen() {
  const router = useRouter();
  return (
    <AppScreen title="How to Play" subtitle="One minute to your first word">
      <Card style={styles.exampleCard}>
        <View style={styles.wordRow}>
          {['ch', 'i', 'k', 'o', 'r', 'o'].map((unit, index) => (
            <Tile key={`${unit}-${index}`} unit={unit} points={SAMPLE_TILESET_POINTS[unit]} size={40} />
          ))}
        </View>
        <Text style={styles.exampleWord}>chikoro</Text>
        <Text style={styles.exampleGloss}>school · a word you can build with sound tiles</Text>
        <View style={styles.examplePill}>
          <Text style={styles.examplePillText}>18 points with a double-word square</Text>
        </View>
      </Card>

      {STEPS.map((step, index) => (
        <View key={step.title} style={[styles.stepCard, shadows.card]}>
          <View style={[styles.stepNumber, index % 2 === 1 && styles.stepNumberAlt]}>
            <Text style={styles.stepNumberText}>{index + 1}</Text>
          </View>
          <View style={styles.stepText}>
            <Text style={styles.stepTitle}>{step.title}</Text>
            <Text style={typography.small}>{step.text}</Text>
          </View>
        </View>
      ))}

      <Button label="Got it" variant="amber" size="lg" onPress={() => router.replace('/home')} style={styles.cta} />
      <Text style={styles.note}>The full interactive tour arrives in Phase 7.</Text>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  exampleCard: {
    alignItems: 'center',
    borderRadius: radii.card,
    paddingVertical: spacing.xl,
    backgroundColor: colors.surface,
  },
  wordRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: spacing.md,
  },
  exampleWord: {
    color: colors.ink,
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '900',
    marginBottom: 2,
  },
  exampleGloss: {
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
  examplePill: {
    marginTop: spacing.md,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  examplePillText: {
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: '900',
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    padding: spacing.md + 2,
  },
  stepNumber: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: '#8BD6AA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  stepNumberAlt: {
    backgroundColor: colors.orange,
    borderColor: '#FFD18A',
  },
  stepNumberText: {
    color: colors.white,
    fontWeight: '900',
    fontSize: 15,
  },
  stepText: {
    flex: 1,
  },
  stepTitle: {
    color: colors.ink,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '900',
    marginBottom: 3,
  },
  cta: {
    borderRadius: radii.pill,
  },
  note: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
