import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';

/**
 * A day with Plateful, end to end on the web build in demo mode (no server, scripted coach):
 * onboarding, scanning dinner and fixing the estimate, asking the coach, a barcode, a weigh-in,
 * the plan and shopping list, and the paywall. The clock is pinned with ?at= so numbers are stable.
 *
 * With CAPTURE=1 it also writes the README screenshots to docs/screenshots.
 */

const AT = 'at=2026-12-09T18:40';
const shotsDir = join(__dirname, '..', 'docs', 'screenshots');

async function shot(page: Page, name: string) {
  if (!process.env.CAPTURE) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(shotsDir, `${name}.png`) });
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

test('onboarding sets safe targets', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/onboarding?${AT}`);
  await expect(page.getByText('Photograph a plate. Know what’s on it.')).toBeVisible();
  await shot(page, 'welcome');
  await page.getByTestId('get-started').click();
  await page.getByTestId('goal-lose').click();
  await page.getByTestId('onboarding-continue').click();
  await page.getByTestId('onboarding-continue').click();
  await page.getByTestId('activity-moderate').click();
  await page.getByTestId('onboarding-continue').click();
  // 72 kg: 0.75 kg a week is more than 1% of body weight, so it is not offered.
  await expect(page.getByTestId('pace-0.75')).toBeDisabled();
  await page.getByTestId('pace-0.5').click();
  await page.getByTestId('onboarding-continue').click();
  await expect(page.getByTestId('targets-panel')).toContainText('Calories');
  await shot(page, 'targets');
  await page.getByTestId('targets-continue').click();
  await page.getByText('Not now').click();
  await expect(page.getByTestId('kcal-left')).toBeVisible();
  expect(errors).toEqual([]);
});

test('scan dinner, fix the estimate, and log it', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?seed=demo&${AT}`);
  await expect(page.getByTestId('kcal-left')).toHaveText('620');
  await shot(page, 'today');

  await page.getByTestId('tab-scan').click();
  await expect(page.getByTestId('shutter')).toBeVisible();
  await shot(page, 'camera');
  await page.getByTestId('shutter').click();
  await expect(page.getByTestId('analyzing')).toBeVisible();
  await shot(page, 'analyzing');

  await expect(page.getByTestId('nutrition-panel')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('review-fit')).toHaveText('Logging this puts you 711 kcal over today.');
  await shot(page, 'review');

  // The fries were shared: halve them. Then add the mayo the photo couldn't see.
  await page.getByLabel('Yes: Were the fries a shared plate?').click();
  await page.getByLabel('Yes: Any mayo or burger sauce under the bun?').click();
  await expect(page.getByTestId('item-Mayonnaise')).toBeVisible();
  await expect(page.getByTestId('log-meal')).toContainText('1,188 kcal');
  await page.getByTestId('log-meal').click();

  await expect(page.getByTestId('kcal-left')).toHaveText('568');
  await expect(page.getByText('kcal over', { exact: true })).toBeVisible();
  await expect(page.getByTestId('meal-dinner')).toContainText('Double cheeseburger and fries');
  await shot(page, 'today-over');
  expect(errors).toEqual([]);
});

test('the coach streams an answer from the day’s numbers', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?seed=demo&${AT}`);
  await page.getByTestId('tab-coach').click();
  await expect(page.getByText('Three orders that keep you close:')).toBeVisible();
  await shot(page, 'coach');
  await page.getByTestId('coach-input').fill('What should I have for dinner?');
  await page.getByTestId('coach-send').click();
  await expect(page.getByText('You have 620 kcal and 64 g of protein left.', { exact: false })).toBeVisible();
  await expect(page.getByText('Turkey chili with black beans')).toBeVisible();
  await page.getByLabel('Log Turkey chili with black beans').click();
  await expect(page.getByTestId('kcal-left')).toHaveText('175');
  expect(errors).toEqual([]);
});

test('barcode, weigh-in, plan and paywall', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`/?seed=demo&${AT}`);

  await page.getByTestId('next-barcode').click();
  await page.getByTestId('sample-barcode').click();
  await expect(page.getByTestId('barcode-found')).toContainText('Plain Greek yogurt 2%');
  await shot(page, 'barcode');
  await page.getByTestId('barcode-review').click();
  await expect(page.getByText('From the label')).toBeVisible();
  await page.getByTestId('log-meal').click();
  await expect(page.getByTestId('kcal-left')).toHaveText('496');

  await page.getByTestId('tab-progress').click();
  await expect(page.getByTestId('weight-section')).toContainText('Weight trend');
  await shot(page, 'progress');

  await page.getByTestId('tab-plan').click();
  await expect(page.getByText('Overnight oats with blueberries')).toBeVisible();
  await shot(page, 'plan');
  await page.getByTestId('plan-shop').click();
  await page.getByLabel('Blueberries, 320 g').click();
  await expect(page.getByLabel('Blueberries, 320 g')).toBeChecked();
  await shot(page, 'shopping');

  await page.getByTestId('build-plan').click();
  await expect(page.getByText('Free for 7 days, then $39.99 per year.', { exact: false })).toBeVisible();
  await shot(page, 'paywall');
  await page.getByTestId('subscribe').click();
  await expect(page.getByTestId('build-plan')).toBeVisible();

  // A weigh-in last, so it does not change the targets in the screenshots above.
  await page.getByTestId('tab-progress').click();
  await page.getByTestId('log-weigh-in').click();
  await page.getByTestId('weigh-minus').click();
  await page.getByTestId('save-weigh-in').click();
  await expect(page.getByTestId('weight-section')).toContainText('74.4 kg');
  expect(errors).toEqual([]);
});
