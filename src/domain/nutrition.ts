import type { FoodItem, MacroKey, Macros, Meal, MealSlot } from './types';

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
export const MACROS: MacroKey[] = ['protein', 'carbs', 'fat'];
export const MACRO_LABEL: Record<MacroKey, string> = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };

export function addMacros(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat };
}

export function scaleMacros(m: Macros, factor: number): Macros {
  return { kcal: m.kcal * factor, protein: m.protein * factor, carbs: m.carbs * factor, fat: m.fat * factor };
}

export function roundMacros(m: Macros): Macros {
  return { kcal: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) };
}

export const itemsTotal = (items: FoodItem[]): Macros => roundMacros(items.reduce((sum, item) => addMacros(sum, item.macros), ZERO));
export const mealTotal = (meal: Meal): Macros => itemsTotal(meal.items);
export const dayTotal = (meals: Meal[]): Macros => roundMacros(meals.reduce((sum, meal) => addMacros(sum, mealTotal(meal)), ZERO));

/** Change an item's portion and scale its macros with it. */
export function resizeItem(item: FoodItem, grams: number): FoodItem {
  const safe = Math.max(0, Math.round(grams));
  const factor = item.grams > 0 ? safe / item.grams : 0;
  return { ...item, grams: safe, portion: `${safe} g`, macros: roundMacros(scaleMacros(item.macros, factor)) };
}

/** Calories implied by the macros, used to catch model answers that do not add up. */
export const kcalFromMacros = (m: Pick<Macros, 'protein' | 'carbs' | 'fat'>) => m.protein * 4 + m.carbs * 4 + m.fat * 9;

export function slotForHour(hour: number): MealSlot {
  if (hour < 10.5) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 17.5) return 'snack';
  return 'dinner';
}

export const SLOT_LABEL: Record<MealSlot, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

/**
 * A 1 to 10 score for how well a meal fits the day, used when the model's score is missing.
 * Protein density and staying inside the remaining budget count the most.
 */
export function fitScore(meal: Macros, remainingKcal: number): number {
  if (meal.kcal <= 0) return 5;
  const proteinShare = (meal.protein * 4) / meal.kcal; // 0..1
  const proteinPoints = Math.min(4, proteinShare * 16); // 25% of calories from protein is full marks
  const fatShare = (meal.fat * 9) / meal.kcal;
  const fatPoints = fatShare <= 0.35 ? 2 : fatShare <= 0.5 ? 1 : 0;
  const budgetPoints = meal.kcal <= Math.max(remainingKcal, 0) ? 4 : meal.kcal <= remainingKcal + 250 ? 2 : 0;
  return Math.max(1, Math.min(10, Math.round(proteinPoints + fatPoints + budgetPoints)));
}

export const formatKcal = (n: number) => Math.round(n).toLocaleString('en-US');
