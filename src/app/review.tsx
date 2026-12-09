import { router } from 'expo-router';
import { Check, ChevronLeft, CircleCheck, HelpCircle, RotateCcw, TrendingUp } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDay } from '@/data/hooks';
import { extraFor, isSharingQuestion } from '@/domain/extras';
import { formatKcal, resizeItem, slotForHour, SLOT_LABEL } from '@/domain/nutrition';
import type { Confidence } from '@/domain/types';
import { now } from '@/lib/clock';
import { newId } from '@/lib/id';
import { sessionTotal, useScan } from '@/services/scanSession';
import { Button } from '@/ui/Button';
import { ItemRow } from '@/ui/ItemRow';
import { listLayout } from '@/ui/motion';
import { MealPhoto, NutritionPanel } from '@/ui/nutrition';
import { Press } from '@/ui/Press';
import { Ring } from '@/ui/Ring';
import { T, Voice } from '@/ui/Text';
import { color, gutter, radius, space } from '@/theme/tokens';

const PHOTO_HEIGHT = 300;
const STEPS = ['Finding each food', 'Estimating portions', 'Checking against your day'];

/** The one orchestrated loading moment: a light sweeps the photo while the steps tick off. */
function Sweep() {
  const reduced = useReducedMotion();
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (!reduced) sweep.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [reduced, sweep]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateY: sweep.value * (PHOTO_HEIGHT - radius.sheet - 4) }] }));
  return (
    <>
      <View pointerEvents="none" style={styles.veil} />
      <Animated.View pointerEvents="none" style={[styles.sweep, line]} />
    </>
  );
}

function Analyzing() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 850);
    return () => clearInterval(t);
  }, []);
  return (
    <View style={{ gap: space.lg }}>
      <T variant="headline" weight="heavy">
        Reading your plate
      </T>
      <View style={styles.steps} accessibilityLiveRegion="polite" testID="analyzing">
        {STEPS.map((label, i) => (
          <View key={label} style={styles.step}>
            <View style={[styles.stepDot, i < step && styles.stepDone, i === step && styles.stepNow]}>
              {i < step ? <Check size={12} color={color.onInk} strokeWidth={3} /> : null}
            </View>
            <T weight={i === step ? 'semibold' : 'regular'} tone={i > step ? 'faint' : 'ink'}>
              {label}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

function Failure({ code, message, onRetry }: { code: string; message: string; onRetry: () => void }) {
  const copy: Record<string, { title: string; body: string }> = {
    quota: {
      title: 'That was today’s last free scan',
      body: 'Free accounts get 3 photo scans a day. You can still describe this meal in words, or unlock unlimited scans with Pro.',
    },
    not_food: { title: 'No food in this photo', body: 'Try again with the whole plate in frame and a bit more light.' },
    network: { title: 'Plateful can’t reach the server', body: 'Your photo is kept. Check your connection and try again.' },
  };
  const c = copy[code] ?? { title: 'The estimate didn’t come through', body: message };
  return (
    <View style={styles.failure} testID={`scan-error-${code}`}>
      <T variant="title" weight="heavy">
        {c.title}
      </T>
      <T tone="soft">{c.body}</T>
      {code === 'quota' ? (
        <>
          <Button label="See Plateful Pro" onPress={() => router.push('/paywall')} />
          <Button label="Describe it instead" kind="secondary" onPress={() => router.replace('/describe')} />
        </>
      ) : code === 'not_food' ? (
        <Button label="Retake photo" icon={RotateCcw} onPress={() => router.replace('/scan')} />
      ) : (
        <Button label="Try again" icon={RotateCcw} onPress={onRetry} />
      )}
    </View>
  );
}

export default function ReviewScreen() {
  const insets = useSafeAreaInsets();
  const { status, photo, items, title, result, error, setItems, retry, commit, source } = useScan();
  const { targets, remaining } = useDay();
  const [answered, setAnswered] = useState<string[]>([]);
  const [pastPhoto, setPastPhoto] = useState(false);
  const total = sessionTotal(items);
  const slot = slotForHour(now().getHours() + now().getMinutes() / 60);
  const after = remaining - total.kcal;
  const confidence: Confidence = items.some((i) => i.confidence === 'low')
    ? 'low'
    : items.some((i) => i.confidence === 'medium')
      ? 'medium'
      : 'high';

  useEffect(() => {
    if (status === 'idle') router.replace('/');
  }, [status]);

  const answer = (q: string) => {
    setAnswered((a) => [...a, q]);
    if (isSharingQuestion(q)) {
      setItems(items.map((i) => (/fries|chips|side/i.test(i.name) ? resizeItem(i, i.grams / 2) : i)));
      return;
    }
    const extra = extraFor(q, newId());
    if (extra) setItems([...items, extra]);
  };

  const log = () => {
    commit();
    router.dismissTo('/');
  };

  return (
    <View style={{ flex: 1, backgroundColor: color.ground }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
        bounces={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > PHOTO_HEIGHT - insets.top - 64;
          if (past !== pastPhoto) setPastPhoto(past);
        }}
      >
        <View style={styles.photo}>
          {photo ? (
            <MealPhoto photo={photo} style={StyleSheet.absoluteFill} testID="review-photo" />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: color.ground }]} />
          )}
          {status === 'analyzing' && photo ? <Sweep /> : null}
        </View>
        <View style={styles.sheet}>
          {status === 'analyzing' ? (
            <Analyzing />
          ) : status === 'error' && error ? (
            <Failure code={error.code} message={error.message} onRetry={retry} />
          ) : status === 'ready' ? (
            <Animated.View entering={FadeIn.duration(300)} style={{ gap: space.md }}>
              <View style={{ gap: space.xs }}>
                <T variant="caption" tone="soft">
                  {SLOT_LABEL[slot]}, {now().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                </T>
                <T variant="headline" weight="heavy" testID="review-title">
                  {title}
                </T>
              </View>
              <View style={[styles.fit, { backgroundColor: after < 0 ? color.proteinTint : color.fatTint }]}>
                {after < 0 ? <TrendingUp size={18} color={color.over} /> : <CircleCheck size={18} color={color.onTrack} />}
                <T weight="semibold" tone={after < 0 ? 'over' : 'onTrack'} testID="review-fit" style={{ flex: 1 }}>
                  {after < 0
                    ? `Logging this puts you ${formatKcal(-after)} kcal over today.`
                    : `Leaves ${formatKcal(after)} kcal for the rest of today.`}
                </T>
              </View>

              <NutritionPanel
                testID="nutrition-panel"
                title={source === 'barcode' ? 'Nutrition facts' : 'Nutrition estimate'}
                totals={total}
                targets={targets}
                confidence={confidence}
                note={
                  source === 'barcode'
                    ? 'From the product’s label in Open Food Facts.'
                    : result?.questions.length
                      ? 'Sauces and oil the photo can’t show are the biggest unknowns.'
                      : undefined
                }
              />

              {result?.questions.filter((q) => !answered.includes(q)).length ? (
                <View style={styles.card}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                    <HelpCircle size={18} color={color.caution} />
                    <T weight="bold">Anything the photo missed?</T>
                  </View>
                  {result.questions
                    .filter((q) => !answered.includes(q))
                    .map((q) => (
                      <Animated.View key={q} exiting={FadeOut.duration(150)} style={styles.question}>
                        <T style={{ flex: 1 }}>{q}</T>
                        <Press onPress={() => answer(q)} style={styles.yes} accessibilityLabel={`Yes: ${q}`}>
                          <T variant="caption" weight="bold" tone="onInk">
                            Yes
                          </T>
                        </Press>
                        <Press onPress={() => setAnswered((a) => [...a, q])} style={styles.no} accessibilityLabel={`No: ${q}`}>
                          <T variant="caption" weight="bold">
                            No
                          </T>
                        </Press>
                      </Animated.View>
                    ))}
                </View>
              ) : null}

              <View style={styles.card}>
                <View style={styles.listHead}>
                  <T weight="bold">On the plate</T>
                  <T variant="caption" tone="soft">
                    {items.length} {items.length === 1 ? 'item' : 'items'}
                  </T>
                </View>
                <Animated.View layout={listLayout}>
                  {items.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      onChange={(next) => setItems(items.map((i) => (i.id === item.id ? next : i)))}
                      onRemove={() => setItems(items.filter((i) => i.id !== item.id))}
                    />
                  ))}
                </Animated.View>
              </View>

              {result ? (
                <View style={[styles.card, styles.score]}>
                  <Ring
                    size={60}
                    stroke={6}
                    value={result.score / 10}
                    color={result.score >= 7 ? color.fat : result.score >= 4 ? color.carbs : color.protein}
                    track={color.sunk}
                  >
                    <T variant="title" weight="black" numeric>
                      {result.score}
                    </T>
                  </Ring>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="caption" weight="bold">
                      Meal score, out of 10
                    </T>
                    <Voice style={{ fontSize: 16, lineHeight: 22 }}>{result.scoreReason}</Voice>
                  </View>
                </View>
              ) : null}
              <T variant="micro" tone="faint">
                Estimates, not lab measurements. Plateful is not medical advice.
              </T>
            </Animated.View>
          ) : null}
        </View>
      </ScrollView>

      {pastPhoto ? <Animated.View entering={FadeIn.duration(150)} style={[styles.solidBar, { height: insets.top + 60 }]} /> : null}
      <View style={[styles.topBar, { top: insets.top + space.sm }]} pointerEvents="box-none">
        <Press
          onPress={() => router.back()}
          style={[styles.round, pastPhoto && styles.roundOnLight]}
          accessibilityLabel="Back"
          testID="review-back"
        >
          <ChevronLeft size={22} color={pastPhoto ? color.ink : color.onInk} />
        </Press>
        {photo ? (
          <Press
            onPress={() => router.replace('/scan')}
            style={[styles.retake, pastPhoto && styles.roundOnLight]}
            accessibilityLabel="Retake photo"
          >
            <RotateCcw size={15} color={pastPhoto ? color.ink : color.onInk} />
            <T variant="caption" weight="semibold" tone={pastPhoto ? 'ink' : 'onInk'}>
              Retake
            </T>
          </Press>
        ) : null}
      </View>

      {status === 'ready' ? (
        <Animated.View entering={FadeIn.duration(250)} style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
          <Button
            label={`Log ${SLOT_LABEL[slot].toLowerCase()}, ${formatKcal(total.kcal)} kcal`}
            onPress={log}
            disabled={items.length === 0}
            testID="log-meal"
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { height: PHOTO_HEIGHT, backgroundColor: color.ink, overflow: 'hidden' },
  sweep: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 4,
    backgroundColor: color.highlight,
    shadowColor: color.highlight,
    shadowOpacity: 0.9,
    shadowRadius: 12,
  },
  sheet: {
    marginTop: -radius.sheet,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: color.ground,
    paddingHorizontal: gutter,
    paddingTop: space.xl,
    minHeight: 400,
  },
  steps: { gap: space.md },
  veil: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(43,24,48,0.25)' },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: color.inkFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNow: { borderColor: color.ink, borderWidth: 2 },
  stepDone: { backgroundColor: color.ink, borderColor: color.ink },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
  },
  yes: { height: 34, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: color.ink, justifyContent: 'center' },
  no: { height: 34, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: color.ground, justifyContent: 'center' },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  score: { flexDirection: 'row', gap: space.lg, alignItems: 'center' },
  card: { backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg, gap: space.md },
  fit: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.control },
  failure: { gap: space.md, paddingTop: space.sm },
  solidBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    backgroundColor: color.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  roundOnLight: { backgroundColor: color.ground },
  topBar: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(26,15,29,0.5)', alignItems: 'center', justifyContent: 'center' },
  retake: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(26,15,29,0.5)',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: gutter,
    paddingTop: space.md,
    backgroundColor: color.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
  },
});
