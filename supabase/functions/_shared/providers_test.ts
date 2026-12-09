import { deepStrictEqual as assertEquals } from 'node:assert/strict';

import { anthropicProvider, extractJson, openAiCompatibleProvider } from './providers.ts';

const sseBody = (lines: string[]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      const text = lines.map((l) => `data: ${l}\n\n`).join('');
      // Split mid-line to prove the reader buffers partial lines.
      c.enqueue(new TextEncoder().encode(text.slice(0, 17)));
      c.enqueue(new TextEncoder().encode(text.slice(17)));
      c.close();
    },
  });

Deno.test('extracts JSON from fenced and chatty replies', () => {
  assertEquals(extractJson('Sure!\n```json\n{"a": 1}\n```'), { a: 1 });
  assertEquals(extractJson('Result: {"b": [1, 2]} hope that helps'), { b: [1, 2] });
});

Deno.test('Anthropic: sends images as base64 blocks and streams text deltas', async () => {
  let sent: Record<string, unknown> = {};
  const fakeFetch = (_url: string | URL | Request, init?: RequestInit) => {
    sent = JSON.parse(String(init?.body));
    return Promise.resolve(
      new Response(
        sseBody([
          JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hel' } }),
          JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'lo' } }),
          JSON.stringify({ type: 'message_stop' }),
        ]),
      ),
    );
  };
  const provider = anthropicProvider('key', 'model', fakeFetch as typeof fetch);
  const parts: string[] = [];
  const result = await provider.stream(
    {
      system: 's',
      maxTokens: 10,
      turns: [
        {
          role: 'user',
          content: [
            { type: 'image', base64: 'AAA', mediaType: 'image/jpeg' },
            { type: 'text', text: 'hi' },
          ],
        },
      ],
    },
    (d) => parts.push(d),
  );
  assertEquals(result.text, 'Hello');
  assertEquals(parts, ['Hel', 'lo']);
  const messages = sent.messages as { content: { type: string; source?: { data: string } }[] }[];
  assertEquals(messages[0]!.content[0]!.source!.data, 'AAA');
});

Deno.test('OpenAI-compatible: sends data URLs, asks for JSON, ignores [DONE]', async () => {
  let sent: Record<string, unknown> = {};
  const fakeFetch = (_url: string | URL | Request, init?: RequestInit) => {
    sent = JSON.parse(String(init?.body));
    return Promise.resolve(new Response(sseBody([JSON.stringify({ choices: [{ delta: { content: 'ok' } }] }), '[DONE]'])));
  };
  const provider = openAiCompatibleProvider('key', 'model', 'https://example.test/v1/', fakeFetch as typeof fetch);
  const result = await provider.stream(
    {
      system: 's',
      maxTokens: 5,
      json: true,
      turns: [{ role: 'user', content: [{ type: 'image', base64: 'BBB', mediaType: 'image/jpeg' }] }],
    },
    () => undefined,
  );
  assertEquals(result.text, 'ok');
  assertEquals(sent.response_format, { type: 'json_object' });
  const messages = sent.messages as { content: { image_url?: { url: string } }[] | string }[];
  assertEquals((messages[1]!.content as { image_url: { url: string } }[])[0]!.image_url.url, 'data:image/jpeg;base64,BBB');
});
