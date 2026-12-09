import { Image, type ImageStyle } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp } from 'react-native';
import Animated, { Easing, useReducedMotion, useSharedValue, withTiming, useAnimatedReaction, runOnJS } from 'react-native-reanimated';

import { formatKcal, MACRO_LABEL, MACROS, mealTotal, SLOT_LABEL } from '@/domain/nutrition';
import type { Confidence, MacroKey, Macros, Meal } from '@/domain/types';
import { T } from '@/ui/Text';
import { color, macroColor, radius, space } from '@/theme/tokens';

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
export function PlateBar({ meals, target, pending }: { meals: Meal[]; target: number; pending?: number }) {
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
      <View style={bar.track}>
        {segments.map((s, i) => (
          <View key={s.meal.id} style={[bar.seg, { left: `${s.start * 100}%`, width: `${s.width * 100}%`, backgroundColor: color.ink }]} />
        ))}
        {pendingSeg ? (
          <View style={[bar.seg, bar.pending, { left: `${pendingSeg.start * 100}%`, width: `${pendingSeg.width * 100}%` }]} />
        ) : null}
        {eaten > target ? <View style={[bar.over, { left: `${targetX * 100}%`, width: `${(1 - targetX) * 100}%` }]} /> : null}
      </View>
      <View style={bar.labels}>
        {segments.map((s) =>
          s.width > 0.17 ? (
            <T
              key={s.meal.id}
              variant="micro"
              tone="soft"
              numberOfLines={1}
              style={[bar.label, { left: `${s.start * 100}%`, width: `${s.width * 100}%` }]}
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
  track: { height: 14, borderRadius: 3, backgroundColor: color.sunk, overflow: 'hidden' },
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

const CONFIDENCE_COPY: Record<Confidence, string> = { high: 'High', medium: 'Medium', low: 'Low' };

/**
 * The signature element: a nutrition estimate set in the grammar of the printed Nutrition Facts
 * label (heavy rules, a bold calorie line, ruled macro rows), but honest that it is an estimate.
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
  return (
    <View style={panel.box} testID={testID}>
      <T variant="headline" weight="black" style={panel.title}>
        {title}
      </T>
      <View style={panel.heavy} />
      <View style={panel.kcalRow}>
        <T variant="headline" weight="heavy">
          Calories
        </T>
        <T variant="display" weight="black" numeric accessibilityLabel={`${formatKcal(totals.kcal)} calories`}>
          {formatKcal(totals.kcal)}
        </T>
      </View>
      <View style={panel.medium} />
      <T variant="micro" weight="bold" align="right" style={panel.colHead}>
        % of your day
      </T>
      {MACROS.map((m) => {
        const pct = Math.round((totals[m] / Math.max(1, targets[m])) * 100);
        return (
          <View key={m} style={panel.row}>
            <T weight="heavy">{MACRO_LABEL[m]} </T>
            <T numeric style={{ flex: 1 }}>
              {Math.round(totals[m])} g
            </T>
            <T numeric weight="heavy" tone={pct > 100 ? 'over' : 'ink'}>
              {pct}%
            </T>
          </View>
        );
      })}
      <View style={panel.heavySmall} />
      <T variant="caption" tone="soft">
        <T variant="caption" weight="bold">
          Confidence: {CONFIDENCE_COPY[confidence]}.
        </T>{' '}
        {note ?? 'Estimated from your photo. Check portions before you log.'}
      </T>
    </View>
  );
}

const panel = StyleSheet.create({
  box: {
    borderWidth: 1.5,
    borderColor: color.ink,
    borderRadius: radius.label,
    padding: space.md,
    paddingTop: space.sm,
    backgroundColor: color.surface,
  },
  title: { letterSpacing: -0.8 },
  heavy: { height: 8, backgroundColor: color.ink, marginTop: space.xs, marginBottom: space.xs },
  kcalRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  medium: { height: 4, backgroundColor: color.ink, marginTop: space.xs },
  colHead: { paddingVertical: space.xs, borderBottomWidth: 1, borderBottomColor: color.ink },
  row: { flexDirection: 'row', alignItems: 'baseline', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: color.ink },
  heavySmall: { height: 6, backgroundColor: color.ink, marginTop: -1, marginBottom: space.sm },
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
