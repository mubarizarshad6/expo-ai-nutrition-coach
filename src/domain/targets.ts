import type { Activity, Profile, Targets } from './types';

const ACTIVITY_FACTOR: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

/** Roughly 7,700 kcal per kg of body weight change. */
const KCAL_PER_KG = 7700;

/** Calorie targets never go below these, whatever rate is requested. */
export const SAFE_FLOOR_KCAL = { female: 1200, male: 1500 } as const;

/** Losing more than 1% of body weight (or 1 kg) a week is not offered. Gaining is capped at 0.5 kg. */
export function clampWeeklyRate(profile: Pick<Profile, 'goal' | 'weightKg' | 'weeklyRateKg'>): number {
  if (profile.goal === 'maintain') return 0;
  if (profile.goal === 'gain') return Math.min(Math.max(profile.weeklyRateKg, 0.1), 0.5);
  const maxLoss = Math.min(1, profile.weightKg * 0.01);
  return -Math.min(Math.max(Math.abs(profile.weeklyRateKg), 0.1), maxLoss);
}

/** Mifflin-St Jeor resting energy expenditure. */
export function restingKcal(profile: Pick<Profile, 'sex' | 'weightKg' | 'heightCm' | 'birthYear'>, year: number): number {
  const age = year - profile.birthYear;
  const base = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * age;
  return base + (profile.sex === 'male' ? 5 : -161);
}

export function maintenanceKcal(profile: Profile, year: number): number {
  return restingKcal(profile, year) * ACTIVITY_FACTOR[profile.activity];
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

export function computeTargets(profile: Profile, year: number): Targets {
  const rate = clampWeeklyRate(profile);
  const maintenance = maintenanceKcal(profile, year);
  const wanted = maintenance + (rate * KCAL_PER_KG) / 7;
  const floor = SAFE_FLOOR_KCAL[profile.sex];
  const kcal = roundTo(Math.max(wanted, floor), 10);

  // Protein is set from body weight first; more of it when losing to protect lean mass.
  const proteinPerKg = profile.goal === 'lose' ? 1.8 : 1.6;
  const protein = Math.round(Math.min(profile.weightKg * proteinPerKg, (kcal * 0.35) / 4));
  // Fat at 30% of calories, never under 0.6 g per kg.
  const fat = Math.round(Math.max((kcal * 0.3) / 9, profile.weightKg * 0.6));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const waterGlasses = Math.min(14, Math.max(6, Math.round((profile.weightKg * 35) / 250)));

  return { kcal, protein, carbs, fat, waterGlasses, flooredAtSafeMinimum: wanted < floor };
}
