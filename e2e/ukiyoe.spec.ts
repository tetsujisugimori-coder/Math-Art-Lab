import { expect, test } from '@playwright/test';

const studio = '/research/ukiyoe/';

test('7作品の展示と原画・精細度比較を PC 幅と携帯幅で操作する', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const width of [1320, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(studio);
    await expect(page.locator('#gallery-items button')).toHaveCount(7);
    for (const key of ['fuji', 'cat', 'faces', 'frog', 'wave', 'dance', 'ghost']) {
      await page.locator('[data-work="' + key + '"]').click();
      await expect(page.locator('#picture')).toHaveAttribute('aria-label', /.+/);
      await expect(page.locator('#picture')).toHaveAttribute('data-elements', /[1-9][0-9]+/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
      await page.getByRole('button', { name: '関数グラフ', exact: true }).click();
      await expect(page.locator('#picture .coordinate-grid')).toBeVisible();
      await expect(page.locator('#formula')).not.toBeEmpty();
    }
    await page.locator('[data-work="wave"]').click();
    await expect(page.locator('#reference-image')).toHaveJSProperty('complete', true);
    expect(await page.locator('#reference-image').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(200);
    const high = await page.locator('#picture').getAttribute('data-elements');
    await page.locator('#level').selectOption('1');
    expect(Number(await page.locator('#picture').getAttribute('data-elements'))).toBeLessThan(Number(high));
    await page.locator('#show-levels').click();
    await expect(page.locator('#levels-view figure')).toHaveCount(3);
    await page.locator('#show-effects').click();
    await expect(page.locator('#effects-view')).toBeVisible();
    await page.locator('#backend').selectOption('svg');
    await expect(page.locator('#picture svg')).toBeVisible();
    await page.locator('[data-room="動く浮世絵"]').click();
    await expect(page.locator('#gallery-items button:visible')).toHaveCount(5);
  }
  expect(errors).toEqual([]);
});

test('手順送り・巻き戻しと放物線の追加、入力拒否、更新、削除、復元', async ({ page }) => {
  await page.goto(studio + '#fuji');
  await page.getByRole('button', { name: '関数グラフ', exact: true }).click();
  await page.locator('#layer').selectOption('snow');
  await page.getByText('定義域・制御点・生成式', { exact: true }).click();
  await page.getByRole('button', { name: '輪郭を強調' }).first().click();
  await expect(page.locator('#picture .selection-outline path')).toHaveCount(1);
  await page.getByLabel('要素 1 を描く', { exact: true }).uncheck();
  await expect(page.locator('#picture [data-layer=snow] path')).toHaveCount(5);
  await page.getByRole('button', { name: '組立', exact: true }).click();
  await expect(page.locator('#picture')).toHaveAttribute('data-elements', '0');
  await page.locator('#step-next').click();
  await expect(page.locator('#picture')).toHaveAttribute('data-elements', '1');
  await page.locator('#step-prev').click();
  await expect(page.locator('#picture')).toHaveAttribute('data-elements', '0');
  await page.locator('#assemble-speed').selectOption('300');
  await page.locator('#step-play').click();
  await expect(page.locator('#step-summary')).toHaveText(/^[1-9][0-9]* \/ /);
  await page.locator('#step-play').click();
  const stage = await page.locator('#step-summary').textContent();
  await expect(page.locator('#step-summary')).toHaveText(stage ?? '');
  await page.locator('#step-start').click();
  await expect(page.locator('#picture')).toHaveAttribute('data-elements', '0');
  await page.getByRole('button', { name: '編集', exact: true }).click();
  await page.locator('#layer').selectOption('mountain');
  const oldPath = await page.locator('#picture [data-layer=mountain] path').getAttribute('d');
  await page.locator('#layer-editor input[name=x]').fill('20');
  await page.locator('#layer-editor button').click();
  await expect(page.locator('#picture [data-layer=mountain] path')).not.toHaveAttribute('d', oldPath ?? '');
  await page.locator('#show-layer').uncheck();
  await expect(page.locator('#picture [data-layer=mountain]')).toHaveCount(0);
  await page.locator('#extra-graph summary').click();
  await page.locator('#add-graph input[name=lo]').fill('700');
  await page.locator('#add-graph button[type=submit]').click();
  await expect(page.locator('#input-status')).toHaveText(/定義域/);
  await page.locator('#add-graph input[name=lo]').fill('180');
  await page.locator('#add-graph button[type=submit]').click();
  await expect(page.locator('#picture [data-layer^=added-] path')).toHaveCount(1);
  await page.locator('#add-graph input[name=c]').fill('195');
  await page.locator('#add-graph button[type=submit]').click();
  await expect(page.locator('#input-status')).toHaveText('放物線を更新しました。');
  await page.locator('#delete-graph').click();
  await expect(page.locator('#picture [data-layer^=added-]')).toHaveCount(0);
  await page.locator('#before').check();
  await expect(page.locator('#before-view')).toBeVisible();
  await page.locator('#reset').click();
  await expect(page.locator('#picture [data-layer=mountain] path')).toHaveAttribute('d', oldPath ?? '');
});

test('動きは開始・一時停止・再開でき、表情プリセットが同じ輪郭を変える', async ({ page }) => {
  await page.goto(studio + '#frog');
  await page.locator('#play-motion').click();
  await expect.poll(async () => Number(await page.locator('#time').inputValue())).toBeGreaterThan(.15);
  await page.locator('#play-motion').click();
  const stopped = await page.locator('#time').inputValue();
  await expect(page.locator('#time')).toHaveValue(stopped);
  await page.locator('#play-motion').click();
  await expect.poll(async () => Number(await page.locator('#time').inputValue())).toBeGreaterThan(Number(stopped) + .05);
  await page.locator('#play-motion').click();
  await page.getByRole('button', { name: '編集', exact: true }).click();
  await page.locator('#layer').selectOption('trajectory');
  await expect(page.locator('#picture [data-layer=trajectory] path')).toHaveCount(0);
  await page.locator('#param-trail').press('End');
  await expect(page.locator('#picture [data-layer=trajectory] path')).toHaveCount(2);
  await expect(page.locator('#frog-track')).toContainText('しゃがみ');
  await page.locator('[data-work=faces]').click();
  await page.getByRole('button', { name: '編集', exact: true }).click();
  const starting = await page.locator('#picture [data-layer=mouth] path').first().getAttribute('d');
  await page.getByRole('button', { name: '驚き', exact: true }).click();
  await expect(page.locator('#param-open')).toHaveValue('0.96');
  await expect(page.locator('#picture [data-layer=mouth] path').first()).not.toHaveAttribute('d', starting ?? '');
});
