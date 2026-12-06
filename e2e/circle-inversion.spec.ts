import { expect, test } from '@playwright/test';

test('023 observes all three image cases at 375px with reduced motion', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.locator('#experiment').selectOption('circle-inversion');
  const result = page.locator('#inversion-result');
  const preset = page.locator('#inversion-preset');
  const art = page.locator('#inversion-image');
  await expect(page.getByRole('heading', { name: '円の鏡' })).toBeVisible();
  await expect(result).toHaveAttribute('data-image-kind', 'circle');
  const circle = await art.evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL());
  await preset.selectOption('boundary');
  await expect(result).toHaveText('反転像：直線 x = 0.625');
  expect(await art.evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL())).not.toBe(circle);
  await page.locator('.inversion').screenshot({ path: testInfo.outputPath('023-boundary.png') });
  await page.locator('#inversion-distance').press('ArrowRight');
  await expect(result).toHaveAttribute('data-image-kind', 'circle');
  await expect(preset).toHaveValue('custom');
  await preset.selectOption('inside');
  await expect(result).toContainText('中心 x = -');
  await expect(page.locator('#inversion-play')).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.locator('#experiment').selectOption('bezier-loom');
  await expect(page.locator('#loom-art')).toBeVisible();
});

test('023 crosses the exact line at mid-play and stops on reset', async ({ page }) => {
  const start = new Date('2026-01-01T00:00:00Z');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install({ time: start });
  await page.goto('./');
  await page.locator('#experiment').selectOption('circle-inversion');
  const play = page.locator('#inversion-play');
  await page.clock.pauseAt(start.getTime() + 60_000);
  await play.evaluate(button => (button as HTMLButtonElement).click());
  await page.clock.runFor(16);
  await page.clock.fastForward(6000);
  await expect(page.locator('#inversion-result')).toHaveAttribute('data-image-kind', 'line');
  await page.locator('#inversion-reset').evaluate(button => (button as HTMLButtonElement).click());
  await page.clock.fastForward(6500);
  await expect(page.locator('#inversion-distance')).toHaveValue('140');
  await expect(play).toHaveText('境界を横切る（12秒）');
});
