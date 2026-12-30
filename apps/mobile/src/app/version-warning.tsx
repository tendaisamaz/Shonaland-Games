import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { OverlayBackground } from '@/components/OverlayBackground';
import { colors, spacing, type as typography } from '@/theme/theme';

/** S-31 Word List Version Warning shell. */
export default function VersionWarningScreen() {
  const router = useRouter();
  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.replace('/home')}
        title="Word list changed"
        footer={
          <View style={styles.actions}>
            <Button label="Continue" onPress={() => router.replace('/game')} />
            <Button label="Discard" variant="danger" onPress={() => router.replace('/home')} />
          </View>
        }
      >
        <Card style={styles.card}>
          <Text style={[typography.body, styles.title]}>Some words may be accepted or rejected differently.</Text>
          <Text style={typography.small}>
            This saved game started on a different word list. If the old word list is still on this device, the game
            can continue with it.
          </Text>
        </Card>
        <Text style={[typography.small, styles.note]}>
          If the tile set changed, the game cannot resume: only Discard is offered.
        </Text>
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.warnSoft,
    borderColor: 'rgba(201,128,42,0.3)',
  },
  title: {
    fontWeight: '800',
    marginBottom: spacing.xs,
  },
  note: {
    marginTop: spacing.md,
  },
  actions: {
    gap: spacing.xs,
  },
});
