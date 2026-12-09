import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import type { TrendPoint } from '@/domain/progress';
import { T } from '@/ui/Text';
import { color, font } from '@/theme/tokens';

function useWidth(initial = 350) {
  const [width, setWidth] = useState(initial);
  return { width, onLayout: (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width)) };
}

const shortDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

/**
 * Daily weigh-ins as faint dots, the smoothed trend as the one solid line. Reading the line instead
 * of the dots is the whole point, so the line carries all the weight.
 */
export function WeightChart({ points, height = 190 }: { points: TrendPoint[]; height?: number }) {
  const { width, onLayout } = useWidth();
  if (points.length < 2) {
    return (
      <View style={[styles.empty, { height }]}>
        <T tone="soft" align="center">
          Two weigh-ins draw your trend line.
        </T>
      </View>
    );
  }
  const left = 34;
  const top = 10;
  const bottom = 22;
  const values = points.flatMap((p) => [p.kg, p.trend]);
  const min = Math.floor(Math.min(...values) - 0.3);
  const max = Math.ceil(Math.max(...values) + 0.3);
  const plotW = width - left;
  const plotH = height - top - bottom;
  const x = (i: number) => left + (i / (points.length - 1)) * plotW;
  const y = (v: number) => top + (1 - (v - min) / (max - min)) * plotH;
  const trendPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.trend).toFixed(1)}`).join(' ');
  const areaPath = `${trendPath} L${x(points.length - 1).toFixed(1)},${(top + plotH).toFixed(1)} L${x(0).toFixed(1)},${(top + plotH).toFixed(1)} Z`;
  const ticks = [min, (min + max) / 2, max];
  const last = points[points.length - 1]!;

  return (
    <View onLayout={onLayout} accessible accessibilityLabel={`Weight trend from ${points[0]!.trend} to ${last.trend} kilograms`}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color.ink} stopOpacity={0.16} />
            <Stop offset="1" stopColor={color.ink} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {ticks.map((t) => (
          <Line key={t} x1={left} x2={width} y1={y(t)} y2={y(t)} stroke={color.rule} strokeWidth={1} strokeDasharray="3 5" />
        ))}
        <Path d={areaPath} fill="url(#trendFill)" />
        {ticks.map((t) => (
          <SvgText key={`l${t}`} x={0} y={y(t) + 4} fontSize={11} fontFamily={font.medium} fill={color.inkSoft}>
            {t.toFixed(t % 1 ? 1 : 0)}
          </SvgText>
        ))}
        {points.map((p, i) => (
          <Circle key={p.date} cx={x(i)} cy={y(p.kg)} r={2.6} fill={color.inkFaint} />
        ))}
        <Path d={trendPath} stroke={color.ink} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={x(points.length - 1)} cy={y(last.trend)} r={5.5} fill={color.surface} stroke={color.ink} strokeWidth={3} />
        <SvgText x={left} y={height - 4} fontSize={11} fontFamily={font.medium} fill={color.inkSoft}>
          {shortDate(points[0]!.date)}
        </SvgText>
        <SvgText x={width} y={height - 4} fontSize={11} fontFamily={font.medium} fill={color.inkSoft} textAnchor="end">
          {shortDate(last.date)}
        </SvgText>
      </Svg>
    </View>
  );
}

/** Seven days of calories against the target line. Anything above the line is drawn in beet. */
export function CalorieWeek({
  days,
  target,
  height = 150,
}: {
  days: { label: string; kcal: number; today: boolean }[];
  target: number;
  height?: number;
}) {
  const { width, onLayout } = useWidth();
  const labelH = 20;
  const plotH = height - labelH;
  const max = Math.max(target * 1.25, ...days.map((d) => d.kcal));
  const slot = width / days.length;
  const barW = Math.min(22, slot * 0.42);
  const y = (v: number) => plotH - (v / max) * plotH;
  return (
    <View onLayout={onLayout}>
      <Svg width={width} height={height}>
        {days.map((d, i) => {
          const cx = slot * i + slot / 2;
          const under = Math.min(d.kcal, target);
          return (
            <Rect
              key={`u${i}`}
              x={cx - barW / 2}
              y={y(under)}
              width={barW}
              height={plotH - y(under)}
              rx={3}
              fill={d.today ? color.highlight : color.ink}
            />
          );
        })}
        {days.map((d, i) => {
          const over = Math.max(0, d.kcal - target);
          if (!over) return null;
          const cx = slot * i + slot / 2;
          return (
            <Rect key={`o${i}`} x={cx - barW / 2} y={y(d.kcal)} width={barW} height={y(target) - y(d.kcal)} rx={3} fill={color.over} />
          );
        })}
        <Line x1={0} x2={width} y1={y(target)} y2={y(target)} stroke={color.inkSoft} strokeWidth={1.2} strokeDasharray="4 4" />
        {days.map((d, i) => (
          <SvgText
            key={`t${i}`}
            x={slot * i + slot / 2}
            y={height - 4}
            fontSize={12}
            fontFamily={d.today ? font.bold : font.medium}
            fill={d.today ? color.ink : color.inkSoft}
            textAnchor="middle"
          >
            {d.label}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}

/** The last five weeks of logging, one square per day, today outlined. */
export function StreakGrid({ days }: { days: { date: string; logged: boolean; today: boolean }[] }) {
  return (
    <View
      style={styles.grid}
      accessible
      accessibilityLabel={`${days.filter((d) => d.logged).length} of the last ${days.length} days logged`}
    >
      {Array.from({ length: Math.ceil(days.length / 7) }, (_, w) => (
        <View key={w} style={styles.week}>
          {days.slice(w * 7, w * 7 + 7).map((d) => (
            <View key={d.date} style={[styles.cell, d.logged ? styles.on : styles.off, d.today && styles.today]} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: color.rule,
    borderStyle: 'dashed',
    borderRadius: 12,
  },
  grid: { gap: 5 },
  week: { flexDirection: 'row', gap: 5 },
  cell: { flex: 1, height: 14, borderRadius: 7 },
  on: { backgroundColor: color.highlight },
  off: { backgroundColor: color.sunk },
  today: { borderWidth: 2.5, borderColor: color.ink },
});
