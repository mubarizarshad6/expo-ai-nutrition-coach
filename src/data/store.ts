import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { demoChat, demoProfile, demoWeighIns, historyMeals, todayMeals } from '@/data/demo';
import { demoPlan } from '@/data/demoPlan';
import { dayKey } from '@/domain/progress';
import type { AiFeature } from '@/domain/quota';
import type { ChatMessage, Meal, MealPlan, Plan, Profile, WeighIn } from '@/domain/types';
import { newId } from '@/lib/id';
import { now } from '@/lib/clock';

/** A change waiting to reach the server. Logging works offline; the sync engine drains this queue. */
export interface Mutation {
  id: string;
  table: 'meals' | 'weigh_ins' | 'water_logs' | 'profiles';
  op: 'upsert' | 'delete';
  key: string;
  row?: Record<string, unknown>;
  attempts: number;
  queuedAt: string;
}

export interface Reminder {
  id: 'breakfast' | 'lunch' | 'dinner' | 'water' | 'weigh-in';
  label: string;
  hour: number;
  minute: number;
  enabled: boolean;
}

export const DEFAULT_REMINDERS: Reminder[] = [
  { id: 'breakfast', label: 'Log breakfast', hour: 8, minute: 30, enabled: true },
  { id: 'lunch', label: 'Log lunch', hour: 12, minute: 45, enabled: true },
  { id: 'dinner', label: 'Log dinner', hour: 19, minute: 30, enabled: true },
  { id: 'water', label: 'Drink water', hour: 15, minute: 0, enabled: false },
  { id: 'weigh-in', label: 'Morning weigh-in', hour: 7, minute: 15, enabled: true },
];

export interface AppState {
  onboarded: boolean;
  demo: boolean;
  profile: Profile | null;
  meals: Meal[];
  weighIns: WeighIn[];
  water: Record<string, number>;
  chat: ChatMessage[];
  plan: MealPlan | null;
  tier: Plan;
  usage: { date: string } & Record<AiFeature, number>;
  reminders: Reminder[];
  outbox: Mutation[];

  completeOnboarding: (profile: Profile) => void;
  loadDemo: () => void;
  reset: () => void;
  updateProfile: (patch: Partial<Profile>) => void;
  saveMeal: (meal: Meal) => void;
  deleteMeal: (id: string) => void;
  addWeighIn: (kg: number, date?: string) => void;
  setWater: (date: string, glasses: number) => void;
  appendChat: (message: ChatMessage) => void;
  patchChat: (id: string, patch: Partial<ChatMessage>) => void;
  setPlan: (plan: MealPlan | null) => void;
  setTier: (tier: Plan) => void;
  countUsage: (feature: AiFeature) => void;
  usedToday: (feature: AiFeature) => number;
  setReminder: (id: Reminder['id'], patch: Partial<Reminder>) => void;
  dequeue: (ids: string[]) => void;
  bumpAttempts: (ids: string[]) => void;
}

const emptyUsage = (date: string) => ({ date, scan: 0, coach: 0, plan: 0 });

function enqueue(outbox: Mutation[], m: Omit<Mutation, 'id' | 'attempts' | 'queuedAt'>): Mutation[] {
  // Only the latest change per row matters: last writer wins on the server too.
  const rest = outbox.filter((x) => !(x.table === m.table && x.key === m.key));
  return [...rest, { ...m, id: newId(), attempts: 0, queuedAt: now().toISOString() }];
}

const initial = () => ({
  onboarded: false,
  demo: false,
  profile: null,
  meals: [],
  weighIns: [],
  water: {},
  chat: [],
  plan: null,
  tier: 'free' as Plan,
  usage: emptyUsage(dayKey(now())),
  reminders: DEFAULT_REMINDERS,
  outbox: [],
});

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...initial(),

      completeOnboarding: (profile) =>
        set((s) => ({
          onboarded: true,
          profile,
          weighIns: [{ id: newId(), date: dayKey(now()), kg: profile.weightKg }],
          outbox: enqueue(s.outbox, { table: 'profiles', op: 'upsert', key: 'me', row: { ...profile } }),
        })),

      loadDemo: () => {
        const today = dayKey(now());
        set({
          ...initial(),
          onboarded: true,
          demo: true,
          profile: demoProfile,
          meals: [...historyMeals(today), ...todayMeals(today)],
          weighIns: demoWeighIns(today),
          water: { [today]: 5 },
          chat: demoChat(today),
          plan: demoPlan(today),
          usage: { date: today, scan: 1, coach: 1, plan: 0 },
        });
      },

      reset: () => set(initial()),

      updateProfile: (patch) =>
        set((s) => {
          if (!s.profile) return s;
          const profile = { ...s.profile, ...patch };
          return { profile, outbox: enqueue(s.outbox, { table: 'profiles', op: 'upsert', key: 'me', row: { ...profile } }) };
        }),

      saveMeal: (meal) =>
        set((s) => {
          const stamped = { ...meal, updatedAt: now().toISOString() };
          const meals = s.meals.some((m) => m.id === meal.id)
            ? s.meals.map((m) => (m.id === meal.id ? stamped : m))
            : [...s.meals, stamped];
          return { meals, outbox: enqueue(s.outbox, { table: 'meals', op: 'upsert', key: meal.id, row: { ...stamped } }) };
        }),

      deleteMeal: (id) =>
        set((s) => ({ meals: s.meals.filter((m) => m.id !== id), outbox: enqueue(s.outbox, { table: 'meals', op: 'delete', key: id }) })),

      addWeighIn: (kg, date = dayKey(now())) =>
        set((s) => {
          const existing = s.weighIns.find((w) => w.date === date);
          const entry = { id: existing?.id ?? newId(), date, kg: Math.round(kg * 10) / 10 };
          const weighIns = [...s.weighIns.filter((w) => w.date !== date), entry].sort((a, b) => a.date.localeCompare(b.date));
          const profile = s.profile ? { ...s.profile, weightKg: entry.kg } : s.profile;
          return { weighIns, profile, outbox: enqueue(s.outbox, { table: 'weigh_ins', op: 'upsert', key: date, row: { ...entry } }) };
        }),

      setWater: (date, glasses) =>
        set((s) => ({
          water: { ...s.water, [date]: Math.max(0, Math.min(20, glasses)) },
          outbox: enqueue(s.outbox, { table: 'water_logs', op: 'upsert', key: date, row: { date, glasses } }),
        })),

      appendChat: (message) => set((s) => ({ chat: [...s.chat, message] })),
      patchChat: (id, patch) => set((s) => ({ chat: s.chat.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
      setPlan: (plan) => set({ plan }),
      setTier: (tier) => set({ tier }),

      countUsage: (feature) =>
        set((s) => {
          const today = dayKey(now());
          const usage = s.usage.date === today ? s.usage : emptyUsage(today);
          return { usage: { ...usage, [feature]: usage[feature] + 1 } };
        }),
      usedToday: (feature) => {
        const { usage } = get();
        return usage.date === dayKey(now()) ? usage[feature] : 0;
      },

      setReminder: (id, patch) => set((s) => ({ reminders: s.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
      dequeue: (ids) => set((s) => ({ outbox: s.outbox.filter((m) => !ids.includes(m.id)) })),
      bumpAttempts: (ids) => set((s) => ({ outbox: s.outbox.map((m) => (ids.includes(m.id) ? { ...m, attempts: m.attempts + 1 } : m)) })),
    }),
    {
      name: 'plateful-v1',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
    },
  ),
);

/** Meals for one calendar day, oldest first. */
export const mealsOn = (meals: Meal[], day: string) =>
  meals.filter((m) => dayKey(new Date(m.loggedAt)) === day).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
