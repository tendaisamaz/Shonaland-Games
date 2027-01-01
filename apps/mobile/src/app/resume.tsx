import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Sheet } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { colors, fonts, spacing, type as typography } from '@/theme/theme';

/** S-30 Resume Prompt shell. Saved game restore arrives in Phase 7. */
export default function ResumePromptScreen() {
  const router = useRouter();
  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.replace('/home')}
        title="Continue your game?"
        footer={
          <View style={styles.actions}>
            <Button label="Resume" onPress={() => router.replace('/game')} />
            <Button label="Later" variant="secondary" onPress={() => router.replace('/home')} />
          </View>
        }
      >
        <Card style={styles.card}>
          <Text style={styles.title}>Practice vs Muku</Text>
          <Text style={styles.detail}>Turn 14 · 2 players · 2 hours ago</Text>
          <Text style={[typography.bodyMd, styles.text]}>
            Your provisional tiles are saved. Resume restores the board and rack exactly.
          </Text>
        </Card>
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    backgroundColor: colors.surface,
    gap: spacing.xs,
  },
  title: {
    fontFamily: fonts.display,
    color: colors.ink,
    fontSize: 24,
    lineHeight: 28,
  },
  detail: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 16,
  },
  text: {
    marginTop: spacing.xs,
  },
  actions: {
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
});
