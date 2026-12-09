import { useEffect } from 'react';
import type { DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { color } from '@/theme/tokens';

/** A placeholder block that breathes while content loads. Still, with reduced motion. */
export function Skeleton({ height, width = '100%', radius = 10 }: { height: number; width?: DimensionValue; radius?: number }) {
  const reduced = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduced) o.set(withRepeat(withTiming(0.45, { duration: 800 }), -1, true));
  }, [o, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View accessibilityElementsHidden style={[{ height, width, borderRadius: radius, backgroundColor: color.sunk }, style]} />
  );
}
