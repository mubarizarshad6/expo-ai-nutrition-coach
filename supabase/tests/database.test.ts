/**
 * Database tests: Row Level Security, last-writer-wins upserts, AI quotas and account deletion.
 *
 * Runs the real migration on PGlite (Postgres compiled to WebAssembly) with a small Supabase stub,
 * then acts as different users the way PostgREST does. No Docker needed.
 *
 *   npm run test:db
 */
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DAILY_LIMITS } from '@/domain/quota';

const MAYA = '11111111-1111-4111-8111-111111111111';
const SAM = '22222222-2222-4222-8222-222222222222';
const read = (path: string) => readFileSync(join(__dirname, path), 'utf8');

const open: PGlite[] = [];
afterAll(async () => {
  await Promise.all(open.map((db) => db.close()));
});

async function setup(): Promise<PGlite> {
  const db = new PGlite();
  open.push(db);
  await db.exec(read('supabase_stub.sql'));
  for (const file of readdirSync(join(__dirname, '../migrations')).sort()) await db.exec(read(`../migrations/${file}`));
  await db.exec(`insert into auth.users (id, email) values ('${MAYA}', 'maya@example.com'), ('${SAM}', 'sam@example.com');`);
  return db;
}

async function as<T>(db: PGlite, userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
const items = (kcal: number) =>
  JSON.stringify([{ name: 'Food', portion: '1', grams: 100, macros: { kcal, protein: 10, carbs: 10, fat: 5 }, confidence: 'high' }]);

async function insertMeal(db: PGlite, userId: string, id = uuid(), updatedAt = '2026-12-09T12:00:00Z', title = 'Lunch bowl') {
  await db.query(
    `insert into public.meals (id, user_id, slot, title, logged_at, source, items, updated_at)
     values ($1, $2, 'lunch', $3, '2026-12-09T12:00:00Z', 'photo', $4::jsonb, $5)
     on conflict (id) do update set title = excluded.title, items = excluded.items, updated_at = excluded.updated_at`,
    [id, userId, title, items(500), updatedAt],
  );
  return id;
}

describe('row level security', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await setup();
  });

  it('lets people read and write only their own meals', async () => {
    const mine = await as(db, MAYA, () => insertMeal(db, MAYA));
    await as(db, SAM, () => insertMeal(db, SAM));
    const seen = await as(db, MAYA, () => db.query<{ id: string }>('select id from public.meals'));
    expect(seen.rows.map((r) => r.id)).toEqual([mine]);
    const update = await as(db, SAM, () => db.query(`update public.meals set title = 'hacked' where id = $1`, [mine]));
    expect(update.affectedRows).toBe(0);
  });

  it('rejects writing a row that claims to belong to someone else', async () => {
    await expect(as(db, SAM, () => insertMeal(db, MAYA))).rejects.toThrow(/row-level security/);
  });

  it('keeps weigh-ins and water private', async () => {
    await as(db, MAYA, () => db.query(`insert into public.weigh_ins (user_id, day, kg) values ($1, '2026-12-09', 74.2)`, [MAYA]));
    await as(db, MAYA, () => db.query(`insert into public.water_logs (user_id, day, glasses) values ($1, '2026-12-09', 5)`, [MAYA]));
    const w = await as(db, SAM, () => db.query('select * from public.weigh_ins'));
    const water = await as(db, SAM, () => db.query('select * from public.water_logs'));
    expect(w.rows).toHaveLength(0);
    expect(water.rows).toHaveLength(0);
  });

  it('does not let anyone grant themselves Pro', async () => {
    await expect(
      as(db, MAYA, () => db.query(`insert into public.entitlements (user_id, plan) values ($1, 'pro')`, [MAYA])),
    ).rejects.toThrow(/permission denied/);
    await expect(as(db, MAYA, () => db.query(`update public.ai_usage set count = 0`))).rejects.toThrow(/permission denied/);
  });

  it('keeps meal photos in each person’s own folder', async () => {
    await as(db, MAYA, () => db.query(`insert into storage.objects (bucket_id, name) values ('meal-photos', $1)`, [`${MAYA}/a.jpg`]));
    await expect(
      as(db, MAYA, () => db.query(`insert into storage.objects (bucket_id, name) values ('meal-photos', $1)`, [`${SAM}/b.jpg`])),
    ).rejects.toThrow(/row-level security/);
    const seen = await as(db, SAM, () => db.query(`select name from storage.objects`));
    expect(seen.rows).toHaveLength(0);
  });

  it('rejects data that breaks the table rules', async () => {
    await expect(
      as(db, MAYA, () => db.query(`insert into public.weigh_ins (user_id, day, kg) values ($1, '2026-12-08', 5)`, [MAYA])),
    ).rejects.toThrow(/check constraint/);
    await expect(
      as(db, MAYA, () =>
        db.query(`insert into public.meals (id, user_id, slot, title, logged_at, source) values ($1, $2, 'brunch', 'x', now(), 'photo')`, [
          uuid(),
          MAYA,
        ]),
      ),
    ).rejects.toThrow(/check constraint/);
  });
});

describe('last writer wins', () => {
  it('ignores a replayed upsert that is older than the stored row', async () => {
    const db = await setup();
    const id = await as(db, MAYA, () => insertMeal(db, MAYA, uuid(), '2026-12-09T12:05:00Z', 'Edited on phone'));
    await as(db, MAYA, () => insertMeal(db, MAYA, id, '2026-12-09T12:01:00Z', 'Stale offline copy'));
    const { rows } = await as(db, MAYA, () => db.query<{ title: string }>('select title from public.meals where id = $1', [id]));
    expect(rows[0]!.title).toBe('Edited on phone');
    await as(db, MAYA, () => insertMeal(db, MAYA, id, '2026-12-09T12:09:00Z', 'Newer edit'));
    const after = await as(db, MAYA, () =>
      db.query<{ title: string; kcal: number }>('select title, public.meal_kcal(items) as kcal from public.meals where id = $1', [id]),
    );
    expect(after.rows[0]).toEqual({ title: 'Newer edit', kcal: 500 });
  });
});

describe('AI quotas', () => {
  const consume = (db: PGlite, user: string, feature: string) =>
    as(
      db,
      user,
      async () => (await db.query<{ ok: boolean }>(`select public.consume_ai_quota($1, current_date) as ok`, [feature])).rows[0]!.ok,
    );

  it('allows the free daily scans, then stops without spending more', async () => {
    const db = await setup();
    const results = [];
    for (let i = 0; i < DAILY_LIMITS.free.scan + 2; i++) results.push(await consume(db, MAYA, 'scan'));
    expect(results).toEqual([...Array(DAILY_LIMITS.free.scan).fill(true), false, false]);
    const { rows } = await as(db, MAYA, () => db.query<{ count: number }>(`select count from public.ai_usage where feature = 'scan'`));
    expect(rows[0]!.count).toBe(DAILY_LIMITS.free.scan);
  });

  it('gives Pro the higher limit and free accounts no meal plans', async () => {
    const db = await setup();
    await db.query(`insert into public.entitlements (user_id, plan, expires_at) values ($1, 'pro', now() + interval '30 days')`, [SAM]);
    expect(await consume(db, MAYA, 'plan')).toBe(false);
    expect(await consume(db, SAM, 'plan')).toBe(true);
    for (let i = 0; i < DAILY_LIMITS.free.scan + 1; i++) expect(await consume(db, SAM, 'scan')).toBe(true);
  });

  it('treats an expired subscription as free', async () => {
    const db = await setup();
    await db.query(`insert into public.entitlements (user_id, plan, expires_at) values ($1, 'pro', now() - interval '1 day')`, [MAYA]);
    const pro = await as(db, MAYA, async () => (await db.query<{ p: boolean }>('select public.is_pro() as p')).rows[0]!.p);
    expect(pro).toBe(false);
  });

  it('refunds a unit when the model call fails', async () => {
    const db = await setup();
    await consume(db, MAYA, 'coach');
    await as(db, MAYA, () => db.query(`select public.refund_ai_quota('coach', current_date)`));
    const { rows } = await db.query<{ count: number }>(`select count from public.ai_usage where user_id = $1 and feature = 'coach'`, [
      MAYA,
    ]);
    expect(rows[0]!.count).toBe(0);
  });

  it('refuses anonymous callers and unknown features', async () => {
    const db = await setup();
    await db.exec('set role anon');
    await expect(db.query(`select public.consume_ai_quota('scan')`)).rejects.toThrow(/permission denied/);
    await db.exec('reset role');
    await expect(consume(db, MAYA, 'video')).rejects.toThrow(/unknown feature|check constraint/);
  });
});

describe('entitlements from the RevenueCat webhook', () => {
  const apply = (db: PGlite, plan: string, eventAt: string) =>
    db
      .query<{ ok: boolean }>(`select public.apply_entitlement_event($1, $2, now() + interval '1 year', $3) as ok`, [MAYA, plan, eventAt])
      .then((r) => r.rows[0]!.ok);

  it('applies newer events and ignores late, older ones', async () => {
    const db = await setup();
    await db.exec('set role service_role');
    expect(await apply(db, 'pro', '2026-12-09T10:00:00Z')).toBe(true);
    expect(await apply(db, 'free', '2026-12-09T09:00:00Z')).toBe(false);
    await db.exec('reset role');
    const { rows } = await db.query<{ plan: string }>('select plan from public.entitlements where user_id = $1', [MAYA]);
    expect(rows[0]!.plan).toBe('pro');
  });

  it('cannot be called by the app', async () => {
    const db = await setup();
    await expect(as(db, MAYA, () => apply(db, 'pro', '2026-12-09T10:00:00Z'))).rejects.toThrow(/permission denied/);
  });
});

describe('account deletion', () => {
  it('removes the account and everything it owns, and nothing else', async () => {
    const db = await setup();
    await as(db, MAYA, () => insertMeal(db, MAYA));
    await as(db, SAM, () => insertMeal(db, SAM));
    await as(db, MAYA, () => db.query(`insert into storage.objects (bucket_id, name) values ('meal-photos', $1)`, [`${MAYA}/a.jpg`]));
    await as(db, MAYA, () => db.query('select public.delete_my_account()'));
    const users = await db.query<{ id: string }>('select id from auth.users');
    const meals = await db.query<{ user_id: string }>('select user_id from public.meals');
    const photos = await db.query('select name from storage.objects');
    expect(users.rows.map((r) => r.id)).toEqual([SAM]);
    expect(meals.rows.map((r) => r.user_id)).toEqual([SAM]);
    expect(photos.rows).toHaveLength(0);
  });
});
