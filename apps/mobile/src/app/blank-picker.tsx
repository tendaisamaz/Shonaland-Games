import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Sheet, Tile } from '@/components/ui';
import { OverlayBackground } from '@/components/OverlayBackground';
import { ALPHABET_GROUPS } from '@/constants/alphabet';
import { colors, radii, spacing, type as typography } from '@/theme/theme';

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
          <Text style={[typography.small, styles.previewText]}>Blank tiles score 0 points.</Text>
        </View>
        {ALPHABET_GROUPS.map((group) => (
          <View key={group.label} style={styles.group}>
            <Text style={[typography.label, styles.groupLabel]}>{group.label}</Text>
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
    marginBottom: spacing.md,
  },
  previewText: {
    marginLeft: spacing.md,
  },
  group: {
    marginBottom: spacing.md,
  },
  groupLabel: {
    color: colors.accentDark,
    marginBottom: spacing.xs,
  },
  units: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  unitChip: {
    minWidth: 42,
    height: 38,
    paddingHorizontal: 8,
    borderRadius: radii.tiny + 3,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  unitText: {
    color: colors.ink,
    fontWeight: '800',
    fontSize: 14,
  },
  unitTextActive: {
    color: colors.white,
  },
});
