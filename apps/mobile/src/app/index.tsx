import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeltBackground } from '@/components/FeltBackground';
import { Tile } from '@/components/ui';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { getCurrentSession } from '@/lib/auth';
import { loadFlags } from '@/lib/flags';
import { colors, spacing } from '@/theme/theme';

/** S-01 Splash: green felt, glossy S/W logo tiles and a segmented loading bar. */
export default function SplashScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let cancelled = false;
    const sessionPromise = getCurrentSession();
    const timer = setTimeout(() => {
      Promise.all([loadFlags().catch(() => null), sessionPromise])
        .then(([flags, session]) => {
          if (!cancelled) router.replace(flags?.welcomeDone || session ? '/home' : '/welcome');
        })
        .catch(() => {
          if (!cancelled) router.replace('/welcome');
        });
    }, 1100);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [router]);

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}>
      <FeltBackground />

      <View style={styles.center}>
        <View style={styles.logoWrap}>
          <Text allowFontScaling={false} style={styles.kicker}>
            SHONA
          </Text>
          <View style={styles.tiles}>
            <View style={[styles.tileBack, { transform: [{ rotate: '7deg' }] }]}>
              <Tile unit="W" points={SAMPLE_TILESET_POINTS.w} size={82} />
            </View>
            <View style={[styles.tileFront, { transform: [{ rotate: '-8deg' }] }]}>
              <Tile unit="S" points={SAMPLE_TILESET_POINTS.s} size={82} />
            </View>
          </View>
          <Text allowFontScaling={false} style={styles.title}>
            WORD WARS
          </Text>
        </View>
        <Text style={styles.tagline}>Tiles are sounds. Words are Shona.</Text>
      </View>

      <View style={styles.footer}>
        <View style={styles.segments}>
          {[0, 1, 2, 3, 4].map((index) => (
            <View key={index} style={[styles.segment, index < 4 && styles.segmentOn]} />
          ))}
          <View style={styles.segment} />
        </View>
        <Text style={styles.footerText}>Preparing your word list…</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.felt,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xxl,
    overflow: 'hidden',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap: {
    alignItems: 'center',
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
    fontSize: 40,
    lineHeight: 45,
    fontWeight: '900',
    letterSpacing: 3,
    marginTop: 4,
    textShadowColor: 'rgba(9, 47, 34, 0.4)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  tagline: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  footer: {
    alignItems: 'center',
  },
  segments: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: spacing.md,
  },
  segment: {
    width: 34,
    height: 10,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  segmentOn: {
    backgroundColor: '#F3FFE9',
    boxShadow: '0 0 8px rgba(243, 255, 233, 0.55)',
  },
  footerText: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
