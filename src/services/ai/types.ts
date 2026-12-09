import type { MealPlanOutput, ScanResult } from '@/domain/schemas';
import type { ChatMessage, Macros, MealIdea, Profile, Targets } from '@/domain/types';

/** What the coach knows about the day when it answers. Built on the phone, sent with each message. */
export interface CoachContext {
  targets: Targets;
  eaten: Macros;
  meals: { slot: string; title: string; kcal: number; protein: number }[];
  goal: Profile['goal'];
  localTime: string;
}

export interface CoachReply {
  text: string;
  suggestions?: MealIdea[];
}

export type AiErrorCode = 'quota' | 'not_food' | 'network' | 'invalid_response' | 'unauthorized' | 'unknown';

export class AiError extends Error {
  constructor(
    public code: AiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface AiClient {
  scanMeal(input: { photoUri: string; base64?: string; note?: string }): Promise<ScanResult>;
  describeMeal(text: string): Promise<ScanResult>;
  /** Streams the reply token by token through onDelta, then resolves with the full reply. */
  coach(history: ChatMessage[], context: CoachContext, onDelta: (textSoFar: string) => void, signal?: AbortSignal): Promise<CoachReply>;
  mealPlan(input: { targets: Targets; preferences: string }): Promise<MealPlanOutput>;
}
