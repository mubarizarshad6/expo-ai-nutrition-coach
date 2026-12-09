import { deepStrictEqual as assertEquals, ok as assert } from 'node:assert/strict';

import { memoryQuota, post, scriptedProvider, silent } from '../_shared/testing.ts';
import { createHandler } from './handler.ts';

const good = {
  isFood: true,
  title: 'Salmon rice bowl',
  items: [
    { name: 'Salmon', portion: '1 fillet', grams: 150, macros: { kcal: 306, protein: 34, carbs: 0, fat: 18 }, confidence: 'high' },
    // Calories disagree with the macros (should be ~232): the function trusts the macros.
    { name: 'Rice', portion: '1 cup', grams: 180, macros: { kcal: 400, protein: 4, carbs: 54, fat: 0 }, confidence: 'medium' },
  ],
  score: 8,
  scoreReason: 'Lots of protein, moderate carbs.',
  questions: ['Was there soy sauce or mayo on top?'],
};

const deps = (replies: string[], limit = 3) => {
  const provider = scriptedProvider(replies);
  const quota = memoryQuota(limit);
  return { provider, quota, handler: createHandler({ provider, quota, now: () => new Date('2026-12-09T18:00:00Z'), log: silent }) };
};

Deno.test('returns a validated estimate and reconciles calories with macros', async () => {
  const { handler, provider, quota } = deps(['Here you go:\n```json\n' + JSON.stringify(good) + '\n```']);
  const res = await handler(post({ image: 'aGVsbG8=', day: '2026-12-09' }));
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.items[1].macros.kcal, 232);
  assertEquals(quota.used.scan, 1);
  assert(provider.requests[0]!.turns[0]!.content.some((c) => c.type === 'image'));
});

Deno.test('repairs one malformed answer before giving up', async () => {
  const { handler, provider } = deps(['{"isFood": true, "title": ""}', JSON.stringify(good)]);
  const res = await handler(post({ text: 'salmon and rice' }));
  assertEquals(res.status, 200);
  assertEquals(provider.requests.length, 2);
  assertEquals(provider.requests[1]!.turns.length, 3);
});

Deno.test('refunds the scan when the answer stays unreadable', async () => {
  const { handler, quota } = deps(['not json', 'still not json']);
  const res = await handler(post({ text: 'soup' }));
  assertEquals(res.status, 502);
  assertEquals(quota.used.scan, 0);
});

Deno.test('says when the photo has no food, without charging for it', async () => {
  const { handler, quota } = deps([JSON.stringify({ ...good, isFood: false, items: [] })]);
  const res = await handler(post({ image: 'aGVsbG8=' }));
  assertEquals(res.status, 422);
  assertEquals((await res.json()).error.code, 'not_food');
  assertEquals(quota.used.scan, 0);
});

Deno.test('stops at the daily limit before calling the model', async () => {
  const { handler, provider } = deps([], 0);
  const res = await handler(post({ text: 'toast' }));
  assertEquals(res.status, 429);
  assertEquals(provider.requests.length, 0);
});

Deno.test('rejects empty and oversized requests', async () => {
  const { handler } = deps([]);
  assertEquals((await handler(post({}))).status, 400);
  assertEquals((await handler(post({ image: 'A'.repeat(8_000_001) }))).status, 413);
});
