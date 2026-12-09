import { router } from 'expo-router';
import { Apple, Check, ChevronDown, Clock, Moon, Plus, ShoppingBasket, Sparkles, Sun, Sunrise } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTargets } from '@/data/hooks';
import { useApp } from '@/data/store';
import { addMacros, formatKcal, MACRO_LABEL, MACROS, slotForHour, SLOT_LABEL, ZERO } from '@/domain/nutrition';
import { dayKey, formatQuantity, shoppingList } from '@/domain/progress';
import type { MealSlot, PlannedMeal } from '@/domain/types';
import { now } from '@/lib/clock';
import { newId } from '@/lib/id';
import { ai, AiError } from '@/services/ai';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { listLayout } from '@/ui/motion';
import { Press } from '@/ui/Press';
import { Skeleton } from '@/ui/Skeleton';
import { T } from '@/ui/Text';
import { color, gutter, macroColor, macroTint, radius, space } from '@/theme/tokens';

const AISLE: Record<string, string> = {
  produce: 'Produce',
  protein: 'Meat and fish',
  dairy: 'Dairy and eggs',
  grains: 'Bread and grains',
  pantry: 'Pantry',
  frozen: 'Frozen',
};
const SLOT_ICON: Record<MealSlot, { icon: typeof Sun; tint: string; ink: string }> = {
  breakfast: { icon: Sunrise, tint: color.carbsTint, ink: color.caution },
  lunch: { icon: Sun, tint: color.fatTint, ink: color.onTrack },
  snack: { icon: Apple, tint: color.proteinTint, ink: color.protein },
  dinner: { icon: Moon, tint: '#E7E3EC', ink: color.ink },
};

function PlannedCard({ meal, onLog }: { meal: PlannedMeal; onLog: () => void }) {
  const [open, setOpen] = useState(false);
  const { icon: Icon, tint, ink } = SLOT_ICON[meal.slot];
  return (
    <Animated.View layout={listLayout} style={styles.mealCard}>
      <Press
        onPress={() => setOpen((o) => !o)}
        style={styles.mealHead}
        accessibilityLabel={`${meal.title}. ${open ? 'Hide' : 'Show'} ingredients`}
        accessibilityState={{ expanded: open }}
        scaleTo={0.99}
      >
        <View style={[styles.slotTile, { backgroundColor: tint }]}>
          <Icon size={22} color={ink} strokeWidth={2} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T variant="micro" weight="semibold" tone="soft">
              {SLOT_LABEL[meal.slot]}
            </T>
            <Clock size={11} color={color.inkSoft} />
            <T variant="micro" weight="semibold" tone="soft" numeric>
              {meal.minutes} min
            </T>
          </View>
          <T weight="bold" numberOfLines={2}>
            {meal.title}
          </T>
          <View style={styles.chips}>
            {MACROS.map((m) => (
              <View key={m} style={[styles.chip, { backgroundColor: macroTint[m] }]}>
                <View style={[styles.dot, { backgroundColor: macroColor[m] }]} />
                <T variant="micro" weight="bold" numeric>
                  {meal.macros[m]}g
                </T>
              </View>
            ))}
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', gap: space.sm }}>
          <View style={{ alignItems: 'flex-end' }}>
            <T variant="title" weight="heavy" numeric>
              {formatKcal(meal.macros.kcal)}
            </T>
            <T variant="micro" tone="soft">
              kcal
            </T>
          </View>
          <ChevronDown size={18} color={color.inkSoft} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
        </View>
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
          <Press onPress={onLog} style={styles.logIt} accessibilityLabel={`Log ${meal.title}`} haptic>
            <Plus size={15} color={color.onInk} strokeWidth={2.6} />
            <T variant="caption" weight="bold" tone="onInk">
              Log this meal
            </T>
          </Press>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

export default function PlanScreen() {
  const insets = useSafeAreaInsets();
  const { plan, tier, setPlan, countUsage, demo, saveMeal } = useApp();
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
  const itemCount = list.reduce((n, g) => n + g.lines.length, 0);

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

  const logPlanned = (meal: PlannedMeal) => {
    const at = now();
    saveMeal({
      id: newId(),
      slot: slotForHour(at.getHours() + at.getMinutes() / 60),
      title: meal.title,
      loggedAt: at.toISOString(),
      source: 'plan',
      items: [{ id: newId(), name: meal.title, portion: '1 serving', grams: 0, macros: meal.macros, confidence: 'high' }],
      updatedAt: at.toISOString(),
    });
    router.navigate('/');
  };

  return (
    <ScrollView
      style={{ backgroundColor: color.ground }}
      contentContainerStyle={{ paddingTop: insets.top + space.md, paddingBottom: space.xxxl }}
      stickyHeaderIndices={[1]}
    >
      <View style={[styles.pad, { gap: 2 }]}>
        <T variant="headline" weight="heavy">
          Meal plan
        </T>
        <T tone="soft" numeric>
          Built around {formatKcal(targets.kcal)} kcal and {targets.protein} g protein a day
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
              <T variant="caption" weight="bold" tone={tab === t ? 'ink' : 'soft'}>
                {t === 'meals' ? 'Meals' : `Shopping list${itemCount ? ` (${itemCount})` : ''}`}
              </T>
            </Press>
          ))}
        </View>
      </View>

      {isSample || !plan ? (
        <View style={[styles.pad, { marginBottom: space.md }]}>
          <View style={styles.sample}>
            <View style={styles.sampleIcon}>
              <Sparkles size={18} color={color.caution} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="caption" weight="bold">
                {plan ? 'This is a sample week' : 'No plan yet'}
              </T>
              <T variant="micro" tone="soft">
                Pro builds one around your targets and tastes.
              </T>
            </View>
            <Press onPress={generate} style={styles.buildPill} accessibilityLabel="Build my plan" testID="build-plan">
              <T variant="caption" weight="bold" tone="onInk">
                Build mine
              </T>
            </Press>
          </View>
        </View>
      ) : null}

      {state === 'generating' ? (
        <View style={[styles.pad, { gap: space.md }]} testID="plan-generating">
          <T weight="semibold">Building seven days of meals…</T>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} height={92} radius={radius.card} />
          ))}
        </View>
      ) : state === 'error' ? (
        <View style={styles.pad}>
          <Card style={{ gap: space.md }}>
            <T variant="title" weight="heavy">
              The plan didn’t come through
            </T>
            <T tone="soft">Your current plan is unchanged. Check your connection and try again.</T>
            <Button label="Try again" onPress={generate} />
          </Card>
        </View>
      ) : !plan ? null : tab === 'meals' && day ? (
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
                  <T variant="micro" weight="bold" tone={on ? 'onInk' : 'soft'}>
                    {d.date === today ? 'Today' : date.toLocaleDateString('en-US', { weekday: 'short' })}
                  </T>
                  <T variant="title" weight="heavy" tone={on ? 'onInk' : 'ink'} numeric>
                    {date.getDate()}
                  </T>
                </Press>
              );
            })}
          </ScrollView>

          <View style={[styles.pad, { gap: space.md }]}>
            <Card style={{ gap: space.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                  <T variant="headline" weight="black" numeric>
                    {formatKcal(dayTotals.kcal)}
                  </T>
                  <T tone="soft" numeric>
                    of {formatKcal(targets.kcal)} kcal
                  </T>
                </View>
                <T variant="caption" weight="bold" tone="soft">
                  {day.meals.length} meals
                </T>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.min(100, (dayTotals.kcal / targets.kcal) * 100)}%` }]} />
              </View>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                {MACROS.map((m) => (
                  <View key={m} style={[styles.macroBox, { backgroundColor: macroTint[m] }]}>
                    <T variant="micro" weight="bold" tone="soft">
                      {MACRO_LABEL[m]}
                    </T>
                    <T weight="heavy" numeric>
                      {Math.round(dayTotals[m])}
                      <T variant="caption" tone="soft">
                        /{targets[m]} g
                      </T>
                    </T>
                  </View>
                ))}
              </View>
            </Card>
            {day.meals.map((m) => (
              <PlannedCard key={`${day.date}-${m.slot}`} meal={m} onLog={() => logPlanned(m)} />
            ))}
          </View>
        </>
      ) : (
        <View style={[styles.pad, { gap: space.md }]} testID="shopping-list">
          <Card style={styles.shopHead}>
            <View style={styles.sampleIcon}>
              <ShoppingBasket size={18} color={color.caution} />
            </View>
            <View style={{ flex: 1 }}>
              <T weight="bold">For the whole week</T>
              <T variant="caption" tone="soft" numeric>
                {checked.length} of {itemCount} in the basket
              </T>
            </View>
          </Card>
          {list.map((group) => (
            <Card key={group.aisle} style={{ paddingVertical: space.sm }}>
              <T variant="caption" weight="bold" tone="soft" style={{ paddingVertical: space.sm }}>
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
            </Card>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: gutter },
  sticky: { backgroundColor: color.ground, paddingHorizontal: gutter, paddingVertical: space.md },
  segment: { flexDirection: 'row', backgroundColor: color.sunk, borderRadius: radius.control, padding: 3 },
  segmentItem: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  segmentOn: { backgroundColor: color.surface },
  sample: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.card,
  },
  sampleIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.carbsTint, alignItems: 'center', justifyContent: 'center' },
  buildPill: { height: 34, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: color.ink, justifyContent: 'center' },
  days: { paddingHorizontal: gutter, gap: space.sm, paddingBottom: space.md },
  day: { width: 54, height: 66, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: color.surface },
  dayOn: { backgroundColor: color.ink },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: color.sunk, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4, backgroundColor: color.ink },
  macroBox: { flex: 1, borderRadius: radius.control, padding: space.md, gap: 2 },
  mealCard: { backgroundColor: color.surface, borderRadius: radius.card, overflow: 'hidden' },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  slotTile: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', gap: 6, marginTop: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 22, paddingHorizontal: 7, borderRadius: radius.pill },
  dot: { width: 6, height: 6, borderRadius: 3 },
  ingredients: {
    marginHorizontal: space.md,
    marginBottom: space.md,
    padding: space.md,
    borderRadius: radius.control,
    backgroundColor: color.ground,
    gap: 8,
  },
  ingredient: { flexDirection: 'row', justifyContent: 'space-between' },
  logIt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: radius.control,
    backgroundColor: color.ink,
    marginTop: space.xs,
  },
  shopHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: color.inkFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: color.ink, borderColor: color.ink },
  struck: { textDecorationLine: 'line-through' },
});
