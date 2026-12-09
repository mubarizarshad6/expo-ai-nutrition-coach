import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Minus, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/data/store';
import { formatKcal } from '@/domain/nutrition';
import { clampWeeklyRate, computeTargets } from '@/domain/targets';
import type { Activity, GoalDirection, Profile, Sex } from '@/domain/types';
import { now } from '@/lib/clock';
import { ensurePermission, syncReminders } from '@/services/reminders';
import { Button } from '@/ui/Button';
import { MealPhoto } from '@/ui/nutrition';
import { Press } from '@/ui/Press';
import { T } from '@/ui/Text';
import { color, gutter, radius, space } from '@/theme/tokens';

type Step = 'welcome' | 'goal' | 'body' | 'activity' | 'pace' | 'targets' | 'reminders';

const ACTIVITY: { id: Activity; title: string; body: string }[] = [
  { id: 'sedentary', title: 'Mostly sitting', body: 'Desk job, little exercise' },
  { id: 'light', title: 'Lightly active', body: 'On your feet some of the day, or 1 to 2 workouts a week' },
  { id: 'moderate', title: 'Active', body: '3 to 5 workouts a week' },
  { id: 'active', title: 'Very active', body: 'Physical job or training most days' },
];

const GOALS: { id: GoalDirection; title: string; body: string }[] = [
  { id: 'lose', title: 'Lose weight', body: 'A steady deficit you can keep up' },
  { id: 'maintain', title: 'Maintain', body: 'Eat well at your current weight' },
  { id: 'gain', title: 'Build muscle', body: 'A small surplus with plenty of protein' },
];

function Choice({
  title,
  body,
  on,
  onPress,
  testID,
  disabled,
}: {
  title: string;
  body: string;
  on: boolean;
  onPress: () => void;
  testID?: string;
  disabled?: boolean;
}) {
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      style={[styles.choice, on && styles.choiceOn, disabled && { opacity: 0.45 }]}
      accessibilityRole="radio"
      accessibilityState={{ checked: on, disabled }}
      testID={testID}
      scaleTo={0.985}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <T weight="bold" tone={on ? 'onInk' : 'ink'}>
          {title}
        </T>
        <T variant="caption" tone={on ? 'onInk' : 'soft'} style={on ? { opacity: 0.85 } : undefined}>
          {body}
        </T>
      </View>
    </Press>
  );
}

function Stepper({
  label,
  value,
  unit,
  onChange,
  step = 1,
  min,
  max,
}: {
  label: string;
  value: number;
  unit: string;
  onChange: (n: number) => void;
  step?: number;
  min: number;
  max: number;
}) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Math.round(n * 10) / 10)));
  return (
    <View style={styles.stepRow}>
      <T weight="semibold" style={{ flex: 1 }}>
        {label}
      </T>
      <Press
        onPress={() => set(value - step)}
        onLongPress={() => set(value - step * 10)}
        style={styles.stepBtn}
        accessibilityLabel={`Decrease ${label}`}
      >
        <Minus size={16} color={color.ink} />
      </Press>
      <T variant="title" weight="heavy" numeric align="center" style={{ minWidth: 92 }}>
        {value}
        <T tone="soft" variant="caption">
          {' '}
          {unit}
        </T>
      </T>
      <Press
        onPress={() => set(value + step)}
        onLongPress={() => set(value + step * 10)}
        style={styles.stepBtn}
        accessibilityLabel={`Increase ${label}`}
      >
        <Plus size={16} color={color.ink} />
      </Press>
    </View>
  );
}

const DEFAULT: Profile = {
  name: '',
  sex: 'female',
  birthYear: 1992,
  heightCm: 168,
  weightKg: 72,
  activity: 'light',
  goal: 'lose',
  weeklyRateKg: -0.5,
  units: 'metric',
};

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const existing = useApp((s) => s.profile);
  const { completeOnboarding, updateProfile, loadDemo, reminders } = useApp();
  const [p, setP] = useState<Profile>(existing ?? DEFAULT);
  const [step, setStep] = useState<Step>(edit ? 'goal' : 'welcome');
  const set = (patch: Partial<Profile>) => setP((x) => ({ ...x, ...patch }));
  const year = now().getFullYear();
  const targets = useMemo(() => computeTargets(p, year), [p, year]);

  const order: Step[] = [
    'welcome',
    'goal',
    'body',
    'activity',
    ...(p.goal === 'maintain' ? [] : (['pace'] as Step[])),
    'targets',
    ...(edit ? [] : (['reminders'] as Step[])),
  ];
  const index = order.indexOf(step);
  const next = () => setStep(order[index + 1] ?? 'targets');
  const back = () => setStep(order[Math.max(0, index - 1)]!);

  const finish = async (withReminders: boolean) => {
    if (edit) updateProfile(p);
    else completeOnboarding(p);
    if (withReminders && (await ensurePermission())) await syncReminders(reminders);
    router.replace('/');
  };

  const done = () => (edit ? void finish(false) : next());

  if (step === 'welcome') {
    return (
      <View style={{ flex: 1, backgroundColor: color.ink }}>
        <MealPhoto photo="demo:pancakes" style={styles.hero} />
        <View style={[styles.welcome, { paddingBottom: insets.bottom + space.xl }]}>
          <T variant="display" weight="black" tone="onInk" style={{ fontSize: 40, lineHeight: 42 }}>
            Photograph a plate. Know what’s on it.
          </T>
          <T variant="bodyLarge" tone="onInk" style={{ opacity: 0.85 }}>
            Plateful estimates calories and macros from a photo, lets you fix anything it gets wrong, and coaches you from your real
            numbers.
          </T>
          <View style={{ gap: space.sm, marginTop: space.lg }}>
            <Press onPress={() => setStep('goal')} style={styles.lightButton} testID="get-started" haptic>
              <T variant="bodyLarge" weight="semibold">
                Set my targets
              </T>
            </Press>
            <Press
              onPress={() => {
                loadDemo();
                router.replace('/');
              }}
              style={styles.ghostButton}
              testID="try-sample"
            >
              <T variant="bodyLarge" weight="semibold" tone="onInk">
                Explore with a sample month
              </T>
            </Press>
          </View>
        </View>
      </View>
    );
  }

  const rateOptions = p.goal === 'gain' ? [0.1, 0.25, 0.5] : [0.25, 0.5, 0.75, 1];

  return (
    <View style={{ flex: 1, backgroundColor: color.surface, paddingTop: insets.top }}>
      <View style={styles.top}>
        <Press
          onPress={() => (index <= 1 && edit ? router.back() : back())}
          style={styles.backBtn}
          accessibilityLabel="Back"
          testID="onboarding-back"
        >
          <ChevronLeft size={26} color={color.ink} />
        </Press>
        <View style={styles.progress} accessible accessibilityLabel={`Step ${index} of ${order.length - 1}`}>
          {order.slice(1).map((s, i) => (
            <View key={s} style={[styles.dash, i < index && styles.dashOn]} />
          ))}
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Animated.View key={step} entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={{ gap: space.md }}>
          {step === 'goal' ? (
            <>
              <T variant="headline" weight="heavy">
                What are you working toward?
              </T>
              {GOALS.map((g) => (
                <Choice
                  key={g.id}
                  title={g.title}
                  body={g.body}
                  on={p.goal === g.id}
                  testID={`goal-${g.id}`}
                  onPress={() => set({ goal: g.id, weeklyRateKg: g.id === 'gain' ? 0.25 : g.id === 'lose' ? -0.5 : 0 })}
                />
              ))}
            </>
          ) : step === 'body' ? (
            <>
              <T variant="headline" weight="heavy">
                A little about you
              </T>
              <T tone="soft">Used only to estimate how much energy you burn. It stays on your phone unless you sign in to sync.</T>
              <View style={styles.segment}>
                {(['female', 'male'] as Sex[]).map((s) => (
                  <Press
                    key={s}
                    onPress={() => set({ sex: s })}
                    style={[styles.segmentItem, p.sex === s && styles.segmentOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: p.sex === s }}
                  >
                    <T weight="bold" tone={p.sex === s ? 'onInk' : 'ink'}>
                      {s === 'female' ? 'Female' : 'Male'}
                    </T>
                  </Press>
                ))}
              </View>
              <T variant="caption" tone="soft">
                Sex at birth changes the energy formula. Pick the one closest to your body today.
              </T>
              <Stepper
                label="Born in"
                value={p.birthYear}
                unit=""
                min={year - 90}
                max={year - 18}
                onChange={(n) => set({ birthYear: n })}
              />
              <Stepper label="Height" value={p.heightCm} unit="cm" min={130} max={220} onChange={(n) => set({ heightCm: n })} />
              <Stepper label="Weight" value={p.weightKg} unit="kg" step={0.5} min={35} max={250} onChange={(n) => set({ weightKg: n })} />
            </>
          ) : step === 'activity' ? (
            <>
              <T variant="headline" weight="heavy">
                How active is a normal week?
              </T>
              {ACTIVITY.map((a) => (
                <Choice
                  key={a.id}
                  title={a.title}
                  body={a.body}
                  on={p.activity === a.id}
                  onPress={() => set({ activity: a.id })}
                  testID={`activity-${a.id}`}
                />
              ))}
            </>
          ) : step === 'pace' ? (
            <>
              <T variant="headline" weight="heavy">
                {p.goal === 'gain' ? 'How fast do you want to gain?' : 'How fast do you want to lose?'}
              </T>
              <T tone="soft">
                {p.goal === 'gain'
                  ? 'Slower gains are mostly muscle.'
                  : 'Plateful caps loss at 1% of your weight a week and never sets calories below a safe minimum.'}
              </T>
              {rateOptions.map((r) => {
                const signed = p.goal === 'gain' ? r : -r;
                const allowed = Math.abs(clampWeeklyRate({ ...p, weeklyRateKg: signed })) >= r - 0.001;
                return (
                  <Choice
                    key={r}
                    title={`${r} kg a week`}
                    body={
                      allowed
                        ? r <= 0.5
                          ? 'Steady and easy to keep up'
                          : 'Ambitious, expect more hunger'
                        : 'Faster than is safe at your weight'
                    }
                    on={Math.abs(p.weeklyRateKg) === r}
                    disabled={!allowed}
                    onPress={() => set({ weeklyRateKg: signed })}
                    testID={`pace-${r}`}
                  />
                );
              })}
            </>
          ) : step === 'targets' ? (
            <>
              <T variant="headline" weight="heavy">
                Your daily targets
              </T>
              <View style={styles.panel} testID="targets-panel">
                <View style={styles.panelHeavy} />
                <View style={styles.panelRow}>
                  <T variant="title" weight="heavy">
                    Calories
                  </T>
                  <T variant="display" weight="black" numeric>
                    {formatKcal(targets.kcal)}
                  </T>
                </View>
                <View style={styles.panelMid} />
                {(
                  [
                    ['Protein', targets.protein],
                    ['Carbs', targets.carbs],
                    ['Fat', targets.fat],
                  ] as const
                ).map(([l, v]) => (
                  <View key={l} style={styles.panelLine}>
                    <T weight="heavy" style={{ flex: 1 }}>
                      {l}
                    </T>
                    <T numeric>{v} g</T>
                  </View>
                ))}
                <View style={styles.panelLine}>
                  <T weight="heavy" style={{ flex: 1 }}>
                    Water
                  </T>
                  <T numeric>{targets.waterGlasses} glasses</T>
                </View>
              </View>
              {targets.flooredAtSafeMinimum ? (
                <T tone="caution" weight="semibold">
                  That pace would put you under the safe minimum, so your target is held at {formatKcal(targets.kcal)} kcal. Expect a
                  slower, steadier loss.
                </T>
              ) : (
                <T tone="soft">Protein is set from your weight first. You can change any of this later in Settings.</T>
              )}
            </>
          ) : (
            <>
              <T variant="headline" weight="heavy">
                Want a nudge at meal times?
              </T>
              <T tone="soft">
                One quiet reminder for breakfast, lunch, dinner and a morning weigh-in. Change the times or turn them off in Settings.
              </T>
            </>
          )}
        </Animated.View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        {step === 'reminders' ? (
          <>
            <Button label="Turn on reminders" onPress={() => void finish(true)} testID="reminders-on" />
            <Button label="Not now" kind="quiet" onPress={() => void finish(false)} />
          </>
        ) : step === 'targets' ? (
          <Button label={edit ? 'Save targets' : 'Looks good'} onPress={done} testID="targets-continue" />
        ) : (
          <Button label="Continue" onPress={next} testID="onboarding-continue" />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flex: 1 },
  welcome: {
    paddingHorizontal: gutter,
    paddingTop: space.xxl,
    gap: space.md,
    backgroundColor: color.ink,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    marginTop: -radius.sheet,
  },
  lightButton: { height: 54, borderRadius: radius.control, backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
  ghostButton: {
    height: 54,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: gutter - space.sm, gap: space.sm, height: 52 },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  progress: { flex: 1, flexDirection: 'row', gap: 4, paddingRight: space.md },
  dash: { flex: 1, height: 4, borderRadius: 2, backgroundColor: color.sunk },
  dashOn: { backgroundColor: color.ink },
  body: { padding: gutter, paddingTop: space.lg },
  choice: { padding: space.lg, borderRadius: radius.control, borderWidth: 1.5, borderColor: color.rule },
  choiceOn: { backgroundColor: color.ink, borderColor: color.ink },
  segment: { flexDirection: 'row', backgroundColor: color.ground, borderRadius: radius.control, padding: 3 },
  segmentItem: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  segmentOn: { backgroundColor: color.ink },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: { borderWidth: 1.5, borderColor: color.ink, padding: space.md },
  panelHeavy: { height: 8, backgroundColor: color.ink, marginBottom: space.xs },
  panelRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  panelMid: { height: 4, backgroundColor: color.ink, marginTop: space.xs },
  panelLine: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: color.ink },
  footer: { paddingHorizontal: gutter, paddingTop: space.sm, gap: space.xs },
});
