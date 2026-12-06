import { expect, test } from '@playwright/test';

test('023 production build draws the inversion line after WebGL startup fails', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args: unknown[]) {
      if (/webgl/i.test(String(args[0]))) return null;
      return Reflect.apply(getContext, this, args) as ReturnType<typeof getContext>;
    } as typeof getContext;
  });
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText(/WebGL/i);
  await page.locator('#experiment').selectOption('circle-inversion');
  await page.locator('#inversion-preset').selectOption('boundary');
  await expect(page.getByRole('alert')).toHaveCount(0);
  const linePixel = await page.locator('#inversion-image').evaluate(element => {
    const canvas = element as HTMLCanvasElement;
    const x = Math.round(canvas.width * (0.5 + 0.625 / 5.1));
    return [...canvas.getContext('2d')!.getImageData(x, Math.round(canvas.height * 0.8), 1, 1).data];
  });
  expect(linePixel[0]).toBeGreaterThan(130);
  expect(linePixel[0]).toBeGreaterThan(linePixel[2] + 35);
});
