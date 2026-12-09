import type { Plan } from './types';

/**
 * Free accounts get a few AI scans and coach replies a day. The server enforces the same
 * numbers (supabase/migrations: consume_ai_quota); the app uses them to explain the limit
 * before someone hits it, not to enforce it.
 */
export const DAILY_LIMITS: Record<Plan, { scan: number; coach: number; plan: number }> = {
  free: { scan: 3, coach: 10, plan: 0 },
  pro: { scan: 60, coach: 200, plan: 3 },
};

export type AiFeature = keyof (typeof DAILY_LIMITS)['free'];

export function remainingQuota(plan: Plan, feature: AiFeature, usedToday: number): number {
  return Math.max(0, DAILY_LIMITS[plan][feature] - usedToday);
}
