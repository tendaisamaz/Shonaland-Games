import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, shadows, spacing } from '@/theme/theme';

export interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  elevated?: boolean;
}

/** White soapstone card with a 2px sandstone border and a soft shadow. */
export function Card({ children, style, padded = true, elevated = true }: CardProps) {
  return (
    <View style={[styles.card, padded && styles.padded, elevated && shadows.card, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
  },
  padded: {
    padding: spacing.lg,
  },
});
