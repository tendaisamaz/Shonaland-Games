import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '@/theme/theme';
import { Avatar } from './Avatar';

export interface ScoreChipProps {
  name: string;
  score: number;
  active?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Player score card for the green score panel. Active card is warm cream. */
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
      <Avatar name={name} size={42} active={active} />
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
    borderWidth: 1.5,
    minHeight: 66,
  },
  activeChip: {
    backgroundColor: '#FFF3DE',
    borderColor: '#FFFFFF',
    boxShadow: '0 4px 10px rgba(9, 47, 34, 0.22)',
  },
  idleChip: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderColor: 'rgba(255,255,255,0.3)',
  },
  textWrap: {
    marginLeft: spacing.sm,
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '800',
  },
  nameActive: {
    color: colors.inkSoft,
  },
  nameIdle: {
    color: 'rgba(255,255,255,0.88)',
  },
  score: {
    fontSize: 30,
    lineHeight: 33,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  scoreActive: {
    color: colors.ink,
  },
  scoreIdle: {
    color: colors.white,
  },
});
