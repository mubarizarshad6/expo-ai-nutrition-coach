import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import type { TrendPoint } from '@/domain/progress';
import { T } from '@/ui/Text';
import { color, font, wash } from '@/theme/tokens';

function useWidth(initial = 330) {
  const [width, setWidth] = useState(initial);
  return { width, onLayout: (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width)) };
}

const shortDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

/**
 * Daily weigh-ins as faint dots, the smoothed trend as the one solid line over a soft mint wash.
 * Reading the line instead of the dots is the point, so the line carries the weight.
 */
export function WeightChart({ points, height = 160 }: { points: TrendPoint[]; height?: number }) {
  const { width, onLayout } = useWidth();
  if (points.length < 2) {
    return (
      <View style={[styles.empty, { height }]}>
        <T variant="caption" tone="soft" align="center">
          Two weigh-ins draw your trend line.
        </T>
      </View>
    );
  }
  const left = 30;
  const top = 12;
  const bottom = 22;
  const values = points.flatMap((p) => [p.kg, p.trend]);
  const min = Math.floor(Math.min(...values) - 0.3);
  const max = Math.ceil(Math.max(...values) + 0.3);
  const plotW = width - left - 6;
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
            <Stop offset="0" stopColor={color.protein} stopOpacity={0.28} />
            <Stop offset="1" stopColor={color.protein} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {ticks.map((t) => (
          <Line key={t} x1={left} x2={width} y1={y(t)} y2={y(t)} stroke={color.rule} strokeWidth={1} strokeDasharray="3 5" />
        ))}
        {ticks.map((t) => (
          <SvgText key={`l${t}`} x={0} y={y(t) + 4} fontSize={11} fontFamily={font.regular} fill={color.inkSoft}>
            {t.toFixed(t % 1 ? 1 : 0)}
          </SvgText>
        ))}
        <Path d={areaPath} fill="url(#trendFill)" />
        {points.map((p, i) => (
          <Circle key={p.date} cx={x(i)} cy={y(p.kg)} r={2.2} fill={color.inkFaint} />
        ))}
        <Path d={trendPath} stroke={color.ink} strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={x(points.length - 1)} cy={y(last.trend)} r={5} fill={color.surface} stroke={color.ink} strokeWidth={2.2} />
        <SvgText x={left} y={height - 4} fontSize={11} fontFamily={font.regular} fill={color.inkSoft}>
          {shortDate(points[0]!.date)}
        </SvgText>
        <SvgText x={width - 6} y={height - 4} fontSize={11} fontFamily={font.regular} fill={color.inkSoft} textAnchor="end">
          {shortDate(last.date)}
        </SvgText>
      </Svg>
    </View>
  );
}

/**
 * Calories by day as soft grey pills against a dashed target line. Today is drawn in the pastel
 * gradient with its value above it; anything over the target turns coral.
 */
export function CalorieBars({
  days,
  target,
  height = 170,
}: {
  days: { label: string; kcal: number; today: boolean; date?: string }[];
  target: number;
  height?: number;
}) {
  const { width, onLayout } = useWidth();
  const [picked, setPicked] = useState<number | null>(null);
  const top = 26;
  const labelH = days.length > 10 ? 0 : 20;
  const plotH = height - labelH - top;
  const max = Math.max(target * 1.2, ...days.map((d) => d.kcal));
  const slot = width / days.length;
  const barW = Math.min(30, slot * (days.length > 10 ? 0.6 : 0.62));
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const todayIndex = days.findIndex((d) => d.today);
  const today = picked ?? todayIndex;
  return (
    <View onLayout={onLayout}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="todayBar" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={wash.today[0]} />
            <Stop offset="0.5" stopColor={wash.today[1]} />
            <Stop offset="1" stopColor={wash.today[2]} />
          </LinearGradient>
        </Defs>
        {days.map((d, i) => {
          const cx = slot * i + slot / 2;
          const h = Math.max(barW, top + plotH - y(d.kcal));
          const over = d.kcal > target * 1.05;
          return (
            <Rect
              key={i}
              x={cx - barW / 2}
              y={top + plotH - h}
              width={barW}
              height={h}
              rx={Math.min(barW / 2, 12)}
              fill={d.today ? 'url(#todayBar)' : i === picked ? color.ink : over ? color.over : '#DCDCE1'}
              opacity={d.kcal === 0 ? 0.4 : 1}
            />
          );
        })}
        <Line x1={0} x2={width} y1={y(target)} y2={y(target)} stroke={color.inkSoft} strokeWidth={1} strokeDasharray="3 4" />
        <SvgText x={2} y={y(target) - 5} fontSize={10} fontFamily={font.regular} fill={color.inkSoft}>
          target
        </SvgText>
        {today >= 0 && days[today]!.kcal > 0 ? (
          <>
            <Rect
              x={slot * today + slot / 2 - 22}
              y={Math.max(0, y(days[today]!.kcal) - 24)}
              width={44}
              height={20}
              rx={10}
              fill={color.ink}
            />
            <SvgText
              x={slot * today + slot / 2}
              y={Math.max(0, y(days[today]!.kcal) - 24) + 14}
              fontSize={11}
              fontFamily={font.semibold}
              fill={color.onInk}
              textAnchor="middle"
            >
              {Math.round(days[today]!.kcal).toLocaleString('en-US')}
            </SvgText>
          </>
        ) : null}
        {labelH
          ? days.map((d, i) => (
              <SvgText
                key={`t${i}`}
                x={slot * i + slot / 2}
                y={height - 4}
                fontSize={12}
                fontFamily={d.today ? font.semibold : font.regular}
                fill={d.today ? color.ink : color.inkSoft}
                textAnchor="middle"
              >
                {d.label}
              </SvgText>
            ))
          : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
        {days.map((d, i) => (
          <Pressable
            key={i}
            style={{ flex: 1 }}
            onPress={() => setPicked(i === picked ? null : i)}
            accessibilityRole="button"
            accessibilityLabel={`${d.date ?? d.label}: ${Math.round(d.kcal)} kcal`}
          />
        ))}
      </View>
    </View>
  );
}

/** The last five weeks of logging, one dot per day, today ringed. */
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
  empty: { alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: color.ground },
  grid: { gap: 6 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  cell: { width: 14, height: 14, borderRadius: 7 },
  on: { backgroundColor: color.protein },
  off: { backgroundColor: color.sunk },
  today: { borderWidth: 2, borderColor: color.ink },
});
