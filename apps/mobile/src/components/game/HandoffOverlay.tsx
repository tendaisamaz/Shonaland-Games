import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { FeltBackground } from '@/components/FeltBackground';
import { Avatar, Button, Card } from '@/components/ui';
import { colors, radii, shadows, spacing } from '@/theme/theme';

interface HandoffOverlayProps {
  name: string;
  playerNumber: number;
  turnNumber: number;
  reduceMotion?: boolean;
  onReady: () => void;
}

/** S-12 Handoff overlay. It covers the board and rack until the next player is ready. */
export function HandoffOverlay({ name, playerNumber, turnNumber, reduceMotion = false, onReady }: HandoffOverlayProps) {
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    Animated.timing(opacity, {
      toValue: 1,
      duration: 200,
      useNativeDriver: false,
    }).start();
  }, [opacity, reduceMotion]);

  return (
    <Animated.View style={[styles.overlay, { opacity }]} accessibilityViewIsModal>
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
              <Avatar name={name} size={82} active />
            </View>
            <Text style={styles.name} numberOfLines={2}>
              {name}
            </Text>
            <Text style={styles.hint}>The board and rack stay hidden until the next player is ready.</Text>
            <View style={styles.turnPill}>
              <Text style={styles.turnText}>
                Player {playerNumber} · Turn {turnNumber}
              </Text>
            </View>
          </Card>
        </View>
        <Button
          label={`I'm ${name}, ready`}
          accessibilityLabel={`I am ${name}, ready`}
          variant="amber"
          size="lg"
          onPress={onReady}
          style={styles.cta}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 120,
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
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '900',
    color: colors.ink,
    marginTop: spacing.md,
    textAlign: 'center',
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
