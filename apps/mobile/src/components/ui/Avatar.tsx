import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/theme/theme';

export interface AvatarProps {
  name: string;
  size?: number;
  active?: boolean;
  style?: StyleProp<ViewStyle>;
}

const PALETTE = ['#3F7F63', '#A45C45', '#4A6FA5', '#8A6A32', '#6B5B95', '#3B7B7A'];

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function colorFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function Avatar({ name, size = 36, active = false, style }: AvatarProps) {
  const fontSize = Math.max(10, Math.round(size * 0.34));
  return (
    <View
      accessible
      accessibilityLabel={`Avatar for ${name}`}
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colorFor(name),
          borderColor: active ? colors.accent : 'rgba(255,255,255,0.7)',
          borderWidth: active ? 2.5 : 1.5,
        },
        style,
      ]}
    >
      <Text allowFontScaling={false} style={[styles.initials, { fontSize, lineHeight: Math.round(fontSize * 1.15) }]}>
        {initialsFor(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: colors.white,
    fontWeight: '800',
    includeFontPadding: false,
  },
});
