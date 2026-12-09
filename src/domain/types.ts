export type MacroKey = 'protein' | 'carbs' | 'fat';

export interface Macros {
  kcal: number;
  protein: number; // grams
  carbs: number; // grams
  fat: number; // grams
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

/** How a meal got into the log. Each source carries a different level of certainty. */
export type MealSource = 'photo' | 'barcode' | 'text' | 'plan';

export type Confidence = 'low' | 'medium' | 'high';

export interface FoodItem {
  id: string;
  name: string;
  /** Portion as a person would describe it, for example "2 patties" or "150 g". */
  portion: string;
  grams: number;
  macros: Macros;
  confidence: Confidence;
  /** True when the model suggested the item (for example cooking oil) but did not see it. */
  inferred?: boolean;
  /** Roughly where the food is in the photo, 0 to 1 from the top left, when the model could tell. */
  at?: { x: number; y: number };
}

export interface Meal {
  id: string;
  slot: MealSlot;
  title: string;
  loggedAt: string; // ISO
  source: MealSource;
  photo?: string; // local uri or demo asset key
  items: FoodItem[];
  score?: number; // 1..10
  note?: string;
  updatedAt: string;
}

export type Sex = 'female' | 'male';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active';
export type GoalDirection = 'lose' | 'maintain' | 'gain';

export interface Profile {
  name: string;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: GoalDirection;
  /** Desired weekly change in kg, positive for gain. Clamped to a safe range. */
  weeklyRateKg: number;
  units: 'metric' | 'imperial';
}

export interface Targets extends Macros {
  waterGlasses: number;
  /** Set when the requested rate would put calories below the safe floor. */
  flooredAtSafeMinimum: boolean;
}

export interface WeighIn {
  id: string;
  date: string; // YYYY-MM-DD
  kg: number;
}

export interface WaterLog {
  date: string;
  glasses: number;
}

export type ChatRole = 'user' | 'coach';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  createdAt: string;
  /** Structured suggestions the coach attached to a reply. */
  suggestions?: MealIdea[];
  status?: 'streaming' | 'done' | 'error';
}

export interface MealIdea {
  title: string;
  macros: Macros;
  why: string;
}

export interface PlannedMeal {
  slot: MealSlot;
  title: string;
  macros: Macros;
  ingredients: Ingredient[];
  minutes: number;
}

export interface Ingredient {
  name: string;
  quantity: number;
  unit: 'g' | 'ml' | 'pc' | 'tbsp' | 'tsp' | 'cup';
  aisle: 'produce' | 'protein' | 'dairy' | 'grains' | 'pantry' | 'frozen';
}

export interface PlanDay {
  date: string;
  meals: PlannedMeal[];
}

export interface MealPlan {
  id: string;
  createdAt: string;
  days: PlanDay[];
}

export type Plan = 'free' | 'pro';
