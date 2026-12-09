import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export type Feature = 'scan' | 'coach' | 'plan';

export interface Quota {
  /** Spends one unit of today's allowance. False at the limit. */
  consume(feature: Feature, day: string): Promise<boolean>;
  refund(feature: Feature, day: string): Promise<void>;
}

/** A Supabase client acting as the caller, so auth.uid() and RLS apply to every query. */
export function callerClient(req: Request): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
}

export function supabaseQuota(db: SupabaseClient): Quota {
  return {
    async consume(feature, day) {
      const { data, error } = await db.rpc('consume_ai_quota', { p_feature: feature, p_day: day });
      if (error) throw error;
      return data === true;
    },
    async refund(feature, day) {
      await db.rpc('refund_ai_quota', { p_feature: feature, p_day: day });
    },
  };
}

/** The caller's local date (YYYY-MM-DD) if they sent a sane one, otherwise UTC today. */
export function localDay(value: unknown, now = new Date()): string {
  const utc = now.toISOString().slice(0, 10);
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return utc;
  const diff = Math.abs(Date.parse(`${value}T00:00:00Z`) - Date.parse(`${utc}T00:00:00Z`));
  return diff <= 86_400_000 ? value : utc;
}
