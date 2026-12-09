import { router } from 'expo-router';
import { Flame, Plus, TrendingDown, TrendingUp } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTargets } from '@/data/hooks';
import { mealsOn, useApp } from '@/data/store';
import { dayTotal, formatKcal, MACRO_LABEL, MACROS } from '@/domain/nutrition';
import { addDays, dayKey, loggingStreak, weeklyChange, weightTrend } from '@/domain/progress';
import { now } from '@/lib/clock';
import { Card } from '@/ui/Card';
import { CalorieWeek, StreakGrid, WeightChart } from '@/ui/charts';
import { Press } from '@/ui/Press';
import { Ring } from '@/ui/Ring';
import { T } from '@/ui/Text';
import { color, gutter, macroColor, radius, space } from '@/theme/tokens';

const RANGES = [
  { id: '2w', label: '2W', days: 14 },
  { id: '6w', label: '6W', days: 42 },
  { id: '3m', label: '3M', days: 90 },
] as const;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <T variant="micro" weight="semibold" tone="soft">
        {label}
      </T>
      <T weight="heavy" numeric>
        {value}
      </T>
    </View>
  );
}

export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const { weighIns, meals, profile } = useApp();
  const targets = useTargets();
  const today = dayKey(now());
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('6w');
  const days = RANGES.find((r) => r.id === range)!.days;

  const trend = useMemo(() => weightTrend(weighIns.filter((w) => w.date > addDays(today, -days))), [weighIns, today, days]);
  const rate = weeklyChange(weightTrend(weighIns.filter((w) => w.date > addDays(today, -42))));
  const latest = trend[trend.length - 1];
  const first = trend[0];

  const week = useMemo(() => {
    const keys = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const totals = keys.map((d) => ({ date: d, totals: dayTotal(mealsOn(meals, d)) }));
    const complete = totals.filter((t) => t.date !== today && t.totals.kcal > 0);
    const avg = (key: 'kcal' | 'protein' | 'carbs' | 'fat') =>
      complete.length ? complete.reduce((s, t) => s + t.totals[key], 0) / complete.length : 0;
    return {
      bars: totals.map((t) => ({
        label: new Date(`${t.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'narrow' }),
        kcal: t.totals.kcal,
        today: t.date === today,
      })),
      avg: { kcal: avg('kcal'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat') },
      days: complete.length,
    };
  }, [meals, today]);

  const streak = loggingStreak(meals, today);
  const grid = useMemo(() => {
    const logged = new Set(meals.map((m) => dayKey(new Date(m.loggedAt))));
    return Array.from({ length: 35 }, (_, i) => {
      const date = addDays(today, i - 34);
      return { date, logged: logged.has(date), today: date === today };
    });
  }, [meals, today]);
  const loggedDays = grid.filter((g) => g.logged).length;

  const goingRightWay =
    rate !== null && (profile?.goal === 'lose' ? rate < 0 : profile?.goal === 'gain' ? rate > 0 : Math.abs(rate) < 0.15);
  const diff = Math.round(week.avg.kcal - targets.kcal);
  const RateIcon = rate !== null && rate > 0 ? TrendingUp : TrendingDown;

  return (
    <ScrollView
      style={{ backgroundColor: color.ground }}
      contentContainerStyle={{ paddingTop: insets.top + space.md, paddingBottom: space.xxxl, paddingHorizontal: gutter, gap: space.md }}
    >
      <T variant="headline" weight="heavy">
        Progress
      </T>

      <Card style={{ gap: space.md }} testID="weight-section">
        <View style={styles.rowBetween}>
          <T variant="caption" weight="bold" tone="soft">
            Weight trend
          </T>
          <Press onPress={() => router.push('/weigh-in')} style={styles.addPill} accessibilityLabel="Log weigh-in" testID="log-weigh-in">
            <Plus size={14} color={color.onInk} strokeWidth={2.6} />
            <T variant="caption" weight="bold" tone="onInk">
              Weigh-in
            </T>
          </Press>
        </View>
        {latest ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.md, flexWrap: 'wrap' }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
              <T variant="display" weight="black" numeric>
                {latest.trend.toFixed(1)}
              </T>
              <T variant="bodyLarge" weight="semibold" tone="soft">
                kg
              </T>
            </View>
            {rate !== null ? (
              <View style={[styles.rateChip, { backgroundColor: goingRightWay ? color.fatTint : color.ground }]}>
                <RateIcon size={15} color={goingRightWay ? color.onTrack : color.inkSoft} strokeWidth={2.4} />
                <T variant="caption" weight="bold" tone={goingRightWay ? 'onTrack' : 'soft'} numeric>
                  {Math.abs(rate).toFixed(2)} kg a week
                </T>
              </View>
            ) : null}
          </View>
        ) : null}
        <WeightChart points={trend} height={170} />
        <View style={styles.segment}>
          {RANGES.map((r) => (
            <Press
              key={r.id}
              onPress={() => setRange(r.id)}
              style={[styles.segmentItem, range === r.id && styles.segmentOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: range === r.id }}
            >
              <T variant="caption" weight="bold" tone={range === r.id ? 'ink' : 'soft'}>
                {r.label}
              </T>
            </Press>
          ))}
        </View>
        {latest && first ? (
          <View style={styles.stats}>
            <Stat label="Start" value={`${first.trend.toFixed(1)} kg`} />
            <Stat label="Change" value={`${latest.trend - first.trend > 0 ? '+' : ''}${(latest.trend - first.trend).toFixed(1)} kg`} />
            <Stat label="Last weigh-in" value={`${latest.kg.toFixed(1)} kg`} />
          </View>
        ) : null}
        <T variant="micro" tone="soft">
          The line smooths out water and salt; dots are daily weigh-ins.
        </T>
      </Card>

      <Card style={{ gap: space.md }}>
        <View style={styles.rowBetween}>
          <T variant="caption" weight="bold" tone="soft">
            This week
          </T>
          {week.days ? (
            <View
              style={[
                styles.rateChip,
                { backgroundColor: Math.abs(diff) <= 100 ? color.fatTint : diff > 0 ? color.proteinTint : color.ground },
              ]}
            >
              <T variant="caption" weight="bold" numeric tone={Math.abs(diff) <= 100 ? 'onTrack' : diff > 0 ? 'over' : 'soft'}>
                {Math.abs(diff) <= 100 ? 'On target' : diff > 0 ? `${formatKcal(diff)} over` : `${formatKcal(-diff)} under`}
              </T>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <T variant="headline" weight="black" numeric>
            {formatKcal(week.avg.kcal)}
          </T>
          <T tone="soft">kcal a day on average</T>
        </View>
        <CalorieWeek days={week.bars} target={targets.kcal} height={150} />
        <View style={styles.rings}>
          {MACROS.map((m) => (
            <View
              key={m}
              style={styles.ringCell}
              accessible
              accessibilityLabel={`${MACRO_LABEL[m]} average ${Math.round(week.avg[m])} of ${targets[m]} grams`}
            >
              <Ring size={62} stroke={6} value={week.avg[m] / targets[m]} color={macroColor[m]} track={color.sunk}>
                <T variant="caption" weight="heavy" numeric>
                  {Math.round((week.avg[m] / targets[m]) * 100)}%
                </T>
              </Ring>
              <T variant="caption" weight="bold">
                {MACRO_LABEL[m]}
              </T>
              <T variant="micro" tone="soft" numeric>
                {Math.round(week.avg[m])} of {targets[m]} g
              </T>
            </View>
          ))}
        </View>
      </Card>

      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={styles.flame}>
            <Flame size={22} color={color.highlight} fill={color.highlight} />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="title" weight="heavy" numeric>
              {streak > 0 ? `${streak}-day streak` : 'Start a streak today'}
            </T>
            <T variant="caption" tone="soft" numeric>
              {loggedDays} of the last 35 days logged
            </T>
          </View>
        </View>
        <StreakGrid days={grid} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: color.ink,
  },
  rateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    marginBottom: 8,
  },
  segment: { flexDirection: 'row', backgroundColor: color.ground, borderRadius: radius.control, padding: 3 },
  segmentItem: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  segmentOn: { backgroundColor: color.surface },
  stats: { flexDirection: 'row', gap: space.sm },
  stat: { flex: 1, backgroundColor: color.ground, borderRadius: radius.control, padding: space.md, gap: 2 },
  rings: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
  },
  ringCell: { flex: 1, alignItems: 'center', gap: 4 },
  flame: { width: 48, height: 48, borderRadius: 24, backgroundColor: color.carbsTint, alignItems: 'center', justifyContent: 'center' },
});
