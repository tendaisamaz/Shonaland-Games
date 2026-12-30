import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

const UNSEEN = [
  ['a', 8], ['e', 7], ['i', 6], ['o', 6], ['u', 4], ['ch', 3],
  ['k', 3], ['m', 3], ['n', 2], ['r', 2], ['s', 2], ['t', 2],
  ['dzv', 1], ["n'", 1], ['zv', 2], ['w', 1],
] as const;

/** S-20 Tiles Remaining shell. */
export default function TilesRemainingScreen() {
  const router = useRouter();
  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.back()}
        title="Tiles Remaining"
        subtitle="Bag: 62 tiles · Units you cannot see yet"
        footer={<Button label="Close" variant="secondary" onPress={() => router.back()} />}
      >
        <View style={styles.grid}>
          {UNSEEN.map(([unit, count]) => (
            <View key={unit} style={styles.cell}>
              <Text style={styles.unit}>{unit}</Text>
              <Text style={styles.count}>×{count}</Text>
            </View>
          ))}
        </View>
        <Text style={[typography.caption, styles.note]}>
          Counts exclude tiles on the board and tiles in the current player's rack. Sample values for the shell.
        </Text>
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  cell: {
    width: '22%',
    flexGrow: 1,
    minHeight: 50,
    borderRadius: radii.tiny + 3,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  unit: {
    color: colors.ink,
    fontWeight: '900',
    fontSize: 16,
  },
  count: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  note: {
    marginTop: spacing.md,
  },
});
