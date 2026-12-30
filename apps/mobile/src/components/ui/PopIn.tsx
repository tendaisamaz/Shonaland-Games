import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

export type PopInKind = 'place' | 'refill';

export interface PopInProps {
  /** When true, play a short entrance animation on mount. The prop name says what the animation is for. */
  animate: boolean;
  reduceMotion?: boolean;
  kind?: PopInKind;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Short entrance animation for a newly placed board tile or a newly drawn rack tile.
 * When Reduce Motion is on, the child renders with no animation.
 */
export function PopIn({ animate, reduceMotion = false, kind = 'place', style, children }: PopInProps) {
  const active = animate && !reduceMotion;
  const progress = useRef(new Animated.Value(active ? 0 : 1)).current;

  useEffect(() => {
    if (!active) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.spring(progress, {
      toValue: 1,
      friction: kind === 'place' ? 6 : 7,
      tension: kind === 'place' ? 180 : 140,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [active, kind, progress]);

  if (!active) return <>{children}</>;

  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: kind === 'place' ? [0.55, 1] : [0.85, 1],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: kind === 'place' ? [-6, 0] : [10, 0],
  });

  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }, { scale }] }]}>
      {children}
    </Animated.View>
  );
}
