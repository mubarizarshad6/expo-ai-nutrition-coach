import { Image, type ImageStyle } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp } from 'react-native';
import Animated, { Easing, useReducedMotion, useSharedValue, withTiming, useAnimatedReaction, runOnJS } from 'react-native-reanimated';

import { formatKcal, MACRO_LABEL, MACROS, mealTotal, SLOT_LABEL } from '@/domain/nutrition';
import type { Confidence, MacroKey, Macros, Meal } from '@/domain/types';
import { T } from '@/ui/Text';
import { color, macroColor, macroTint, radius, space } from '@/theme/tokens';

const demoPhotos: Record<string, number> = {
  'demo:pancakes': require('../../assets/demo/pancakes.jpg'),
  'demo:burger': require('../../assets/demo/burger.jpg'),
  'demo:chia': require('../../assets/demo/chia.jpg'),
  'demo:strawberries': require('../../assets/demo/strawberries.jpg'),
};

export function photoSource(photo: string | undefined) {
  if (!photo) return undefined;
  return demoPhotos[photo] ?? { uri: photo };
}

export function MealPhoto({ photo, style, testID }: { photo?: string; style?: StyleProp<ImageStyle>; testID?: string }) {
  const source = photoSource(photo);
  if (!source) return null;
  return <Image testID={testID} source={source} style={style} contentFit="cover" transition={180} accessibilityIgnoresInvertColors />;
}

/**
 * The day as a plate: one segment per meal, in the order eaten, sized against the calorie target.
 * Whatever goes past the target is drawn in beet so "over" is visible without a warning banner.
 */
export function PlateBar({ meals, target, pending, onInk }: { meals: Meal[]; target: number; pending?: number; onInk?: boolean }) {
  const totals = meals.map((m) => mealTotal(m).kcal);
  const eaten = totals.reduce((a, b) => a + b, 0) + (pending ?? 0);
  const scale = Math.max(target, eaten);
  const targetX = target / scale;
  const starts = totals.map((_, i) => totals.slice(0, i).reduce((a, b) => a + b, 0));
  const segments = totals.map((kcal, i) => ({ start: starts[i]! / scale, width: kcal / scale, meal: meals[i]! }));
  const eatenBefore = totals.reduce((a, b) => a + b, 0);
  const pendingSeg = pending ? { start: eatenBefore / scale, width: pending / scale } : null;

  return (
    <View accessible accessibilityLabel={`${formatKcal(eaten)} of ${formatKcal(target)} calories eaten`}>
      <View style={[bar.track, onInk && bar.trackInk]}>
        {segments.map((s) => (
          <View
            key={s.meal.id}
            style={[
              bar.seg,
              onInk && bar.segInk,
              { left: `${s.start * 100}%`, width: `${s.width * 100}%`, backgroundColor: onInk ? color.carbsOnInk : color.ink },
            ]}
          />
        ))}
        {pendingSeg ? (
          <View style={[bar.seg, bar.pending, { left: `${pendingSeg.start * 100}%`, width: `${pendingSeg.width * 100}%` }]} />
        ) : null}
        {eaten > target ? (
          <View
            style={[
              bar.over,
              onInk && { backgroundColor: color.proteinOnInk, opacity: 1 },
              { left: `${targetX * 100}%`, width: `${(1 - targetX) * 100}%` },
            ]}
          />
        ) : null}
      </View>
      <View style={bar.labels}>
        {segments.map((s) =>
          s.width > 0.17 ? (
            <T
              key={s.meal.id}
              variant="micro"
              tone={onInk ? 'onInk' : 'soft'}
              numberOfLines={1}
              style={[bar.label, onInk && { opacity: 0.65 }, { left: `${s.start * 100}%`, width: `${s.width * 100}%` }]}
            >
              {SLOT_LABEL[s.meal.slot]}
            </T>
          ) : null,
        )}
      </View>
    </View>
  );
}

const bar = StyleSheet.create({
  track: { height: 14, borderRadius: 7, backgroundColor: color.sunk, overflow: 'hidden' },
  trackInk: { height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.14)' },
  segInk: { borderRightColor: color.ink, borderRightWidth: 3 },
  seg: { position: 'absolute', top: 0, bottom: 0, borderRightWidth: 2, borderRightColor: color.surface },
  pending: { backgroundColor: color.highlight },
  over: { position: 'absolute', top: 0, bottom: 0, backgroundColor: color.over, opacity: 0.9 },
  labels: { height: 18, marginTop: space.xs },
  label: { position: 'absolute', paddingRight: space.xs },
});

/** One macro against its target: label, grams, and a thin bar in the macro's color. */
export function MacroMeter({ macro, eaten, target }: { macro: MacroKey; eaten: number; target: number }) {
  const pct = target > 0 ? Math.min(1, eaten / target) : 0;
  const over = eaten > target * 1.05;
  return (
    <View style={meter.row} accessible accessibilityLabel={`${MACRO_LABEL[macro]} ${Math.round(eaten)} of ${target} grams`}>
      <View style={meter.head}>
        <View style={[meter.swatch, { backgroundColor: macroColor[macro] }]} />
        <T weight="semibold" style={{ flex: 1 }}>
          {MACRO_LABEL[macro]}
        </T>
        <T numeric weight="semibold" tone={over ? 'over' : 'ink'}>
          {Math.round(eaten)}
        </T>
        <T numeric tone="soft">
          {' '}
          / {target} g
        </T>
      </View>
      <View style={meter.track}>
        <View style={[meter.fill, { width: `${pct * 100}%`, backgroundColor: macroColor[macro] }]} />
      </View>
    </View>
  );
}

const meter = StyleSheet.create({
  row: { gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center' },
  swatch: { width: 8, height: 8, borderRadius: 2, marginRight: space.sm },
  track: { height: 4, backgroundColor: color.sunk, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
});

const CONFIDENCE_COPY: Record<Confidence, string> = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' };
const CONFIDENCE_BARS: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };

/**
 * The estimate at a glance: calories, where they come from (a stacked bar of protein, carbs and fat),
 * each macro as a share of the day, and how sure the estimate is.
 */
export function NutritionPanel({
  totals,
  targets,
  confidence,
  note,
  testID,
  title = 'Nutrition estimate',
}: {
  totals: Macros;
  targets: Macros;
  confidence: Confidence;
  note?: string;
  testID?: string;
  title?: string;
}) {
  const energy = MACROS.map((m) => ({ m, kcal: totals[m] * (m === 'fat' ? 9 : 4) }));
  const sum = Math.max(
    1,
    energy.reduce((s, e) => s + e.kcal, 0),
  );
  return (
    <View style={panel.card} testID={testID}>
      <View style={panel.head}>
        <T variant="caption" weight="bold" tone="soft">
          {title}
        </T>
        <View style={panel.confidence} accessible accessibilityLabel={CONFIDENCE_COPY[confidence]}>
          <View style={panel.bars}>
            {[1, 2, 3].map((i) => (
              <View key={i} style={[panel.bar, { height: 4 + i * 3 }, i <= CONFIDENCE_BARS[confidence] && panel.barOn]} />
            ))}
          </View>
          <T variant="micro" weight="bold">
            {CONFIDENCE_COPY[confidence]}
          </T>
        </View>
      </View>
      <View style={panel.kcalRow}>
        <T variant="display" weight="black" numeric accessibilityLabel={`${formatKcal(totals.kcal)} calories`}>
          {formatKcal(totals.kcal)}
        </T>
        <T variant="bodyLarge" weight="semibold" tone="soft" style={{ marginBottom: 6 }}>
          kcal
        </T>
      </View>
      <View style={panel.stack} accessibilityElementsHidden>
        {energy.map(({ m, kcal }) => (
          <View key={m} style={{ flex: kcal / sum, backgroundColor: macroColor[m] }} />
        ))}
      </View>
      <View style={panel.cols}>
        {MACROS.map((m) => {
          const pct = Math.round((totals[m] / Math.max(1, targets[m])) * 100);
          return (
            <View key={m} style={[panel.col, { backgroundColor: macroTint[m] }]}>
              <T variant="micro" weight="bold" tone="soft">
                {MACRO_LABEL[m]}
              </T>
              <T variant="title" weight="heavy" numeric>
                {Math.round(totals[m])}
                <T variant="caption" weight="semibold" tone="soft">
                  {' '}
                  g
                </T>
              </T>
              <T variant="micro" weight="bold" numeric tone={pct > 100 ? 'over' : 'soft'}>
                {pct}% of day
              </T>
            </View>
          );
        })}
      </View>
      <T variant="caption" tone="soft">
        {note ?? 'Estimated from your photo. Check portions before you log.'}
      </T>
    </View>
  );
}

const panel = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg, gap: space.md },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  confidence: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: color.ground,
    paddingHorizontal: 10,
    height: 28,
    borderRadius: radius.pill,
  },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 13 },
  bar: { width: 3, borderRadius: 1, backgroundColor: color.inkFaint },
  barOn: { backgroundColor: color.ink },
  kcalRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: -space.xs },
  stack: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 },
  cols: { flexDirection: 'row', gap: space.sm },
  col: { flex: 1, borderRadius: radius.control, padding: space.md, gap: 2 },
});

/** A number that counts to its new value. With reduced motion it simply changes. */
export function Ticker({
  value,
  format = formatKcal,
  render,
}: {
  value: number;
  format?: (n: number) => string;
  render: (text: string) => React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(value);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    progress.set(reduced ? value : withTiming(value, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [value, reduced, progress]);
  useAnimatedReaction(
    () => Math.round(progress.value),
    (v, prev) => {
      if (v !== prev) runOnJS(setShown)(v);
    },
  );
  return <>{render(format(reduced ? value : shown))}</>;
}

export const Animatable = Animated;
