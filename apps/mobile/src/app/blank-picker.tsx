import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet, Tile } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { ALPHABET_GROUPS } from '@/constants/alphabet';
import { colors, fonts, spacing } from '@/theme/theme';

/** S-15 Blank Picker shell: every unit in the candidate alphabet, grouped. */
export default function BlankPickerScreen() {
  const router = useRouter();
  const [selected, setSelected] = useState('ch');

  return (
    <OverlayBackground>
      <Sheet
        onClose={() => router.back()}
        title="Choose a unit"
        subtitle="What sound does this blank stand for?"
        footer={<Button label={`Place blank as "${selected}"`} onPress={() => router.back()} />}
      >
        <View style={styles.preview}>
          <Tile unit={selected} size={62} blank />
          <Text style={styles.previewText}>Blank tiles score 0 points.</Text>
        </View>
        {ALPHABET_GROUPS.map((group) => (
          <View key={group.label} style={styles.group}>
            <Text style={styles.groupLabel}>{group.label}</Text>
            <View style={styles.units}>
              {group.units.map((unit) => {
                const active = unit === selected;
                return (
                  <Pressable
                    key={unit}
                    onPress={() => setSelected(unit)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Blank as ${unit}`}
                    style={[styles.unitChip, active && styles.unitActive]}
                  >
                    <Text style={[styles.unitText, active && styles.unitTextActive]}>{unit}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </Sheet>
    </OverlayBackground>
  );
}

const styles = StyleSheet.create({
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  previewText: {
    flex: 1,
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 19,
  },
  group: {
    marginBottom: spacing.md,
  },
  groupLabel: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
  },
  units: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  unitChip: {
    minWidth: 40,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitActive: {
    backgroundColor: colors.zambezi,
    borderColor: colors.zambeziDeep,
  },
  unitText: {
    fontFamily: fonts.body,
    color: colors.ink,
    fontSize: 14,
    lineHeight: 18,
  },
  unitTextActive: {
    color: colors.onZambezi,
  },
});
