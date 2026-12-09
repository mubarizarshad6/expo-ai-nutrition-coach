import type { Ingredient, Meal, MealPlan, WeighIn } from './types';

/** Local calendar day for a date, as YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return dayKey(new Date(y, m - 1, d + days));
}

/**
 * Days in a row with at least one logged meal, counting back from today.
 * If nothing is logged yet today, the streak is still alive from yesterday.
 */
export function loggingStreak(meals: Pick<Meal, 'loggedAt'>[], today: string): number {
  const days = new Set(meals.map((m) => dayKey(new Date(m.loggedAt))));
  let cursor = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export interface TrendPoint {
  date: string;
  kg: number;
  trend: number;
}

/**
 * Exponentially smoothed weight trend (alpha 0.1 per day), the same idea as
 * "The Hacker's Diet": a single heavy morning moves the trend by a tenth, not the whole amount.
 * Gaps between weigh-ins are smoothed as if each missing day repeated the trend.
 */
export function weightTrend(weighIns: WeighIn[], alpha = 0.1): TrendPoint[] {
  const sorted = [...weighIns].sort((a, b) => a.date.localeCompare(b.date));
  const points: TrendPoint[] = [];
  let trend: number | undefined;
  let lastDate: string | undefined;
  for (const w of sorted) {
    if (trend === undefined || lastDate === undefined) {
      trend = w.kg;
    } else {
      const gap = Math.max(1, daysBetween(lastDate, w.date));
      const effective = 1 - Math.pow(1 - alpha, gap);
      trend = trend + effective * (w.kg - trend);
    }
    lastDate = w.date;
    points.push({ date: w.date, kg: w.kg, trend: Math.round(trend * 100) / 100 });
  }
  return points;
}

export function daysBetween(a: string, b: string): number {
  const toUtc = (k: string) => {
    const [y, m, d] = k.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** Weekly change of the trend over the last `days` days, in kg per week. */
export function weeklyChange(points: TrendPoint[], days = 14): number | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1]!;
  const from = addDays(last.date, -days);
  const start = points.find((p) => p.date >= from) ?? points[0]!;
  const span = daysBetween(start.date, last.date);
  if (span < 3) return null;
  return Math.round(((last.trend - start.trend) / span) * 7 * 100) / 100;
}

export interface ShoppingLine {
  name: string;
  quantity: number;
  unit: Ingredient['unit'];
  aisle: Ingredient['aisle'];
}

const AISLE_ORDER: Ingredient['aisle'][] = ['produce', 'protein', 'dairy', 'grains', 'pantry', 'frozen'];

/** Combine a week's ingredients into one list, grouped by aisle, merging the same item and unit. */
export function shoppingList(plan: MealPlan): { aisle: Ingredient['aisle']; lines: ShoppingLine[] }[] {
  const merged = new Map<string, ShoppingLine>();
  for (const day of plan.days) {
    for (const meal of day.meals) {
      for (const ing of meal.ingredients) {
        const key = `${ing.name.trim().toLowerCase()}|${ing.unit}`;
        const existing = merged.get(key);
        if (existing) existing.quantity += ing.quantity;
        else merged.set(key, { name: ing.name.trim(), quantity: ing.quantity, unit: ing.unit, aisle: ing.aisle });
      }
    }
  }
  return AISLE_ORDER.map((aisle) => ({
    aisle,
    lines: [...merged.values()].filter((l) => l.aisle === aisle).sort((a, b) => a.name.localeCompare(b.name)),
  })).filter((group) => group.lines.length > 0);
}

export function formatQuantity(line: Pick<ShoppingLine, 'quantity' | 'unit'>): string {
  const q = Math.round(line.quantity * 10) / 10;
  if (line.unit === 'pc') return `${q}`;
  if (line.unit === 'g' && q >= 1000) return `${Math.round(q / 100) / 10} kg`;
  if (line.unit === 'ml' && q >= 1000) return `${Math.round(q / 100) / 10} l`;
  return `${q} ${line.unit}`;
}
