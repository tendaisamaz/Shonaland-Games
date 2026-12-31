import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Tile } from '@/components/ui';
import { colors, fonts, spacing } from '@/theme/theme';

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function BrandLockup() {
  return (
    <View style={styles.brandRow} accessible accessibilityLabel="Shona Word Wars">
      <View style={styles.brandTiles}>
        <View style={styles.brandTileLeft}>
          <Tile unit="S" size={38} />
        </View>
        <View style={styles.brandTileRight}>
          <Tile unit="W" size={38} />
        </View>
      </View>
      <View>
        <Text style={styles.brandName}>Shona</Text>
        <Text style={styles.brandSub}>WORD WARS</Text>
      </View>
    </View>
  );
}

/** S-12 Handoff overlay. Board and rack stay hidden until the next player is ready. */
export default function HandoffScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <View
        style={[
          styles.inner,
          { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
        ]}
      >
        <BrandLockup />
        <View style={styles.center}>
          <Text style={styles.eyebrow}>PASS THE DEVICE TO</Text>
          <Card style={styles.card}>
            <View style={styles.avatarRing}>
              <Text style={styles.avatarInitials}>{initialsFor('Rudo')}</Text>
            </View>
            <Text style={styles.name}>Rudo</Text>
            <Text style={styles.hint}>The board and rack stay hidden until the next player is ready.</Text>
            <View style={styles.turnPill}>
              <Text style={styles.turnText}>Player 2 · Turn 3</Text>
            </View>
          </Card>
        </View>
        <Button label="I'm Rudo, ready" size="lg" onPress={() => router.back()} style={styles.cta} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.zambezi,
  },
  inner: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  brandTiles: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandTileLeft: {
    transform: [{ rotate: '-6deg' }],
  },
  brandTileRight: {
    marginLeft: -4,
    transform: [{ rotate: '6deg' }],
  },
  brandName: {
    fontFamily: fonts.display,
    color: colors.onZambezi,
    fontSize: 20,
    lineHeight: 22,
  },
  brandSub: {
    fontFamily: fonts.body,
    color: colors.marigoldSoft,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 2.2,
  },
  center: {
    alignItems: 'center',
  },
  eyebrow: {
    fontFamily: fonts.body,
    color: colors.zambeziSoft,
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    marginBottom: spacing.lg,
    textAlign: 'center',
  },
  card: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.xl,
    borderRadius: 28,
  },
  avatarRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.matobo,
    borderWidth: 4,
    borderColor: colors.zambeziSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: fonts.display,
    color: colors.onMatobo,
    fontSize: 36,
    lineHeight: 40,
  },
  name: {
    fontFamily: fonts.display,
    fontSize: 42,
    lineHeight: 46,
    color: colors.ink,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  hint: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  turnPill: {
    marginTop: spacing.md,
    backgroundColor: colors.zambeziSoft,
    borderRadius: 999,
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
  },
  turnText: {
    fontFamily: fonts.body,
    color: colors.zambeziDeep,
    fontSize: 12,
    lineHeight: 16,
  },
  cta: {
    marginBottom: spacing.sm,
  },
});
