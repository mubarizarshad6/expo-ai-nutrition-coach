import { useMemo } from 'react';

import { mealsOn, useApp } from '@/data/store';
import { dayTotal } from '@/domain/nutrition';
import { dayKey, loggingStreak } from '@/domain/progress';
import { computeTargets } from '@/domain/targets';
import type { Targets } from '@/domain/types';
import { now } from '@/lib/clock';

const FALLBACK: Targets = { kcal: 2000, protein: 120, carbs: 220, fat: 65, waterGlasses: 8, flooredAtSafeMinimum: false };

export function useTargets(): Targets {
  const profile = useApp((s) => s.profile);
  return useMemo(() => (profile ? computeTargets(profile, now().getFullYear()) : FALLBACK), [profile]);
}

/** Everything the Today screen and the coach need about the current day. */
export function useDay(day = dayKey(now())) {
  const allMeals = useApp((s) => s.meals);
  const water = useApp((s) => s.water[day] ?? 0);
  const targets = useTargets();
  return useMemo(() => {
    const meals = mealsOn(allMeals, day);
    const totals = dayTotal(meals);
    return {
      day,
      meals,
      totals,
      targets,
      water,
      remaining: targets.kcal - totals.kcal,
      streak: loggingStreak(allMeals, day),
    };
  }, [allMeals, day, targets, water]);
}
