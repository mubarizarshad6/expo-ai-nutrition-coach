import type { FoodItem } from '@/domain/types';

/** The fields Plateful reads from an Open Food Facts product. */
export interface OffProduct {
  product_name?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
}

export interface PackagedFood {
  barcode: string;
  name: string;
  brand?: string;
  servingGrams: number;
  servingLabel: string;
  per100g: { kcal: number; protein: number; carbs: number; fat: number };
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number.parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** Normalise an Open Food Facts product. Returns null when it has no usable nutrition panel. */
export function parseOffProduct(barcode: string, p: OffProduct | undefined): PackagedFood | null {
  if (!p) return null;
  const n = p.nutriments ?? {};
  const kj = num(n['energy_100g']);
  const kcal = num(n['energy-kcal_100g']) ?? (kj !== undefined ? kj / 4.184 : undefined);
  const protein = num(n['proteins_100g']);
  const carbs = num(n['carbohydrates_100g']);
  const fat = num(n['fat_100g']);
  if (kcal === undefined || protein === undefined || carbs === undefined || fat === undefined) return null;
  const servingGrams = num(p.serving_quantity) ?? 100;
  return {
    barcode,
    name: p.product_name?.trim() || 'Unnamed product',
    brand: p.brands?.split(',')[0]?.trim() || undefined,
    servingGrams,
    servingLabel: p.serving_size?.trim() || `${servingGrams} g`,
    per100g: { kcal, protein, carbs, fat },
  };
}

export function servingItem(food: PackagedFood, servings: number, id: string): FoodItem {
  const grams = Math.round(food.servingGrams * servings);
  const f = grams / 100;
  return {
    id,
    name: food.brand ? `${food.name}, ${food.brand}` : food.name,
    portion: servings === 1 ? food.servingLabel : `${servings} × ${food.servingLabel}`,
    grams,
    macros: {
      kcal: Math.round(food.per100g.kcal * f),
      protein: Math.round(food.per100g.protein * f),
      carbs: Math.round(food.per100g.carbs * f),
      fat: Math.round(food.per100g.fat * f),
    },
    confidence: 'high',
  };
}

export class FoodNotFound extends Error {}

/** Look a barcode up in Open Food Facts, the open database of packaged food. */
export async function lookupBarcode(barcode: string, fetcher: typeof fetch = fetch): Promise<PackagedFood> {
  if (!/^\d{8,14}$/.test(barcode)) throw new FoodNotFound('That barcode is not a food product code.');
  const res = await fetcher(
    `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,brands,serving_size,serving_quantity,nutriments`,
    { headers: { 'User-Agent': 'Plateful/1.0 (github.com/mubarizarshad6/expo-ai-nutrition-coach)' } },
  );
  if (res.status === 404) throw new FoodNotFound('This product isn’t in Open Food Facts yet.');
  if (!res.ok) throw new Error(`Lookup failed (${res.status}).`);
  const body = (await res.json()) as { status?: number; product?: OffProduct };
  const food = body.status === 1 ? parseOffProduct(barcode, body.product) : null;
  if (!food) throw new FoodNotFound('This product has no nutrition panel in Open Food Facts.');
  return food;
}

/** Used by demo mode and the web build, where there is no barcode camera. */
export const SAMPLE_FOOD: PackagedFood = {
  barcode: '0000000000017',
  name: 'Plain Greek yogurt 2%',
  servingGrams: 170,
  servingLabel: '1 pot (170 g)',
  per100g: { kcal: 73, protein: 10, carbs: 4, fat: 2 },
};
