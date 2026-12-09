import { router } from 'expo-router';
import { Barcode, ChevronRight, Flame, PenLine, Plus, ScanLine, Settings2 } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDay } from '@/data/hooks';
import { useApp } from '@/data/store';
import { formatKcal, MACROS, mealTotal, slotForHour, SLOT_LABEL } from '@/domain/nutrition';
import type { Meal, MealSlot } from '@/domain/types';
import { now } from '@/lib/clock';
import { MacroMeter, MealPhoto, PlateBar, Ticker } from '@/ui/nutrition';
import { Press } from '@/ui/Press';
import { T, Voice } from '@/ui/Text';
import { WaterRow } from '@/ui/WaterRow';
import { color, gutter, radius, space } from '@/theme/tokens';

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function MealRow({ meal }: { meal: Meal }) {
  const total = mealTotal(meal);
  const SourceIcon = meal.source === 'barcode' ? Barcode : PenLine;
  return (
    <Press
      testID={`meal-${meal.slot}`}
      onPress={() => router.push(`/meal/${meal.id}`)}
      style={styles.mealRow}
      accessibilityLabel={`${SLOT_LABEL[meal.slot]}, ${meal.title}, ${total.kcal} calories`}
    >
      <View style={styles.thumb}>
        {meal.photo ? (
          <MealPhoto photo={meal.photo} style={StyleSheet.absoluteFill} />
        ) : (
          <SourceIcon size={20} color={color.inkSoft} strokeWidth={1.8} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="caption" tone="soft">
          {SLOT_LABEL[meal.slot]}, {time(meal.loggedAt)}
        </T>
        <T weight="semibold" numberOfLines={1}>
          {meal.title}
        </T>
        <T variant="caption" tone="soft" numeric>
          P {total.protein} g C {total.carbs} g F {total.fat} g
        </T>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <T variant="title" weight="heavy" numeric>
          {formatKcal(total.kcal)}
        </T>
        <T variant="micro" tone="faint">
          kcal
        </T>
      </View>
    </Press>
  );
}

/** The next meal slot with nothing in it is an invitation, not an empty hole. */
function NextMealPrompt({ slot }: { slot: MealSlot }) {
  const actions = [
    { label: 'Scan', icon: ScanLine, href: '/scan' as const, ink: true },
    { label: 'Describe', icon: PenLine, href: '/describe' as const, ink: false },
    { label: 'Barcode', icon: Barcode, href: '/barcode' as const, ink: false },
  ];
  return (
    <View style={styles.prompt} testID="next-meal">
      <View style={styles.promptHead}>
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Plus size={20} color={color.inkSoft} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="caption" tone="soft">
            {SLOT_LABEL[slot]}
          </T>
          <T weight="semibold">Nothing logged yet</T>
        </View>
      </View>
      <View style={styles.promptActions}>
        {actions.map(({ label, icon: Icon, href, ink }) => (
          <Press
            key={label}
            onPress={() => router.push(href)}
            style={[styles.action, ink && styles.actionInk]}
            accessibilityLabel={`${label} ${SLOT_LABEL[slot].toLowerCase()}`}
            testID={`next-${label.toLowerCase()}`}
          >
            <Icon size={16} color={ink ? color.onInk : color.ink} strokeWidth={2} />
            <T variant="caption" weight="semibold" tone={ink ? 'onInk' : 'ink'}>
              {label}
            </T>
          </Press>
        ))}
      </View>
    </View>
  );
}

function coachLine(remaining: number, proteinLeft: number): string {
  if (remaining < 0) return `You're ${formatKcal(-remaining)} kcal over today. One day doesn't move the trend; tomorrow starts fresh.`;
  if (proteinLeft > 30)
    return `Protein is the one to watch tonight: ${Math.round(proteinLeft)} g to go in about ${formatKcal(remaining)} kcal.`;
  return `Nicely balanced so far. ${formatKcal(remaining)} kcal left for the rest of the day.`;
}

export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const { meals, totals, targets, remaining, streak, water, day } = useDay();
  const setWater = useApp((s) => s.setWater);
  const clock = now();
  const slotsLogged = new Set(meals.map((m) => m.slot));
  const next = slotForHour(clock.getHours() + clock.getMinutes() / 60);
  const over = remaining < 0;

  return (
    <ScrollView
      style={{ backgroundColor: color.surface }}
      contentContainerStyle={{ paddingTop: insets.top + space.md, paddingBottom: space.xxxl }}
    >
      <View style={styles.header}>
        <T tone="soft" weight="medium">
          {clock.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
        </T>
        <View style={styles.headerRight}>
          {streak > 1 ? (
            <View style={styles.streak} accessible accessibilityLabel={`${streak} day logging streak`}>
              <Flame size={15} color={color.highlight} fill={color.highlight} />
              <T variant="caption" weight="bold" numeric>
                {streak} days
              </T>
            </View>
          ) : null}
          <Press onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={styles.iconButton} testID="open-settings">
            <Settings2 size={20} color={color.ink} strokeWidth={1.9} />
          </Press>
        </View>
      </View>

      <View style={styles.hero}>
        <Ticker
          value={Math.abs(remaining)}
          render={(text) => (
            <T variant="hero" weight="black" numeric tone={over ? 'over' : 'ink'} testID="kcal-left">
              {text}
            </T>
          )}
        />
        <T variant="bodyLarge" tone="soft" style={{ marginTop: space.xs }}>
          {over ? 'kcal over your' : 'kcal left of'} {formatKcal(targets.kcal)} target
        </T>
      </View>

      <View style={styles.block}>
        <PlateBar meals={meals} target={targets.kcal} />
        <View style={{ gap: space.lg, marginTop: space.lg }}>
          {MACROS.map((m) => (
            <MacroMeter key={m} macro={m} eaten={totals[m]} target={targets[m]} />
          ))}
        </View>
      </View>

      <Press onPress={() => router.push('/coach')} style={styles.coachNudge} accessibilityLabel="Open the coach">
        <View style={{ flex: 1 }}>
          <Voice style={{ fontSize: 17, lineHeight: 24 }}>{coachLine(remaining, targets.protein - totals.protein)}</Voice>
        </View>
        <ChevronRight size={18} color={color.inkSoft} />
      </Press>

      <View style={styles.sectionHead}>
        <T variant="title" weight="heavy">
          Meals
        </T>
        <T variant="caption" tone="soft">
          {meals.length === 0 ? 'Nothing yet' : `${meals.length} logged`}
        </T>
      </View>
      <View style={styles.list}>
        {meals.map((m) => (
          <Animated.View key={m.id} entering={FadeIn.duration(250)}>
            <MealRow meal={m} />
          </Animated.View>
        ))}
        {!slotsLogged.has(next) ? <NextMealPrompt slot={next} /> : null}
      </View>

      <View style={styles.sectionHead}>
        <T variant="title" weight="heavy">
          Water
        </T>
        <T variant="caption" tone="soft" numeric>
          {water} of {targets.waterGlasses} glasses
        </T>
      </View>
      <View style={{ paddingHorizontal: gutter }}>
        <WaterRow glasses={water} target={targets.waterGlasses} onChange={(n) => setWater(day, n)} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: gutter },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: color.carbsTint,
  },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  hero: { paddingHorizontal: gutter, marginTop: space.xl },
  block: { paddingHorizontal: gutter, marginTop: space.xl },
  coachNudge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginHorizontal: gutter,
    marginTop: space.xxl,
    paddingVertical: space.lg,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.rule,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: gutter,
    marginTop: space.xxl,
    marginBottom: space.sm,
  },
  list: { paddingHorizontal: gutter },
  mealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: color.ground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prompt: { paddingVertical: space.md, gap: space.md },
  promptHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  thumbEmpty: { backgroundColor: color.surface, borderWidth: 1.5, borderStyle: 'dashed', borderColor: color.inkFaint },
  promptActions: { flexDirection: 'row', gap: space.sm },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: color.ink,
  },
  actionInk: { backgroundColor: color.ink },
});
