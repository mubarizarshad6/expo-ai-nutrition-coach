import { addDays, dayKey } from '@/domain/progress';
import type { ChatMessage, FoodItem, Meal, MealSlot, Profile, WeighIn } from '@/domain/types';

/**
 * Demo content: a real-looking month for one person, so every screen has something honest to show
 * without an account. Numbers are internally consistent (item calories match their macros).
 */
export const demoProfile: Profile = {
  name: 'Maya',
  sex: 'female',
  birthYear: 1992,
  heightCm: 168,
  weightKg: 74.2,
  activity: 'moderate',
  goal: 'lose',
  weeklyRateKg: -0.4,
  units: 'metric',
};

let seq = 0;
const id = (prefix: string) => `${prefix}_${(++seq).toString(36)}`;

function item(
  name: string,
  portion: string,
  grams: number,
  protein: number,
  carbs: number,
  fat: number,
  extra?: Partial<FoodItem>,
): FoodItem {
  const kcal = Math.round(protein * 4 + carbs * 4 + fat * 9);
  return { id: id('it'), name, portion, grams, macros: { kcal, protein, carbs, fat }, confidence: 'high', ...extra };
}

function at(day: string, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const [y, mo, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, mo - 1, d, h, m).toISOString();
}

function meal(
  day: string,
  time: string,
  slot: MealSlot,
  title: string,
  source: Meal['source'],
  items: FoodItem[],
  extra?: Partial<Meal>,
): Meal {
  const loggedAt = at(day, time);
  return { id: id('ml'), slot, title, loggedAt, source, items, updatedAt: loggedAt, ...extra };
}

/** Today's meals up to the evening: breakfast, lunch and an afternoon snack. */
export function todayMeals(today: string): Meal[] {
  return [
    meal(
      today,
      '08:10',
      'breakfast',
      'Buttermilk pancakes',
      'photo',
      [
        item('Buttermilk pancakes', '3 small', 150, 9, 52, 10, { confidence: 'medium' }),
        item('Powdered sugar', '1 tbsp', 8, 0, 8, 0, { confidence: 'medium' }),
        item('Coffee with milk', '1 mug', 260, 1, 1.5, 1),
      ],
      { photo: 'demo:pancakes', score: 5 },
    ),
    meal(
      today,
      '12:45',
      'lunch',
      'Chicken, rice and greens bowl',
      'text',
      [
        item('Grilled chicken breast', '150 g', 150, 46, 0, 5),
        item('Jasmine rice', '1 cup cooked', 180, 4, 51, 0),
        item('Sesame dressing', '1 tbsp', 15, 0, 2, 7),
        item('Mixed greens', '2 handfuls', 60, 1, 2, 0),
      ],
      { score: 8 },
    ),
    meal(
      today,
      '16:05',
      'snack',
      'Berry chia pudding',
      'photo',
      [
        item('Chia pudding with oat milk', '1 glass', 180, 7, 20, 13, { confidence: 'medium' }),
        item('Blueberry and acai topping', '3 tbsp', 45, 1, 7, 2, { confidence: 'medium' }),
        item('Goji berries and cacao nibs', '1 tbsp', 10, 1, 1, 0, { confidence: 'low' }),
      ],
      { photo: 'demo:chia', score: 6 },
    ),
  ];
}

/** The meal the demo scans: a restaurant double burger with fries. */
export function demoBurgerItems(): FoodItem[] {
  return [
    item('Beef patties', '2 smashed', 180, 40, 0, 36, { at: { x: 0.3, y: 0.27 } }),
    item('Brioche bun', '1 bun', 75, 7, 38, 4, { at: { x: 0.44, y: 0.09 } }),
    item('Cheddar', '2 slices', 40, 10, 0, 13, { confidence: 'medium', at: { x: 0.6, y: 0.33 } }),
    item('Lettuce and tomato', 'a few leaves', 30, 0, 2, 0, { at: { x: 0.13, y: 0.4 } }),
    item('French fries', 'medium side', 150, 5, 62, 22, { confidence: 'medium', at: { x: 0.55, y: 0.72 } }),
  ];
}

const pastMenus: {
  slot: MealSlot;
  time: string;
  title: string;
  items: [string, string, number, number, number, number][];
  photo?: string;
}[][] = [
  [
    {
      slot: 'breakfast',
      time: '07:50',
      title: 'Greek yogurt with granola',
      items: [
        ['Greek yogurt 2%', '200 g', 200, 20, 8, 4],
        ['Granola', '40 g', 40, 4, 26, 6],
      ],
    },
    {
      slot: 'lunch',
      time: '12:30',
      title: 'Turkey and avocado wrap',
      items: [
        ['Turkey breast', '90 g', 90, 26, 1, 2],
        ['Whole wheat tortilla', '1 large', 70, 6, 36, 5],
        ['Avocado', 'half', 70, 1, 6, 10],
      ],
    },
    {
      slot: 'snack',
      time: '15:40',
      title: 'Strawberries and almonds',
      items: [
        ['Strawberries', '1 cup', 160, 1, 12, 0],
        ['Almonds', '25 g', 25, 5, 5, 13],
      ],
      photo: 'demo:strawberries',
    },
    {
      slot: 'dinner',
      time: '19:10',
      title: 'Salmon, potatoes and green beans',
      items: [
        ['Baked salmon', '170 g', 170, 38, 0, 20],
        ['Roast potatoes', '220 g', 220, 5, 38, 7],
        ['Green beans', '100 g', 100, 2, 7, 0],
      ],
    },
  ],
  [
    {
      slot: 'breakfast',
      time: '08:05',
      title: 'Eggs on sourdough',
      items: [
        ['Eggs', '2 large', 100, 13, 1, 10],
        ['Sourdough toast', '1 slice', 50, 4, 24, 1],
      ],
    },
    {
      slot: 'lunch',
      time: '13:00',
      title: 'Lentil soup and bread',
      items: [
        ['Lentil soup', '1 bowl', 350, 13, 40, 6],
        ['Bread roll', '1 roll', 50, 4, 25, 2],
      ],
    },
    {
      slot: 'snack',
      time: '16:00',
      title: 'Protein shake and banana',
      items: [
        ['Whey protein shake', '1 scoop in milk', 300, 30, 15, 5],
        ['Banana', '1 medium', 118, 1, 27, 0],
      ],
    },
    {
      slot: 'dinner',
      time: '19:30',
      title: 'Chicken stir fry',
      items: [
        ['Chicken thigh', '150 g', 150, 36, 0, 12],
        ['Stir fry vegetables', '200 g', 200, 4, 14, 1],
        ['Rice noodles', '150 g cooked', 150, 3, 40, 1],
        ['Peanut oil', '1 tbsp', 14, 0, 0, 14],
      ],
    },
  ],
  [
    {
      slot: 'breakfast',
      time: '08:20',
      title: 'Overnight oats',
      items: [
        ['Rolled oats', '50 g', 50, 7, 30, 4],
        ['Greek yogurt 2%', '150 g', 150, 15, 6, 3],
        ['Blueberries', '80 g', 80, 1, 11, 0],
      ],
    },
    {
      slot: 'lunch',
      time: '12:50',
      title: 'Salmon poke bowl',
      items: [
        ['Raw salmon', '100 g', 100, 20, 0, 13],
        ['Sushi rice', '180 g', 180, 4, 62, 1],
        ['Edamame and cucumber', '80 g', 80, 7, 6, 3],
      ],
    },
    {
      slot: 'dinner',
      time: '20:00',
      title: 'Pizza night',
      items: [
        ['Margherita pizza', '3 slices', 330, 33, 99, 30],
        ['Side salad', '1 bowl', 100, 1, 5, 7],
      ],
    },
  ],
];

export function historyMeals(today: string, days = 34): Meal[] {
  const meals: Meal[] = [];
  for (let back = days; back >= 1; back--) {
    const day = addDays(today, -back);
    const menu = pastMenus[back % pastMenus.length]!;
    for (const m of menu) {
      meals.push(
        meal(
          day,
          m.time,
          m.slot,
          m.title,
          m.photo ? 'photo' : 'text',
          m.items.map(([n, p, g, pr, c, f]) => item(n, p, g, pr, c, f)),
          m.photo ? { photo: m.photo } : undefined,
        ),
      );
    }
  }
  return meals;
}

/** Six weeks of morning weigh-ins: a steady 0.3 to 0.4 kg a week down, with normal day-to-day noise. */
export function demoWeighIns(today: string): WeighIn[] {
  const noise = [0.3, -0.2, 0.1, 0.5, -0.1, -0.3, 0.2, 0, 0.4, -0.2, 0.1, -0.4, 0.3, 0.2, -0.1];
  const out: WeighIn[] = [];
  for (let back = 41; back >= 0; back--) {
    if (back % 7 === 3 || back % 11 === 5) continue; // missed mornings
    const base = 74.2 + back * 0.052;
    out.push({ id: id('wi'), date: addDays(today, -back), kg: Math.round((base + noise[back % noise.length]!) * 10) / 10 });
  }
  return out;
}

export function demoChat(today: string): ChatMessage[] {
  return [
    {
      id: id('ch'),
      role: 'user',
      text: 'Team dinner at a burger place tonight. How do I make it fit without skipping it?',
      createdAt: at(today, '17:52'),
      status: 'done',
    },
    {
      id: id('ch'),
      role: 'coach',
      text: 'You have about 620 kcal and 64 g of protein left today. A double burger with fries usually lands near 1,300, so it fits better if you trade the side rather than the burger.\n\nThree orders that keep you close:',
      createdAt: at(today, '17:52'),
      status: 'done',
      suggestions: [
        {
          title: 'Single burger, side salad',
          macros: { kcal: 640, protein: 34, carbs: 42, fat: 36 },
          why: 'Closest to your budget and keeps it a burger night.',
        },
        {
          title: 'Double burger, no fries',
          macros: { kcal: 860, protein: 57, carbs: 40, fat: 53 },
          why: 'Covers your protein. About 240 over, easy to absorb this week.',
        },
        {
          title: 'Grilled chicken sandwich',
          macros: { kcal: 560, protein: 42, carbs: 48, fat: 20 },
          why: 'Leaves room for a shared side of fries.',
        },
      ],
    },
  ];
}

export const demoToday = (date: Date) => dayKey(date);
