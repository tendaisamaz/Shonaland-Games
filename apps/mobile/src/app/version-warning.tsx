import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { OverlayBackground } from '@/components/OverlayBackground';
import { colors, fonts, radii, spacing, type as typography } from '@/theme/theme';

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
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Some words may be accepted or rejected differently.</Text>
          <Text style={styles.noticeText}>
            This saved game started on a different word list. If the old word list is still on this device, the game
            can continue with it.
          </Text>
        </View>
        <Text style={[typography.bodyMd, styles.note]}>
          If the tile set changed, the game cannot resume: only Discard is offered.
        </Text>
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  notice: {
    backgroundColor: colors.marigoldSoft,
    borderWidth: 2,
    borderColor: colors.tileBorder,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  noticeTitle: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.onMarigold,
  },
  noticeText: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.onMarigold,
  },
  note: {
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  actions: {
    gap: spacing.sm,
  },
});
