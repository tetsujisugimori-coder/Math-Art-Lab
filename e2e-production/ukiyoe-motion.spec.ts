import { expect, test } from '@playwright/test';

test('本番基底パスでも第2次工房・比較資料・動画が開く', async ({ page, request }) => {
  const response = await page.goto('research/ukiyoe-motion/', { waitUntil: 'domcontentloaded' });
  expect(response?.ok()).toBe(true);
  await expect(page.getByRole('heading', { name: '版と時間' })).toBeVisible();
  await expect(page.locator('#film-list button')).toHaveCount(10);
  await expect(page.locator('#film-title')).toContainText('赤富士');
  await page.locator('#film-mode').click();
  await expect(page.locator('#film-canvas')).toBeVisible();

  const movie = new URL('films/film-01.webm', page.url());
  const bytes = await request.get(movie.href, { headers: { Range: 'bytes=0-15' } });
  expect(bytes.status()).toBe(206);
  expect((await bytes.body()).subarray(0, 4).toString('hex')).toBe('1a45dfa3');

  const measurement = await request.get(new URL('bench/evidence/render-comparison.md', page.url()).href);
  expect(measurement.ok()).toBe(true);
  expect(await measurement.text()).toContain('# かたちを揃えた描画比較');
  await page.goto('research/ukiyoe-motion/print/', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('版');
});
