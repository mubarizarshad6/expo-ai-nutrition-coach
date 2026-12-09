import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useApp, type Mutation } from '@/data/store';
import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';

/** Map a queued local change to the row shape of its Postgres table. */
export function toRow(m: Mutation, userId: string, photoPath?: string | null): Record<string, unknown> {
  const r = m.row ?? {};
  switch (m.table) {
    case 'meals':
      return m.op === 'delete'
        ? { id: m.key, user_id: userId, deleted_at: m.queuedAt, updated_at: m.queuedAt }
        : {
            id: r.id,
            user_id: userId,
            slot: r.slot,
            title: r.title,
            logged_at: r.loggedAt,
            source: r.source,
            items: r.items,
            score: r.score ?? null,
            note: r.note ?? null,
            photo_path: photoPath ?? null,
            updated_at: r.updatedAt,
            deleted_at: null,
          };
    case 'weigh_ins':
      return { user_id: userId, day: m.key, kg: r.kg, updated_at: m.queuedAt };
    case 'water_logs':
      return { user_id: userId, day: m.key, glasses: r.glasses, updated_at: m.queuedAt };
    case 'profiles':
      return {
        id: userId,
        display_name: r.name,
        sex: r.sex,
        birth_year: r.birthYear,
        height_cm: r.heightCm,
        weight_kg: r.weightKg,
        activity: r.activity,
        goal: r.goal,
        weekly_rate_kg: r.weeklyRateKg,
        units: r.units,
        updated_at: m.queuedAt,
      };
  }
}

const CONFLICT_KEY: Record<Mutation['table'], string> = {
  meals: 'id',
  weigh_ins: 'user_id,day',
  water_logs: 'user_id,day',
  profiles: 'id',
};

/**
 * Meal photos go to the private meal-photos bucket as <user id>/<meal id>.jpg before the row is
 * written, so a synced meal never points at a file that is not there yet.
 */
async function uploadPhoto(m: Mutation, userId: string): Promise<string | null> {
  const photo = m.row?.photo;
  if (m.op === 'delete' || typeof photo !== 'string' || photo.startsWith('demo:')) return null;
  const path = `${userId}/${m.key}.jpg`;
  const bytes = await (await fetch(photo)).arrayBuffer();
  const { error } = await supabase().storage.from('meal-photos').upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return path;
}

/**
 * Drain the outbox: one upsert per table, oldest first. The server keeps the newer `updated_at`
 * (a trigger rejects stale writes), so replaying a change is always safe.
 */
export async function flushOutbox(): Promise<void> {
  const { outbox, dequeue, bumpAttempts } = useApp.getState();
  if (outbox.length === 0) return;
  const { data } = await supabase().auth.getUser();
  const userId = data.user?.id;
  if (!userId) return;
  for (const table of Object.keys(CONFLICT_KEY) as Mutation['table'][]) {
    const batch = outbox.filter((m) => m.table === table && m.attempts < 8);
    if (batch.length === 0) continue;
    try {
      const rows = await Promise.all(
        batch.map(async (m) => toRow(m, userId, table === 'meals' ? await uploadPhoto(m, userId) : undefined)),
      );
      const { error } = await supabase().from(table).upsert(rows, { onConflict: CONFLICT_KEY[table] });
      if (error) throw error;
      dequeue(batch.map((m) => m.id));
    } catch {
      // Kept in the queue and retried on the next flush; gives up after 8 attempts.
      bumpAttempts(batch.map((m) => m.id));
    }
  }
}

/** Flushes on launch, every 20 seconds while open, and whenever the app returns to the foreground. */
export function SyncRunner() {
  useEffect(() => {
    if (config.mode !== 'supabase') return;
    const run = () => void flushOutbox().catch(() => undefined);
    run();
    const timer = setInterval(run, 20_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return null;
}
