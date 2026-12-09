/**
 * Model providers behind one interface: vision input, JSON answers and streamed text.
 * The provider is picked by environment variables, so switching vendors needs no app release.
 */

export type Content =
  { type: 'text'; text: string } | { type: 'image'; base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' };

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: Content[];
}

export interface ModelRequest {
  system: string;
  turns: ChatTurn[];
  maxTokens: number;
  /** Ask for a single JSON object (used for scans and meal plans). */
  json?: boolean;
}

export interface ModelResult {
  text: string;
  model: string;
}

export interface Provider {
  complete(request: ModelRequest): Promise<ModelResult>;
  /** Streams text deltas through onText and resolves with the whole reply. */
  stream(request: ModelRequest, onText: (delta: string) => void, signal?: AbortSignal): Promise<ModelResult>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

type Fetch = typeof fetch;

/** Read a `text/event-stream` body and hand each `data:` payload to onData. */
export async function readSse(body: ReadableStream<Uint8Array>, onData: (data: string) => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut = buffer.indexOf('\n');
    while (cut !== -1) {
      const line = buffer.slice(0, cut).trimEnd();
      buffer = buffer.slice(cut + 1);
      if (line.startsWith('data:')) onData(line.slice(5).trim());
      cut = buffer.indexOf('\n');
    }
  }
}

export function anthropicProvider(apiKey: string, model: string, fetchImpl: Fetch = fetch): Provider {
  const body = (r: ModelRequest, stream: boolean) =>
    JSON.stringify({
      model,
      system: r.system,
      max_tokens: r.maxTokens,
      stream,
      messages: r.turns.map((t) => ({
        role: t.role,
        content: t.content.map((c) =>
          c.type === 'text'
            ? { type: 'text', text: c.text }
            : { type: 'image', source: { type: 'base64', media_type: c.mediaType, data: c.base64 } },
        ),
      })),
    });
  const headers = { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' };
  return {
    async complete(r) {
      const res = await fetchImpl('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: body(r, false) });
      if (!res.ok) throw new ProviderError(`Anthropic returned ${res.status}`, res.status);
      const json = await res.json();
      const text = (json.content ?? [])
        .filter((b: { type: string }) => b.type === 'text')
        .map((b: { text: string }) => b.text)
        .join('');
      return { text, model: json.model ?? model };
    },
    async stream(r, onText, signal) {
      const res = await fetchImpl('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: body(r, true), signal });
      if (!res.ok || !res.body) throw new ProviderError(`Anthropic returned ${res.status}`, res.status);
      let text = '';
      await readSse(res.body, (data) => {
        const event = JSON.parse(data);
        if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
          text += event.delta.text;
          onText(event.delta.text);
        }
      });
      return { text, model };
    },
  };
}

/** Any OpenAI-compatible Chat Completions endpoint with vision (OpenAI, Azure, OpenRouter, a local server). */
export function openAiCompatibleProvider(apiKey: string, model: string, baseUrl: string, fetchImpl: Fetch = fetch): Provider {
  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const body = (r: ModelRequest, stream: boolean) =>
    JSON.stringify({
      model,
      max_tokens: r.maxTokens,
      stream,
      ...(r.json ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: r.system },
        ...r.turns.map((t) => ({
          role: t.role,
          content: t.content.map((c) =>
            c.type === 'text'
              ? { type: 'text', text: c.text }
              : { type: 'image_url', image_url: { url: `data:${c.mediaType};base64,${c.base64}` } },
          ),
        })),
      ],
    });
  const headers = { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' };
  return {
    async complete(r) {
      const res = await fetchImpl(url, { method: 'POST', headers, body: body(r, false) });
      if (!res.ok) throw new ProviderError(`Provider returned ${res.status}`, res.status);
      const json = await res.json();
      return { text: json.choices?.[0]?.message?.content ?? '', model: json.model ?? model };
    },
    async stream(r, onText, signal) {
      const res = await fetchImpl(url, { method: 'POST', headers, body: body(r, true), signal });
      if (!res.ok || !res.body) throw new ProviderError(`Provider returned ${res.status}`, res.status);
      let text = '';
      await readSse(res.body, (data) => {
        if (data === '[DONE]') return;
        const delta = JSON.parse(data).choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta) {
          text += delta;
          onText(delta);
        }
      });
      return { text, model };
    },
  };
}

export function providerFromEnv(env: (key: string) => string | undefined): Provider {
  const kind = env('AI_PROVIDER') ?? 'anthropic';
  if (kind === 'anthropic') {
    const key = env('ANTHROPIC_API_KEY');
    if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
    return anthropicProvider(key, env('ANTHROPIC_MODEL') ?? 'claude-haiku-5-5');
  }
  if (kind === 'openai') {
    const key = env('OPENAI_API_KEY');
    const model = env('OPENAI_MODEL');
    if (!key || !model) throw new Error('OPENAI_API_KEY and OPENAI_MODEL must be set');
    return openAiCompatibleProvider(key, model, env('OPENAI_BASE_URL') ?? 'https://api.openai.com/v1');
  }
  throw new Error(`Unknown AI_PROVIDER "${kind}"`);
}

/** Pull the first JSON object out of a model reply, tolerating code fences and stray prose. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1]! : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) throw new SyntaxError('No JSON object in model reply');
  return JSON.parse(candidate.slice(start, end + 1));
}
