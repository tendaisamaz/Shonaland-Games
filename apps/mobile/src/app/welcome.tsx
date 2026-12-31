import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRibbon } from '@/components/ChevronRibbon';
import { Button, Tile } from '@/components/ui';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { markWelcomeDone } from '@/lib/flags';
import { colors, fonts, spacing } from '@/theme/theme';

/** S-02b Welcome: Zambezi hero, carved tiles and the Sign In / Guest choice. */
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
    <View style={styles.root}>
      <View style={[styles.hero, { paddingTop: insets.top + spacing.xl }]}>
        <View style={styles.kickerPill}>
          <Text allowFontScaling={false} style={styles.kicker}>
            SHONA
          </Text>
        </View>
        <View style={styles.tiles}>
          <View style={[styles.tileWrap, styles.tileFront]}>
            <Tile unit="S" points={SAMPLE_TILESET_POINTS.s} size={80} />
          </View>
          <View style={[styles.tileWrap, styles.tileBack]}>
            <Tile unit="W" points={SAMPLE_TILESET_POINTS.w} size={80} />
          </View>
        </View>
        <Text allowFontScaling={false} style={styles.title}>
          WORD WARS
        </Text>
        <ChevronRibbon style={styles.ribbon} height={10} opacity={0.36} />
      </View>

      <View style={[styles.body, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Welcome!</Text>
          <Text style={styles.cardText}>
            Sign in with email for online games later. Or play as a guest on this device.
          </Text>
        </View>

        <View style={styles.actions}>
          <Button label="Sign in or sign up" iconName="cloud" size="lg" onPress={() => router.push('/sign-in')} />
          <Button label="Play as Guest" variant="secondary" size="lg" onPress={() => void playAsGuest()} />
          <Text style={styles.note}>Guest play needs no account. Your games stay on this device.</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  hero: {
    backgroundColor: colors.zambezi,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl + 4,
    position: 'relative',
  },
  kickerPill: {
    backgroundColor: colors.marigoldSoft,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  kicker: {
    fontFamily: fonts.body,
    color: colors.onMarigold,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 3,
  },
  tiles: {
    width: 168,
    height: 92,
    alignSelf: 'center',
    marginBottom: spacing.sm,
  },
  tileWrap: {
    position: 'absolute',
  },
  tileFront: {
    left: 24,
    top: 6,
    transform: [{ rotate: '-6deg' }],
    zIndex: 2,
  },
  tileBack: {
    left: 84,
    top: 10,
    transform: [{ rotate: '6deg' }],
  },
  title: {
    fontFamily: fonts.display,
    color: colors.onZambezi,
    fontSize: 42,
    lineHeight: 46,
    letterSpacing: 1.2,
  },
  ribbon: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.border,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 30,
    lineHeight: 34,
  },
  cardText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  actions: {
    gap: spacing.md,
  },
  note: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
});
