import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeltBackground } from '@/components/FeltBackground';
import { Button, Tile } from '@/components/ui';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { markWelcomeDone } from '@/lib/flags';
import { colors, radii, shadows, spacing } from '@/theme/theme';

/** S-02b Welcome: choose Sign In or Play as Guest before Home. */
export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const playAsGuest = async () => {
    try {
      await markWelcomeDone();
    } catch {
      // The guest choice still works for this session.
    }
    router.replace('/home');
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}>
      <FeltBackground />

      <View style={styles.logoWrap}>
        <Text allowFontScaling={false} style={styles.kicker}>
          SHONA
        </Text>
        <View style={styles.tiles}>
          <View style={[styles.tileBack, { transform: [{ rotate: '7deg' }] }]}>
            <Tile unit="W" points={SAMPLE_TILESET_POINTS.w} size={78} />
          </View>
          <View style={[styles.tileFront, { transform: [{ rotate: '-8deg' }] }]}>
            <Tile unit="S" points={SAMPLE_TILESET_POINTS.s} size={78} />
          </View>
        </View>
        <Text allowFontScaling={false} style={styles.title}>
          WORD WARS
        </Text>
      </View>

      <View style={styles.spacer} />

      <View style={[styles.card, shadows.card]}>
        <Text style={styles.cardTitle}>Welcome!</Text>
        <Text style={styles.cardText}>
          Sign in to save your games and play with friends later. Or play as a guest on this device.
        </Text>
      </View>

      <View style={styles.actions}>
        <Button label="Sign In" icon="☁" variant="amber" size="lg" onPress={() => router.push('/sign-in')} />
        <Button label="Play as Guest" variant="secondary" size="lg" onPress={() => void playAsGuest()} />
        <Text style={styles.note}>Guest play needs no account. Your games stay on this device.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.felt,
    paddingHorizontal: spacing.xxl,
    overflow: 'hidden',
  },
  logoWrap: {
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  kicker: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '900',
    letterSpacing: 10,
    marginLeft: 10,
    marginBottom: 2,
  },
  tiles: {
    width: 208,
    height: 112,
    alignSelf: 'center',
  },
  tileBack: {
    position: 'absolute',
    left: 108,
    top: 10,
  },
  tileFront: {
    position: 'absolute',
    left: 38,
    top: 0,
  },
  title: {
    color: colors.white,
    fontSize: 38,
    lineHeight: 43,
    fontWeight: '900',
    letterSpacing: 3,
    marginTop: 4,
    textShadowColor: 'rgba(9, 47, 34, 0.4)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  spacer: {
    flex: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  cardTitle: {
    color: colors.accentDark,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '900',
    marginBottom: spacing.xs,
  },
  cardText: {
    color: colors.inkSoft,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
    textAlign: 'center',
  },
  actions: {
    gap: spacing.sm,
  },
  note: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
});
