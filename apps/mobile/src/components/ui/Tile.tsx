import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, shadows } from '@/theme/theme';

export interface TileProps {
  unit: string | null;
  points?: number;
  size?: number;
  selected?: boolean;
  blank?: boolean;
  disabled?: boolean;
  dimmed?: boolean;
  invalid?: boolean;
  /** Green outline while the word on the board is valid. */
  valid?: boolean;
  /** Yellow tile from the last submitted move. */
  lastMove?: boolean;
  testID?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Carved cream soapstone tile with a warm border, darker bottom lip,
 * a Boogaloo letter and a Spline Sans Mono point number.
 */
export function Tile({
  unit,
  points,
  size = 48,
  selected = false,
  blank = false,
  disabled = false,
  dimmed = false,
  invalid = false,
  valid = false,
  lastMove = false,
  testID,
  onPress,
  onLongPress,
  accessibilityLabel,
  style,
}: TileProps) {
  const label = unit ?? '';
  const glyph = label || '·';
  const length = label.length;
  const fontSize = Math.max(8, Math.round(size * (length <= 1 ? 0.58 : length === 2 ? 0.4 : length === 3 ? 0.3 : 0.25)));
  const pointSize = Math.max(8, Math.round(size * 0.24));
  const radius = Math.max(4, Math.round(size * 0.17));
  const borderWidth = size >= 30 ? 2 : 1;
  const lip = Math.max(1, Math.round(size * 0.075));
  const showPoints = points !== undefined && size >= 16;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled || (!onPress && !onLongPress)}
      accessibilityRole={onPress ? 'button' : 'image'}
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? `${label || 'blank'} tile${points !== undefined ? `, ${points} points` : ''}`}
      accessibilityState={{ disabled: disabled || (!onPress && !onLongPress), selected }}
      style={({ pressed }) => [
        styles.tile,
        shadows.tile,
        {
          width: size,
          height: size,
          borderRadius: radius,
          borderWidth: blank ? 1.5 : borderWidth,
          borderColor: blank ? colors.zambezi : colors.tileBorder,
          borderStyle: blank ? 'dashed' : 'solid',
          borderBottomWidth: lip,
          borderBottomColor: blank ? colors.zambezi : colors.tileLip,
          opacity: dimmed ? 0.55 : 1,
        },
        selected && styles.selected,
        invalid && styles.invalid,
        lastMove && styles.lastMove,
        valid && styles.valid,
        pressed && styles.pressed,
        style,
      ]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.highlight,
          {
            left: Math.round(size * 0.14),
            right: Math.round(size * 0.22),
            top: Math.max(2, Math.round(size * 0.055)),
            height: Math.max(1, Math.round(size * 0.035)),
          },
        ]}
      />
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[
          styles.letter,
          {
            fontFamily: fonts.tile,
            fontSize,
            lineHeight: Math.round(fontSize * 1.06),
            color: blank ? colors.tileInkBlank : colors.tileInk,
          },
        ]}
      >
        {glyph}
      </Text>
      {showPoints ? (
        <Text
          allowFontScaling={false}
          style={[styles.points, { fontFamily: fonts.mono, fontSize: pointSize, lineHeight: Math.round(pointSize * 1.1) }]}
        >
          {points}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.tileFace,
    overflow: 'visible',
  },
  highlight: {
    position: 'absolute',
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  letter: {
    textAlign: 'center',
    includeFontPadding: false,
  },
  points: {
    position: 'absolute',
    right: '8%',
    bottom: '1%',
    color: colors.inkSoft,
    includeFontPadding: false,
  },
  selected: {
    transform: [{ translateY: -5 }, { scale: 1.04 }],
    borderColor: colors.marigold,
    borderBottomColor: colors.marigoldDeep,
  },
  invalid: {
    backgroundColor: colors.terracottaSoft,
    borderColor: colors.terracotta,
    borderBottomColor: colors.terracottaDeep,
  },
  valid: {
    borderWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.success,
    borderBottomColor: colors.successDeep,
  },
  lastMove: {
    backgroundColor: colors.lastMove,
    borderColor: colors.lastMoveBorder,
    borderBottomColor: colors.lastMoveBorder,
  },
  pressed: {
    transform: [{ scale: 0.96 }],
  },
});
