import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, shadows, spacing, type as typography } from '@/theme/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'amber';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

const HEIGHTS: Record<ButtonSize, number> = { sm: 42, md: 52, lg: 62 };

function palette(variant: ButtonVariant) {
  switch (variant) {
    case 'secondary':
      return {
        background: '#FFFFFF',
        pressed: '#EAF6F0',
        border: '#D2E8DC',
        text: colors.accentDark,
        borderWidth: 2,
        gloss: 0,
        shadow: shadows.buttonWhite,
      };
    case 'ghost':
      return {
        background: 'transparent',
        pressed: 'rgba(29,106,75,0.08)',
        border: 'transparent',
        text: colors.accentDark,
        borderWidth: 0,
        gloss: 0,
        shadow: null,
      };
    case 'danger':
      return {
        background: colors.danger,
        pressed: colors.dangerPressed,
        border: '#F08A80',
        text: colors.white,
        borderWidth: 2,
        gloss: 0.12,
        shadow: shadows.buttonOrange,
      };
    case 'amber':
      return {
        background: colors.orange,
        pressed: colors.orangePressed,
        border: '#FFD08A',
        text: colors.white,
        borderWidth: 2,
        gloss: 0.2,
        shadow: shadows.buttonOrange,
      };
    default:
      return {
        background: colors.accent,
        pressed: colors.accentPressed,
        border: '#79CFA0',
        text: colors.white,
        borderWidth: 2,
        gloss: 0.13,
        shadow: shadows.buttonGreen,
      };
  }
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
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
        tone.shadow,
        {
          minHeight: height,
          backgroundColor: pressed ? tone.pressed : tone.background,
          borderColor: tone.border,
          borderWidth: tone.borderWidth,
          opacity: disabled ? 0.6 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        pressed && !disabled ? styles.pressed : null,
        style,
      ]}
    >
      {tone.gloss > 0 && !disabled ? (
        <View
          pointerEvents="none"
          style={[
            styles.gloss,
            {
              top: 4,
              left: 12,
              right: 12,
              height: Math.round(height * 0.29),
              backgroundColor: `rgba(255,255,255,${tone.gloss})`,
            },
          ]}
        />
      ) : null}
      <View style={styles.row}>
        {icon ? (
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
    borderRadius: radii.button,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    overflow: 'hidden',
  },
  gloss: {
    position: 'absolute',
    borderRadius: radii.pill,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    transform: [{ scale: 0.975 }, { translateY: 1 }],
  },
});
