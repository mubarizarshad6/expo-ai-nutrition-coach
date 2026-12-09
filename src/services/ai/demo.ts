import { demoBurgerItems } from '@/data/demo';
import { parseScanResult, type ScanResult } from '@/domain/schemas';
import { demoPlan } from '@/data/demoPlan';
import { addDays, dayKey } from '@/domain/progress';
import { now } from '@/lib/clock';

import { AiError, type AiClient, type CoachContext, type CoachReply } from './types';

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new AiError('unknown', 'Stopped'));
    });
  });

const burger = (): ScanResult =>
  parseScanResult({
    isFood: true,
    title: 'Double cheeseburger and fries',
    items: demoBurgerItems().map(({ id: _id, ...rest }) => rest),
    score: 3,
    scoreReason: 'Plenty of protein, but the fries push fat and calories well past what is left today.',
    questions: ['Any mayo or burger sauce under the bun?', 'Were the fries a shared plate?'],
  });

function describeToResult(text: string): ScanResult {
  const t = text.toLowerCase();
  if (t.includes('yogurt') || t.includes('yoghurt')) {
    return parseScanResult({
      isFood: true,
      title: 'Greek yogurt with honey',
      items: [
        {
          name: 'Greek yogurt 2%',
          portion: '170 g',
          grams: 170,
          macros: { kcal: 124, protein: 17, carbs: 7, fat: 3.4 },
          confidence: 'high',
        },
        { name: 'Honey', portion: '1 tsp', grams: 7, macros: { kcal: 21, protein: 0, carbs: 6, fat: 0 }, confidence: 'medium' },
      ],
      score: 8,
      scoreReason: 'High protein for very few calories.',
      questions: [],
    });
  }
  return { ...burger(), title: text.trim().slice(0, 60) || 'Meal' };
}

function replyFor(message: string, ctx: CoachContext): CoachReply {
  const left = Math.round(ctx.targets.kcal - ctx.eaten.kcal);
  const proteinLeft = Math.max(0, Math.round(ctx.targets.protein - ctx.eaten.protein));
  const m = message.toLowerCase();
  if (left <= 0 && (m.includes('dinner') || m.includes('eat') || m.includes('tonight'))) {
    return {
      text: `You're about ${-left} kcal over today, so there's no need for a full dinner. One day over doesn't move your trend. If you're still hungry, these are light and add protein:`,
      suggestions: [
        { title: 'Greek yogurt with berries', macros: { kcal: 160, protein: 18, carbs: 16, fat: 3 }, why: 'Filling, mostly protein.' },
        { title: 'Miso soup and edamame', macros: { kcal: 190, protein: 14, carbs: 13, fat: 9 }, why: 'Warm and savory, and small.' },
      ],
    };
  }
  if (m.includes('dinner') || m.includes('eat') || m.includes('tonight')) {
    return {
      text: `You have ${left} kcal and ${proteinLeft} g of protein left. Here are three dinners that land inside that and take under 25 minutes:`,
      suggestions: [
        {
          title: 'Miso salmon, greens and rice',
          macros: { kcal: 509, protein: 38, carbs: 46, fat: 19 },
          why: 'Closes most of your protein gap.',
        },
        {
          title: 'Turkey chili with black beans',
          macros: { kcal: 445, protein: 40, carbs: 42, fat: 13 },
          why: 'Big bowl, plenty of fiber, leaves room for dessert.',
        },
        {
          title: 'Shrimp tacos with slaw',
          macros: { kcal: 438, protein: 34, carbs: 44, fat: 14 },
          why: 'Fast, and three tacos feels like a real dinner.',
        },
      ],
    };
  }
  if (m.includes('snack')) {
    return {
      text: `Three snacks that add protein without eating into your day, all under 200 kcal:`,
      suggestions: [
        {
          title: 'Greek yogurt with berries',
          macros: { kcal: 160, protein: 18, carbs: 16, fat: 3 },
          why: '18 g of protein, and it feels like dessert.',
        },
        {
          title: 'Cottage cheese and pineapple',
          macros: { kcal: 179, protein: 20, carbs: 18, fat: 3 },
          why: 'Already in your meal plan this week.',
        },
        {
          title: 'Edamame with sea salt',
          macros: { kcal: 190, protein: 17, carbs: 13, fat: 8 },
          why: 'Savory, filling, and plant protein.',
        },
      ],
    };
  }
  if (m.includes('tomorrow') || m.includes('plan')) {
    return {
      text: `Tomorrow, lead with protein so the evening is easier. Aim for about ${ctx.targets.kcal} kcal and ${ctx.targets.protein} g of protein, split like this:`,
      suggestions: [
        {
          title: 'Spinach and feta egg scramble',
          macros: { kcal: 353, protein: 26, carbs: 26, fat: 17 },
          why: 'A third of your protein before 9 AM.',
        },
        {
          title: 'Chicken, quinoa and roast pepper bowl',
          macros: { kcal: 476, protein: 44, carbs: 48, fat: 12 },
          why: 'Lunch that keeps you full through the afternoon.',
        },
        {
          title: 'Miso salmon with greens and rice',
          macros: { kcal: 507, protein: 38, carbs: 46, fat: 19 },
          why: 'Leaves room for a snack.',
        },
      ],
    };
  }
  if (m.includes('plateau') || m.includes('stuck') || m.includes('weight')) {
    return {
      text: 'Your trend is still moving down, about 0.36 kg a week over the last fortnight. Daily weigh-ins bounce with salt, water and sleep, so judge by the trend line, not a single morning. If it holds flat for three weeks, we can take 100 kcal off your target.',
    };
  }
  return {
    text: `Today you've had ${Math.round(ctx.eaten.kcal)} kcal of your ${ctx.targets.kcal}. The easiest win is protein: ${proteinLeft} g to go. Greek yogurt, eggs, tofu or a chicken breast would each cover a third of that.`,
  };
}

/**
 * The coach without a backend: answers are scripted from the day's real numbers and stream
 * word by word with the same timing a model would, so the UI behaves exactly as in production.
 */
export const demoAi: AiClient = {
  async scanMeal() {
    await wait(2600);
    return burger();
  },
  async describeMeal(text) {
    await wait(1400);
    return describeToResult(text);
  },
  async coach(history, ctx, onDelta, signal) {
    const last = [...history].reverse().find((m) => m.role === 'user');
    const reply = replyFor(last?.text ?? '', ctx);
    await wait(700, signal);
    const words = reply.text.split(/(\s+)/);
    let out = '';
    for (const w of words) {
      out += w;
      onDelta(out);
      await wait(w.trim() ? 28 : 0, signal);
    }
    return reply;
  },
  async mealPlan() {
    await wait(3000);
    const plan = demoPlan(dayKey(now()));
    return { days: plan.days.map((d) => ({ meals: d.meals })) };
  },
};

export const _test = { replyFor, describeToResult, addDays };
