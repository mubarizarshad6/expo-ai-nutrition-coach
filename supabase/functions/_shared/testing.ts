import type { ModelRequest, Provider } from './providers.ts';
import type { Feature, Quota } from './quota.ts';

/** A provider that replays scripted replies and records what it was asked. */
export function scriptedProvider(replies: string[], chunk = 7): Provider & { requests: ModelRequest[] } {
  const requests: ModelRequest[] = [];
  const next = () => {
    const text = replies.shift();
    if (text === undefined) throw new Error('no scripted reply left');
    return text;
  };
  return {
    requests,
    complete(r) {
      requests.push(r);
      return Promise.resolve({ text: next(), model: 'test-model' });
    },
    stream(r, onText) {
      requests.push(r);
      try {
        const text = next();
        for (let i = 0; i < text.length; i += chunk) onText(text.slice(i, i + chunk));
        return Promise.resolve({ text, model: 'test-model' });
      } catch (e) {
        return Promise.reject(e);
      }
    },
  };
}

export function memoryQuota(limit: number): Quota & { used: Record<string, number> } {
  const used: Record<string, number> = {};
  return {
    used,
    consume(feature: Feature) {
      const n = used[feature] ?? 0;
      if (n >= limit) return Promise.resolve(false);
      used[feature] = n + 1;
      return Promise.resolve(true);
    },
    refund(feature: Feature) {
      used[feature] = Math.max(0, (used[feature] ?? 0) - 1);
      return Promise.resolve();
    },
  };
}

export const post = (body: unknown) =>
  new Request('http://localhost/fn', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
export const silent = () => undefined;
