import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { Button, Tile } from '@/components/ui';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { markTourSeen } from '@/lib/flags';
import { colors, fonts, radii, spacing, type as typography } from '@/theme/theme';

const STEPS = [
  {
    title: 'Tiles are sounds',
    text: 'A tile can hold one sound, like a, or a cluster, like ch or dzv. Put them together to make words. The tiles below build chikoro, which means school.',
  },
  {
    title: 'Cover the centre star',
    text: 'Your first word must cover the star in the middle of the board. The centre square doubles the word score.',
  },
  {
    title: 'Connect later words',
    text: 'Every new word must touch a tile already on the board. Tiles go in one row or one column, with no gaps.',
  },
  {
    title: 'Use words from our list',
    text: 'Every word must be in our Shona word list. If a word you know is missing, tap Suggest this word on the rejection message. A curator reviews every suggestion.',
  },
  {
    title: 'Tap a word to learn it',
    text: 'Tap a word on the board to see its meaning. Words you play are saved in the Learn tab, where you can mark them as mastered or favourite.',
  },
];

/** S-02 How to Play: a short interactive tour with Back, Next and Skip. */
export default function HowToPlayScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ from?: string }>();
  const fromPlay = params.from === 'play';
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  const leave = async (target: '/home' | '/play') => {
    try {
      await markTourSeen();
    } catch {
      // The tour still closes if storage fails.
    }
    router.replace(target);
  };

  const finish = () => void leave('/play');
  const skip = () => void leave(fromPlay ? '/play' : '/home');

  return (
    <AppScreen
      title="How to Play"
      subtitle={`Step ${step + 1} of ${STEPS.length} · One minute`}
      footer={
        <View style={styles.footer}>
          {step > 0 ? (
            <Button
              label="Back"
              variant="secondary"
              onPress={() => setStep((value) => Math.max(0, value - 1))}
              style={styles.footerButton}
            />
          ) : null}
          <Button
            label={isLast ? 'Start playing' : 'Next'}
            onPress={() => (isLast ? finish() : setStep((value) => Math.min(STEPS.length - 1, value + 1)))}
            style={styles.footerButton}
          />
        </View>
      }
    >
      <View style={styles.topRow}>
        <View style={styles.dots} accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((item, index) => (
            <View key={item.title} style={[styles.dot, index === step && styles.dotActive]} />
          ))}
        </View>
        <Pressable onPress={skip} accessibilityRole="button" accessibilityLabel="Skip tour" hitSlop={8} style={styles.skip}>
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
      </View>

      <View style={styles.stepCard}>
        <View style={styles.stepNumber}>
          <Text style={styles.stepNumberText}>{step + 1}</Text>
        </View>
        <Text style={styles.stepTitle}>{current.title}</Text>
        <Text style={styles.stepText}>{current.text}</Text>

        {step === 0 ? (
          <View style={styles.example}>
            <View style={styles.wordRow} accessibilityLabel="Example word chikoro">
              {['ch', 'i', 'k', 'o', 'r', 'o'].map((unit, index) => (
                <Tile key={`${unit}-${index}`} unit={unit} points={SAMPLE_TILESET_POINTS[unit]} size={40} />
              ))}
            </View>
            <Text style={styles.exampleWord}>chikoro</Text>
            <Text style={styles.exampleGloss}>school · a word you can build with sound tiles</Text>
            <View style={styles.examplePill}>
              <Text style={styles.examplePillText}>8 points before premium squares</Text>
            </View>
          </View>
        ) : null}

        {step === 1 ? (
          <View style={styles.tipBox}>
            <Text style={styles.tipGlyph}>★</Text>
            <Text style={styles.tipText}>The centre star is the double-word square at row 8, column 8.</Text>
          </View>
        ) : null}

        {step === 2 ? (
          <View style={styles.tipBox}>
            <Text style={styles.tipGlyph}>⇄</Text>
            <Text style={styles.tipText}>A new word can share letters with tiles already on the board.</Text>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.tipBox}>
            <Text style={styles.tipGlyph}>!</Text>
            <Text style={styles.tipText}>A rejected word stays on the board. Adjust it, recall it, or suggest it.</Text>
          </View>
        ) : null}

        {step === 4 ? (
          <View style={styles.tipBox}>
            <Text style={styles.tipGlyph}>Aa</Text>
            <Text style={styles.tipText}>Open Learn from the Home bottom bar to review words you played.</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.bottomHint}>
        <Text style={styles.bottomHintText}>Tap Start playing to pick a game. You can open this tour again from Settings.</Text>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surfaceHighest,
  },
  dotActive: {
    width: 28,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.zambezi,
  },
  skip: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
  },
  skipText: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 12,
    lineHeight: 16,
  },
  stepCard: {
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    minHeight: 360,
  },
  stepNumber: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.zambezi,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  stepNumberText: {
    fontFamily: fonts.display,
    color: colors.onZambezi,
    fontSize: 24,
    lineHeight: 28,
  },
  stepTitle: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 24,
    lineHeight: 28,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  stepText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  example: {
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  wordRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  exampleWord: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 26,
    lineHeight: 30,
    marginBottom: 2,
  },
  exampleGloss: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  examplePill: {
    marginTop: spacing.sm,
    backgroundColor: colors.marigoldSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  examplePillText: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
    lineHeight: 16,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.zambeziSoft,
    borderRadius: radii.button,
    padding: spacing.md,
    marginTop: spacing.lg,
    alignSelf: 'stretch',
  },
  tipGlyph: {
    fontFamily: fonts.display,
    color: colors.zambeziDeep,
    fontSize: 20,
    lineHeight: 24,
    marginRight: spacing.sm,
  },
  tipText: {
    flex: 1,
    fontFamily: fonts.body,
    color: colors.zambeziDeep,
    fontSize: 13,
    lineHeight: 19,
  },
  bottomHint: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  bottomHintText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  footerButton: {
    flex: 1,
  },
});
