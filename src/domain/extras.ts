import type { FoodItem } from './types';

/**
 * Things a camera often cannot see: sauces under a bun, oil in a pan, butter on toast.
 * When the model asks about one, the answer adds a typical portion the person can then adjust.
 */
const EXTRAS: { match: RegExp; name: string; portion: string; grams: number; protein: number; carbs: number; fat: number }[] = [
  { match: /mayo|aioli/i, name: 'Mayonnaise', portion: '1 tbsp', grams: 14, protein: 0, carbs: 0, fat: 10 },
  { match: /sauce|ketchup/i, name: 'Burger sauce', portion: '1 tbsp', grams: 17, protein: 0, carbs: 3, fat: 5 },
  { match: /oil|fried in|cooked in/i, name: 'Cooking oil', portion: '1 tbsp', grams: 14, protein: 0, carbs: 0, fat: 14 },
  { match: /butter/i, name: 'Butter', portion: '1 tsp', grams: 5, protein: 0, carbs: 0, fat: 4 },
  { match: /dressing/i, name: 'Salad dressing', portion: '2 tbsp', grams: 30, protein: 0, carbs: 3, fat: 12 },
  { match: /syrup|honey/i, name: 'Maple syrup', portion: '1 tbsp', grams: 20, protein: 0, carbs: 13, fat: 0 },
  { match: /cheese/i, name: 'Cheese', portion: '1 slice', grams: 20, protein: 5, carbs: 0, fat: 7 },
];

export function extraFor(question: string, id: string): FoodItem | null {
  const hit = EXTRAS.find((e) => e.match.test(question));
  if (!hit) return null;
  const { protein, carbs, fat } = hit;
  return {
    id,
    name: hit.name,
    portion: hit.portion,
    grams: hit.grams,
    macros: { kcal: Math.round(protein * 4 + carbs * 4 + fat * 9), protein, carbs, fat },
    confidence: 'medium',
    inferred: true,
  };
}

/** A shared plate halves every portion the photo shows. */
export const isSharingQuestion = (question: string) => /shar/i.test(question);
