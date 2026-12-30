import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Sheet } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { colors, spacing, type as typography } from '@/theme/theme';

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
          <Text style={[typography.heading, styles.title]}>Pass & Play</Text>
          <Text style={[typography.bodySoft, styles.detail]}>Turn 14 · 2 players · 2 hours ago</Text>
          <Text style={[typography.small, styles.detail]}>
            Your provisional tiles are saved. Resume restores the board and rack exactly.
          </Text>
        </Card>
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  title: {
    marginBottom: spacing.xs,
  },
  detail: {
    marginTop: 2,
  },
  actions: {
    gap: spacing.xs,
  },
});
