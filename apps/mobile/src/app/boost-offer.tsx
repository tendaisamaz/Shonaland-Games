import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { colors, spacing } from '@/theme/theme';

/** S-18 Boost Offer shell. Real ads and token spending arrive in Phase 10. */
export default function BoostOfferScreen() {
  const router = useRouter();
  return (
    <OverlayBackground>
      <Sheet onClose={() => router.back()} title="Hint" subtitle="Reveal a suggested word and its gloss">
        <View style={styles.card}>
          <Text style={styles.title}>One free Hint left this game</Text>
          <Text style={styles.text}>Use it to see one good word you can build, with its English meaning.</Text>
        </View>
        <View style={styles.actions}>
          <Button label="Use free Hint" variant="secondary" size="lg" onPress={() => router.push('/hint-spy')} />
          <Button label="Use 1 token" variant="secondary" size="lg" onPress={() => router.push('/hint-spy')} />
          <Button label="Watch a video" variant="secondary" size="lg" disabled onPress={() => {}} />
          <Text style={styles.videoNote}>
            Rewarded videos arrive with ads in Phase 10. A data note will sit beside this option.
          </Text>
          <Button label="Cancel" variant="ghost" onPress={() => router.back()} style={styles.cancel} />
        </View>
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md + 2,
    marginBottom: spacing.md,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  title: {
    color: colors.ink,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '900',
    marginBottom: spacing.xs,
  },
  text: {
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  actions: {
    gap: spacing.sm + 2,
  },
  videoNote: {
    color: 'rgba(23,61,46,0.72)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    marginTop: -2,
    marginBottom: spacing.xs,
  },
  cancel: {
    marginTop: spacing.xs,
  },
});
