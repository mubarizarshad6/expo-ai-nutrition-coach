import { fetch as expoFetch } from 'expo/fetch';
import { z } from 'zod';

import { mealPlanSchema, parseScanResult } from '@/domain/schemas';
import { dayKey } from '@/domain/progress';
import { now } from '@/lib/clock';
import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';

import { createSseParser } from './sse';
import { AiError, type AiClient } from './types';

const ideas = z
  .array(
    z.object({
      title: z.string(),
      why: z.string(),
      macros: z.object({ kcal: z.number(), protein: z.number(), carbs: z.number(), fat: z.number() }),
    }),
  )
  .max(4);

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new AiError('unauthorized', 'Sign in to use the AI features.');
  return { Authorization: `Bearer ${token}`, apikey: config.supabaseKey, 'Content-Type': 'application/json' };
}

async function call(name: string, body: unknown): Promise<unknown> {
  const res = await expoFetch(`${config.supabaseUrl}/functions/v1/${name}`, {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ ...(body as object), day: dayKey(now()) }),
  }).catch(() => {
    throw new AiError('network', 'No connection. Your meal is kept; try again when you are back online.');
  });
  const json = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  if (!res.ok) {
    const code = json?.error?.code;
    if (res.status === 429 || code === 'quota') throw new AiError('quota', json?.error?.message ?? 'Daily limit reached.');
    if (code === 'not_food') throw new AiError('not_food', json?.error?.message ?? 'No food found in that photo.');
    if (res.status === 401) throw new AiError('unauthorized', 'Sign in again to continue.');
    throw new AiError('unknown', json?.error?.message ?? `Request failed (${res.status}).`);
  }
  return json;
}

/** AI over Supabase Edge Functions. The model key lives only in the function's secrets. */
export const supabaseAi: AiClient = {
  async scanMeal({ base64, note }) {
    if (!base64) throw new AiError('invalid_response', 'The photo could not be read.');
    const result = parseScanResult(await call('analyze-meal', { image: base64, note }));
    if (!result.isFood) throw new AiError('not_food', 'No food found in that photo.');
    return result;
  },
  async describeMeal(text) {
    return parseScanResult(await call('analyze-meal', { text }));
  },
  async coach(history, context, onDelta, signal) {
    const res = await expoFetch(`${config.supabaseUrl}/functions/v1/coach`, {
      method: 'POST',
      headers: { ...(await authHeaders()), Accept: 'text/event-stream' },
      body: JSON.stringify({
        messages: history
          .slice(-12)
          .filter((m) => m.status !== 'streaming')
          .map((m) => ({ role: m.role, text: m.text })),
        context,
        day: dayKey(now()),
      }),
      signal,
    });
    if (res.status === 429) throw new AiError('quota', 'You have used today’s free coach replies.');
    if (!res.ok || !res.body) throw new AiError('network', 'The coach could not be reached.');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const parse = createSseParser();
    let text = '';
    let suggestions: unknown;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      for (const event of parse(decoder.decode(value, { stream: true }))) {
        if (event.type === 'delta') {
          text += event.text;
          onDelta(text);
        } else if (event.type === 'done') suggestions = event.suggestions;
        else if (event.type === 'error') throw new AiError(event.code === 'quota' ? 'quota' : 'unknown', event.message);
      }
    }
    const parsed = ideas.safeParse(suggestions);
    return { text, suggestions: parsed.success && parsed.data.length ? parsed.data : undefined };
  },
  async mealPlan(input) {
    return mealPlanSchema.parse(await call('meal-plan', input));
  },
};
