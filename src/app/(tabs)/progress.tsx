import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUp, Drumstick, Flame, Plus, Scale, TrendingDown, TrendingUp, Utensils } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTargets } from '@/data/hooks';
import { mealsOn, useApp } from '@/data/store';
import { dayTotal, formatKcal } from '@/domain/nutrition';
import { addDays, dayKey, loggingStreak, weeklyChange, weightTrend } from '@/domain/progress';
import { now } from '@/lib/clock';
import { CalorieBars, WeightChart } from '@/ui/charts';
import { Press } from '@/ui/Press';
import { HeaderWash, IconDot, Segmented, TAB_BAR_SPACE } from '@/ui/soft';
import { T } from '@/ui/Text';
import { color, gutter, radius, space, wash } from '@/theme/tokens';

type Range = 'week' | 'month' | 'quarter';
const RANGES: { id: Range; label: string; days: number }[] = [
  { id: 'week', label: 'Week', days: 7 },
  { id: 'month', label: 'Month', days: 30 },
  { id: 'quarter', label: '3 months', days: 90 },
];

function Tile({
  icon,
  tint,
  ink,
  value,
  label,
  note,
  noteTone,
}: {
  icon: typeof Scale;
  tint: string;
  ink: string;
  value: string;
  label: string;
  note?: string;
  noteTone?: 'onTrack' | 'over' | 'soft';
}) {
  return (
    <View style={styles.tile}>
      <IconDot icon={icon} tint={tint} ink={ink} size={36} />
      <View style={{ flex: 1 }}>
        <T weight="semibold" numeric>
          {value}
        </T>
        <T variant="micro" tone="soft" numberOfLines={2}>
          {label}
          {note ? (
            <T variant="micro" weight="medium" tone={noteTone ?? 'soft'}>
              {' '}
              {note}
            </T>
          ) : null}
        </T>
      </View>
    </View>
  );
}

export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const { weighIns, meals, profile } = useApp();
  const targets = useTargets();
  const today = dayKey(now());
  const [range, setRange] = useState<Range>('week');
  const days = RANGES.find((r) => r.id === range)!.days;

  const trend = useMemo(() => weightTrend(weighIns.filter((w) => w.date > addDays(today, -Math.max(days, 14)))), [weighIns, today, days]);
  const rate = weeklyChange(weightTrend(weighIns.filter((w) => w.date > addDays(today, -42))));
  const latest = trend[trend.length - 1];

  const period = useMemo(() => {
    const keys = Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
    const totals = keys.map((d) => ({ date: d, totals: dayTotal(mealsOn(meals, d)) }));
    const complete = totals.filter((t) => t.date !== today && t.totals.kcal > 0);
    const avg = (key: 'kcal' | 'protein') => (complete.length ? complete.reduce((s, t) => s + t.totals[key], 0) / complete.length : 0);
    return {
      bars: totals.map((t) => ({
        label: new Date(`${t.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'narrow' }),
        kcal: t.totals.kcal,
        today: t.date === today,
      })),
      avgKcal: avg('kcal'),
      avgProtein: avg('protein'),
      logged: totals.filter((t) => t.totals.kcal > 0).length,
      first: keys[0]!,
    };
  }, [meals, today, days]);

  const streak = loggingStreak(meals, today);
  const lowProteinDays = useMemo(() => {
    const keys = Array.from({ length: 7 }, (_, i) => addDays(today, i - 7));
    return keys.filter((d) => {
      const t = dayTotal(mealsOn(meals, d));
      return t.kcal > 0 && t.protein < targets.protein * 0.9;
    }).length;
  }, [meals, today, targets.protein]);
  const diff = Math.round(period.avgKcal - targets.kcal);
  const rightWay = rate !== null && (profile?.goal === 'lose' ? rate < 0 : profile?.goal === 'gain' ? rate > 0 : Math.abs(rate) < 0.15);
  const weighInCount = weighIns.filter((w) => w.date > addDays(today, -days)).length;
  const firstName = profile?.name ? `, ${profile.name}` : '';
  const insight =
    streak >= 7
      ? `Great consistency${firstName}: ${streak} days logged in a row. ${
          lowProteinDays >= 3
            ? `Protein came in low on ${lowProteinDays} of the last 7 days, so lead tomorrow with a high-protein breakfast.`
            : 'Protein has been on target most days. Keep the same rhythm this week.'
        }`
      : `Log a meal each day this week and I can spot patterns in your protein, calories and weight.`;
  const from = new Date(`${period.first}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const to = new Date(`${today}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return (
    <View style={{ flex: 1, backgroundColor: color.ground }}>
      <HeaderWash height={300} />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + space.lg,
          paddingBottom: TAB_BAR_SPACE,
          paddingHorizontal: gutter,
          gap: space.md,
        }}
      >
        <View style={{ alignItems: 'center', gap: 2 }}>
          <T variant="headline" weight="medium">
            Your progress
          </T>
          <T variant="caption" tone="soft" numeric>
            {from} to {to}
            {streak > 1 ? `, ${streak}-day streak` : ''}
          </T>
        </View>
        <Segmented options={RANGES} value={range} onChange={setRange} testIDPrefix="range" />

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <T variant="caption" tone="soft">
              Avg calories
            </T>
            {period.avgKcal ? (
              <View
                style={[
                  styles.chip,
                  { backgroundColor: Math.abs(diff) <= 100 ? color.proteinTint : diff > 0 ? color.overTint : color.fatTint },
                ]}
              >
                {diff > 0 ? <TrendingUp size={12} color={color.over} /> : <TrendingDown size={12} color={color.onTrack} />}
                <T variant="micro" weight="medium" numeric tone={Math.abs(diff) <= 100 ? 'onTrack' : diff > 0 ? 'over' : 'soft'}>
                  {Math.abs(diff) <= 100 ? 'on target' : diff > 0 ? `${formatKcal(diff)} over target` : `${formatKcal(-diff)} under target`}
                </T>
              </View>
            ) : null}
          </View>
          <T variant="display" weight="black" numeric style={{ marginTop: -4 }}>
            {formatKcal(period.avgKcal)}
          </T>
          <CalorieBars days={period.bars} target={targets.kcal} />
        </View>

        <View style={styles.tiles}>
          <Tile
            icon={Scale}
            tint={color.fatTint}
            ink={color.fat}
            value={rate === null ? '—' : `${rate > 0 ? '+' : ''}${rate.toFixed(2)} kg`}
            label="a week,"
            note={rightWay ? 'on track' : 'steady'}
            noteTone={rightWay ? 'onTrack' : 'soft'}
          />
          <Tile
            icon={Drumstick}
            tint={color.proteinTint}
            ink={color.protein}
            value={`${Math.round(period.avgProtein)} g`}
            label={`avg protein of ${targets.protein}`}
          />
        </View>
        <View style={styles.tiles}>
          <Tile icon={Flame} tint={color.carbsTint} ink={color.caution} value={`${streak} days`} label="logging streak" />
          <Tile icon={Utensils} tint="#EFEAF8" ink="#8E78C8" value={`${period.logged} of ${days}`} label="days logged" />
        </View>

        <View style={styles.coachCard}>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <LinearGradient colors={wash.today} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.orb} />
            <T weight="semibold" tone="onInk">
              AI Coach
            </T>
            <T variant="micro" tone="onInk" style={{ opacity: 0.6 }}>
              Weekly insight
            </T>
          </View>
          <T variant="caption" tone="onInk" style={{ opacity: 0.92, lineHeight: 20 }} testID="weekly-insight">
            {insight}
          </T>
          <View style={styles.coachChips}>
            {['Plan tomorrow', 'Why is my weight steady?', 'High-protein snacks'].map((q) => (
              <Press
                key={q}
                onPress={() => router.push({ pathname: '/coach', params: { ask: q } })}
                style={styles.coachChip}
                accessibilityLabel={`Ask the coach: ${q}`}
              >
                <T variant="micro" weight="medium" tone="onInk">
                  {q}
                </T>
              </Press>
            ))}
          </View>
          <Press onPress={() => router.push('/coach')} style={styles.coachInput} accessibilityLabel="Ask your coach anything">
            <T variant="caption" tone="faint" style={{ flex: 1 }}>
              Ask your coach anything…
            </T>
            <View style={styles.coachSend}>
              <ArrowUp size={14} color={color.onInk} strokeWidth={2.4} />
            </View>
          </Press>
        </View>

        <View style={styles.card} testID="weight-section">
          <View style={styles.rowBetween}>
            <View>
              <T variant="caption" tone="soft">
                Weight trend
              </T>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                <T variant="display" weight="black" numeric style={{ fontSize: 34, lineHeight: 40 }}>
                  {latest ? latest.trend.toFixed(1) : '—'}
                </T>
                <T tone="soft">kg</T>
              </View>
            </View>
            <Press onPress={() => router.push('/weigh-in')} style={styles.addPill} accessibilityLabel="Log weigh-in" testID="log-weigh-in">
              <Plus size={14} color={color.onInk} strokeWidth={2.4} />
              <T variant="caption" weight="medium" tone="onInk">
                Weigh-in
              </T>
            </Press>
          </View>
          <WeightChart points={trend} />
          <T variant="micro" tone="soft" numeric>
            {weighInCount} weigh-ins. Last one {latest ? `${latest.kg.toFixed(1)} kg` : '—'}. The line smooths out water and salt.
          </T>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  coachCard: { backgroundColor: color.ink, borderRadius: radius.hero, padding: space.lg, gap: space.md },
  orb: { width: 34, height: 34, borderRadius: 17, marginBottom: 2 },
  coachChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  coachChip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
  },
  coachInput: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingLeft: 16,
    paddingRight: 5,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
  },
  coachSend: { width: 34, height: 34, borderRadius: 17, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg, gap: space.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 10, borderRadius: radius.pill },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.md,
  },
  addPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: color.primary,
  },
});
