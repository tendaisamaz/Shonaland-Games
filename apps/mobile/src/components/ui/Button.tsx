import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing, type as typography } from '@/theme/theme';
import { Icon } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'amber';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Text glyph shown before the label (kept for older screens). */
  icon?: string;
  /** Material Symbols icon name shown before the label, for example "play_arrow". */
  iconName?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

const HEIGHTS: Record<ButtonSize, number> = { sm: 42, md: 50, lg: 56 };

interface Tone {
  background: string;
  pressed: string;
  border: string;
  lip: string;
  text: string;
  outlined: boolean;
}

function palette(variant: ButtonVariant): Tone {
  switch (variant) {
    case 'secondary':
      return {
        background: colors.surface,
        pressed: colors.surfaceLow,
        border: colors.border,
        lip: '#BFAE94',
        text: colors.zambezi,
        outlined: true,
      };
    case 'ghost':
      return {
        background: 'transparent',
        pressed: 'rgba(15, 92, 94, 0.08)',
        border: 'transparent',
        lip: 'transparent',
        text: colors.zambezi,
        outlined: false,
      };
    case 'danger':
      return {
        background: colors.terracotta,
        pressed: '#B23F27',
        border: colors.terracottaDeep,
        lip: colors.terracottaDeep,
        text: colors.white,
        outlined: true,
      };
    case 'amber':
    case 'primary':
    default:
      return {
        background: colors.marigold,
        pressed: '#F0AC00',
        border: colors.marigoldDeep,
        lip: colors.marigoldDeep,
        text: colors.onMarigold,
        outlined: true,
      };
  }
}

/** Chunky 3D pill button with a solid bottom lip and a short press depression. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconName,
  disabled = false,
  fullWidth = true,
  style,
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const tone = palette(variant);
  const textStyle = size === 'sm' ? typography.buttonSmall : typography.button;
  const height = HEIGHTS[size];
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: height,
          backgroundColor: pressed ? tone.pressed : tone.background,
          borderColor: tone.border,
          borderWidth: tone.outlined ? 2 : 0,
          borderBottomWidth: tone.outlined ? (pressed ? 2 : 4) : 0,
          borderBottomColor: tone.lip,
          opacity: disabled ? 0.55 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        pressed && !disabled ? styles.pressed : null,
        style,
      ]}
    >
      <View style={styles.row}>
        {iconName ? (
          <Icon name={iconName} size={size === 'lg' ? 22 : 19} color={tone.text} filled style={styles.icon} />
        ) : icon ? (
          <Text allowFontScaling={false} style={[textStyle, { color: tone.text, marginRight: spacing.sm }]}>
            {icon}
          </Text>
        ) : null}
        <Text style={[textStyle, { color: tone.text }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    marginRight: spacing.sm,
  },
  pressed: {
    transform: [{ translateY: 2 }],
  },
});
