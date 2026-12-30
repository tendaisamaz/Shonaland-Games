import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { OptionButton, Sheet } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { colors, radii, spacing } from '@/theme/theme';

/** S-17 Boost Tray shell. The four boosts and wallet arrive in Phase 10. */
export default function BoostsScreen() {
  const router = useRouter();
  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.back()}
        title="Boosts"
        subtitle="Hints and extras, equal for every player"
        footer={<Text style={styles.note}>Boost actions and wallet arrive in Phase 10.</Text>}
      >
        <View style={styles.balanceRow}>
          <View style={styles.balancePill}>
            <Text style={styles.balanceText}>✦ 3 tokens</Text>
          </View>
          <Text style={styles.freeHint}>1 free Hint per game</Text>
        </View>
        <OptionButton
          icon="?"
          label="Hint"
          detail="Reveal a suggested word and its gloss"
          rightLabel="Free"
          onPress={() => router.push('/boost-offer')}
        />
        <OptionButton
          icon="★"
          label="Quick Word"
          detail="Play a strong word for you"
          rightLabel="1 token"
          onPress={() => router.push('/boost-offer')}
        />
        <OptionButton
          icon="◉"
          label="Word Spy"
          detail="Peek at up to 3 opponent tiles (bot games)"
          rightLabel="1 token"
          onPress={() => router.push('/boost-offer')}
        />
        <OptionButton
          icon="↻"
          label="Swap a Tile"
          detail="Exchange one rack tile without ending the turn"
          rightLabel="1 token"
          onPress={() => router.push('/boost-offer')}
          style={styles.last}
        />
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  balancePill: {
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  balanceText: {
    color: colors.accentDark,
    fontWeight: '900',
    fontSize: 13,
  },
  freeHint: {
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: '800',
  },
  last: {
    marginBottom: 0,
  },
  note: {
    color: 'rgba(23,61,46,0.72)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    textAlign: 'center',
    paddingTop: spacing.xs,
  },
});
