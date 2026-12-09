import { error, json } from '../_shared/http.ts';
import { type Content, extractJson, type Provider, ProviderError } from '../_shared/providers.ts';
import { localDay, type Quota } from '../_shared/quota.ts';
import { reconcile, SAFETY, scanResultSchema } from '../_shared/schemas.ts';

export interface AnalyzeDeps {
  provider: Provider;
  quota: Quota;
  now: () => Date;
  log: (message: string, data?: Record<string, unknown>) => void;
}

/** About 6 MB of JPEG. The app sends 1024 px photos, well under this. */
const MAX_BASE64 = 8_000_000;

export const SYSTEM = `${SAFETY}

You estimate the nutrition of a meal from a photo or a description. Reply with one JSON object and nothing else:
{
  "isFood": boolean,                 // false if there is no food or drink to estimate
  "title": string,                   // short, plain name of the meal, e.g. "Chicken burrito bowl"
  "items": [{ "name": string, "portion": string, "grams": number,
              "macros": { "kcal": number, "protein": number, "carbs": number, "fat": number },
              "confidence": "low" | "medium" | "high",
              "at": { "x": number, "y": number } }],   // photo only: rough center of the food, 0-1 from top left
  "score": integer 1-10,             // how well the meal balances protein, fiber and energy density
  "scoreReason": string,             // one sentence, under 140 characters
  "questions": string[]              // up to 3 yes/no questions about things the photo cannot show
}
Rules:
- One item per distinct food. Portions in everyday words plus grams. Macros in grams for that portion.
- Calories must equal protein*4 + carbs*4 + fat*9 within 10%.
- Be honest about uncertainty: mixed dishes, sauces and cooking oil are "medium" or "low".
- Ask about hidden calories only when they matter: sauces, dressing, oil or butter used in cooking, sugar in drinks, a shared plate.
- Never include an item you cannot see or was not described; ask a question instead.`;

export function createHandler(deps: AnalyzeDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*' } });
    if (req.method !== 'POST') return error(405, 'method_not_allowed', 'Use POST');

    let body: { image?: unknown; text?: unknown; note?: unknown; day?: unknown };
    try {
      body = await req.json();
    } catch {
      return error(400, 'bad_request', 'Body must be JSON');
    }
    const image = typeof body.image === 'string' ? body.image : undefined;
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 600) : undefined;
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : undefined;
    if (!image && !text) return error(400, 'bad_request', 'Send a photo or a description');
    if (image && (image.length > MAX_BASE64 || !/^[A-Za-z0-9+/=\s]+$/.test(image.slice(0, 2000))))
      return error(413, 'bad_image', 'The photo is too large or not base64');

    const day = localDay(body.day, deps.now());
    if (!(await deps.quota.consume('scan', day))) return error(429, 'quota', 'You have used today’s free scans.');

    const content: Content[] = [];
    if (image) content.push({ type: 'image', base64: image.replace(/\s/g, ''), mediaType: 'image/jpeg' });
    content.push({
      type: 'text',
      text: image
        ? `Estimate this meal.${note ? ` The person adds: "${note}"` : ''}`
        : `Estimate this meal from the description: "${text}"`,
    });

    const started = Date.now();
    try {
      let reply = await deps.provider.complete({ system: SYSTEM, turns: [{ role: 'user', content }], maxTokens: 1200, json: true });
      let parsed = scanResultSchema.safeParse(safeJson(reply.text));
      if (!parsed.success) {
        // One repair attempt: show the model what was wrong with its own answer.
        reply = await deps.provider.complete({
          system: SYSTEM,
          turns: [
            { role: 'user', content },
            { role: 'assistant', content: [{ type: 'text', text: reply.text.slice(0, 4000) }] },
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: `That did not match the schema: ${parsed.error.issues
                    .slice(0, 3)
                    .map((i) => `${i.path.join('.')}: ${i.message}`)
                    .join('; ')}. Reply with the corrected JSON only.`,
                },
              ],
            },
          ],
          maxTokens: 1200,
          json: true,
        });
        parsed = scanResultSchema.safeParse(safeJson(reply.text));
      }
      if (!parsed.success) {
        await deps.quota.refund('scan', day);
        deps.log('scan_invalid', { model: reply.model });
        return error(502, 'invalid_response', 'The estimate came back unreadable. Try again.');
      }
      if (!parsed.data.isFood) {
        await deps.quota.refund('scan', day);
        return error(422, 'not_food', 'No food found in that photo.');
      }
      deps.log('scan_ok', { model: reply.model, ms: Date.now() - started, items: parsed.data.items.length });
      return json(reconcile(parsed.data));
    } catch (e) {
      await deps.quota.refund('scan', day);
      deps.log('scan_failed', { status: e instanceof ProviderError ? e.status : null });
      return error(503, 'provider_unavailable', 'The estimate service is busy. Try again in a moment.');
    }
  };
}

function safeJson(text: string): unknown {
  try {
    return extractJson(text);
  } catch {
    return null;
  }
}
