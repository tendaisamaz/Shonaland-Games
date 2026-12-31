import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, spacing } from '@/theme/theme';

const MARK = require('../../assets/images/splash-icon.png');

export interface BrandMarkProps {
  size?: number;
  showText?: boolean;
  onDark?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function BrandMark({ size = 36, showText = true, onDark = false, style }: BrandMarkProps) {
  const nameSize = Math.round(size * 0.5);
  const subSize = Math.max(8, Math.round(size * 0.235));
  return (
    <View style={[styles.row, style]} accessible accessibilityLabel="Shona Word Wars">
      <Image source={MARK} style={{ width: size, height: size }} resizeMode="contain" />
      {showText ? (
        <View style={{ marginLeft: spacing.sm }}>
          <Text
            allowFontScaling={false}
            style={[
              styles.name,
              onDark && styles.nameDark,
              { fontSize: nameSize, lineHeight: Math.round(nameSize * 1.04) },
            ]}
          >
            Shona
          </Text>
          <Text
            allowFontScaling={false}
            style={[
              styles.sub,
              onDark && styles.subDark,
              { fontSize: subSize, lineHeight: Math.round(subSize * 1.18) },
            ]}
          >
            WORD WARS
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  name: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    letterSpacing: -0.2,
  },
  nameDark: {
    color: colors.white,
  },
  sub: {
    fontFamily: fonts.body,
    color: colors.terracotta,
    letterSpacing: 1.2,
    marginTop: 1,
  },
  subDark: {
    color: colors.marigoldSoft,
  },
});
