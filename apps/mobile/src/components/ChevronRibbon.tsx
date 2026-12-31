import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/theme/theme';

export interface ChevronRibbonProps {
  /** Number of zigzag bars across the width. */
  count?: number;
  height?: number;
  color?: string;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}

/** Great Zimbabwe chevron strip used on teal headers and ribbons. */
export function ChevronRibbon({
  count = 14,
  height = 10,
  color = colors.marigold,
  opacity = 0.4,
  style,
}: ChevronRibbonProps) {
  return (
    <View pointerEvents="none" style={[styles.row, { height }, style]}>
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={[
            styles.segment,
            {
              backgroundColor: color,
              opacity,
              transform: [{ rotate: index % 2 === 0 ? '32deg' : '-32deg' }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  segment: {
    flex: 1,
    height: 2.5,
    borderRadius: 2,
    marginHorizontal: -0.5,
  },
});
