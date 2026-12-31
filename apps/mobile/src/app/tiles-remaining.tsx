import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { colors, fonts, spacing } from '@/theme/theme';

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
        <View style={styles.grid} accessibilityLabel="Remaining tile counts">
          {UNSEEN.map(([unit, count]) => (
            <View key={unit} style={styles.cell}>
              <Text style={styles.unit}>{unit}</Text>
              <Text style={styles.count}>×{count}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.note}>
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
    minHeight: 56,
    borderRadius: 8,
    backgroundColor: colors.tileFace,
    borderWidth: 2,
    borderColor: colors.tileBorder,
    borderBottomWidth: 4,
    borderBottomColor: colors.tileLip,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  unit: {
    fontFamily: fonts.display,
    color: colors.tileInk,
    fontSize: 20,
    lineHeight: 24,
  },
  count: {
    fontFamily: fonts.mono,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 14,
    marginTop: 2,
  },
  note: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
    marginTop: spacing.md,
  },
});
