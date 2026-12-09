import { demoChat } from '@/data/demo';
import { useApp } from '@/data/store';
import { DAILY_LIMITS } from '@/domain/quota';
import { pinClock } from '@/lib/clock';

import { _test as demo } from './ai/demo';
import { createSseParser } from './ai/sse';
import { lookupBarcode, parseOffProduct, SAMPLE_FOOD, servingItem } from './foods';
import { useScan } from './scanSession';
import { toRow } from './sync';

beforeAll(() => pinClock(new Date('2026-12-09T18:40:00')));
beforeEach(() => {
  useApp.getState().loadDemo();
  useScan.getState().clear();
});

describe('coach stream parser', () => {
  it('reassembles events split across network chunks', () => {
    const parse = createSseParser();
    const wire = 'data: {"type":"delta","text":"Hel"}\n\ndata: {"type":"delta","text":"lo"}\n\ndata: {"type":"done"}\n\n';
    const events = [wire.slice(0, 20), wire.slice(20, 51), wire.slice(51)].flatMap(parse);
    expect(events).toEqual([{ type: 'delta', text: 'Hel' }, { type: 'delta', text: 'lo' }, { type: 'done' }]);
  });

  it('skips a malformed event and keeps going', () => {
    const parse = createSseParser();
    expect(parse('data: {oops\n\ndata: {"type":"done"}\n\n')).toEqual([{ type: 'done' }]);
  });
});

describe('Open Food Facts', () => {
  it('normalises a product and scales a serving', () => {
    const food = parseOffProduct('3017620422003', {
      product_name: 'Hazelnut spread',
      brands: 'Acme, Other',
      serving_size: '15 g',
      serving_quantity: '15',
      nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 },
    })!;
    expect(food.brand).toBe('Acme');
    const two = servingItem(food, 2, 'id');
    expect(two.grams).toBe(30);
    expect(two.macros).toEqual({ kcal: 162, protein: 2, carbs: 17, fat: 9 });
  });

  it('falls back to kilojoules and rejects products with no nutrition panel', () => {
    expect(
      parseOffProduct('1', { nutriments: { energy_100g: 418.4, proteins_100g: 1, carbohydrates_100g: 1, fat_100g: 1 } })!.per100g.kcal,
    ).toBeCloseTo(100);
    expect(parseOffProduct('1', { product_name: 'Water', nutriments: {} })).toBeNull();
  });

  it('explains when a product is not in the database', async () => {
    const fetcher = jest.fn(async () => new Response(JSON.stringify({ status: 0 }), { status: 200 }));
    await expect(lookupBarcode('0123456789012', fetcher as unknown as typeof fetch)).rejects.toThrow(/no nutrition panel/);
    await expect(lookupBarcode('abc', fetcher as unknown as typeof fetch)).rejects.toThrow(/not a food product/);
  });
});

describe('sync row mapping', () => {
  it('writes a deleted meal as a tombstone so other devices drop it too', () => {
    const row = toRow({ id: 'm', table: 'meals', op: 'delete', key: 'meal-1', attempts: 0, queuedAt: '2026-12-09T18:00:00Z' }, 'user-1');
    expect(row).toMatchObject({ id: 'meal-1', user_id: 'user-1', deleted_at: '2026-12-09T18:00:00Z' });
  });

  it('maps app fields to columns', () => {
    const meal = useApp.getState().meals.at(-1)!;
    const row = toRow(
      { id: 'm', table: 'meals', op: 'upsert', key: meal.id, row: { ...meal }, attempts: 0, queuedAt: meal.updatedAt },
      'u',
      'u/x.jpg',
    );
    expect(row).toMatchObject({ id: meal.id, user_id: 'u', logged_at: meal.loggedAt, photo_path: 'u/x.jpg', deleted_at: null });
  });
});

describe('outbox', () => {
  it('keeps only the latest change per row', () => {
    const { addWeighIn } = useApp.getState();
    addWeighIn(74.4);
    addWeighIn(74.1);
    const queued = useApp.getState().outbox.filter((m) => m.table === 'weigh_ins');
    expect(queued).toHaveLength(1);
    expect(queued[0]!.row).toMatchObject({ kg: 74.1 });
    expect(useApp.getState().profile!.weightKg).toBe(74.1);
  });
});

describe('scan session', () => {
  it('turns a photo into editable items and logs it as the current meal', async () => {
    jest.useFakeTimers();
    useScan.getState().startPhoto('demo:burger');
    expect(useScan.getState().status).toBe('analyzing');
    await jest.advanceTimersByTimeAsync(3000);
    jest.useRealTimers();
    const session = useScan.getState();
    expect(session.status).toBe('ready');
    expect(session.items.length).toBeGreaterThan(3);
    const before = useApp.getState().meals.length;
    const meal = session.commit();
    expect(meal.slot).toBe('dinner');
    expect(useApp.getState().meals).toHaveLength(before + 1);
    expect(useApp.getState().outbox.some((m) => m.key === meal.id)).toBe(true);
  });

  it('stops at the free daily limit without calling the model', async () => {
    for (let i = useApp.getState().usedToday('scan'); i < DAILY_LIMITS.free.scan; i++) useApp.getState().countUsage('scan');
    useScan.getState().startPhoto('demo:burger');
    await Promise.resolve();
    expect(useScan.getState().status).toBe('error');
    expect(useScan.getState().error?.code).toBe('quota');
  });
});

describe('demo coach', () => {
  it('answers from the real numbers of the day', () => {
    const reply = demo.replyFor('what should I eat for dinner', {
      targets: { kcal: 1820, protein: 134, carbs: 184, fat: 61, waterGlasses: 10, flooredAtSafeMinimum: false },
      eaten: { kcal: 1200, protein: 70, carbs: 145, fat: 38 },
      meals: [],
      goal: 'lose',
      localTime: '',
    });
    expect(reply.text).toContain('620 kcal');
    expect(reply.suggestions).toHaveLength(3);
    for (const s of reply.suggestions!) expect(s.macros.kcal).toBeLessThanOrEqual(620);
  });

  it('does not suggest a full dinner once the day is over budget', () => {
    const reply = demo.replyFor('dinner ideas?', {
      targets: { kcal: 1820, protein: 134, carbs: 184, fat: 61, waterGlasses: 10, flooredAtSafeMinimum: false },
      eaten: { kcal: 2300, protein: 130, carbs: 216, fat: 112 },
      meals: [],
      goal: 'lose',
      localTime: '',
    });
    expect(reply.text).toContain('480 kcal over');
    for (const s of reply.suggestions!) expect(s.macros.kcal).toBeLessThan(250);
  });

  it('seeds a conversation whose numbers match the demo day', () => {
    expect(demoChat('2026-12-09')[1]!.text).toContain('620 kcal and 64 g of protein');
  });

  it('describes a meal from text', () => {
    expect(demo.describeToResult('greek yogurt and honey').items).toHaveLength(2);
  });
});

it('has a sample barcode product with a sensible serving', () => {
  expect(servingItem(SAMPLE_FOOD, 1, 'x').macros.kcal).toBe(124);
});
