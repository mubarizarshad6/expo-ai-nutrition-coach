import { deepStrictEqual as assertEquals } from 'node:assert/strict';

import { memoryQuota, post, scriptedProvider, silent } from '../_shared/testing.ts';
import { createHandler, offTarget } from './handler.ts';

const meal = (slot: string, kcal: number) => ({
  slot,
  title: `${slot} meal`,
  minutes: 15,
  macros: { kcal, protein: 30, carbs: 50, fat: 15 },
  ingredients: [{ name: 'Oats', quantity: 50, unit: 'g', aisle: 'grains' }],
});
const plan = (kcalPerMeal: number) => ({
  days: Array.from({ length: 7 }, () => ({ meals: ['breakfast', 'lunch', 'dinner'].map((s) => meal(s, kcalPerMeal)) })),
});
const targets = { kcal: 1800, protein: 130, carbs: 180, fat: 60 };

Deno.test('flags days that miss the calorie target by more than 15%', () => {
  assertEquals(offTarget(plan(600), 1800), []);
  assertEquals(offTarget(plan(400), 1800).length, 7);
});

Deno.test('retries once when the plan misses the target, then returns it', async () => {
  const provider = scriptedProvider([JSON.stringify(plan(300)), JSON.stringify(plan(600))]);
  const handler = createHandler({ provider, quota: memoryQuota(3), now: () => new Date(), log: silent });
  const res = await handler(post({ targets, preferences: 'no pork' }));
  assertEquals(res.status, 200);
  assertEquals((await res.json()).days.length, 7);
  assertEquals(provider.requests.length, 2);
});

Deno.test('refuses unsafe targets and free accounts', async () => {
  const handler = createHandler({ provider: scriptedProvider([]), quota: memoryQuota(0), now: () => new Date(), log: silent });
  assertEquals((await handler(post({ targets: { ...targets, kcal: 900 } }))).status, 400);
  assertEquals((await handler(post({ targets }))).status, 429);
});
