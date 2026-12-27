import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const [studioDir, output] = process.argv.slice(2);
if (!studioDir || !output) throw new Error('Pass the expanded PR #83 Studio directory and new evidence JSON path.');
const source = pathToFileURL(resolve(studioDir, 'Source/research/formula-analysis') + '/');
const html = pathToFileURL(resolve(studioDir, 'Formula-Analysis-Studio.html'));
const hash = (data) => createHash('sha256').update(data).digest('hex');
const expectedHead = '21d8eaa93089646f95423b32064454f75c49e103';
const expectedTree = 'c3795cb657825ee5a23c96f9be9575bdb39ffbdd';
assert.equal(hash(await readFile(html)), '9b4754d161067f5b95f09dc2b7f1df3fa64ba9c5ee6e4c1949488f53aef38f85');
const {compare, evaluateFormula, validateEdit} = await import(new URL('engine.js', source));
const {works} = await import(new URL('works.js', source));
const cat = works.find(({id}) => id === 'cat');
const frog = works.find(({id}) => id === 'frog');
const eye = cat.formulas.find(({id}) => id === 'cat-eyes-01');
const wave = frog.formulas.find(({id}) => id === 'frog-water-01');
const peakSeconds = 1.776;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≈ ' + b);

const [lo, hi] = wave.domain;
const intervals = wave.elements[0].geometry.samples ?? 56;
const angularFrequency = 2 * Math.PI * intervals / (hi - lo);
const crestX = lo + (hi - lo) / (4 * intervals);
const expression = ['*', 101, 100, ['sin', ['*', angularFrequency, ['-', 'x', lo]]]];
const validated = validateEdit(wave, {expression}, frog);
const rendered = evaluateFormula(wave, 0, frog, validated).elements[0].points;
const largestSampledY = Math.max(...rendered.map(([,y]) => Math.abs(y)));
const continuousCrestY = 10100 * Math.sin(angularFrequency * (crestX - lo));
assert.ok(largestSampledY < 1e-8);
close(continuousCrestY, 10100);
assert.ok(continuousCrestY > 10000);

const flagsBefore = evaluateFormula(eye, peakSeconds, cat);
const flagsAfter = evaluateFormula(eye, peakSeconds, cat, {params: {blink: .5}});
close(flagsBefore.effective.opening, .06);
close(flagsAfter.effective.opening, .53);
const labels = compare(flagsBefore, flagsAfter).map(({key}) => key);
assert.deepEqual(labels, ['coefficients']);
const verticalLandmark = (height) => [265 + height * Math.sin(.17), 232 + height * Math.cos(.17)];
for (const [state, opening] of [[flagsBefore, .06], [flagsAfter, .53]]) {
  state.elements[0].points[12].forEach((coordinate, i) => close(coordinate, verticalLandmark(7.4 * opening)[i]));
}

const browser = await chromium.launch();
let historyCase;
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 960}});
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(html.href);
  assert.deepEqual(await page.locator('html').evaluate((e) => [e.dataset.revision, e.dataset.tree]), [expectedHead, expectedTree]);
  await page.locator('#modes [data-mode="motion"]').click();
  await page.locator('#time').evaluate((element, seconds) => {
    element.value = String(seconds);
    element.dispatchEvent(new Event('input', {bubbles: true}));
  }, peakSeconds);
  await page.locator('details').filter({has: page.locator('#history')}).locator('summary').first().click();
  const oldRecord = page.locator('#history [data-action="history-compare"]').first();
  const recordText = await oldRecord.locator('..').textContent();
  const eyeDiff = page.locator('#diff-list [data-diff="cat-eyes-01"]');
  await oldRecord.click();
  const priorCount = await eyeDiff.count();
  assert.equal(priorCount, 1);
  const priorDiff = await eyeDiff.textContent();
  await page.locator('#modes [data-mode="analysis"]').click();
  await page.locator('#search').fill('cat-eyes-01');
  await page.locator('#formula-list button[data-id="cat-eyes-01"]').click();
  await page.locator('#inspector [data-editor] summary').click();
  const beforeEdit = await page.locator('#param-blink').inputValue();
  await page.locator('#param-blink').fill('0');
  await page.locator('#param-blink').dispatchEvent('change');
  assert.match(await page.locator('#live-inspector').textContent(), /blink = 0/);
  await page.locator('#modes [data-mode="motion"]').click();
  const recordAfter = await oldRecord.locator('..').textContent();
  await oldRecord.click();
  const replayedCount = await eyeDiff.count();
  assert.equal(replayedCount, 0);
  assert.equal(recordAfter, recordText);
  assert.deepEqual(errors, []);
  historyCase = {recordText, beforeEdit, priorCount, priorDiff, replayedCount, recordUnchanged: true, pageErrors: errors};
} finally {
  await browser.close();
}

const result = {
  measuredAt: new Date().toISOString(), head: expectedHead, tree: expectedTree, node: process.version, chromium: browser.version(),
  cases: {
    'P2-1': {reproduced: true, ...historyCase},
    'P2-2': {reproduced: true, intervals, domain: [lo, hi], expression, largestSampledY, crestX, continuousCrestY},
    'P2-3': {reproduced: true, t: peakSeconds, beforeOpening: flagsBefore.effective.opening,
      afterOpening: flagsAfter.effective.opening, representativePoints: [flagsBefore.elements[0].points[12], flagsAfter.elements[0].points[12]], labels},
  },
};
await writeFile(output, JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(result));
