import { expect, test, type Locator, type Page } from '@playwright/test';

const artwork = '[data-prime-atlas]';
const start = new Date('2026-01-01T00:00:00Z');
const select = (page: Page, name: string, value: string) =>
  page.locator('#prime-' + name).selectOption(value);
const clickPlayback = (page: Page, name: string) =>
  page.locator('#prime-' + name).evaluate(el => (el as HTMLButtonElement).click());

async function openArtwork(page: Page, width: number, reducedMotion: 'reduce' | 'no-preference') {
  await page.setViewportSize({width, height: 900});
  await page.emulateMedia({reducedMotion, colorScheme: 'dark'});
  await page.goto('./');
  await page.locator('#experiment').selectOption('prime-constellation');
  return {root: page.locator(artwork), canvas: page.locator('#prime-art')};
}

// Until 19 is shown, 2 is the only visible prime without a twin in the data.
// Use the visible raster difference from toggling the regular prime layer.
async function isolatePrimeTwo(page: Page, canvas: Locator) {
  const read = (el: HTMLCanvasElement) => el.toDataURL();
  const on = await canvas.evaluate(read);
  const layer = page.locator('#prime-primes');
  await layer.evaluate(el => (el as HTMLInputElement).click());
  const off = await canvas.evaluate(read);
  await layer.evaluate(el => (el as HTMLInputElement).click());
  return page.evaluate(async ([on, off]) => {
    const decode = async (src: string) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d', {willReadFrequently: true})!;
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height);
    };
    const [lit, dark] = await Promise.all([decode(on), decode(off)]);
    const {width, height} = lit;
    let count = 0, minX = width, minY = height, maxX = -1, maxY = -1;
    for (let i = 0; i < lit.data.length; i += 4) {
      if (lit.data[i + 1] < 140 || lit.data[i + 2] < 155 || lit.data[i + 2] - dark.data[i + 2] < 60) continue;
      const pixel = i / 4;
      const x = pixel % width, y = Math.floor(pixel / width);
      count++;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    return {count, minX, minY, maxX, maxY, width, height};
  }, [on, off]);
}

for (const width of [375, 390, 768, 1280]) {
  test(`021 prime 2 visibly lights up across all layouts and limits (${width}px)`, async ({page}, info) => {
    test.setTimeout(90_000);
    await page.clock.install({time: start});
    const {root, canvas} = await openArtwork(page, width, 'no-preference');
    await page.clock.pauseAt(new Date(start.getTime() + 60_000));

    const advance = async (ms: number) => {
      await page.clock.runFor(32);
      await page.clock.fastForward(ms);
    };
    for (const layout of ['ulam', 'polar', 'grid']) {
      await select(page, 'mode', layout);
      for (const limit of ['100', '1000', '10000', '25000']) {
        await select(page, 'limit', limit);
        await clickPlayback(page, 'restart');
        await advance(365);
        await clickPlayback(page, 'play');
        await expect(root).toHaveAttribute('data-visible-limit', '2');
        const captures = (width === 390 && limit === '100') || (width === 1280 && limit === '10000' && layout === 'ulam');
        const capture = async () => {
          const elapsed = Number(await root.getAttribute('data-elapsed'));
          await page.clock.resume();
          await page.locator('.prime-stage').screenshot({path: info.outputPath(`021-${layout}-${limit}-${elapsed}ms.png`)});
          await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 150);
        };
        const requireVisible = async () => {
          const elapsed = await root.getAttribute('data-elapsed');
          const pixels = await isolatePrimeTwo(page, canvas);
          const label = `${width}px ${layout} ${limit} at ${elapsed}ms`;
          expect(pixels.count, label).toBeGreaterThanOrEqual(3);
          expect(pixels.minX, label).toBeGreaterThan(4);
          expect(pixels.minY, label).toBeGreaterThan(4);
          expect(pixels.maxX, label).toBeLessThan(pixels.width - 5);
          expect(pixels.maxY, label).toBeLessThan(pixels.height - 5);
        };
        await requireVisible();
        if (captures) await capture();

        const openingTime = Number(await root.getAttribute('data-elapsed'));
        await clickPlayback(page, 'play');
        await advance(2865 - openingTime);
        await clickPlayback(page, 'play');
        const lastVisible = Number(await root.getAttribute('data-visible-limit'));
        expect(lastVisible).toBeGreaterThanOrEqual(17);
        expect(lastVisible).toBeLessThan(19);
        await requireVisible();
        if (width === 390 && layout === 'grid' && limit === '100') {
          const renders = Number(await root.getAttribute('data-renders'));
          await page.setViewportSize({width: 375, height: 850});
          await expect.poll(async () => Number(await root.getAttribute('data-renders'))).toBeGreaterThan(renders);
          await requireVisible();
          const resized = Number(await root.getAttribute('data-renders'));
          await page.setViewportSize({width, height: 900});
          await expect.poll(async () => Number(await root.getAttribute('data-renders'))).toBeGreaterThan(resized);
        }
        if (!captures) continue;

        await capture();
        for (const [target, stage] of [[5000, '2'], [9500, '3'], [12010, '4'], [15020, '4']] as const) {
          const elapsed = Number(await root.getAttribute('data-elapsed'));
          await clickPlayback(page, 'play');
          await advance(target - elapsed);
          if (target < 15000) await clickPlayback(page, 'play');
          await expect(root).toHaveAttribute('data-stage', stage);
          if (target >= 15000) {
            await expect(root).toHaveAttribute('data-state', 'finished');
            await expect(root).toHaveAttribute('data-title', 'shown');
          }
          await capture();
        }
      }
    }
  });
}

test.describe('021 clipped star hit testing', () => {
  test.use({hasTouch: true});

  test('fully outside is unselectable and a clipped halo is selectable only where visible', async ({page}) => {
    const {root, canvas} = await openArtwork(page, 390, 'reduce');
    await select(page, 'mode', 'grid');
    await select(page, 'limit', '100');
    const selectOne = () => page.locator('#prime-form').evaluate((form: HTMLFormElement) => {
      form.querySelector<HTMLInputElement>('#prime-number')!.value = '1';
      form.requestSubmit();
    });
    await selectOne();
    await canvas.scrollIntoViewIfNeeded();

    const box = (await canvas.boundingBox())!;
    const scale = Math.min(box.width * .83 / 9, box.height * .76 / 9);
    // For the 10-column grid, 2 is (1,0) and the bounds center is (4.5,-4.5).
    const primeX = box.width / 2 - 3.5 * scale;
    const primeY = box.y + box.height * .48 - 4.5 * scale;
    const dragStart = box.x + box.width * .6;
    const dragY = box.y + box.height / 2;
    const pan = async (dx: number, dy = 0) => {
      await page.mouse.move(dragStart, dragY);
      await page.mouse.down();
      await page.mouse.move(dragStart + dx, dragY + dy);
      await page.mouse.up();
    };

    await pan(-9 - primeX);
    await page.mouse.click(box.x + 1, primeY);
    await expect(root).toHaveAttribute('data-selected', '1');
    await page.touchscreen.tap(box.x + 1, primeY);
    await expect(root).toHaveAttribute('data-selected', '1');

    await pan(7);
    await page.mouse.click(box.x + 8, primeY);
    await expect(root).toHaveAttribute('data-selected', '1');
    await page.touchscreen.tap(box.x + 8, primeY);
    await expect(root).toHaveAttribute('data-selected', '1');
    await page.mouse.click(box.x + 1, primeY);
    await expect(root).toHaveAttribute('data-selected', '2');

    await selectOne();
    await page.touchscreen.tap(box.x + 1, primeY);
    await expect(root).toHaveAttribute('data-selected', '2');

    await selectOne();
    await pan(0, box.y - 2 - primeY);
    await page.mouse.click(box.x + 5, box.y + 5);
    await expect(root).toHaveAttribute('data-selected', '1');

    await clickPlayback(page, 'reset');
    for (const layer of ['primes', 'twins', 'composites']) {
      await page.locator('#prime-' + layer).evaluate(el => (el as HTMLInputElement).click());
    }
    const compositeX = box.width / 2 - 1.5 * scale;
    await pan(.5 - compositeX, box.y + .5 - primeY);
    await page.mouse.click(box.x + 6, box.y + 6);
    await expect(root).toHaveAttribute('data-selected', '1');
  });
});
