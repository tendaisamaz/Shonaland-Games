import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { FeltBackground } from '@/components/FeltBackground';
import { Avatar, Button, Card } from '@/components/ui';
import { colors, radii, shadows, spacing } from '@/theme/theme';

/** S-12 Handoff overlay. Board and rack stay hidden until the next player is ready. */
export default function HandoffScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <FeltBackground />
      <View
        style={[
          styles.inner,
          { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xl },
        ]}
      >
        <View style={styles.brandRow}>
          <BrandMark size={44} onDark />
        </View>
        <View style={styles.center}>
          <Text style={styles.eyebrow}>PASS THE DEVICE TO</Text>
          <Card style={styles.card}>
            <View style={styles.avatarRing}>
              <Avatar name="Rudo" size={82} active />
            </View>
            <Text style={styles.name}>Rudo</Text>
            <Text style={styles.hint}>The board and rack stay hidden until the next player is ready.</Text>
            <View style={styles.turnPill}>
              <Text style={styles.turnText}>Player 2 · Turn 3</Text>
            </View>
          </Card>
        </View>
        <Button label="I'm Rudo, ready" variant="amber" size="lg" onPress={() => router.back()} style={styles.cta} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.felt,
  },
  inner: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    justifyContent: 'space-between',
  },
  brandRow: {
    alignItems: 'center',
  },
  center: {
    alignItems: 'center',
  },
  eyebrow: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '900',
    letterSpacing: 1.8,
    marginBottom: spacing.lg,
    textAlign: 'center',
  },
  card: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.card,
  },
  avatarRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.raised,
  },
  name: {
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '900',
    color: colors.ink,
    marginTop: spacing.md,
  },
  hint: {
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  turnPill: {
    marginTop: spacing.md,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  turnText: {
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: '900',
  },
  cta: {
    borderRadius: radii.pill,
  },
});
