import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

/** A progress ring. Past 100% the ring stays full and the overflow is drawn on top in `overColor`. */
export function Ring({
  size,
  stroke,
  value,
  color,
  track,
  overColor,
  children,
}: {
  size: number;
  stroke: number;
  value: number;
  color: string;
  track: string;
  overColor?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const main = Math.min(1, Math.max(0, value));
  const over = overColor ? Math.min(1, Math.max(0, value - 1)) : 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {main > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c * main} ${c}`}
          />
        ) : null}
        {over > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={overColor}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c * over} ${c}`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}
