/** Server-sent events from the coach function: `data: {json}` lines separated by blank lines. */
export type CoachEvent =
  { type: 'delta'; text: string } | { type: 'done'; suggestions?: unknown } | { type: 'error'; code: string; message: string };

/** Incremental parser: feed it chunks as they arrive, get back every complete event. */
export function createSseParser() {
  let buffer = '';
  return (chunk: string): CoachEvent[] => {
    buffer += chunk;
    const events: CoachEvent[] = [];
    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const raw = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = raw
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (data) {
        try {
          events.push(JSON.parse(data) as CoachEvent);
        } catch {
          // A malformed event is skipped; the stream carries on.
        }
      }
      boundary = buffer.indexOf('\n\n');
    }
    return events;
  };
}
