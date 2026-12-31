import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Premium } from '@/theme/board';
import { colors, fonts } from '@/theme/theme';

export interface PremiumSquareProps {
  type: Premium;
  size: number;
  alt?: boolean;
  style?: StyleProp<ViewStyle>;
}

const LABELS: Record<Premium, string> = {
  NONE: 'Board cell',
  DL: 'Double letter square',
  TL: 'Triple letter square',
  DW: 'Double word square',
  TW: 'Triple word square',
  CENTER: 'Centre double word square',
};

function backgroundFor(type: Premium, alt: boolean): string {
  switch (type) {
    case 'DL':
      return colors.premiumDL;
    case 'TL':
      return colors.premiumTL;
    case 'DW':
      return colors.premiumDW;
    case 'TW':
      return colors.premiumTW;
    case 'CENTER':
      return colors.premiumCenter;
    default:
      return alt ? colors.boardCellAlt : colors.boardCell;
  }
}

function markFor(type: Premium): string {
  switch (type) {
    case 'DL':
    case 'TL':
    case 'DW':
    case 'TW':
      return type;
    case 'CENTER':
      return '★';
    default:
      return '';
  }
}

function inkFor(type: Premium): string {
  if (type === 'NONE') return 'transparent';
  if (type === 'DW' || type === 'CENTER') return colors.onMarigold;
  return colors.premiumInk;
}

/** Board square: white empty cell or a coloured premium square (TW terracotta, DW marigold, TL indigo, DL teal). */
export function PremiumSquare({ type, size, alt = false, style }: PremiumSquareProps) {
  const mark = markFor(type);
  const premium = type !== 'NONE';
  const fontSize = type === 'CENTER' ? size * 0.58 : Math.max(6, Math.round(size * 0.33));
  return (
    <View
      accessible
      accessibilityLabel={LABELS[type]}
      style={[
        styles.cell,
        {
          width: size,
          height: size,
          borderRadius: Math.max(2, Math.round(size * 0.14)),
          backgroundColor: backgroundFor(type, alt),
        },
        !premium && styles.emptyCell,
        style,
      ]}
    >
      {mark ? (
        <Text
          allowFontScaling={false}
          style={[
            styles.mark,
            {
              fontSize,
              lineHeight: Math.ceil(fontSize * 1.08),
              color: inkFor(type),
            },
          ]}
        >
          {mark}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  emptyCell: {
    borderWidth: 1,
    borderColor: 'rgba(212, 198, 178, 0.55)',
  },
  mark: {
    fontFamily: fonts.body,
    textAlign: 'center',
    includeFontPadding: false,
    letterSpacing: -0.2,
  },
});
