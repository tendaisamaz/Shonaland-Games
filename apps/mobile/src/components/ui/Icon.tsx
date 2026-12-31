import { Text, type StyleProp, type TextStyle } from 'react-native';
import { colors, fonts } from '@/theme/theme';

export interface IconProps {
  /** Material Symbols name, for example "settings" or "play_arrow". */
  name: string;
  size?: number;
  color?: string;
  filled?: boolean;
  style?: StyleProp<TextStyle>;
}

/** Material Symbols icon drawn from the bundled icon font. */
export function Icon({ name, size = 22, color = colors.ink, filled = false, style }: IconProps) {
  return (
    <Text
      allowFontScaling={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[
        {
          fontFamily: filled ? fonts.iconFilled : fonts.icon,
          fontSize: size,
          lineHeight: Math.round(size * 1.12),
          color,
          textAlign: 'center',
        },
        style,
      ]}
    >
      {name}
    </Text>
  );
}
