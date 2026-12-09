import { router } from 'expo-router';
import { Check, ChevronDown, Clock, Sparkles } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTargets } from '@/data/hooks';
import { useApp } from '@/data/store';
import { addMacros, formatKcal, SLOT_LABEL, ZERO } from '@/domain/nutrition';
import { dayKey, formatQuantity, shoppingList } from '@/domain/progress';
import type { PlannedMeal } from '@/domain/types';
import { now } from '@/lib/clock';
import { newId } from '@/lib/id';
import { ai, AiError } from '@/services/ai';
import { Button } from '@/ui/Button';
import { Skeleton } from '@/ui/Skeleton';
import { Press } from '@/ui/Press';
import { listLayout } from '@/ui/motion';
import { T } from '@/ui/Text';
import { color, gutter, radius, space } from '@/theme/tokens';

const AISLE: Record<string, string> = {
  produce: 'Produce',
  protein: 'Meat and fish',
  dairy: 'Dairy and eggs',
  grains: 'Bread and grains',
  pantry: 'Pantry',
  frozen: 'Frozen',
};

function PlannedRow({ meal }: { meal: PlannedMeal }) {
  const [open, setOpen] = useState(false);
  return (
    <Animated.View layout={listLayout} style={styles.meal}>
      <Press
        onPress={() => setOpen((o) => !o)}
        style={styles.mealHead}
        accessibilityLabel={`${meal.title}. ${open ? 'Hide' : 'Show'} ingredients`}
        accessibilityState={{ expanded: open }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="caption" tone="soft">
            {SLOT_LABEL[meal.slot]}
          </T>
          <T weight="semibold">{meal.title}</T>
          <View style={styles.meta}>
            <Clock size={13} color={color.inkSoft} />
            <T variant="caption" tone="soft" numeric>
              {meal.minutes} min{'    '}P {meal.macros.protein} g{'   '}C {meal.macros.carbs} g{'   '}F {meal.macros.fat} g
            </T>
          </View>
        </View>
        <T variant="title" weight="heavy" numeric>
          {formatKcal(meal.macros.kcal)}
        </T>
        <ChevronDown size={18} color={color.inkSoft} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Press>
      {open ? (
        <Animated.View entering={FadeIn.duration(180)} style={styles.ingredients}>
          {meal.ingredients.map((i) => (
            <View key={i.name} style={styles.ingredient}>
              <T variant="caption">{i.name}</T>
              <T variant="caption" tone="soft" numeric>
                {formatQuantity(i)}
              </T>
            </View>
          ))}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

export default function PlanScreen() {
  const insets = useSafeAreaInsets();
  const { plan, tier, setPlan, countUsage, demo } = useApp();
  const targets = useTargets();
  const [tab, setTab] = useState<'meals' | 'shop'>('meals');
  const [dayIndex, setDayIndex] = useState(0);
  const [checked, setChecked] = useState<string[]>([]);
  const [state, setState] = useState<'idle' | 'generating' | 'error'>('idle');
  const today = dayKey(now());
  const isSample = plan?.id === 'demo-plan' || (demo && tier === 'free');

  const day = plan?.days[dayIndex];
  const dayTotals = useMemo(() => (day ? day.meals.reduce((s, m) => addMacros(s, m.macros), ZERO) : ZERO), [day]);
  const list = useMemo(() => (plan ? shoppingList(plan) : []), [plan]);

  const generate = async () => {
    if (tier !== 'pro') {
      router.push('/paywall');
      return;
    }
    setState('generating');
    try {
      const out = await ai.mealPlan({ targets, preferences: '' });
      setPlan({
        id: newId(),
        createdAt: now().toISOString(),
        days: out.days.map((d, i) => ({ date: dayKey(new Date(now().getTime() + i * 86_400_000)), meals: d.meals })),
      });
      countUsage('plan');
      setDayIndex(0);
      setState('idle');
    } catch (e) {
      setState(e instanceof AiError && e.code === 'quota' ? 'idle' : 'error');
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: color.surface }}
      contentContainerStyle={{ paddingTop: insets.top + space.md, paddingBottom: space.xxxl }}
      stickyHeaderIndices={[1]}
    >
      <View style={[styles.pad, { gap: space.xs }]}>
        <T variant="headline" weight="heavy">
          Plan
        </T>
        <T tone="soft">
          Seven days built around {formatKcal(targets.kcal)} kcal and {targets.protein} g of protein.
        </T>
      </View>

      <View style={styles.sticky}>
        <View style={styles.segment}>
          {(['meals', 'shop'] as const).map((t) => (
            <Press
              key={t}
              onPress={() => setTab(t)}
              style={[styles.segmentItem, tab === t && styles.segmentOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t }}
              testID={`plan-${t}`}
            >
              <T variant="caption" weight="bold" tone={tab === t ? 'onInk' : 'ink'}>
                {t === 'meals' ? 'Meals' : 'Shopping list'}
              </T>
            </Press>
          ))}
        </View>
      </View>

      {isSample || !plan ? (
        <View style={styles.sample}>
          <Sparkles size={18} color={color.caution} />
          <View style={{ flex: 1, gap: space.sm }}>
            <T variant="caption">
              {plan ? 'This is a sample week. ' : ''}Pro builds a plan around your targets and what you like to eat, with one shopping list
              for the week.
            </T>
            <Press onPress={generate} accessibilityLabel="Build my plan" testID="build-plan">
              <T variant="caption" weight="bold" style={{ textDecorationLine: 'underline' }}>
                Build my plan
              </T>
            </Press>
          </View>
        </View>
      ) : null}

      {state === 'generating' ? (
        <View style={[styles.pad, { gap: space.lg, marginTop: space.xl }]} testID="plan-generating">
          <T weight="semibold">Building seven days of meals…</T>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} height={64} />
          ))}
        </View>
      ) : state === 'error' ? (
        <View style={[styles.pad, { gap: space.md, marginTop: space.xl }]}>
          <T variant="title" weight="heavy">
            The plan didn’t come through
          </T>
          <T tone="soft">Your current plan is unchanged. Check your connection and try again.</T>
          <Button label="Try again" onPress={generate} />
        </View>
      ) : !plan ? (
        <View style={[styles.pad, { gap: space.md, marginTop: space.xxl }]}>
          <T variant="title" weight="heavy">
            No plan yet
          </T>
          <T tone="soft">Tell Plateful what you like and it will fill a week of meals that hit your numbers.</T>
          <Button label="Build my plan" icon={Sparkles} onPress={generate} />
        </View>
      ) : tab === 'meals' && day ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
            {plan.days.map((d, i) => {
              const date = new Date(`${d.date}T12:00:00`);
              const on = i === dayIndex;
              return (
                <Press
                  key={d.date}
                  onPress={() => setDayIndex(i)}
                  style={[styles.day, on && styles.dayOn]}
                  accessibilityLabel={date.toDateString()}
                  accessibilityState={{ selected: on }}
                  testID={`plan-day-${i}`}
                >
                  <T variant="micro" weight="semibold" tone={on ? 'onInk' : 'soft'}>
                    {d.date === today ? 'Today' : date.toLocaleDateString('en-US', { weekday: 'short' })}
                  </T>
                  <T variant="title" weight="heavy" tone={on ? 'onInk' : 'ink'} numeric>
                    {date.getDate()}
                  </T>
                </Press>
              );
            })}
          </ScrollView>
          <View style={[styles.pad, styles.dayTotals]}>
            <T weight="bold" numeric>
              {formatKcal(dayTotals.kcal)} kcal
            </T>
            <T tone="soft" numeric>
              {'  '}of {formatKcal(targets.kcal)}, {Math.round(dayTotals.protein)} g protein
            </T>
          </View>
          <View style={styles.pad}>
            {day.meals.map((m) => (
              <PlannedRow key={`${day.date}-${m.slot}`} meal={m} />
            ))}
          </View>
        </>
      ) : (
        <View style={[styles.pad, { marginTop: space.lg }]} testID="shopping-list">
          {list.map((group) => (
            <View key={group.aisle} style={{ marginBottom: space.xl }}>
              <T weight="heavy" style={styles.aisle}>
                {AISLE[group.aisle]}
              </T>
              {group.lines.map((line) => {
                const key = `${line.name}|${line.unit}`;
                const done = checked.includes(key);
                return (
                  <Press
                    key={key}
                    onPress={() => setChecked((c) => (done ? c.filter((k) => k !== key) : [...c, key]))}
                    style={styles.line}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: done }}
                    aria-checked={done}
                    accessibilityLabel={`${line.name}, ${formatQuantity(line)}`}
                    scaleTo={0.99}
                  >
                    <View style={[styles.box, done && styles.boxOn]}>
                      {done ? <Check size={14} color={color.onInk} strokeWidth={3} /> : null}
                    </View>
                    <T style={[{ flex: 1 }, done && styles.struck]} tone={done ? 'faint' : 'ink'}>
                      {line.name}
                    </T>
                    <T tone="soft" numeric>
                      {formatQuantity(line)}
                    </T>
                  </Press>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: gutter },
  sticky: { backgroundColor: color.surface, paddingHorizontal: gutter, paddingVertical: space.md },
  segment: { flexDirection: 'row', backgroundColor: color.ground, borderRadius: radius.control, padding: 3 },
  segmentItem: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  segmentOn: { backgroundColor: color.ink },
  sample: {
    flexDirection: 'row',
    gap: space.md,
    marginHorizontal: gutter,
    padding: space.md,
    backgroundColor: color.carbsTint,
    borderRadius: radius.control,
  },
  days: { paddingHorizontal: gutter, gap: space.sm, paddingTop: space.lg },
  day: {
    width: 52,
    height: 62,
    borderRadius: radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderWidth: 1.5,
    borderColor: color.rule,
  },
  dayOn: { backgroundColor: color.ink, borderColor: color.ink },
  dayTotals: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: space.lg,
    paddingBottom: space.sm,
    borderBottomWidth: 1.5,
    borderBottomColor: color.ink,
  },
  meal: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.rule },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  ingredients: {
    paddingBottom: space.md,
    paddingLeft: space.md,
    borderLeftWidth: 2,
    borderLeftColor: color.highlight,
    marginBottom: space.md,
    gap: 6,
  },
  ingredient: { flexDirection: 'row', justifyContent: 'space-between' },
  aisle: { paddingBottom: space.xs, borderBottomWidth: 1.5, borderBottomColor: color.ink, marginBottom: space.xs },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: color.ink },
  struck: { textDecorationLine: 'line-through' },
});
