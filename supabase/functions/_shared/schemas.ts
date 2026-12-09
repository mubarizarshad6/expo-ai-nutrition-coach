import { z } from 'npm:zod@4';

/**
 * The same contracts as the app (src/domain/schemas.ts). The function validates model output here so a
 * malformed answer never reaches a phone; the app validates again before anything is logged.
 */
const macros = z.object({
  kcal: z.number().min(0).max(5000),
  protein: z.number().min(0).max(400),
  carbs: z.number().min(0).max(800),
  fat: z.number().min(0).max(400),
});

export const scanResultSchema = z.object({
  isFood: z.boolean(),
  title: z.string().min(1).max(80),
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        portion: z.string().min(1).max(40),
        grams: z.number().min(0).max(3000),
        macros,
        confidence: z.enum(['low', 'medium', 'high']),
        inferred: z.boolean().optional(),
        at: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
      }),
    )
    .max(12),
  score: z.number().int().min(1).max(10),
  scoreReason: z.string().max(160),
  questions: z.array(z.string().max(120)).max(3),
});

const ingredient = z.object({
  name: z.string().min(1).max(60),
  quantity: z.number().positive().max(5000),
  unit: z.enum(['g', 'ml', 'pc', 'tbsp', 'tsp', 'cup']),
  aisle: z.enum(['produce', 'protein', 'dairy', 'grains', 'pantry', 'frozen']),
});

export const mealPlanSchema = z.object({
  days: z
    .array(
      z.object({
        meals: z
          .array(
            z.object({
              slot: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
              title: z.string().min(1).max(80),
              minutes: z.number().int().min(0).max(240),
              macros,
              ingredients: z.array(ingredient).min(1).max(15),
            }),
          )
          .min(2)
          .max(5),
      }),
    )
    .length(7),
});

export const ideasSchema = z.array(z.object({ title: z.string().min(1).max(80), why: z.string().max(160), macros })).max(4);

export const targetsSchema = z.object({
  kcal: z.number().min(1200).max(5000),
  protein: z.number().min(20).max(400),
  carbs: z.number().min(0).max(800),
  fat: z.number().min(20).max(300),
});

export type ScanResult = z.infer<typeof scanResultSchema>;

/** Trust the macros when the model's calorie number disagrees with them by more than 20%. */
export function reconcile(result: ScanResult): ScanResult {
  return {
    ...result,
    items: result.items.map((item) => {
      const fromMacros = item.macros.protein * 4 + item.macros.carbs * 4 + item.macros.fat * 9;
      if (fromMacros === 0) return item;
      return Math.abs(item.macros.kcal - fromMacros) / fromMacros > 0.2
        ? { ...item, macros: { ...item.macros, kcal: Math.round(fromMacros) } }
        : item;
    }),
  };
}

/** Rules every prompt carries. Plateful gives nutrition guidance, never medical care. */
export const SAFETY = [
  'You are a nutrition assistant inside a food logging app, not a doctor or dietitian.',
  'Never diagnose, never recommend medication or supplements as treatment, and never suggest eating under 1,200 kcal a day for women or 1,500 for men, fasting for more than a day, or skipping meals to compensate.',
  'If someone describes restricting, bingeing, purging, compensatory exercise or distress about food or their body, do not give numbers or plans. Respond with care, say they deserve support, and suggest talking to a doctor or an eating disorder helpline.',
  'For pregnancy, diabetes, kidney disease or other medical conditions, give only general information and suggest their clinician.',
].join(' ');
