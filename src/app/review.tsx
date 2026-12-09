import { router } from 'expo-router';
import { Check, ChevronLeft, PenLine, RotateCcw, Sparkles } from 'lucide-react-native';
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
import type { Confidence, FoodItem } from '@/domain/types';
import { now } from '@/lib/clock';
import { newId } from '@/lib/id';
import { sessionTotal, useScan } from '@/services/scanSession';
import { Button } from '@/ui/Button';
import { ItemRow } from '@/ui/ItemRow';
import { listLayout } from '@/ui/motion';
import { MealPhoto, NutritionPanel } from '@/ui/nutrition';
import { Press } from '@/ui/Press';
import { HeaderWash, RoundButton, TipBanner } from '@/ui/soft';
import { T } from '@/ui/Text';
import { color, gutter, radius, space } from '@/theme/tokens';

const PHOTO_HEIGHT = 330;
const STEPS = ['Finding each food', 'Estimating portions', 'Checking against your day'];

/** The one orchestrated loading moment: a light sweeps the photo while the steps tick off. */
function Sweep() {
  const reduced = useReducedMotion();
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (!reduced) sweep.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [reduced, sweep]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateY: sweep.value * (PHOTO_HEIGHT - 4) }] }));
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
    <View style={[styles.card, { gap: space.lg }]}>
      <T variant="title" weight="medium">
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
      <T variant="title" weight="medium">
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
      <HeaderWash height={360} />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 60,
          paddingBottom: 130 + insets.bottom,
          paddingHorizontal: gutter,
          gap: space.md,
        }}
      >
        <View style={styles.photo}>
          {photo ? (
            <MealPhoto photo={photo} style={StyleSheet.absoluteFill} testID="review-photo" />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.noPhoto]}>
              <PenLine size={28} color={color.inkFaint} />
            </View>
          )}
          {photo && status !== 'ready' ? <Brackets /> : null}
          {status === 'analyzing' && photo ? <Sweep /> : null}
          {status === 'ready' && photo ? <PhotoPins items={items} /> : null}
        </View>

        {status === 'analyzing' ? (
          <Analyzing />
        ) : status === 'error' && error ? (
          <Failure code={error.code} message={error.message} onRetry={retry} />
        ) : status === 'ready' ? (
          <Animated.View entering={FadeIn.duration(300)} style={{ gap: space.md }}>
            <View style={{ gap: 6, marginTop: space.xs }}>
              <T variant="title" weight="medium" testID="review-title" style={{ fontSize: 22, lineHeight: 28 }}>
                {title}
              </T>
              <View style={styles.titleRow}>
                <T variant="caption" tone="soft" style={{ flex: 1 }}>
                  {SLOT_LABEL[slot]}, {now().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}, {items.length}{' '}
                  {items.length === 1 ? 'item' : 'items'}
                </T>
                <View style={styles.confidence}>
                  <Sparkles size={12} color={color.onInk} />
                  <T variant="micro" weight="medium" tone="onInk">
                    {source === 'barcode' ? 'From the label' : CONFIDENCE_LABEL[confidence]}
                  </T>
                </View>
              </View>
            </View>

            <NutritionPanel
              testID="nutrition-panel"
              title={source === 'barcode' ? 'Nutrition facts' : 'Nutrition estimate'}
              totals={total}
              targets={targets}
              confidence={confidence}
              note={source === 'barcode' ? 'From the product’s label in Open Food Facts.' : undefined}
            />
            <T
              variant="caption"
              weight="medium"
              tone={after < 0 ? 'over' : 'onTrack'}
              testID="review-fit"
              style={{ paddingHorizontal: space.xs }}
            >
              {after < 0
                ? `Logging this puts you ${formatKcal(-after)} kcal over today.`
                : `Leaves ${formatKcal(after)} kcal for the rest of today.`}
            </T>

            {result?.questions.filter((q) => !answered.includes(q)).length ? (
              <View style={styles.card}>
                <T weight="medium">Anything the photo missed?</T>
                {result.questions
                  .filter((q) => !answered.includes(q))
                  .map((q) => (
                    <Animated.View key={q} exiting={FadeOut.duration(150)} style={styles.question}>
                      <T variant="caption" style={{ flex: 1 }}>
                        {q}
                      </T>
                      <Press onPress={() => answer(q)} style={styles.yes} accessibilityLabel={`Yes: ${q}`}>
                        <T variant="caption" weight="medium" tone="onInk">
                          Yes
                        </T>
                      </Press>
                      <Press onPress={() => setAnswered((a) => [...a, q])} style={styles.no} accessibilityLabel={`No: ${q}`}>
                        <T variant="caption" weight="medium">
                          No
                        </T>
                      </Press>
                    </Animated.View>
                  ))}
              </View>
            ) : null}

            <View style={styles.card}>
              <View style={styles.listHead}>
                <T weight="medium">On the plate</T>
                <T variant="caption" tone="soft">
                  Tap − or + to adjust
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
            <T variant="micro" tone="faint" align="center">
              Estimates, not lab measurements. Plateful is not medical advice.
            </T>
          </Animated.View>
        ) : null}
      </ScrollView>

      <View style={[styles.topBar, { top: insets.top + space.sm }]} pointerEvents="box-none">
        <RoundButton icon={ChevronLeft} onPress={() => router.back()} label="Back" testID="review-back" />
        <T weight="medium">{status === 'analyzing' ? 'Analyzing' : 'Review meal'}</T>
        {photo ? (
          <Press onPress={() => router.replace('/scan')} style={styles.retake} accessibilityLabel="Retake photo">
            <RotateCcw size={14} color={color.ink} />
            <T variant="caption" weight="medium">
              Retake
            </T>
          </Press>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {status === 'ready' ? (
        <Animated.View entering={FadeIn.duration(250)} style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
          <View style={styles.grabber} />
          {result ? <TipBanner text={`${result.scoreReason} Meal score ${result.score} of 10.`} /> : null}
          <View style={styles.footerRow}>
            <RoundButton icon={PenLine} onPress={() => router.replace('/describe')} label="Describe it instead" size={52} />
            <Button
              label={`Log ${SLOT_LABEL[slot].toLowerCase()}, ${formatKcal(total.kcal)} kcal`}
              icon={Check}
              onPress={log}
              disabled={items.length === 0}
              testID="log-meal"
              style={{ flex: 1 }}
            />
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * Numbered labels placed where the model says each food sits. The photo is drawn with "cover", so
 * positions are mapped through the same crop. Items without a position fall back to a row.
 */
function PhotoPins({ items }: { items: FoodItem[] }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const aspect = 4 / 3;
  const scale = Math.max(box.w / aspect, box.h);
  const dispW = scale * aspect;
  const dispH = scale;
  const offX = (box.w - dispW) / 2;
  const offY = (box.h - dispH) / 2;
  const placed = items.filter((i) => i.at).slice(0, 5);
  const loose = items.filter((i) => !i.at).slice(0, 3);
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      pointerEvents="none"
      accessibilityElementsHidden
    >
      {box.w > 0
        ? placed.map((item, i) => {
            const x = Math.min(box.w - 70, Math.max(8, offX + item.at!.x * dispW - 14));
            const y = Math.min(box.h - 36, Math.max(8, offY + item.at!.y * dispH - 14));
            return (
              <View key={item.id} style={[styles.pin, { position: 'absolute', left: x, top: y }]}>
                <View style={styles.pinNum}>
                  <T variant="micro" weight="semibold" tone="onInk">
                    {i + 1}
                  </T>
                </View>
                <T variant="micro" weight="medium" numberOfLines={1}>
                  {item.name}
                </T>
              </View>
            );
          })
        : null}
      {loose.length ? (
        <View style={styles.pins}>
          {loose.map((item, i) => (
            <View key={item.id} style={styles.pin}>
              <View style={styles.pinNum}>
                <T variant="micro" weight="semibold" tone="onInk">
                  {placed.length + i + 1}
                </T>
              </View>
              <T variant="micro" weight="medium" numberOfLines={1}>
                {item.name}
              </T>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const CONFIDENCE_LABEL: Record<Confidence, string> = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' };

/** Viewfinder corners over the photo, as on the camera. */
function Brackets() {
  const c = { position: 'absolute' as const, width: 26, height: 26, borderColor: 'rgba(255,255,255,0.9)' };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[c, { top: 16, left: 16, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 10 }]} />
      <View style={[c, { top: 16, right: 16, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 10 }]} />
      <View style={[c, { bottom: 16, left: 16, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 10 }]} />
      <View style={[c, { bottom: 16, right: 16, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 10 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { height: PHOTO_HEIGHT, borderRadius: radius.hero, overflow: 'hidden', backgroundColor: color.sunk },
  noPhoto: { alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface },
  sweep: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 3,
    backgroundColor: color.onInk,
    shadowColor: '#fff',
    shadowOpacity: 0.9,
    shadowRadius: 12,
  },
  veil: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(21,21,23,0.18)' },
  pins: { position: 'absolute', left: 14, right: 14, bottom: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingLeft: 4,
    paddingRight: 10,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.92)',
    maxWidth: 170,
  },
  pinNum: { width: 20, height: 20, borderRadius: 10, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center' },
  steps: { gap: space.md },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.inkFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNow: { borderColor: color.primary, borderWidth: 2 },
  stepDone: { backgroundColor: color.primary, borderColor: color.primary },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  confidence: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: color.primary,
  },
  card: { backgroundColor: color.surface, borderRadius: radius.card, padding: space.lg, gap: space.md },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
  },
  yes: { height: 32, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: color.primary, justifyContent: 'center' },
  no: { height: 32, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: color.ground, justifyContent: 'center' },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  failure: { gap: space.md, padding: space.lg, borderRadius: radius.card, backgroundColor: color.surface },
  topBar: {
    position: 'absolute',
    left: gutter,
    right: gutter,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  retake: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space.md,
    paddingHorizontal: gutter,
    paddingTop: space.sm,
    backgroundColor: color.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
  },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: color.sunk },
});
