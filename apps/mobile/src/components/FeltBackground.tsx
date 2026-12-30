import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme/theme';

const SHAPES = [
  { top: 74, left: -30, size: 132, rotate: '24deg', opacity: 0.08 },
  { top: 196, right: -42, size: 148, rotate: '-18deg', opacity: 0.07 },
  { top: 360, left: 22, size: 116, rotate: '-24deg', opacity: 0.06 },
  { bottom: 176, right: -26, size: 130, rotate: '20deg', opacity: 0.07 },
  { top: 300, left: 214, size: 92, rotate: '12deg', opacity: 0.05 },
  { bottom: 36, left: -22, size: 112, rotate: '-12deg', opacity: 0.06 },
];

/** Original green felt backdrop with soft washes and faint rounded tile shapes. */
export function FeltBackground() {
  return (
    <View pointerEvents="none" style={styles.root}>
      <View style={styles.base} />
      <View style={styles.washTop} />
      <View style={styles.washBottom} />
      {SHAPES.map((shape, index) => (
        <View
          key={index}
          style={[
            styles.shape,
            {
              top: shape.top,
              left: shape.left,
              right: shape.right,
              bottom: shape.bottom,
              width: shape.size,
              height: shape.size,
              opacity: shape.opacity,
              transform: [{ rotate: shape.rotate }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  base: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.felt,
  },
  washTop: {
    position: 'absolute',
    width: 430,
    height: 430,
    borderRadius: 215,
    backgroundColor: 'rgba(126, 205, 134, 0.42)',
    top: -190,
    right: -160,
  },
  washBottom: {
    position: 'absolute',
    width: 380,
    height: 380,
    borderRadius: 190,
    backgroundColor: 'rgba(27, 124, 116, 0.35)',
    bottom: -150,
    left: -170,
  },
  shape: {
    position: 'absolute',
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
  },
});
