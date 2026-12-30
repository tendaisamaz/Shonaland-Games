import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet, Tile } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { colors, radii, spacing } from '@/theme/theme';

const TILES = ['a', 'ch', 'i', 'k', 'o', 'r', "n'"];

/** S-13 Exchange Sheet shell. */
export default function ExchangeScreen() {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (unit: string) => {
    setSelected((previous) => (previous.includes(unit) ? previous.filter((item) => item !== unit) : [...previous, unit]));
  };

  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.back()}
        title="Exchange tiles"
        subtitle="Bag: 62 tiles · Choose tiles to swap"
        footer={
          <View style={styles.footer}>
            <Button
              label={selected.length === 0 ? 'Exchange tiles' : `Exchange ${selected.length} ${selected.length === 1 ? 'tile' : 'tiles'}`}
              disabled={selected.length === 0 || selected.length > 62}
              onPress={() => router.back()}
            />
            <Button label="Cancel" variant="ghost" onPress={() => router.back()} />
          </View>
        }
      >
        <View style={styles.grid}>
          {TILES.map((unit) => {
            const isSelected = selected.includes(unit);
            return (
              <Pressable
                key={unit}
                onPress={() => toggle(unit)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`Exchange ${unit}`}
                style={styles.slot}
              >
                <View style={[styles.check, isSelected && styles.checkActive]}>
                  {isSelected ? <Text style={styles.checkTick}>✓</Text> : null}
                </View>
                <Tile unit={unit} points={SAMPLE_TILESET_POINTS[unit]} size={52} selected={isSelected} />
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>
          New tiles are drawn from the bag first, so exchanged tiles cannot come straight back.
        </Text>
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  slot: {
    width: 62,
    alignItems: 'center',
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#86B7A3',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  checkActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  checkTick: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '900',
    lineHeight: 14,
  },
  note: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    marginTop: spacing.sm,
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.tiny + 4,
    overflow: 'hidden',
  },
  footer: {
    gap: spacing.xs,
  },
});
