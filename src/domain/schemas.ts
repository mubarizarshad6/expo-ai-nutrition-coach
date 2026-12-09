import { z } from 'zod';

import { kcalFromMacros } from './nutrition';

/**
 * The contract for the meal-scan model output. The Edge Function validates the model's JSON
 * against the same shape (supabase/functions/_shared/schemas.ts) before it reaches the app,
 * and the app validates again so a bad payload can never be logged.
 */
const macros = z.object({
  kcal: z.number().min(0).max(5000),
  protein: z.number().min(0).max(400),
  carbs: z.number().min(0).max(800),
  fat: z.number().min(0).max(400),
});

export const scanItemSchema = z.object({
  name: z.string().min(1).max(80),
  portion: z.string().min(1).max(40),
  grams: z.number().min(0).max(3000),
  macros,
  confidence: z.enum(['low', 'medium', 'high']),
  inferred: z.boolean().optional(),
  at: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
});

export const scanResultSchema = z.object({
  isFood: z.boolean(),
  title: z.string().min(1).max(80),
  items: z.array(scanItemSchema).max(12),
  score: z.number().int().min(1).max(10),
  scoreReason: z.string().max(160),
  /** Things the camera cannot see that change the estimate, for example frying oil. */
  questions: z.array(z.string().max(120)).max(3),
});

export type ScanResult = z.infer<typeof scanResultSchema>;
export type ScanItem = z.infer<typeof scanItemSchema>;

/**
 * Models sometimes return item calories that disagree with their own macros. When they are
 * more than 20% apart, trust the macros: they are what people track.
 */
export function reconcileItem(item: ScanItem): ScanItem {
  const fromMacros = kcalFromMacros(item.macros);
  if (fromMacros === 0) return item;
  const drift = Math.abs(item.macros.kcal - fromMacros) / fromMacros;
  return drift > 0.2 ? { ...item, macros: { ...item.macros, kcal: Math.round(fromMacros) } } : item;
}

export function parseScanResult(input: unknown): ScanResult {
  const parsed = scanResultSchema.parse(input);
  return { ...parsed, items: parsed.items.map(reconcileItem) };
}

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

export type MealPlanOutput = z.infer<typeof mealPlanSchema>;
