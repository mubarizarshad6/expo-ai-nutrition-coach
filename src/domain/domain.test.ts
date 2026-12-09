import { demoProfile } from '@/data/demo';
import { demoPlan } from '@/data/demoPlan';

import { extraFor, isSharingQuestion } from './extras';
import { dayTotal, fitScore, itemsTotal, kcalFromMacros, resizeItem, slotForHour } from './nutrition';
import { addDays, daysBetween, formatQuantity, loggingStreak, shoppingList, weeklyChange, weightTrend } from './progress';
import { DAILY_LIMITS, remainingQuota } from './quota';
import { parseScanResult, scanResultSchema } from './schemas';
import { clampWeeklyRate, computeTargets, restingKcal, SAFE_FLOOR_KCAL } from './targets';
import type { FoodItem, Meal, Profile } from './types';

const item = (kcal: number, protein = 0, carbs = 0, fat = 0, grams = 100): FoodItem => ({
  id: 'x',
  name: 'Food',
  portion: `${grams} g`,
  grams,
  macros: { kcal, protein, carbs, fat },
  confidence: 'high',
});

describe('targets', () => {
  it('uses Mifflin-St Jeor for resting energy', () => {
    // 10*74.2 + 6.25*168 - 5*34 - 161 = 1461
    expect(Math.round(restingKcal(demoProfile, 2026))).toBe(1461);
  });

  it('builds a deficit from the weekly rate and sets protein from body weight', () => {
    const t = computeTargets(demoProfile, 2026);
    expect(t.kcal).toBe(1820);
    expect(t.protein).toBe(134);
    expect(t.protein * 4 + t.carbs * 4 + t.fat * 9).toBeGreaterThan(t.kcal - 20);
    expect(t.flooredAtSafeMinimum).toBe(false);
  });

  it('never goes below the safe floor, whatever is asked', () => {
    const small: Profile = { ...demoProfile, weightKg: 50, heightCm: 152, activity: 'sedentary', weeklyRateKg: -1 };
    const t = computeTargets(small, 2026);
    expect(t.kcal).toBe(SAFE_FLOOR_KCAL.female);
    expect(t.flooredAtSafeMinimum).toBe(true);
  });

  it('caps weight loss at 1% of body weight a week and gain at 0.5 kg', () => {
    expect(clampWeeklyRate({ goal: 'lose', weightKg: 60, weeklyRateKg: -1 })).toBe(-0.6);
    expect(clampWeeklyRate({ goal: 'gain', weightKg: 60, weeklyRateKg: 2 })).toBe(0.5);
    expect(clampWeeklyRate({ goal: 'maintain', weightKg: 60, weeklyRateKg: -1 })).toBe(0);
  });
});

describe('nutrition', () => {
  it('totals items and days', () => {
    expect(itemsTotal([item(100, 5, 10, 4), item(50, 1, 2, 3)])).toEqual({ kcal: 150, protein: 6, carbs: 12, fat: 7 });
    const meal = { items: [item(300)], loggedAt: '2026-12-09T08:00:00Z' } as Meal;
    expect(dayTotal([meal, meal]).kcal).toBe(600);
  });

  it('scales macros with the portion', () => {
    const resized = resizeItem(item(200, 10, 20, 8, 100), 150);
    expect(resized.macros).toEqual({ kcal: 300, protein: 15, carbs: 30, fat: 12 });
    expect(resized.portion).toBe('150 g');
  });

  it('picks the meal slot from the time of day', () => {
    expect([7, 12, 16, 19.5].map(slotForHour)).toEqual(['breakfast', 'lunch', 'snack', 'dinner']);
  });

  it('scores a lean, in-budget meal above a heavy one', () => {
    const lean = { kcal: 500, protein: 45, carbs: 40, fat: 15 };
    const heavy = { kcal: 1330, protein: 62, carbs: 102, fat: 75 };
    expect(fitScore(lean, 620)).toBeGreaterThan(fitScore(heavy, 620));
    expect(fitScore(heavy, 620)).toBeLessThanOrEqual(4);
  });
});

describe('scan result contract', () => {
  const valid = {
    isFood: true,
    title: 'Burger',
    items: [{ name: 'Patty', portion: '1', grams: 120, macros: { kcal: 900, protein: 20, carbs: 0, fat: 20 }, confidence: 'high' }],
    score: 4,
    scoreReason: 'Heavy.',
    questions: [],
  };

  it('trusts macros over a calorie number that does not add up', () => {
    const parsed = parseScanResult(valid);
    expect(parsed.items[0]!.macros.kcal).toBe(kcalFromMacros(valid.items[0]!.macros));
  });

  it('rejects impossible values and too many questions', () => {
    expect(scanResultSchema.safeParse({ ...valid, score: 11 }).success).toBe(false);
    expect(scanResultSchema.safeParse({ ...valid, questions: ['a', 'b', 'c', 'd'] }).success).toBe(false);
    expect(() => parseScanResult({ ...valid, items: [{ ...valid.items[0], grams: -5 }] })).toThrow();
  });
});

describe('progress', () => {
  it('counts a streak back from today, or from yesterday before anything is logged', () => {
    const meals = ['2026-12-07', '2026-12-08', '2026-12-09'].map((d) => ({ loggedAt: new Date(`${d}T12:00:00`).toISOString() }));
    expect(loggingStreak(meals, '2026-12-09')).toBe(3);
    expect(loggingStreak(meals.slice(0, 2), '2026-12-09')).toBe(2);
    expect(loggingStreak(meals.slice(0, 1), '2026-12-09')).toBe(0);
  });

  it('smooths weight so one heavy morning barely moves the trend', () => {
    const points = weightTrend([
      { id: '1', date: '2026-12-01', kg: 75 },
      { id: '2', date: '2026-12-02', kg: 75 },
      { id: '3', date: '2026-12-03', kg: 77 },
    ]);
    expect(points[2]!.trend).toBeCloseTo(75.2, 5);
  });

  it('treats a gap between weigh-ins as several days of smoothing', () => {
    const points = weightTrend([
      { id: '1', date: '2026-12-01', kg: 75 },
      { id: '2', date: '2026-12-11', kg: 74 },
    ]);
    expect(points[1]!.trend).toBeCloseTo(75 - (1 - 0.9 ** 10), 2);
  });

  it('reports the weekly rate of the trend', () => {
    const w = Array.from({ length: 21 }, (_, i) => ({ id: `${i}`, date: addDays('2026-11-19', i), kg: 76 - i * 0.05 }));
    const rate = weeklyChange(weightTrend(w));
    expect(rate).toBeLessThan(0);
    expect(weeklyChange(weightTrend(w.slice(0, 2)))).toBeNull();
  });

  it('counts days across month and year boundaries', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('merges a week of ingredients into one list grouped by aisle', () => {
    const groups = shoppingList(demoPlan('2026-12-09'));
    expect(groups[0]!.aisle).toBe('produce');
    const oil = groups.flatMap((g) => g.lines).filter((l) => l.name === 'Olive oil');
    expect(oil).toHaveLength(1);
    expect(oil[0]!.quantity).toBe(7); // once a day in the alternating lunches
    expect(formatQuantity({ quantity: 1250, unit: 'g' })).toBe('1.3 kg');
    expect(formatQuantity({ quantity: 2, unit: 'pc' })).toBe('2');
  });
});

describe('hidden extras and quotas', () => {
  it('turns a question about sauce or oil into a typical portion', () => {
    expect(extraFor('Any mayo under the bun?', 'a')?.name).toBe('Mayonnaise');
    expect(extraFor('Was it cooked in oil?', 'b')?.macros.fat).toBe(14);
    expect(extraFor('Was it spicy?', 'c')).toBeNull();
    expect(isSharingQuestion('Were the fries a shared plate?')).toBe(true);
  });

  it('never reports a negative allowance', () => {
    expect(remainingQuota('free', 'scan', 1)).toBe(DAILY_LIMITS.free.scan - 1);
    expect(remainingQuota('free', 'scan', 99)).toBe(0);
    expect(remainingQuota('free', 'plan', 0)).toBe(0);
  });
});
