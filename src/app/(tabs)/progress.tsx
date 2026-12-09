import { router } from 'expo-router';
import { Scale } from 'lucide-react-native';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTargets } from '@/data/hooks';
import { mealsOn, useApp } from '@/data/store';
import { dayTotal, formatKcal, MACROS } from '@/domain/nutrition';
import { addDays, dayKey, loggingStreak, weeklyChange, weightTrend } from '@/domain/progress';
import { now } from '@/lib/clock';
import { Button } from '@/ui/Button';
import { CalorieWeek, StreakGrid, WeightChart } from '@/ui/charts';
import { MacroMeter } from '@/ui/nutrition';
import { T } from '@/ui/Text';
import { color, gutter, space } from '@/theme/tokens';

function Section({ title, aside, children, testID }: { title: string; aside?: string; children: React.ReactNode; testID?: string }) {
  return (
    <View style={styles.section} testID={testID}>
      <View style={styles.sectionHead}>
        <T variant="title" weight="heavy">
          {title}
        </T>
        {aside ? (
          <T variant="caption" tone="soft" numeric>
            {aside}
          </T>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const { weighIns, meals, profile } = useApp();
  const targets = useTargets();
  const today = dayKey(now());

  const trend = useMemo(() => weightTrend(weighIns.filter((w) => w.date >= addDays(today, -41))), [weighIns, today]);
  const rate = weeklyChange(trend);
  const latest = trend[trend.length - 1];

  const week = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const totals = days.map((d) => ({ date: d, totals: dayTotal(mealsOn(meals, d)) }));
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

  const losing = profile?.goal === 'lose';
  const rateTone = rate === null ? 'soft' : (losing ? rate < 0 : rate > 0) || profile?.goal === 'maintain' ? 'onTrack' : 'soft';
  const diff = Math.round(week.avg.kcal - targets.kcal);

  return (
    <ScrollView
      style={{ backgroundColor: color.surface }}
      contentContainerStyle={{ paddingTop: insets.top + space.md, paddingBottom: space.xxxl }}
    >
      <View style={{ paddingHorizontal: gutter }}>
        <T variant="headline" weight="heavy">
          Progress
        </T>
      </View>

      <Section title="Weight" aside={latest ? `Last weigh-in ${latest.kg.toFixed(1)} kg` : undefined} testID="weight-section">
        {latest ? (
          <View style={styles.weightHead}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <T variant="display" weight="black" numeric>
                {latest.trend.toFixed(1)}
              </T>
              <T variant="bodyLarge" tone="soft">
                kg trend
              </T>
            </View>
            {rate !== null ? (
              <T weight="semibold" tone={rateTone}>
                {rate === 0 ? 'Holding steady' : `${rate > 0 ? 'Up' : 'Down'} ${Math.abs(rate).toFixed(2)} kg a week`} over the last 2 weeks
              </T>
            ) : null}
          </View>
        ) : null}
        <WeightChart points={trend} />
        <T variant="caption" tone="soft">
          Dots are daily weigh-ins. The line smooths out water and salt so you can see the real direction.
        </T>
        <Button label="Log weigh-in" icon={Scale} kind="secondary" onPress={() => router.push('/weigh-in')} testID="log-weigh-in" />
      </Section>

      <Section title="This week" aside={week.days ? `${week.days} full days` : undefined}>
        <View style={{ gap: 2 }}>
          <T variant="title" weight="bold" numeric>
            {formatKcal(week.avg.kcal)} kcal a day on average
          </T>
          {week.days ? (
            <T tone={Math.abs(diff) <= 100 ? 'onTrack' : diff > 0 ? 'over' : 'soft'}>
              {Math.abs(diff) <= 100
                ? 'Right on your target.'
                : diff > 0
                  ? `${formatKcal(diff)} over your target.`
                  : `${formatKcal(-diff)} under your target.`}
            </T>
          ) : null}
        </View>
        <CalorieWeek days={week.bars} target={targets.kcal} />
        <View style={{ gap: space.lg, marginTop: space.sm }}>
          {MACROS.map((m) => (
            <MacroMeter key={m} macro={m} eaten={week.avg[m]} target={targets[m]} />
          ))}
        </View>
        <T variant="caption" tone="soft">
          Daily averages. The dashed line is your {formatKcal(targets.kcal)} kcal target.
        </T>
      </Section>

      <Section title="Logging" aside={streak > 1 ? `${streak}-day streak` : undefined}>
        <StreakGrid days={grid} />
        <T variant="caption" tone="soft">
          The last 5 weeks. A day counts once anything is logged.
        </T>
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: gutter, marginTop: space.xxl, gap: space.md },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingBottom: space.xs,
    borderBottomWidth: 1.5,
    borderBottomColor: color.ink,
  },
  weightHead: { gap: 2 },
});
