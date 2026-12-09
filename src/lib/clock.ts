/**
 * One source of "now" for the whole app. Demo builds and UI tests pin it so screenshots and
 * streaks are reproducible: on web pass `?at=2026-12-09T18:40`, natively set EXPO_PUBLIC_DEMO_AT.
 */
let pinned: Date | null = null;

function readPinned(): Date | null {
  const fromEnv = process.env.EXPO_PUBLIC_DEMO_AT;
  let fromUrl: string | null = null;
  if (typeof window !== 'undefined' && typeof window.location?.search === 'string') {
    fromUrl = new URLSearchParams(window.location.search).get('at');
  }
  const value = fromUrl ?? fromEnv;
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

pinned = readPinned();

export function now(): Date {
  return pinned ? new Date(pinned.getTime()) : new Date();
}

export function pinClock(date: Date | null) {
  pinned = date;
}

export const isClockPinned = () => pinned !== null;
