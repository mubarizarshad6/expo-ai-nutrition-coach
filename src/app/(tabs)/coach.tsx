import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUp, Eye, Plus, Square } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDay } from '@/data/hooks';
import { useApp } from '@/data/store';
import { formatKcal, mealTotal, slotForHour, SLOT_LABEL } from '@/domain/nutrition';
import { remainingQuota } from '@/domain/quota';
import type { ChatMessage, MealIdea } from '@/domain/types';
import { now } from '@/lib/clock';
import { newId } from '@/lib/id';
import { ai, AiError, type CoachContext } from '@/services/ai';
import { Press } from '@/ui/Press';
import { HeaderWash, TAB_BAR_SPACE } from '@/ui/soft';
import { T, Voice } from '@/ui/Text';
import { color, font, gutter, radius, space } from '@/theme/tokens';

const STARTERS = ['What should I have for dinner?', 'Am I on track this week?', 'Why is my weight up this morning?'];

function Caret() {
  const reduced = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduced) o.set(withRepeat(withTiming(0.15, { duration: 500 }), -1, true));
  }, [o, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.caret, style]} />;
}

function Idea({ idea, onLog }: { idea: MealIdea; onLog: () => void }) {
  const m = idea.macros;
  return (
    <View style={styles.idea}>
      <View style={{ flex: 1, gap: 3 }}>
        <T weight="semibold">{idea.title}</T>
        <T variant="caption" numeric>
          <T variant="caption" weight="heavy" numeric>
            {formatKcal(m.kcal)} kcal
          </T>
          <T variant="caption" tone="soft" numeric>
            {'   '}P {m.protein} g C {m.carbs} g F {m.fat} g
          </T>
        </T>
        <T variant="caption" tone="soft">
          {idea.why}
        </T>
      </View>
      <Press onPress={onLog} style={styles.ideaAdd} accessibilityLabel={`Log ${idea.title}`} haptic>
        <Plus size={18} color={color.ink} />
      </Press>
    </View>
  );
}

function Message({ m, onLogIdea }: { m: ChatMessage; onLogIdea: (i: MealIdea) => void }) {
  if (m.role === 'user') {
    return (
      <Animated.View entering={FadeInDown.duration(220)} style={styles.userRow}>
        <View style={styles.userBubble}>
          <T tone="onInk">{m.text}</T>
        </View>
      </Animated.View>
    );
  }
  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.coachRow} testID={m.status === 'done' ? 'coach-reply' : undefined}>
      {m.status === 'error' ? (
        <T tone="over">{m.text}</T>
      ) : (
        <Voice accessibilityLiveRegion="polite">
          {m.text}
          {m.status === 'streaming' ? <Voice style={{ color: color.highlight }}> ▍</Voice> : null}
        </Voice>
      )}
      {m.status === 'streaming' && !m.text ? <Caret /> : null}
      {m.suggestions?.length ? (
        <View style={styles.ideas}>
          {m.suggestions.map((s, i) => (
            <View key={s.title}>
              {i > 0 ? <View style={styles.ideaRule} /> : null}
              <Idea idea={s} onLog={() => onLogIdea(s)} />
            </View>
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

export default function CoachScreen() {
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const abort = useRef<AbortController | null>(null);
  const [draft, setDraft] = useState('');
  const { chat, appendChat, patchChat, tier, countUsage, saveMeal, profile } = useApp();
  const used = useApp((s) => s.usedToday('coach'));
  const { meals, totals, targets, remaining } = useDay();
  const busy = chat.some((m) => m.status === 'streaming');
  const left = remainingQuota(tier, 'coach', used);
  const { ask } = useLocalSearchParams<{ ask?: string }>();

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [chat]);

  const context = (): CoachContext => ({
    targets,
    eaten: totals,
    meals: meals.map((m) => ({ slot: m.slot, title: m.title, kcal: mealTotal(m).kcal, protein: mealTotal(m).protein })),
    goal: profile?.goal ?? 'maintain',
    localTime: now().toISOString(),
  });

  const send = async (text: string) => {
    const body = text.trim();
    if (!body || busy) return;
    if (left === 0) {
      router.push('/paywall');
      return;
    }
    setDraft('');
    const user: ChatMessage = { id: newId(), role: 'user', text: body, createdAt: now().toISOString(), status: 'done' };
    const reply: ChatMessage = { id: newId(), role: 'coach', text: '', createdAt: now().toISOString(), status: 'streaming' };
    appendChat(user);
    appendChat(reply);
    abort.current = new AbortController();
    try {
      const result = await ai.coach([...useApp.getState().chat], context(), (t) => patchChat(reply.id, { text: t }), abort.current.signal);
      patchChat(reply.id, { text: result.text, suggestions: result.suggestions, status: 'done' });
      countUsage('coach');
    } catch (e) {
      const stopped = abort.current?.signal.aborted;
      const message =
        e instanceof AiError && e.code === 'quota'
          ? 'That was today’s last free reply. Pro removes the limit.'
          : stopped
            ? useApp.getState().chat.find((m) => m.id === reply.id)?.text || 'Stopped.'
            : 'The coach couldn’t answer just now. Check your connection and ask again.';
      patchChat(reply.id, { text: message, status: stopped ? 'done' : 'error' });
    }
  };

  // A question handed over from another screen (for example the weekly insight) is sent once.
  const askedRef = useRef<string | null>(null);
  useEffect(() => {
    if (ask && askedRef.current !== ask) {
      askedRef.current = ask;
      void send(ask);
      router.setParams({ ask: undefined });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);

  const logIdea = (idea: MealIdea) => {
    const at = now();
    const kcalFromMacros = idea.macros.protein * 4 + idea.macros.carbs * 4 + idea.macros.fat * 9;
    saveMeal({
      id: newId(),
      slot: slotForHour(at.getHours() + at.getMinutes() / 60),
      title: idea.title,
      loggedAt: at.toISOString(),
      source: 'plan',
      items: [
        {
          id: newId(),
          name: idea.title,
          portion: '1 serving',
          grams: 0,
          macros: { ...idea.macros, kcal: idea.macros.kcal || kcalFromMacros },
          confidence: 'medium',
        },
      ],
      updatedAt: at.toISOString(),
    });
    router.navigate('/');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <HeaderWash height={260} />
      <View style={[styles.header, { paddingTop: insets.top + space.md }]}>
        <View style={styles.titleRow}>
          <T variant="headline" weight="medium">
            Coach
          </T>
          {tier === 'free' ? (
            <Press onPress={() => router.push('/paywall')} accessibilityLabel={`${left} free replies left today. See Pro.`}>
              <T variant="caption" tone="soft" numeric>
                {left} free {left === 1 ? 'reply' : 'replies'} left today
              </T>
            </Press>
          ) : null}
        </View>
        <View style={styles.context} accessible accessibilityLabel={`The coach can see your ${meals.length} meals today and your targets`}>
          <Eye size={14} color={color.inkSoft} />
          <T variant="caption" tone="soft" numeric>
            Sees today: {meals.length} {meals.length === 1 ? 'meal' : 'meals'}, {formatKcal(Math.max(remaining, 0))} kcal left
          </T>
        </View>
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={styles.thread} keyboardDismissMode="interactive">
        {chat.length === 0 ? (
          <View style={{ gap: space.md, paddingTop: space.xl }} testID="coach-empty">
            <Voice style={{ fontSize: 22, lineHeight: 30 }}>
              Ask about anything you eat. I can see what you’ve logged today and the targets you set, so answers start from your real
              numbers.
            </Voice>
            <T variant="caption" tone="soft">
              Suggestions are general guidance, not medical advice.
            </T>
          </View>
        ) : (
          chat.map((m) => <Message key={m.id} m={m} onLogIdea={logIdea} />)
        )}
      </ScrollView>

      {!busy ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.starters} style={{ flexGrow: 0 }}>
          {STARTERS.map((s) => (
            <Press
              key={s}
              onPress={() => void send(s)}
              style={styles.starter}
              accessibilityLabel={`Ask: ${s}`}
              testID={`starter-${STARTERS.indexOf(s)}`}
            >
              <T variant="caption" weight="semibold">
                {s}
              </T>
            </Press>
          ))}
        </ScrollView>
      ) : null}

      <View style={[styles.composer, { paddingBottom: TAB_BAR_SPACE - space.sm }]}>
        <TextInput
          testID="coach-input"
          value={draft}
          onChangeText={setDraft}
          placeholder={`Ask about ${SLOT_LABEL[slotForHour(now().getHours())].toLowerCase()}, swaps, your trend…`}
          placeholderTextColor={color.inkFaint}
          style={styles.input}
          multiline
          maxLength={600}
          onSubmitEditing={() => void send(draft)}
          submitBehavior="submit"
          returnKeyType="send"
          accessibilityLabel="Message the coach"
        />
        {busy ? (
          <Press onPress={() => abort.current?.abort()} style={styles.send} accessibilityLabel="Stop the reply">
            <Square size={14} color={color.onInk} fill={color.onInk} />
          </Press>
        ) : (
          <Press
            onPress={() => void send(draft)}
            disabled={!draft.trim()}
            style={[styles.send, !draft.trim() && { opacity: 0.35 }]}
            accessibilityLabel="Send"
            testID="coach-send"
            haptic
          >
            <ArrowUp size={20} color={color.onInk} strokeWidth={2.4} />
          </Press>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: gutter, paddingBottom: space.md, gap: space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  context: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  thread: { paddingHorizontal: gutter, paddingVertical: space.lg, gap: space.xl },
  userRow: { alignItems: 'flex-end' },
  userBubble: {
    maxWidth: '82%',
    backgroundColor: color.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomRightRadius: 6,
  },
  coachRow: { gap: space.md, paddingRight: space.sm },
  caret: { width: 9, height: 18, backgroundColor: color.highlight, borderRadius: 1, marginTop: -space.sm },
  ideas: { backgroundColor: color.surface, borderRadius: radius.card, paddingHorizontal: space.lg },
  idea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
  },
  ideaRule: { height: StyleSheet.hairlineWidth, backgroundColor: color.rule },
  ideaAdd: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starters: { paddingHorizontal: gutter, gap: space.sm, paddingBottom: space.sm },
  starter: { height: 34, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: color.surface, justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, paddingHorizontal: gutter, paddingTop: space.xs },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    borderRadius: 23,
    backgroundColor: color.surface,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: font.regular,
    fontSize: 15,
    color: color.ink,
  },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center' },
});
