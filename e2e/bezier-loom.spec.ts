import {expect, test} from '@playwright/test';

const snapshot = (element: Element) => (element as HTMLCanvasElement).toDataURL();

test('022 adjusts control points, switches construction stages, and remounts at 375px', async ({page}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({width: 375, height: 900});
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.goto('./');
  const picker = page.locator('#experiment');
  await picker.selectOption('bezier-loom');
  const art = page.locator('#loom-art');
  const position = page.locator('#loom-position');
  const t = page.locator('#loom-t');
  await expect(page.getByRole('heading', {name: '曲線の織り機'})).toBeVisible();
  await expect(page.locator('#loom-play')).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await expect(position).toHaveText('B(t) の位置：横 0.920、縦 0.270');

  await t.press('Home');
  await expect(position).toHaveText('B(t) の位置：横 0.080、縦 0.730');
  await t.fill('500');
  const before = await art.evaluate(snapshot);
  await page.locator('#loom-x').press('End');
  await expect(page.locator('#loom-x')).toHaveAttribute('aria-valuetext', '1.000');
  expect(await art.evaluate(snapshot)).not.toBe(before);

  await page.locator('#loom-stage').selectOption('1');
  await expect(page.locator('#loom-lesson')).toContainText('3本の線分');
  await page.locator('#loom-stage').selectOption('2');
  await expect(page.locator('#loom-lesson')).toContainText('次の2本');
  await page.locator('#loom-stage').selectOption('3');
  await expect(page.locator('#loom-lesson')).toContainText('B(t)');

  await page.locator('#loom-reset').click();
  await art.scrollIntoViewIfNeeded();
  const box = (await art.boundingBox())!;
  const x = box.x + 30 + (box.width - 60) * .27;
  const y = box.y + 30 + (box.height - 60) * .05;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 34, y + 22);
  await page.mouse.up();
  await expect(page.locator('#loom-x-value')).not.toHaveText('0.270');
  await expect(page.locator('#loom-y-value')).not.toHaveText('0.050');
  await t.press('End');
  await expect(position).toHaveText('B(t) の位置：横 0.920、縦 0.270');

  await page.locator('#loom-preset').selectOption('arch');
  await expect(position).toHaveText('B(t) の位置：横 0.920、縦 0.780');
  const withGuides = await art.evaluate(snapshot);
  await page.locator('#loom-guides').uncheck();
  expect(await art.evaluate(snapshot)).not.toBe(withGuides);
  await page.locator('.loom-figure').screenshot({path: testInfo.outputPath('022-mobile.png')});

  await picker.selectOption('prime-constellation');
  await expect(page.locator('[data-prime-atlas]')).toBeVisible();
  await picker.selectOption('bezier-loom');
  await expect(page.locator('#loom-preset')).toHaveValue('ribbon');
  expect(errors).toEqual([]);
});

test('022 plays once, pauses, continues, and returns to the same finished Canvas', async ({page}, testInfo) => {
  await page.setViewportSize({width: 1280, height: 900});
  await page.emulateMedia({reducedMotion: 'no-preference'});
  const start = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time: start});
  await page.goto('./');
  await page.locator('#experiment').selectOption('bezier-loom');
  const art = page.locator('#loom-art');
  const play = page.locator('#loom-play');
  const progress = page.locator('#loom-t');
  const invokePlay = () => play.evaluate(element => (element as HTMLButtonElement).click());
  await page.clock.pauseAt(new Date(start.getTime() + 60_000));
  await page.clock.runFor(64);
  const complete = await art.evaluate(snapshot);
  await invokePlay();
  await page.clock.fastForward(6000);
  const halfway = Number(await progress.inputValue());
  expect(halfway).toBeGreaterThanOrEqual(490);
  expect(halfway).toBeLessThanOrEqual(510);
  await expect(play).toHaveText('一時停止');
  await invokePlay();
  await page.clock.fastForward(3000);
  await expect(progress).toHaveValue(String(halfway));
  await invokePlay();
  await page.clock.fastForward(6100);
  await expect(progress).toHaveValue('1000');
  await expect(play).toHaveText('12秒で織る');
  expect(await art.evaluate(snapshot)).toBe(complete);
  await page.clock.resume();
  await page.locator('.loom-figure').screenshot({path: testInfo.outputPath('022-desktop.png')});
});
