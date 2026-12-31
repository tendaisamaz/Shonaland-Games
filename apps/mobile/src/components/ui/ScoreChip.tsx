import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, radii, spacing } from '@/theme/theme';
import { Avatar } from './Avatar';

export interface ScoreChipProps {
  name: string;
  score: number;
  active?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Player score card: active card is marigold cream, idle card is deep teal. */
export function ScoreChip({ name, score, active = false, onPress, style }: ScoreChipProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${name}, ${score} points${active ? ', current player' : ''}`}
      style={({ pressed }) => [
        styles.chip,
        active ? styles.activeChip : styles.idleChip,
        pressed ? { opacity: 0.85 } : null,
        style,
      ]}
    >
      <Avatar name={name} size={40} active={active} />
      <View style={styles.textWrap}>
        <Text style={[styles.name, active ? styles.nameActive : styles.nameIdle]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[styles.score, active ? styles.scoreActive : styles.scoreIdle]}>{score}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.button,
    borderWidth: 2,
    minHeight: 66,
  },
  activeChip: {
    backgroundColor: colors.marigoldSoft,
    borderColor: colors.marigold,
  },
  idleChip: {
    backgroundColor: colors.zambeziDeep,
    borderColor: colors.inversePrimary,
  },
  textWrap: {
    marginLeft: spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
  },
  nameActive: {
    color: colors.onMarigold,
  },
  nameIdle: {
    color: colors.zambeziSoft,
  },
  score: {
    fontFamily: fonts.mono,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.4,
  },
  scoreActive: {
    color: colors.onMarigold,
  },
  scoreIdle: {
    color: colors.onZambezi,
  },
});
