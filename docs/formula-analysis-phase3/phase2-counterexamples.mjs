import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const [studioDir, output] = process.argv.slice(2);
if (!studioDir || !output) throw new Error('Pass the expanded PR #86 Studio directory and a new evidence JSON path.');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const head = '74201a352538380c2345ef3e985709fa687db14c';
const tree = 'b394ecf5a975c40f5490f142c0f70d6faa401598';
const htmlSha256 = '34ae13ab848b36cf49b7194d84b6804ffc2b3960a89cb00e5c511337c08455ab';
const html = pathToFileURL(resolve(studioDir, 'Formula-Analysis-Studio.html'));
assert.equal(sha256(await readFile(html)), htmlSha256);
const source = pathToFileURL(resolve(studioDir, 'Source/research/formula-analysis') + '/');
const pins = {
  'engine.js': '7e586609e7d671e3acab70a3fd0a09c596b9c9b1e8ba7d34e8792bd5db6e3383',
  'history.js': 'b31d511c5fa9bde8c8bcd6dfde9b4b471cfbe218e2d4c9723d2b5d5ca5edb6ce',
  'presentation.js': '578e93f1b2ad7031c0a8e0e7ae4ab10f549a66334e2d380ce68c4be17f17f436',
  'synthetic.js': '06f707f1b3727fd960cf438de2dbc2f54bee551b9c2eff7d272264df26096692',
  'works.js': '639bfacb9e4000469c51ec459098a6c1bf902e20cb71ffaedf9c64b377c09225',
};
for (const [name, hash] of Object.entries(pins)) assert.equal(sha256(await readFile(new URL(name, source))), hash);
const {Journal} = await import(new URL('history.js', source));
const {evaluateFormula, compareCoordinates, validateEdit} = await import(new URL('engine.js', source));
const {assemblySteps, dependencies} = await import(new URL('presentation.js', source));
const {makeSynthetic} = await import(new URL('synthetic.js', source));
const {works} = await import(new URL('works.js', source));
const cases = {};
const world = makeSynthetic(100);
const original = world.formulas[1];

const journal = new Journal(world);
const state = {[original.id]: {params: {a: 3}}};
journal.append({kind: 'edit', before: {}, after: state, a: 0, b: 0, condition: 'art', name: 'a = 3',
  count: 1, summary: ['coefficients']});
const receipt = JSON.parse(JSON.stringify(journal.data()));
const changedWorld = structuredClone(world);
const revised = changedWorld.formulas[1];
revised.elements[0].geometry.y = ['+', 100, revised.elements[0].geometry.y];
const originalPoints = evaluateFormula(original, 0, world, state[original.id]).elements[0].points;
const revisedPoints = evaluateFormula(revised, 0, changedWorld, state[original.id]).elements[0].points;
assert.ok(revisedPoints.every(([x, y], i) => x === originalPoints[i][0] && Math.abs(y - originalPoints[i][1] - 100) < 1e-9));
const savedOnSame = Journal.open(receipt, world);
const savedOnChanged = Journal.open(receipt, changedWorld);
assert.equal(savedOnSame.model, savedOnChanged.model);
assert.notEqual(sha256(JSON.stringify(original)), sha256(JSON.stringify(revised)));
assert.throws(() => Journal.open(receipt, makeSynthetic(500)));
cases['P2-候補01'] = {reproduced: true, modelAccepted: savedOnChanged.model, changedFormula: original.id,
  firstBefore: originalPoints[0], firstAfter: revisedPoints[0], differentArtworkRejected: true};

const flat = validateEdit(original, {expression: 0}, world);
const trimmed = validateEdit(original, {expression: 0, domain: [10, 16]}, world);
const before = evaluateFormula(original, 0, world, flat);
const after = evaluateFormula(original, 0, world, trimmed);
const compared = compareCoordinates(before, after);
assert.equal(before.domain[0], 8);
assert.equal(after.domain[0], 10);
assert.equal(compared.after.maxDisplacement, 2);
assert.ok([...before.elements[0].points, ...after.elements[0].points].every(([,y]) => y === 0));
assert.equal(compareCoordinates(before, before), undefined);
const raised = evaluateFormula(original, 0, world, validateEdit(original, {expression: 3}, world));
assert.equal(compareCoordinates(before, raised).after.maxDisplacement, 3);
cases['P3-候補02'] = {reproduced: true, domainA: before.domain, domainB: after.domain, commonDomain: [10, 16],
  independentCommonDomainDisplacement: 0, indexPairDisplacement: compared.after.maxDisplacement,
  sameDomainTranslationControl: 3, unchangedControl: true};

const cat = works.find(({id}) => id === 'cat');
const draw = cat.formulas.flatMap(({elements}) => elements.map(({id}) => id));
const grouped = assemblySteps(cat, 'kind', 'paint').flatMap(({elements}) => elements);
const firstMismatch = draw.findIndex((id, i) => id !== grouped[i]);
assert.ok(firstMismatch >= 0);
assert.deepEqual([...grouped].sort(), [...draw].sort());
assert.deepEqual(assemblySteps(cat, 'element', 'paint').flatMap(({elements}) => elements), draw);
assert.notDeepEqual(assemblySteps(cat, 'element', 'learn').flatMap(({elements}) => elements), draw);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 960}});
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(html.href, {waitUntil: 'domcontentloaded', timeout: 30000});
  assert.deepEqual(await page.locator('html').evaluate(node => [node.dataset.revision, node.dataset.tree]), [head, tree]);
  const mode = (name) => page.locator(`#modes [data-mode="${name}"]`).click();
  const adjust = (locator, value) => locator.evaluate((input, selected) => {
    input.value = selected;
    input.dispatchEvent(new Event('input', {bubbles: true}));
  }, String(value));
  const visible = () => page.locator('#stage [data-element]:visible').evaluateAll((items) => items.map((node) => [
    node.dataset.element, node.getAttribute('d'), node.getAttribute('fill'), node.getAttribute('stroke'),
  ]));
  await mode('view');
  const originalArtwork = await visible();
  await mode('build');
  await page.locator('#build-unit').selectOption('kind');
  await page.locator('#build-order').selectOption('paint');
  await adjust(page.locator('#build-position'), 2);
  const label = await page.locator('#build-note').textContent();
  const revealed = (await visible()).map(([id]) => id);
  assert.match(label, /実際の描画順/);
  assert.ok(revealed.includes(grouped[firstMismatch]));
  assert.ok(!revealed.includes(draw[firstMismatch]));
  const end = await page.locator('#build-position').getAttribute('max');
  await adjust(page.locator('#build-position'), end);
  assert.deepEqual(await visible(), originalArtwork);
  await page.locator('#build-order').selectOption('learn');
  await adjust(page.locator('#build-position'), await page.locator('#build-position').getAttribute('max'));
  assert.deepEqual(await visible(), originalArtwork);
  cases['P3-候補01'] = {reproduced: true, firstMismatch, originalElement: draw[firstMismatch],
    groupedElement: grouped[firstMismatch], label, revealed, finalPaintAndLearningSceneIdentical: true};

  await page.locator('#artwork').selectOption('synthetic-100');
  await mode('analysis');
  await page.locator('#search').fill(original.id);
  await page.locator(`#formula-list button[data-id="${original.id}"]`).click();
  const svgPath = page.locator(`#stage [data-formula="${original.id}"]`);
  const initialPath = await svgPath.getAttribute('d');
  await page.locator('#inspector [data-editor] summary').click();
  await page.locator('#expression-input').fill('350');
  await page.locator('#inspector [data-action="expression"]').click();
  const constantPath = await svgPath.getAttribute('d');
  assert.notEqual(constantPath, initialPath);
  await mode('motion');
  await page.locator('#compare-mode').selectOption('edit');
  await mode('analysis');
  const staleGraph = await page.locator('#live-inspector').textContent();
  assert.match(staleGraph, /a → 局所形状/);
  const amp = page.locator('#param-a');
  await amp.fill('4');
  await amp.press('Tab');
  assert.equal(await svgPath.getAttribute('d'), constantPath);
  assert.ok(dependencies(original).some(([from]) => from === 'a'));
  assert.deepEqual(pageErrors, []);
  cases['P2-候補02'] = {reproduced: true, formula: original.id, changedExpression: 350,
    retainedIncorrectEdge: 'a → 局所形状', changingAFrom2To4KeepsSvg: true};
} finally {
  await browser.close();
}

const report = {measuredAt: new Date().toISOString(), head, tree, htmlSha256, node: process.version,
  chromium: browser.version(), sourcePins: pins, cases};
await writeFile(output, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(report));
