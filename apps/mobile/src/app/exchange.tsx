import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Icon, Sheet, Tile } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { SAMPLE_TILESET_POINTS } from '@/constants/alphabet';
import { colors, fonts, radii, spacing } from '@/theme/theme';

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
        <View style={styles.grid} accessibilityLabel="Rack tiles">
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
                  {isSelected ? <Icon name="check" size={15} color={colors.onMarigold} filled /> : null}
                </View>
                <Tile unit={unit} points={SAMPLE_TILESET_POINTS[unit]} size={56} selected={isSelected} />
              </Pressable>
            );
          })}
        </View>
        <View style={styles.noteCard}>
          <Text style={styles.note}>
            New tiles are drawn from the bag first, so exchanged tiles cannot come straight back.
          </Text>
        </View>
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
    paddingBottom: spacing.lg,
  },
  slot: {
    width: 66,
    alignItems: 'center',
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  checkActive: {
    backgroundColor: colors.marigold,
    borderColor: colors.marigoldDeep,
  },
  noteCard: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radii.card,
    padding: spacing.md,
  },
  note: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
  },
  footer: {
    gap: spacing.xs,
  },
});
