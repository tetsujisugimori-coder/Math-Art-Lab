import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, webkit } from 'playwright';
import { startPreview } from './server.mjs';

const { values } = parseArgs({ options: {
  'source-root': { type: 'string' },
  out: { type: 'string' },
  'require-device': { type: 'boolean' },
  engine: { type: 'string' },
} });
if (!values.out) throw new Error('--out で新しい試験出力先を指定してください。');
await mkdir(values.out);
const preview = await startPreview({ sourceRoot: values['source-root'] });
const evidence = { generatedAt: new Date().toISOString(), node: process.version, platform: process.platform, engines: {} };
const digest = data => createHash('sha256').update(data).digest('hex');

async function renderer(page) {
  await page.goto(preview.galleryUrl + 'capture.html');
  await page.waitForFunction(() => Boolean(window.ukiyoeComparison));
  return page.evaluate(() => {
    const { defaultProject, validateProject, paintFrame, createFrame } = window.ukiyoeComparison;
    const canvas = document.querySelector('canvas');
    const output = {};
    for (const work of ['fuji', 'frog', 'wave']) {
      output[work] = {};
      for (const motion of ['still', 'subtle', 'natural', 'bold', 'formation', 'depth', 'cinema']) {
        const settings = defaultProject(work);
        settings.right.motion = motion;
        const project = validateProject(settings);
        output[work][motion] = [0, 1.34, 3.13, 5.69, 7].map(t => {
          paintFrame(canvas, project, 'right', t);
          return canvas.toDataURL();
        });
      }
    }
    const control = defaultProject('wave');
    control.right.motion = 'still';
    control.right.camera = 'pan';
    const freeze = t => JSON.stringify(createFrame(control, 'right', t).scene.map(layer => layer.shapes.map(shape => shape.points)));
    const fixedGeometry = freeze(0) === freeze(7);
    control.right.motion = 'natural';
    control.right.camera = 'fixed';
    const changingGeometry = freeze(0) !== freeze(3.13);
    control.right.motion = 'still';
    control.right.format = '9:16';
    control.right.fit = 'cover';
    const portrait = paintFrame(canvas, control, 'right', 3).width === 396 && canvas.height === 704;
    control.right.tracks.spray = [{ time: 0, value: .35, easing: 'hold' }, { time: 7, value: 1.6, easing: 'linear' }];
    const keyed = [0, 6.99, 7].map(t => createFrame(control, 'right', t).values.spray);
    return { output, fixedGeometry, changingGeometry, portrait, keyed };
  });
}

async function ui(page, name) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(preview.galleryUrl, { waitUntil: 'domcontentloaded' });
  await page.locator('canvas').last().waitFor();
  await page.locator('#clock').waitFor();
  await page.evaluate(() => {
    const input = document.querySelector('#seek');
    input.value = '3.5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.match(await page.locator('#clock').textContent(), /3\.50/);
  const before = await page.locator('canvas').last().evaluate(canvas => canvas.toDataURL());
  await page.getByRole('button', { name: 'カメラだけ' }).click();
  assert.notEqual(await page.locator('canvas').last().evaluate(canvas => canvas.toDataURL()), before);
  await page.getByRole('button', { name: '元に戻す', exact: false }).click();
  assert.equal(await page.locator('canvas').last().evaluate(canvas => canvas.toDataURL()), before);

  await page.getByRole('button', { name: '現在時刻に点を追加' }).click();
  assert.equal(await page.locator('#keys li').count(), 1);
  await page.getByRole('button', { name: '現在時刻に点を追加' }).click();
  assert.match(await page.locator('#settings-status').textContent(), /同時刻/);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '設定JSONを保存' }).click();
  const saved = await download;
  assert.match(saved.suggestedFilename(), /^ukiyoe-fuji-comparison\.json$/);
  await page.locator('#load-settings').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await page.waitForFunction(() => document.querySelector('#settings-status').textContent.includes('読み込み失敗'));
  assert.equal(await page.locator('#keys li').count(), 1);

  await page.getByRole('button', { name: '評価を保存' }).click();
  await page.waitForFunction(() => document.querySelector('#rating-status').textContent.includes('読戻し'));
  await page.reload();
  await page.locator('#ratings li').first().waitFor();
  assert.equal(await page.locator('#ratings li').count(), 1);
  await page.getByRole('button', { name: '時間配分だけ' }).click();
  await page.getByRole('button', { name: '再生', exact: true }).click();
  await page.waitForFunction(() => Number(document.querySelector('#seek').value) > .12);
  await page.getByRole('button', { name: '一時停止' }).click();
  await page.screenshot({ path: join(values.out, name + '-studio.png'), fullPage: true });
  assert.deepEqual(errors, []);
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert.equal(fits, true);
  const viewport = page.viewportSize();
  for (const [width, height] of [[844, 390], [320, 780]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: '縦構図' }).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const artSize = await page.locator('canvas').last().evaluate(canvas => ({ width: canvas.width, height: canvas.height }));
    assert.deepEqual(artSize, { width: 396, height: 704 });
  }
  return { fits, viewport, otherWidths: [844, 320] };
}

async function device(page) {
  const pin = { editionId: 'fixture-stage3', researchId: 'fixture', head: 'a'.repeat(40), tree: 'b'.repeat(40),
    testSpec: 'ukiyoe-iphone/2', editionSpec: 'ukiyoe-distribution/1', pullRequest: 76 };
  const zip = Buffer.from('504b0506000000000000000000000000000000000000', 'hex');
  const manifest = { ...pin, zipSha256: digest(zip), zipBytes: zip.byteLength, createdAt: '2026-12-11T00:00:00Z' };
  await page.route(preview.galleryUrl, async route => {
    const response = await route.fetch();
    const html = (await response.text()).replace(/(<script type="application\/json" id="edition-pin">).*?(<\/script>)/,
      '$1' + JSON.stringify(pin) + '$2');
    await route.fulfill({ response, body: html });
  });
  await page.goto(preview.galleryUrl, { waitUntil: 'domcontentloaded' });
  await page.locator('#device-fields select').first().waitFor({ timeout: 3000 });
  const count = await page.locator('#device-fields select').count();
  assert.equal(await page.locator('#device-fields select').evaluateAll(fields => fields.every(field => field.value === 'NOT_TESTED')), true);
  async function selectFile(id, value) {
    await page.locator('#' + id).setInputFiles({
      name: 'fixture.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)),
    });
  }
  await selectFile('device-manifest', manifest);
  await page.waitForFunction(() => document.querySelector('#device-status').textContent.includes('外部目録と展示の固定版が一致'));
  await page.waitForFunction(() => document.querySelector('#device-history').textContent.includes('照合できた試験票 0件'));
  await page.locator('#device-zip').setInputFiles({ name: 'wrong-size.zip', mimeType: 'application/zip', buffer: Buffer.alloc(8) });
  await page.waitForFunction(() => document.querySelector('#device-status').textContent.includes('バイト数が一致しません'));
  await page.locator('#device-zip').setInputFiles({ name: 'wrong-hash.zip', mimeType: 'application/zip', buffer: Buffer.alloc(zip.length) });
  await page.waitForFunction(() => document.querySelector('#device-status').textContent.includes('MISMATCH'));
  await page.locator('#device-zip').setInputFiles({ name: 'fixture.zip', mimeType: 'application/zip', buffer: zip });
  await page.waitForFunction(() => document.querySelector('#device-status').textContent.includes('全バイトから計算したSHA-256とバイト数が一致'));
  await page.locator('#device-form input[name="model"]').fill('fixture-device');
  await page.locator('#device-form input[name="os"]').fill('fixture-os');
  await page.locator('#device-form input[name="browser"]').fill('fixture-browser');
  await page.locator('#device-fields select').first().selectOption('PASS');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '試験票を保存してJSONを出力' }).click();
  const ticket = JSON.parse(await readFile(await (await downloaded).path(), 'utf8'));
  assert.equal(ticket.edition.zipSha256, manifest.zipSha256);
  assert.equal(ticket.zipVerification.method, 'browser-file-sha256');
  await page.waitForFunction(() => document.querySelector('#device-history').textContent.includes('照合できた試験票 1件'));
  await page.addInitScript(() => Object.defineProperty(globalThis.crypto, 'subtle', { value: undefined }));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#device-fields select').first().waitFor();
  assert.equal(await page.locator('#device-zip').isDisabled(), true);
  assert.match(await page.locator('#device-zip-mode').textContent(), /この接続では.*計算できません/);
  await selectFile('device-manifest', manifest);
  await page.locator('#device-zip-sha').fill(manifest.zipSha256.toUpperCase());
  await page.locator('#device-zip-bytes').fill(String(manifest.zipBytes + 1));
  await page.getByRole('button', { name: 'PCの照合値を記録' }).click();
  await page.waitForFunction(() => document.querySelector('#device-status').textContent.includes('MISMATCH / zipBytes'));
  await page.locator('#device-zip-bytes').fill(String(manifest.zipBytes));
  await page.getByRole('button', { name: 'PCの照合値を記録' }).click();
  await page.waitForFunction(() => document.querySelector('#device-status').textContent.includes('利用者が入力したPCの計算値'));
  await page.waitForFunction(() => document.querySelector('#device-history').textContent.includes('照合できた試験票 1件'));
  await page.locator('#device-form input[name="model"]').fill('fixture-device');
  await page.locator('#device-form input[name="os"]').fill('fixture-os');
  await page.locator('#device-form input[name="browser"]').fill('fixture-browser');
  const downloadedManual = page.waitForEvent('download');
  await page.getByRole('button', { name: '試験票を保存してJSONを出力' }).click();
  const manualTicket = JSON.parse(await readFile(await (await downloadedManual).path(), 'utf8'));
  assert.equal(manualTicket.zipVerification.method, 'operator-provided-sha256');
  const cases = [
    ['head', { ...ticket, edition: { ...ticket.edition, head: 'd'.repeat(40) } }, 'MISMATCH / head'],
    ['tree', { ...ticket, edition: { ...ticket.edition, tree: 'e'.repeat(40) } }, 'MISMATCH / tree'],
    ['edition', { ...ticket, edition: { ...ticket.edition, editionId: 'different' } }, 'MISMATCH / editionId'],
    ['digest', { ...ticket, edition: { ...ticket.edition, zipSha256: 'f'.repeat(64) } }, 'MISMATCH / zipSha256'],
    ['spec', { ...ticket, edition: { ...ticket.edition, testSpec: 'unknown-spec' } }, 'MISMATCH / testSpec'],
    ['missing', { ...ticket, edition: null }, 'UNKNOWN / missing-edition-identity'],
    ['legacy', { when: ticket.when, results: ticket.results }, 'UNKNOWN / legacy-record'],
  ];
  for (const [, record, expected] of cases) {
    await selectFile('device-import', record);
    await page.waitForFunction(expected => document.querySelector('#device-status').textContent.includes(expected), expected);
  }
  assert.equal(await page.locator('#device-fields select').first().inputValue(), 'NOT_TESTED');
  return { count, fixture: true, cases: cases.map(([name]) => name), reload: true,
    zipVerification: ['wrong size rejected', 'same size wrong SHA-256 rejected', 'browser proof',
      'subtle-unavailable simulation', 'wrong operator size rejected', 'operator value explicitly identified'] };
}

try {
  for (const [name, engine, width, height] of [['chromium', chromium, 1360, 900], ['webkit', webkit, 390, 844]]) {
    if (values.engine && values.engine !== name) continue;
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      const result = await renderer(page);
      assert.equal(result.fixedGeometry, true, 'moving camera must preserve all source points');
      assert.equal(result.changingGeometry, true);
      assert.equal(result.portrait, true);
      assert.deepEqual(result.keyed, [.35, .35, 1.6]);
      const variants = Object.fromEntries(Object.entries(result.output).map(([work, conditions]) => [work,
        Object.fromEntries(Object.entries(conditions).map(([motion, frames]) => {
          assert.equal(new Set(frames).size > 1, motion !== 'still', work + ' ' + motion);
          return [motion, frames.map(digest)];
        }))]));
      const observed = { browser: browser.version(), variants, fixedCameraGeometry: result.fixedGeometry,
        changingWaveGeometry: result.changingGeometry, portrait: result.portrait, holdKey: result.keyed };
      evidence.engines[name] = observed;
      try {
        observed.ui = await ui(page, name);
        observed.device = values['require-device'] ? await device(page) : 'NOT_TESTED';
      } catch (error) {
        observed.failure = { name: error.name, message: error.message };
        throw error;
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await preview.close();
  await writeFile(join(values.out, 'verification.json'), JSON.stringify(evidence, null, 2), { flag: 'wx' });
}
