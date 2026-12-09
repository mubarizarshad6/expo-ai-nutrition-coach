// Records the README demo as numbered PNG frames plus their timings, from the web build in demo mode.
//   npm run web:build && node scripts/serve-web.mjs &   then   node scripts/record-demo.mjs
// scripts/readme_media.py turns the frames into docs/media/demo.gif.
import { chromium } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = join(import.meta.dirname, '..', 'docs', 'media', 'frames');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const frames = [];
let last = Date.now();

async function grab(ms) {
  const end = Date.now() + ms;
  do {
    const file = `${String(frames.length).padStart(4, '0')}.png`;
    await page.screenshot({ path: join(out, file) });
    const now = Date.now();
    if (frames.length) frames[frames.length - 1].ms = now - last;
    frames.push({ file, ms: 100 });
    last = now;
  } while (Date.now() < end);
}
const hold = async (ms) => {
  await grab(0);
  frames[frames.length - 1].ms = ms;
  await page.waitForTimeout(50);
  last = Date.now();
};

await page.goto('http://localhost:8081/?seed=demo&at=2026-12-09T18:40');
await page.getByTestId('kcal-left').waitFor();
await page.waitForTimeout(1200);
await hold(1800);

await page.getByTestId('tab-scan').click();
await page.waitForTimeout(500);
await hold(1200);
await page.getByTestId('shutter').click();
await grab(2900);
await page.getByTestId('nutrition-panel').waitFor();
await hold(2200);

// Scroll the estimate to the questions and items.
for (let i = 0; i < 8; i++) {
  await page.mouse.move(195, 500);
  await page.mouse.wheel(0, 70);
  await grab(0);
}
await hold(1200);
await page.getByLabel('Yes: Were the fries a shared plate?').click();
await grab(500);
await hold(1400);
await page.getByTestId('log-meal').click();
await grab(1200);
await hold(2200);

await page.getByTestId('tab-coach').click();
await page.waitForTimeout(400);
await hold(1200);
await page.getByTestId('starter-0').click();
await grab(5200);
await hold(2600);

writeFileSync(join(out, 'frames.json'), JSON.stringify(frames));
console.log(`${frames.length} frames`);
await browser.close();
