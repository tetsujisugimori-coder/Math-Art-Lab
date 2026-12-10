import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [sourceRevision, web, output] = process.argv.slice(2).map((path) => resolve(path));
const require = createRequire(join(sourceRevision, 'package.json'));
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
await mkdir(output);
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, offline: true });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(pathToFileURL(join(web, 'index.html')).href);
  await page.waitForFunction(() => document.body.dataset.rendered === 'true', { timeout: 7500 });
  const getPixels = (id) => page.locator(id).evaluate((canvas) => canvas.toDataURL().split(',')[1]);
  const baseline = await getPixels('#flat');
  const thin = await getPixels('#three-preview');
  await page.getByLabel('投影と厚み').selectOption('perspective');
  await page.getByLabel('視点').focus();
  await page.keyboard.press('End');
  const thick = await getPixels('#three-preview');
  assert.notEqual(thin, thick);
  assert.equal(await getPixels('#flat'), baseline);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(errors, []);
  await Promise.all([
    writeFile(join(output, 'wave-canvas.png'), Buffer.from(baseline, 'base64'), { flag: 'wx' }),
    writeFile(join(output, 'wave-three-2.5d.png'), Buffer.from(thin, 'base64'), { flag: 'wx' }),
    writeFile(join(output, 'wave-three-3d.png'), Buffer.from(thick, 'base64'), { flag: 'wx' }),
    writeFile(join(output, 'observations.json'), JSON.stringify({
      measuredAt: new Date().toISOString(),
      browser: browser.version(),
      playwright: require('playwright/package.json').version,
      desktop: [1280, 720], mobileViewport: [390, 844], offline: true,
      softwareRenderer: 'Chromium SwiftShader',
      threeThinThickPixelDifference: true, canvasReferenceStable: true,
      mobileHorizontalOverflow: false, errors,
    }, null, 2) + '\n', { flag: 'wx' }),
  ]);
  console.log(`PASS ${browser.version()} offline Canvas readback and Three.js projection; mobile width 390`);
} finally {
  await browser.close();
}
