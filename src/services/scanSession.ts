import { create } from 'zustand';

import { useApp } from '@/data/store';
import { itemsTotal, slotForHour } from '@/domain/nutrition';
import { remainingQuota } from '@/domain/quota';
import type { ScanResult } from '@/domain/schemas';
import type { FoodItem, Meal, MealSource } from '@/domain/types';
import { now } from '@/lib/clock';
import { newId } from '@/lib/id';
import { ai, AiError } from '@/services/ai';

type Status = 'idle' | 'analyzing' | 'ready' | 'error';

interface ScanSession {
  status: Status;
  source: MealSource;
  photo?: string;
  base64?: string;
  text?: string;
  result?: ScanResult;
  items: FoodItem[];
  title: string;
  error?: AiError;
  startPhoto: (photo: string, base64?: string) => void;
  startText: (text: string) => void;
  startManual: (source: MealSource, title: string, items: FoodItem[]) => void;
  retry: () => void;
  setItems: (items: FoodItem[]) => void;
  setTitle: (title: string) => void;
  commit: () => Meal;
  clear: () => void;
}

const withIds = (result: ScanResult): FoodItem[] => result.items.map((i) => ({ ...i, id: newId() }));

async function run(get: () => ScanSession, set: (p: Partial<ScanSession>) => void) {
  const app = useApp.getState();
  if (remainingQuota(app.tier, 'scan', app.usedToday('scan')) === 0) {
    set({ status: 'error', error: new AiError('quota', 'You have used today’s 3 free scans.') });
    return;
  }
  set({ status: 'analyzing', error: undefined });
  try {
    const { photo, base64, text } = get();
    const result = text ? await ai.describeMeal(text) : await ai.scanMeal({ photoUri: photo ?? '', base64 });
    app.countUsage('scan');
    set({ status: 'ready', result, items: withIds(result), title: result.title });
  } catch (e) {
    const error = e instanceof AiError ? e : new AiError('invalid_response', 'The estimate came back in a shape Plateful could not read.');
    set({ status: 'error', error });
  }
}

/** One meal on its way into the log: from photo or text, through the estimate, to "Log meal". */
export const useScan = create<ScanSession>((set, get) => ({
  status: 'idle',
  source: 'photo',
  items: [],
  title: '',
  startPhoto: (photo, base64) => {
    set({ source: 'photo', photo, base64, text: undefined, result: undefined, items: [], title: '' });
    void run(get, set);
  },
  startText: (text) => {
    set({ source: 'text', text, photo: undefined, base64: undefined, result: undefined, items: [], title: '' });
    void run(get, set);
  },
  startManual: (source, title, items) =>
    set({ source, title, items, status: 'ready', photo: undefined, result: undefined, error: undefined }),
  retry: () => void run(get, set),
  setItems: (items) => set({ items }),
  setTitle: (title) => set({ title }),
  commit: () => {
    const { items, title, photo, source, result } = get();
    const at = now();
    const meal: Meal = {
      id: newId(),
      slot: slotForHour(at.getHours() + at.getMinutes() / 60),
      title: title || 'Meal',
      loggedAt: at.toISOString(),
      source,
      photo,
      items,
      score: result?.score,
      updatedAt: at.toISOString(),
    };
    useApp.getState().saveMeal(meal);
    set({ status: 'idle', items: [], result: undefined });
    return meal;
  },
  clear: () => set({ status: 'idle', items: [], result: undefined, error: undefined, photo: undefined, text: undefined }),
}));

export const sessionTotal = (items: FoodItem[]) => itemsTotal(items);
