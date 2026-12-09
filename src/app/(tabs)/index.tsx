import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Barcode, Camera, ChevronRight, Droplet, Drumstick, Flame, PenLine, Plus, Sparkles, Wheat } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDay } from '@/data/hooks';
import { useApp } from '@/data/store';
import { formatKcal, MACRO_LABEL, MACROS, mealTotal, slotForHour, SLOT_LABEL } from '@/domain/nutrition';
import type { MacroKey, Meal, MealSlot } from '@/domain/types';
import { now } from '@/lib/clock';
import { MealPhoto, Ticker } from '@/ui/nutrition';
import { Press } from '@/ui/Press';
import { IconDot, SegmentRing, TAB_BAR_SPACE, TipBanner } from '@/ui/soft';
import { T } from '@/ui/Text';
import { WaterRow } from '@/ui/WaterRow';
import { color, gutter, macroColor, macroTint, radius, space, wash } from '@/theme/tokens';

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const MACRO_ICON = { protein: Drumstick, carbs: Wheat, fat: Droplet } as const;

const greeting = (hour: number) => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');

function StatPill({ macro, eaten, target }: { macro: MacroKey; eaten: number; target: number }) {
  const over = eaten > target * 1.05;
  return (
    <View style={styles.pill} accessible accessibilityLabel={`${MACRO_LABEL[macro]} ${Math.round(eaten)} of ${target} grams`}>
      <IconDot icon={MACRO_ICON[macro]} tint={macroTint[macro]} ink={macroColor[macro]} size={30} />
      <View>
        <T variant="caption" weight="semibold" numeric tone={over ? 'over' : 'ink'}>
          {Math.round(eaten)}
          <T variant="micro" tone="soft">
            /{target}g
          </T>
        </T>
        <T variant="micro" tone="soft">
          {MACRO_LABEL[macro]}
        </T>
      </View>
    </View>
  );
}

function MealRow({ meal }: { meal: Meal }) {
  const total = mealTotal(meal);
  const SourceIcon = meal.source === 'barcode' ? Barcode : meal.source === 'plan' ? Sparkles : PenLine;
  return (
    <Press
      testID={`meal-${meal.slot}`}
      onPress={() => router.push(`/meal/${meal.id}`)}
      style={styles.mealRow}
      accessibilityLabel={`${SLOT_LABEL[meal.slot]}, ${meal.title}, ${total.kcal} calories`}
      scaleTo={0.98}
    >
      <View style={styles.thumb}>
        {meal.photo ? (
          <MealPhoto photo={meal.photo} style={StyleSheet.absoluteFill} />
        ) : (
          <SourceIcon size={20} color={color.inkSoft} strokeWidth={1.8} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T weight="medium" numberOfLines={1}>
          {meal.title}
        </T>
        <View style={styles.macroDots}>
          <T variant="micro" tone="soft">
            {SLOT_LABEL[meal.slot]}, {time(meal.loggedAt)}
          </T>
        </View>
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
      <View style={{ alignItems: 'flex-end' }}>
        <T weight="semibold" numeric>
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
function NextMeal({ slot }: { slot: MealSlot }) {
  const actions = [
    { label: 'Scan', icon: Camera, href: '/scan' as const, ink: true },
    { label: 'Describe', icon: PenLine, href: '/describe' as const, ink: false },
    { label: 'Barcode', icon: Barcode, href: '/barcode' as const, ink: false },
  ];
  return (
    <View style={styles.next} testID="next-meal">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={styles.plus}>
          <Plus size={18} color={color.ink} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1 }}>
          <T weight="medium">Log {SLOT_LABEL[slot].toLowerCase()}</T>
          <T variant="micro" tone="soft">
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
            <Icon size={15} color={ink ? color.onInk : color.ink} strokeWidth={2} />
            <T variant="caption" weight="medium" tone={ink ? 'onInk' : 'ink'}>
              {label}
            </T>
          </Press>
        ))}
      </View>
    </View>
  );
}

function coachLine(remaining: number, proteinLeft: number): string {
  if (remaining < 0) return `${formatKcal(-remaining)} kcal over today. One day doesn't move your trend; tomorrow starts fresh.`;
  if (proteinLeft > 30)
    return `Protein is behind: ${Math.round(proteinLeft)} g to go in about ${formatKcal(remaining)} kcal. Ask for dinner ideas.`;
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

  const heroPhoto = [...meals].reverse().find((m) => m.photo)?.photo ?? 'demo:pancakes';

  return (
    <View style={{ flex: 1, backgroundColor: color.ground }}>
      <ScrollView contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE }}>
        <View style={[styles.hero, { paddingTop: insets.top + space.sm }]}>
          <MealPhoto photo={heroPhoto} style={StyleSheet.absoluteFill} blur={26} />
          <LinearGradient colors={['rgba(20,20,24,0.25)', 'rgba(20,20,24,0.05)', 'rgba(20,20,24,0.45)']} style={StyleSheet.absoluteFill} />
          <View style={[styles.pad, styles.topRow]}>
            <View style={styles.brand}>
              <LinearGradient colors={wash.today} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.brandDot} />
              <T weight="semibold" tone="onInk">
                Plateful
              </T>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              {streak > 1 ? (
                <View style={styles.streak} accessible accessibilityLabel={`${streak} day logging streak`}>
                  <Flame size={13} color={color.onInk} fill={color.onInk} />
                  <T variant="caption" weight="semibold" tone="onInk" numeric>
                    {streak}
                  </T>
                </View>
              ) : null}
              <Press
                onPress={() => router.push('/settings')}
                accessibilityLabel="Settings"
                testID="open-settings"
                style={styles.avatar}
                scaleTo={0.92}
              >
                <T weight="semibold">{(name || 'P').slice(0, 1).toUpperCase()}</T>
              </Press>
            </View>
          </View>

          <View style={[styles.pad, styles.heroBody]}>
            <View style={{ flex: 1, gap: space.xs }}>
              <T variant="caption" tone="onInk" style={{ opacity: 0.85 }}>
                {clock.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
              </T>
              <T variant="headline" weight="medium" tone="onInk">
                {greeting(clock.getHours())}
                {name ? `,\n${name}` : ''}
              </T>
              <View style={styles.statusChip}>
                <View style={[styles.statusDot, { backgroundColor: over ? color.over : color.protein }]} />
                <T variant="micro" weight="medium" tone="onInk" numeric>
                  {formatKcal(totals.kcal)} of {formatKcal(targets.kcal)} kcal
                </T>
              </View>
            </View>
            <SegmentRing size={124} stroke={7} value={Math.min(1, totals.kcal / targets.kcal)} track="rgba(255,255,255,0.28)">
              <Ticker
                value={Math.abs(remaining)}
                render={(text) => (
                  <T variant="display" weight="black" numeric testID="kcal-left" tone="onInk" style={{ fontSize: 32, lineHeight: 36 }}>
                    {text}
                  </T>
                )}
              />
              <T variant="micro" weight="medium" tone="onInk" style={{ opacity: 0.85, letterSpacing: 0.6 }}>
                {over ? 'kcal over' : 'kcal left'}
              </T>
            </SegmentRing>
          </View>

          <View style={[styles.pad, styles.pills]}>
            {MACROS.map((m) => (
              <StatPill key={m} macro={m} eaten={totals[m]} target={targets[m]} />
            ))}
          </View>
        </View>

        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Press onPress={() => router.push('/coach')} accessibilityLabel="Open the coach" scaleTo={0.98}>
            <TipBanner text={coachLine(remaining, targets.protein - totals.protein)} />
          </Press>

          <View style={styles.sectionHead}>
            <T weight="medium">Today’s meals</T>
            <Press onPress={() => router.push('/scan')} style={styles.snap} accessibilityLabel="Snap a meal">
              <Camera size={14} color={color.ink} strokeWidth={2} />
              <T variant="micro" weight="medium">
                Snap meal
              </T>
            </Press>
          </View>
          <View style={{ gap: space.xs }}>
            {meals.map((m) => (
              <Animated.View key={m.id} entering={FadeIn.duration(250)}>
                <MealRow meal={m} />
              </Animated.View>
            ))}
          </View>
          {!slotsLogged.has(next) ? <NextMeal slot={next} /> : null}

          <View style={styles.water}>
            <View style={styles.sectionHeadTight}>
              <T weight="medium">Water</T>
              <T variant="caption" tone="soft" numeric>
                {water} of {targets.waterGlasses} glasses
              </T>
            </View>
            <WaterRow glasses={water} target={targets.waterGlasses} onChange={(n) => setWater(day, n)} />
          </View>
          <Press onPress={() => router.push('/progress')} style={styles.more} accessibilityLabel="See progress">
            <T variant="caption" weight="medium" tone="soft">
              See this week
            </T>
            <ChevronRight size={14} color={color.inkSoft} />
          </Press>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: gutter },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandDot: { width: 22, height: 22, borderRadius: 11 },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  heroBody: { flexDirection: 'row', alignItems: 'flex-end', gap: space.lg, marginTop: 110 },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    height: 26,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginTop: space.xs,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  hero: { paddingBottom: space.xxxl + space.md, overflow: 'hidden', backgroundColor: color.ink },
  pills: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: color.surface,
    borderRadius: radius.pill,
    paddingVertical: 7,
    paddingLeft: 7,
    paddingRight: 10,
  },
  sheet: {
    marginTop: -radius.sheet,
    backgroundColor: color.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: gutter,
    paddingTop: space.md,
    gap: space.md,
    minHeight: 600,
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: color.sunk, marginBottom: space.xs },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  sectionHeadTight: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  snap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: color.ground,
  },
  mealRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  thumb: {
    width: 58,
    height: 58,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: color.ground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  macroDots: { flexDirection: 'row', gap: space.md },
  macroDot: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  next: { gap: space.md, padding: space.md, borderRadius: radius.card, backgroundColor: color.ground },
  plus: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: space.sm },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
  },
  actionInk: { backgroundColor: color.primary },
  water: { gap: space.md, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.rule, marginTop: space.sm },
  more: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 4, paddingVertical: space.sm },
});
