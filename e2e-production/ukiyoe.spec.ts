import { expect, test } from '@playwright/test';

test('Pages の本番サブパスから浮世絵工房と原画図版を表示する', async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ': ' + new URL(response.url()).pathname);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(new URL('research/ukiyoe/#wave', baseURL).href);
  await expect(page.getByRole('heading', { name: '神奈川沖浪裏', exact: true })).toBeVisible();
  await expect(page.locator('#picture canvas')).toBeVisible();
  await expect.poll(() => page.locator('#reference-image').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(200);
  await page.locator('[data-work=fuji]').click();
  await expect.poll(() => page.locator('#reference-image').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(200);
  await page.getByRole('button', { name: '関数グラフ', exact: true }).click();
  await expect(page.locator('#picture .coordinate-grid')).toBeVisible();
  expect(errors).toEqual([]);
});
