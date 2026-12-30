import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, shadows } from '@/theme/theme';

const TILE_TEXTURE = require('../../../assets/images/tile-face.png');

export interface TileProps {
  unit: string | null;
  points?: number;
  size?: number;
  selected?: boolean;
  blank?: boolean;
  disabled?: boolean;
  dimmed?: boolean;
  invalid?: boolean;
  testID?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Glossy cream tile with a dark green letter, corner point number and soft shadow.
 * Multi-letter units shrink to fit on one line.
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
  testID,
  onPress,
  onLongPress,
  accessibilityLabel,
  style,
}: TileProps) {
  const label = unit ?? '';
  const glyph = label || '·';
  const length = label.length;
  const fontSize = Math.max(7, Math.round(size * (length <= 1 ? 0.54 : length === 2 ? 0.36 : 0.27)));
  const pointSize = Math.max(6, Math.round(size * 0.2));
  const radius = Math.max(4, Math.round(size * 0.16));
  const borderWidth = Math.max(1, Math.round(size * 0.032));
  const padding = Math.max(2, Math.round(size * 0.06));
  const showPoints = points !== undefined && size >= 22;
  const radiusStyle = { borderRadius: radius };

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
        radiusStyle,
        {
          width: size,
          height: size,
          padding,
          borderWidth,
          borderColor: blank ? colors.accent : colors.tileEdge,
          borderStyle: blank ? 'dashed' : 'solid',
          opacity: dimmed ? 0.55 : 1,
        },
        selected && styles.selected,
        invalid && styles.invalid,
        pressed && styles.pressed,
        style,
      ]}
    >
      <Image source={TILE_TEXTURE} resizeMode="cover" style={[{ width: size, height: size, borderRadius: radius }, styles.texture]} />
      <View style={[styles.highlight, { left: Math.round(size * 0.12), right: Math.round(size * 0.18), top: Math.max(2, Math.round(size * 0.05)) }]} />
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[
          styles.letter,
          {
            fontFamily: fonts.tile,
            fontSize,
            lineHeight: Math.round(fontSize * 1.04),
            color: blank ? colors.tileInkBlank : colors.tileInk,
          },
          label.length >= 2 && styles.multiLetter,
        ]}
      >
        {glyph}
      </Text>
      {showPoints ? (
        <Text
          allowFontScaling={false}
          style={[styles.points, { fontSize: pointSize, lineHeight: Math.round(pointSize * 1.05) }]}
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
  texture: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  highlight: {
    position: 'absolute',
    height: 2,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.7)',
  },
  letter: {
    fontWeight: '900',
    textAlign: 'center',
    includeFontPadding: false,
  },
  multiLetter: {
    letterSpacing: -0.5,
  },
  points: {
    position: 'absolute',
    right: '9%',
    bottom: '3%',
    fontWeight: '900',
    color: colors.tileInk,
  },
  selected: {
    transform: [{ translateY: -5 }, { scale: 1.04 }],
    borderColor: colors.orange,
  },
  invalid: {
    borderColor: '#E09B00',
    borderWidth: 2.5,
    backgroundColor: '#FFF6D8',
  },
  pressed: {
    transform: [{ scale: 0.96 }],
  },
});
