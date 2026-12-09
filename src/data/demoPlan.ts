import { addDays } from '@/domain/progress';
import type { Ingredient, MealPlan, PlannedMeal } from '@/domain/types';

type Recipe = Omit<PlannedMeal, 'macros'> & { p: number; c: number; f: number };

const ing = (name: string, quantity: number, unit: Ingredient['unit'], aisle: Ingredient['aisle']): Ingredient => ({
  name,
  quantity,
  unit,
  aisle,
});

const breakfasts: Recipe[] = [
  {
    slot: 'breakfast',
    title: 'Overnight oats with blueberries',
    minutes: 5,
    p: 24,
    c: 52,
    f: 9,
    ingredients: [
      ing('Rolled oats', 50, 'g', 'grains'),
      ing('Greek yogurt 2%', 150, 'g', 'dairy'),
      ing('Blueberries', 80, 'g', 'produce'),
      ing('Chia seeds', 1, 'tbsp', 'pantry'),
    ],
  },
  {
    slot: 'breakfast',
    title: 'Spinach and feta egg scramble',
    minutes: 10,
    p: 26,
    c: 26,
    f: 17,
    ingredients: [
      ing('Eggs', 3, 'pc', 'dairy'),
      ing('Baby spinach', 60, 'g', 'produce'),
      ing('Feta', 25, 'g', 'dairy'),
      ing('Sourdough bread', 50, 'g', 'grains'),
    ],
  },
];

const lunches: Recipe[] = [
  {
    slot: 'lunch',
    title: 'Chicken, quinoa and roast pepper bowl',
    minutes: 20,
    p: 44,
    c: 48,
    f: 12,
    ingredients: [
      ing('Chicken breast', 150, 'g', 'protein'),
      ing('Quinoa', 60, 'g', 'grains'),
      ing('Red peppers', 1, 'pc', 'produce'),
      ing('Olive oil', 1, 'tsp', 'pantry'),
      ing('Lemon', 0.5, 'pc', 'produce'),
    ],
  },
  {
    slot: 'lunch',
    title: 'Tuna and white bean salad',
    minutes: 10,
    p: 38,
    c: 34,
    f: 14,
    ingredients: [
      ing('Canned tuna', 1, 'pc', 'protein'),
      ing('White beans', 120, 'g', 'pantry'),
      ing('Cherry tomatoes', 120, 'g', 'produce'),
      ing('Olive oil', 1, 'tsp', 'pantry'),
      ing('Arugula', 40, 'g', 'produce'),
    ],
  },
];

const snacks: Recipe[] = [
  {
    slot: 'snack',
    title: 'Cottage cheese and pineapple',
    minutes: 2,
    p: 20,
    c: 18,
    f: 3,
    ingredients: [ing('Cottage cheese', 170, 'g', 'dairy'), ing('Pineapple', 100, 'g', 'produce')],
  },
  {
    slot: 'snack',
    title: 'Apple and peanut butter',
    minutes: 2,
    p: 7,
    c: 27,
    f: 16,
    ingredients: [ing('Apples', 1, 'pc', 'produce'), ing('Peanut butter', 2, 'tbsp', 'pantry')],
  },
];

const dinners: Recipe[] = [
  {
    slot: 'dinner',
    title: 'Miso salmon with greens and rice',
    minutes: 25,
    p: 38,
    c: 46,
    f: 19,
    ingredients: [
      ing('Salmon fillet', 150, 'g', 'protein'),
      ing('White miso', 1, 'tbsp', 'pantry'),
      ing('Bok choy', 150, 'g', 'produce'),
      ing('Jasmine rice', 70, 'g', 'grains'),
    ],
  },
  {
    slot: 'dinner',
    title: 'Turkey chili with black beans',
    minutes: 35,
    p: 40,
    c: 42,
    f: 13,
    ingredients: [
      ing('Lean ground turkey', 150, 'g', 'protein'),
      ing('Black beans', 120, 'g', 'pantry'),
      ing('Crushed tomatoes', 200, 'g', 'pantry'),
      ing('Onion', 0.5, 'pc', 'produce'),
    ],
  },
  {
    slot: 'dinner',
    title: 'Shrimp tacos with cabbage slaw',
    minutes: 20,
    p: 34,
    c: 44,
    f: 14,
    ingredients: [
      ing('Shrimp', 160, 'g', 'frozen'),
      ing('Corn tortillas', 3, 'pc', 'grains'),
      ing('Red cabbage', 100, 'g', 'produce'),
      ing('Lime', 1, 'pc', 'produce'),
      ing('Light sour cream', 2, 'tbsp', 'dairy'),
    ],
  },
];

function toMeal(r: Recipe): PlannedMeal {
  const { p, c, f, ...rest } = r;
  return { ...rest, macros: { kcal: p * 4 + c * 4 + f * 9, protein: p, carbs: c, fat: f } };
}

export function demoPlan(today: string): MealPlan {
  return {
    id: 'demo-plan',
    createdAt: `${today}T09:00:00.000Z`,
    days: Array.from({ length: 7 }, (_, i) => ({
      date: addDays(today, i),
      meals: [breakfasts[i % 2]!, lunches[i % 2]!, snacks[i % 2]!, dinners[i % 3]!].map(toMeal),
    })),
  };
}
