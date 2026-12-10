import { expect, test, type Page } from '@playwright/test';

const studio = '/research/ukiyoe/';
const moving = [
  ['frog', 'body'], ['cat', 'tail'], ['wave', 'spray'], ['dance', 'head'], ['ghost', 'jaw'],
] as const;

async function inspection(page: Page, layer: string) {
  await page.getByRole('button', { name: '関数グラフ', exact: true }).click();
  await page.locator('#layer').selectOption(layer);
  await page.getByText('定義域・制御点・生成式', { exact: true }).click();
}

async function sample(page: Page, layer: string) {
  return page.evaluate((id) => {
    const outline = document.querySelector('#vector [data-layer="' + id + '"] path')?.getAttribute('d') ?? '';
    const label = document.querySelector('.sample-coordinates')?.textContent ?? '';
    const point = /^M\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/.exec(outline);
    const text = /\((-?[\d.]+), (-?[\d.]+)\)/.exec(label);
    return {
      outline, label,
      matches: Boolean(point && text && Math.abs(+point[1] - +text[1]) < .011 && Math.abs(+point[2] - +text[2]) < .011),
      time: Number((document.querySelector('#time') as HTMLInputElement).value),
    };
  }, layer);
}

test('P2: 蛙の再生中に実際のSVGと座標一覧を同じ標本で更新する', async ({ page }, info) => {
  await page.goto(studio + '#frog');
  await inspection(page, 'body');
  const before = await sample(page, 'body');
  await page.locator('#play-motion').click();
  const outlineBefore = before.outline;
  await expect.poll(async () => (await sample(page, 'body')).outline).not.toBe(outlineBefore);
  const movingFrame = await sample(page, 'body');
  await info.attach('同期確認の観測', { body: JSON.stringify({ before, movingFrame }), contentType: 'application/json' });
  expect(movingFrame.label).not.toBe(before.label);
  expect(movingFrame.matches).toBe(true);
});

for (const [index, [id, layer]] of moving.entries()) {
  test(`同期・操作 ${id}`, async ({ page }) => {
    await page.setViewportSize({ width: index % 2 ? 390 : 1320, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(studio + '#' + id);
    await inspection(page, layer);
    const first = await sample(page, layer);
    expect(first.matches).toBe(true);
    const time = page.locator('#time');
    await time.focus();
    await time.press('ArrowRight');
    expect((await sample(page, layer)).matches).toBe(true);
    const play = page.locator('#play-motion');
    await play.press('Space');
    const focus = page.locator('#formula-points button').first();
    await focus.focus();
    await expect.poll(async () => (await sample(page, layer)).time).toBeGreaterThan(.1);
    const advancing = await sample(page, layer);
    expect(advancing.matches).toBe(true);
    await expect(focus).toBeFocused();
    await play.press('Space');
    const paused = await time.inputValue();
    await expect(play).toHaveText('動きを再生');
    await play.press('Space');
    await expect.poll(async () => (await sample(page, layer)).time).toBeGreaterThan(Number(paused));
    await page.getByRole('button', { name: '編集', exact: true }).click();
    const parameter = page.locator('#parameters input[type=range]').first();
    const previousValue = await parameter.inputValue();
    await parameter.focus();
    await page.keyboard.press('ArrowRight');
    await expect(parameter).not.toHaveValue(previousValue);
    await expect(play).toHaveText('動きを一時停止');
    await page.getByRole('button', { name: '完成作品', exact: true }).click();
    await page.locator('#backend').selectOption('svg');
    await expect(page.locator('#vector')).toBeVisible();
    await page.locator('#backend').selectOption('canvas');
    await expect(page.locator('#canvas')).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(play).toHaveText('動きを再生');
    await time.press('End');
    await play.press('Space');
    await expect.poll(async () => Number(await time.inputValue())).toBeLessThan(.5);
    await expect(play).toHaveText('動きを一時停止');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(play).toHaveText('動きを再生');
    await page.setViewportSize({ width: index % 2 ? 1320 : 390, height: 900 });
    await page.getByRole('button', { name: '関数グラフ', exact: true }).click();
    expect((await sample(page, layer)).matches).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual((page.viewportSize()?.width ?? 1320) + 1);
  });
}

test('蛙の着地で停止し、猫は周期境界を越えて連続再生する', async ({ page }) => {
  for (const [work, shouldStop] of [['frog', true], ['cat', false]] as const) {
    await page.goto(studio + '#' + work);
    const time = page.locator('#time');
    await time.evaluate((input: HTMLInputElement) => {
      input.value = '0.96';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const play = page.locator('#play-motion');
    await play.click();
    if (shouldStop) {
      await expect(play).toHaveText('動きを再生');
      await expect(time).toHaveValue('1');
    } else {
      await expect.poll(async () => Number(await time.inputValue())).toBeLessThan(.5);
      await expect(play).toHaveText('動きを一時停止');
    }
  }
});
