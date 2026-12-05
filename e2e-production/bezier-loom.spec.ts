import {expect, test} from '@playwright/test';

test('022 Pages bundle displays the curve after initial WebGL failure', async ({page}) => {
  await page.setViewportSize({width: 390, height: 850});
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args: unknown[]) {
      if (['webgl', 'webgl2', 'experimental-webgl'].includes(String(args[0]))) return null;
      return Reflect.apply(getContext, this, args);
    } as typeof getContext;
  });
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText(/WebGL/i);
  const picker = page.locator('#experiment');
  await picker.selectOption('bezier-loom');
  await expect(page.getByRole('alert')).toHaveCount(0);
  const canvas = page.locator('#loom-art');
  await expect(canvas).toBeVisible();
  const brightPixels = await canvas.evaluate(element => {
    const art = element as HTMLCanvasElement;
    const pixels = art.getContext('2d')!.getImageData(0, 0, art.width, art.height).data;
    let count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > 180 && pixels[i + 1] > 180 && pixels[i + 2] > 140) count++;
    }
    return count;
  });
  expect(brightPixels).toBeGreaterThan(100);
  await picker.selectOption('prime-constellation');
  await expect(page.locator('[data-prime-atlas]')).toHaveAttribute('data-painted', '1229');
});
