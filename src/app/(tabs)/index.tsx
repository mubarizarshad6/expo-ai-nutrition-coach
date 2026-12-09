import { router } from 'expo-router';
import { Barcode, ChevronRight, Flame, PenLine, Plus, ScanLine, Settings2, Sparkles } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDay } from '@/data/hooks';
import { useApp } from '@/data/store';
import { formatKcal, MACRO_LABEL, MACROS, mealTotal, slotForHour, SLOT_LABEL } from '@/domain/nutrition';
import type { MacroKey, Meal, MealSlot } from '@/domain/types';
import { now } from '@/lib/clock';
import { Card } from '@/ui/Card';
import { MealPhoto, PlateBar, Ticker } from '@/ui/nutrition';
import { Press } from '@/ui/Press';
import { Ring } from '@/ui/Ring';
import { T, Voice } from '@/ui/Text';
import { WaterRow } from '@/ui/WaterRow';
import { color, gutter, macroColor, radius, space } from '@/theme/tokens';

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const ON_INK: Record<MacroKey, string> = { protein: color.proteinOnInk, carbs: color.carbsOnInk, fat: color.fatOnInk };

function greeting(hour: number) {
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function MacroTile({ macro, eaten, target }: { macro: MacroKey; eaten: number; target: number }) {
  const over = eaten > target * 1.05;
  return (
    <View style={styles.macroTile} accessible accessibilityLabel={`${MACRO_LABEL[macro]} ${Math.round(eaten)} of ${target} grams`}>
      <Ring
        size={58}
        stroke={6}
        value={eaten / target}
        color={ON_INK[macro]}
        track="rgba(255,255,255,0.14)"
        overColor={over ? '#FFFFFF' : undefined}
      >
        <T variant="caption" weight="heavy" tone="onInk" numeric>
          {Math.round(eaten)}
        </T>
      </Ring>
      <T variant="caption" weight="bold" tone="onInk">
        {MACRO_LABEL[macro]}
      </T>
      <T variant="micro" tone="onInk" numeric style={{ opacity: 0.6, marginTop: -4 }}>
        of {target} g
      </T>
    </View>
  );
}

function MealCard({ meal }: { meal: Meal }) {
  const total = mealTotal(meal);
  const SourceIcon = meal.source === 'barcode' ? Barcode : meal.source === 'plan' ? Sparkles : PenLine;
  return (
    <Press
      testID={`meal-${meal.slot}`}
      onPress={() => router.push(`/meal/${meal.id}`)}
      style={styles.mealCard}
      accessibilityLabel={`${SLOT_LABEL[meal.slot]}, ${meal.title}, ${total.kcal} calories`}
      scaleTo={0.98}
    >
      <View style={styles.thumb}>
        {meal.photo ? (
          <MealPhoto photo={meal.photo} style={StyleSheet.absoluteFill} />
        ) : (
          <SourceIcon size={22} color={color.inkSoft} strokeWidth={1.8} />
        )}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <T variant="micro" weight="semibold" tone="soft">
          {SLOT_LABEL[meal.slot]}, {time(meal.loggedAt)}
        </T>
        <T weight="bold" numberOfLines={1}>
          {meal.title}
        </T>
        <View style={styles.macroDots}>
          {MACROS.map((m) => (
            <View key={m} style={styles.macroDot}>
              <View style={[styles.dot, { backgroundColor: macroColor[m] }]} />
              <T variant="micro" tone="soft" numeric>
                {total[m]}g
              </T>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.kcalChip}>
        <T weight="heavy" numeric>
          {formatKcal(total.kcal)}
        </T>
        <T variant="micro" tone="soft">
          kcal
        </T>
      </View>
    </Press>
  );
}

/** The next meal slot with nothing in it is an invitation, not an empty hole. */
function NextMealCard({ slot }: { slot: MealSlot }) {
  const actions = [
    { label: 'Scan', icon: ScanLine, href: '/scan' as const, ink: true },
    { label: 'Describe', icon: PenLine, href: '/describe' as const, ink: false },
    { label: 'Barcode', icon: Barcode, href: '/barcode' as const, ink: false },
  ];
  return (
    <Card style={{ gap: space.md }} testID="next-meal">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={styles.plus}>
          <Plus size={20} color={color.ink} strokeWidth={2.4} />
        </View>
        <View style={{ flex: 1 }}>
          <T weight="bold">Log {SLOT_LABEL[slot].toLowerCase()}</T>
          <T variant="caption" tone="soft">
            A photo is fastest. You can fix anything after.
          </T>
        </View>
      </View>
      <View style={styles.actions}>
        {actions.map(({ label, icon: Icon, href, ink }) => (
          <Press
            key={label}
            onPress={() => router.push(href)}
            style={[styles.action, ink && styles.actionInk]}
            accessibilityLabel={`${label} ${SLOT_LABEL[slot].toLowerCase()}`}
            testID={`next-${label.toLowerCase()}`}
          >
            <Icon size={16} color={ink ? color.onInk : color.ink} strokeWidth={2.2} />
            <T variant="caption" weight="bold" tone={ink ? 'onInk' : 'ink'}>
              {label}
            </T>
          </Press>
        ))}
      </View>
    </Card>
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
  const name = useApp((s) => s.profile?.name);
  const clock = now();
  const slotsLogged = new Set(meals.map((m) => m.slot));
  const next = slotForHour(clock.getHours() + clock.getMinutes() / 60);
  const over = remaining < 0;

  return (
    <ScrollView
      style={{ backgroundColor: color.ground }}
      contentContainerStyle={{ paddingTop: insets.top + space.md, paddingBottom: space.xxxl, paddingHorizontal: gutter, gap: space.md }}
    >
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <T variant="caption" tone="soft" weight="medium">
            {clock.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
          </T>
          <T variant="headline" weight="heavy" numberOfLines={1} style={{ fontSize: 25 }}>
            {greeting(clock.getHours())}
            {name ? `, ${name}` : ''}
          </T>
        </View>
        <View style={styles.headerRight}>
          {streak > 1 ? (
            <View style={styles.streak} accessible accessibilityLabel={`${streak} day logging streak`}>
              <Flame size={15} color={color.highlight} fill={color.highlight} />
              <T variant="caption" weight="bold" numeric>
                {streak}
              </T>
            </View>
          ) : null}
          <Press onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={styles.iconButton} testID="open-settings">
            <Settings2 size={19} color={color.ink} strokeWidth={1.9} />
          </Press>
        </View>
      </View>

      <Card tone="ink" style={{ gap: space.lg, marginTop: space.sm }}>
        <View>
          <Ticker
            value={Math.abs(remaining)}
            render={(text) => (
              <T variant="hero" weight="black" numeric testID="kcal-left" style={{ color: over ? color.proteinOnInk : color.onInk }}>
                {text}
              </T>
            )}
          />
          <T tone="onInk" style={{ opacity: 0.75, marginTop: space.xs }}>
            {over ? 'kcal over your' : 'kcal left of'} {formatKcal(targets.kcal)} target
          </T>
        </View>
        <PlateBar meals={meals} target={targets.kcal} onInk />
        <View style={styles.macroRow}>
          {MACROS.map((m) => (
            <MacroTile key={m} macro={m} eaten={totals[m]} target={targets[m]} />
          ))}
        </View>
      </Card>

      <Press onPress={() => router.push('/coach')} style={styles.coach} accessibilityLabel="Open the coach" scaleTo={0.98}>
        <View style={styles.coachMark}>
          <Sparkles size={18} color={color.caution} />
        </View>
        <Voice style={{ flex: 1, fontSize: 16, lineHeight: 22 }}>{coachLine(remaining, targets.protein - totals.protein)}</Voice>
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
      {meals.map((m) => (
        <Animated.View key={m.id} entering={FadeIn.duration(250)}>
          <MealCard meal={m} />
        </Animated.View>
      ))}
      {!slotsLogged.has(next) ? <NextMealCard slot={next} /> : null}

      <Card style={{ gap: space.md, marginTop: space.sm }}>
        <View style={styles.waterHead}>
          <T weight="bold">Water</T>
          <T variant="caption" tone="soft" numeric>
            {water} of {targets.waterGlasses} glasses
          </T>
        </View>
        <WaterRow glasses={water} target={targets.waterGlasses} onChange={(n) => setWater(day, n)} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: 2 },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
  },
  iconButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: color.surface },
  macroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },
  macroTile: { flex: 1, alignItems: 'center', gap: 6 },
  coach: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
  },
  coachMark: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.carbsTint, alignItems: 'center', justifyContent: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: space.md },
  mealCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.md,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.photo,
    overflow: 'hidden',
    backgroundColor: color.ground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  macroDots: { flexDirection: 'row', gap: space.md },
  macroDot: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  kcalChip: {
    alignItems: 'center',
    minWidth: 60,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.control,
    backgroundColor: color.ground,
  },
  plus: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.carbsTint, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: space.sm },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: radius.control,
    backgroundColor: color.ground,
  },
  actionInk: { backgroundColor: color.ink },
  waterHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
