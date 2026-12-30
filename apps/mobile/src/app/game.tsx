import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeltBackground } from '@/components/FeltBackground';
import { Board, Button, ScoreChip, Tile, Toast, type BoardTileView } from '@/components/ui';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { colors, layout, radii, shadows, spacing, type as typography } from '@/theme/theme';

const SAMPLE_BOARD: Record<string, BoardTileView> = {
  '8,6': { unit: 'ch', points: 3 },
  '8,7': { unit: 'i', points: 1 },
  '8,8': { unit: 'k', points: 4 },
  '8,9': { unit: 'o', points: 1 },
  '8,10': { unit: 'r', points: 2 },
  '8,11': { unit: 'o', points: 1 },
};

const SAMPLE_RACK = ['a', 'ch', 'i', 'k', 'o', 'r', "n'"];

function BoostBadge({
  glyph,
  tone,
  badge,
  label,
  onPress,
}: {
  glyph: string;
  tone: string;
  badge: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.boostButton, { backgroundColor: tone }, pressed && styles.pressed]}
    >
      <Text style={styles.boostGlyph}>{glyph}</Text>
      <View style={styles.boostBadge}>
        <Text style={styles.boostBadgeText}>{badge}</Text>
      </View>
    </Pressable>
  );
}

function BarIcon({ glyph, count, label, onPress }: { glyph: string; count?: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.barButton, pressed && styles.pressed]}
    >
      {count ? <Text style={styles.barCount}>{count}</Text> : <Text style={styles.barGlyph}>{glyph}</Text>}
    </Pressable>
  );
}

/** S-11 Game Board visual shell: green turn header, score cards, boost strip, premium board, glossy rack and green bottom bar. */
export default function GameScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const trayWidth = Math.max(280, Math.min(layout.maxAppWidth - 28, window.width - 28));
  const tileSize = Math.floor((trayWidth - 18 - 7 * 4) / 7);
  const boardMax = Math.max(250, Math.min(420, window.width - 28, window.height - 360));
  const [notice, setNotice] = useState<string | null>(null);

  const rackTiles = useMemo(
    () =>
      SAMPLE_RACK.map((unit) => ({
        unit,
        points: SAMPLE_TILESET_POINTS[unit],
      })),
    [],
  );

  const notReady = (feature: string) => {
    setNotice(`${feature} arrives in Phase 6. This screen shows the visual system with sample tiles.`);
  };

  return (
    <View style={styles.root}>
      <FeltBackground />

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
        <Pressable
          onPress={() => router.replace('/home')}
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
          hitSlop={8}
          style={({ pressed }) => [styles.topCircle, pressed && styles.pressed]}
        >
          <Text style={styles.backGlyph}>‹</Text>
        </Pressable>
        <View style={styles.turnPill}>
          <Text style={styles.turnText}>Your Turn</Text>
        </View>
        <Pressable
          onPress={() => router.push('/pause')}
          accessibilityRole="button"
          accessibilityLabel="Pause menu"
          hitSlop={8}
          style={({ pressed }) => [styles.topCircle, pressed && styles.pressed]}
        >
          <Text style={styles.pauseGlyph}>⏸</Text>
        </Pressable>
      </View>

      <View style={styles.scoreRow}>
        <ScoreChip name="Tendai" score={42} active style={styles.scoreChip} />
        <ScoreChip name="Rudo" score={38} style={styles.scoreChip} />
      </View>

      <View style={styles.boardZone}>
        <View style={styles.boostStrip}>
          <BoostBadge
            glyph="?"
            tone="#7B5AB8"
            badge="Free"
            label="Open Hint offer"
            onPress={() => router.push('/boost-offer')}
          />
          <BoostBadge
            glyph="✦"
            tone="#2E9EB6"
            badge="3"
            label="Open Boosts"
            onPress={() => router.push('/boosts')}
          />
          <BoostBadge
            glyph="◎"
            tone="#4F8FB5"
            badge="62"
            label="Tiles remaining"
            onPress={() => router.push('/tiles-remaining')}
          />
        </View>
        <Board tiles={SAMPLE_BOARD} maxWidth={boardMax} />
      </View>

      <View style={styles.rackArea}>
        <View style={styles.rackTray}>
          {rackTiles.map((tile, index) => (
            <View key={`${tile.unit}-${index}`} style={styles.rackSlot}>
              <Tile unit={tile.unit} points={tile.points} size={tileSize} onPress={() => notReady('Tile placement')} />
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        <BarIcon glyph="↺" label="Recall tiles" onPress={() => notReady('Recall')} />
        <BarIcon glyph="⇄" label="Exchange tiles" onPress={() => router.push('/exchange')} />
        <View style={styles.passWrap}>
          <Button
            label="Pass ▾"
            variant="secondary"
            size="md"
            accessibilityLabel="Pass menu"
            onPress={() => notReady('Pass menu')}
            style={styles.passButton}
          />
        </View>
        <BarIcon glyph="⤨" label="Shuffle rack" onPress={() => notReady('Shuffle')} />
        <BarIcon glyph="" count="62" label="Tiles remaining" onPress={() => router.push('/tiles-remaining')} />
      </View>

      {notice ? <Toast message={notice} onDismiss={() => setNotice(null)} style={styles.notice} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.felt,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  topCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backGlyph: {
    color: colors.white,
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '700',
    marginTop: -2,
  },
  pauseGlyph: {
    color: colors.white,
    fontSize: 15,
    lineHeight: 19,
  },
  turnPill: {
    flex: 1,
    marginHorizontal: spacing.md,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(17, 76, 53, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 240,
    alignSelf: 'center',
  },
  turnText: {
    color: colors.white,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  scoreChip: {
    flex: 1,
  },
  boardZone: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.boardZone,
    borderRadius: 22,
    marginHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.7)',
    boxShadow: '0 4px 12px rgba(9, 47, 34, 0.16)',
  },
  boostStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 34,
    marginBottom: spacing.sm,
    height: 46,
  },
  boostButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.raised,
  },
  boostGlyph: {
    color: colors.white,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '900',
  },
  boostBadge: {
    position: 'absolute',
    right: -8,
    bottom: -4,
    minWidth: 22,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    backgroundColor: '#E94B2C',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  boostBadgeText: {
    color: colors.white,
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '900',
  },
  rackArea: {
    paddingHorizontal: 10,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  rackTray: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E9F7EF',
    borderRadius: 16,
    padding: 9,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
    ...shadows.card,
  },
  rackSlot: {
    marginHorizontal: 2,
    flex: 1,
    alignItems: 'center',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.feltDark,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    boxShadow: '0 -4px 12px rgba(9, 47, 34, 0.2)',
  },
  barButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F7FCF9',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.buttonWhite,
  },
  barGlyph: {
    color: colors.accentDark,
    fontSize: 21,
    lineHeight: 25,
    fontWeight: '900',
  },
  barCount: {
    color: colors.accentDark,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '900',
  },
  passWrap: {
    flex: 1,
    marginHorizontal: spacing.sm,
  },
  passButton: {
    minHeight: 46,
    borderRadius: radii.pill,
    paddingVertical: 4,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.95 }],
  },
  notice: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: 128,
    zIndex: 20,
  },
});
