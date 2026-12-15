import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const [studioDir, output] = process.argv.slice(2);
if (!studioDir || !output) throw new Error('Pass the extracted phase 3 Studio and a fresh evidence directory.');
await mkdir(output, {recursive: true});
const home = resolve(studioDir);
const source = join(home, 'Source', 'research', 'formula-analysis');
const pin = {head: '8b147127fb2e81826235f71095e6c75c176fae20', tree: '365401ea77c1ec8c10904b891faf7cea4d2189c6',
  htmlSha256: '0db3a97f0d209279ab1c5311c91d529ebf8ad7b929a452fb2d21ddfcb6adffdd'};
const html = await readFile(join(home, 'Formula-Analysis-Studio.html'));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256(html), pin.htmlSha256);
assert.ok(html.includes(pin.head) && html.includes(pin.tree));

const trial = {at: new Date().toISOString(), pin, nodeVersion: process.version, source: {}, cases: [], pageErrors: []};
const sourcePins = {stage: '93de811c497140826d70bfddd9ec84f8dfc01081', hybrid: 'cccd1bcf8d5057d02baa1ce4695afeb03a574b8f'};
for (const file of ['streams', 'stage', 'hybrid', 'studio', 'works', 'engine']) {
  const content = await readFile(join(source, file + '.js'));
  const blob = createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex');
  trial.source[file] = {gitBlob: blob, sha256: sha256(content)};
  if (sourcePins[file]) assert.equal(blob, sourcePins[file]);
}
const run = async (id, body) => {
  try { trial.cases.push({id, result: 'PASS', evidence: await body()}); }
  catch (error) { trial.cases.push({id, result: 'FAIL', error: error.stack}); process.exitCode = 1; }
};
const injected = `
const pulseGeometry = (id, factor, center) => ({id, kind: 'explicit', name: id, partId: cat.formulas.at(-1).partId,
  domain:[100,140], params:{}, motion:['time'], parameterExpressions:{pulse:['max',0,['-',1,['*',factor,['max',['-','t',center],['-',center,'t']]]]]},
  localExpressions:[1,0,0,1,0,['*',10,'pulse']], elements:[{id:id+'-element',geometry:{kind:'explicit',y:10,samples:4},
    style:{fill:'none',stroke:'#730000',width:1,opacity:1},closed:false}]});
cat.formulas.push(pulseGeometry('probe-narrow',1000,.15), pulseGeometry('probe-wide',20,.125));
`;
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname === '/fixed.html') { response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}).end(html); return; }
    if (url.pathname === '/fixture.html') {
      response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}).end('<!DOCTYPE html><style>body{margin:0}.plot{width:100px;height:100px;position:relative;background:white}.plot>*{position:absolute;inset:0}canvas[hidden]{display:none}</style><div class="plot"><svg id="negative" width="100" height="100"></svg></div>');
      return;
    }
    const parts = url.pathname.split('/');
    const filename = parts.at(-1) || 'index.html';
    if (!/^[\w.-]+\.(?:js|css|html)$/.test(filename)) { response.writeHead(404).end(); return; }
    const location = join(source, filename);
    if (!existsSync(location)) { response.writeHead(404).end(); return; }
    const content = await readFile(location);
    const type = {'js':'text/javascript', 'css':'text/css', 'html':'text/html'}[filename.split('.').at(-1)];
    response.writeHead(200, {'Content-Type': type + '; charset=utf-8'}).end(parts.includes('injected') && filename === 'works.js'
      ? Buffer.concat([content, Buffer.from(injected)]) : content);
  } catch (error) { response.writeHead(500).end(String(error)); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
const mode = (page, value) => page.locator(`#modes [data-mode="${value}"]`).click();
const setTime = (page, id, value) => page.locator('#' + id).evaluate((node, time) => {
  node.value = String(time);
  node.dispatchEvent(new Event('input', {bubbles:true}));
  node.dispatchEvent(new Event('change', {bubbles:true}));
}, value);
try {
  await run('AZ2 issued, reordered, duplicate, reset and unissued ticket', async () => {
    const {FrameStreams} = await import(pathToFileURL(join(source, 'streams.js')));
    const stream = new FrameStreams();
    const first = stream.issue(1, 'cat');
    const second = stream.issue(2, 'cat');
    const normal = [stream.accept(second, 'cat'), stream.accept(first, 'cat'), stream.accept(second, 'cat')];
    stream.reset();
    normal.push(stream.accept(second, 'cat'), stream.accept(stream.issue(3, 'frog'), 'cat'));
    assert.deepEqual(normal, [true, false, false, false, false]);
    const issued = stream.issue(3.5, 'cat');
    const unissued = {...issued, serial: issued.serial + 999, time: 4};
    const acceptedUnissued = stream.accept(unissued, 'cat');
    const acceptedTheIssued = stream.accept(issued, 'cat');
    assert.deepEqual([acceptedUnissued, acceptedTheIssued, stream.analysisTime], [true, false, 4]);
    return {normal, issued, unissued, acceptedUnissued, acceptedTheIssued, analysisTime: stream.analysisTime,
      scope: 'Controlled direct-method probe. The fixed app did not dispatch its analysis through a Worker.'};
  });

  browser = await chromium.launch();
  trial.browser = browser.version();
  const page = await browser.newPage({viewport: {width: 1440, height: 960}});
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => trial.pageErrors.push(error.message));
  await run('AZ1 draw-time live values and analysis-time comparison', async () => {
    await page.goto(base + '/fixed.html');
    await mode(page, 'analysis');
    await page.locator('#search').fill('cat-eyes-01');
    await page.locator('#formula-list button[data-id="cat-eyes-01"]').click();
    await mode(page, 'motion');
    await page.locator('#compare-mode').selectOption('previous');
    await setTime(page, 'time', 1.62);
    const state = () => ({draw: Number(document.querySelector('#stream-status').dataset.draw),
      analysis: Number(document.querySelector('#stream-status').dataset.analysis),
      inspector: document.querySelector('#live-inspector')?.textContent,
      summary: document.querySelector('#diff-summary')?.textContent});
    const stopped = await page.evaluate(state);
    assert.equal(stopped.draw, stopped.analysis);
    await page.locator('#play').click();
    const samples = await page.evaluate(async () => {
      const observations = [];
      for (let index = 0; index < 28; index++) {
        await new Promise(requestAnimationFrame);
        const stream = document.querySelector('#stream-status').dataset;
        observations.push({draw:+stream.draw, analysis:+stream.analysis,
          inspector:document.querySelector('#live-inspector')?.textContent,
          summary:document.querySelector('#diff-summary')?.textContent});
      }
      return observations;
    });
    await page.locator('#pause').click();
    const paused = await page.evaluate(state);
    assert.equal(paused.draw, paused.analysis);
    const split = samples.findIndex((sample, index) => index && sample.draw > sample.analysis &&
      sample.summary === samples[index - 1].summary && sample.inspector !== samples[index - 1].inspector);
    assert.ok(split > 0, JSON.stringify(samples));
    return {stopped, paused, comparedPair: samples.slice(split - 1, split + 1), samples};
  });

  await run('AZ3 periodic control and a short excursion between fixed probes', async () => {
    const observe = async (url, a, b) => {
      await page.goto(url);
      await mode(page, 'motion');
      await page.locator('#compare-mode').selectOption('ab');
      await setTime(page, 'time-a', a);
      await setTime(page, 'time-b', b);
      await page.locator('#interval-probe').click();
      return {text: await page.locator('#interval-result').textContent(), ids: await page.locator('#interval-result [data-id]').evaluateAll((nodes) => nodes.map((node) => node.dataset.id))};
    };
    const normal = await observe(base + '/fixed.html', 0, 4.8);
    assert.ok(normal.ids.length > 0);
    const controlled = await observe(base + '/injected/index.html', 0, 1);
    const points = Array.from({length:17}, (_, index) => index / 16);
    const independentPulse = (time) => Math.max(0, 1 - 1000 * Math.abs(time - .15));
    assert.ok(points.every((time) => independentPulse(time) === 0));
    assert.equal(independentPulse(.15), 1);
    assert.equal(controlled.ids.includes('probe-narrow'), false);
    assert.equal(controlled.ids.includes('probe-wide'), true);
    return {normal, controlled, sampledTimes: points, narrowAtPeak: independentPulse(.15), narrowSupport: [.149, .151],
      scope: 'The injected copy adds two structured AST formulas. The fixed HTML was assessed separately.'};
  });

  const inspectFixture = async (renderer, view, opacity) => page.evaluate(async ({renderer, view, opacity}) => {
    const {createStage} = await import('/stage.js');
    const stage = document.querySelector('#negative');
    const hits = [];
    const draw = createStage(stage, (set) => hits.push(set), {hybrid:true});
    const formula = (id, points, style, closed = false) => ({id, kind:'polyline', partId:id, motion:[], domain:[0,1],
      elements:[{id, geometry:{kind:'polyline',points}, style, closed}]});
    const stroke = (color, a = 1) => ({stroke:color,fill:'none',width:2,opacity:a});
    const formulas = [formula('area', [[25,25],[75,25],[75,69],[25,69]], {fill:'#ff0000',stroke:'#0000ff',width:12,opacity}, true),
      formula('bottom', [[30,80],[70,80]], stroke('#000')),
      formula('top', [[30,80],[70,80]], stroke('#00a000')),
      formula('zero-alpha', [[30,80],[70,80]], stroke('#a00000', 0)),
      formula('hidden-by-edit', [[30,80],[70,80]], stroke('#000')),
      formula('near-boundary', [[30,83],[70,83]], stroke('#000'))];
    const work = {duration:1, formulas};
    draw.reset(work);
    draw.render(work, {t:0, edits:{'hidden-by-edit':{hidden:true}}, renderer, view,
      pins:[], count:formulas.length, dim:false});
    for (const point of [[50,80],[50,86],[50,93]]) {
      const position = new DOMPoint(...point).matrixTransform(stage.getScreenCTM());
      stage.dispatchEvent(new MouseEvent('click', {clientX:position.x, clientY:position.y,bubbles:true}));
    }
    return {route:stage.dataset.renderer, hits};
  }, {renderer, view, opacity});

  const fixturePage = async (renderer, view, opacity, label) => {
    await page.goto(base + '/fixture.html');
    const state = await inspectFixture(renderer, view, opacity);
    const png = await page.locator('.plot').screenshot({path:join(output, `${label}.png`)});
    const pixels = await page.evaluate(async (base64) => {
      const image = new Image(); image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const target = document.createElement('canvas'); target.width = image.width; target.height = image.height;
      const ctx = target.getContext('2d'); ctx.drawImage(image, 0, 0);
      return Object.fromEntries(Object.entries({edge:[27,40], fill:[37,40], exteriorStroke:[22,40], paper:[16,40]})
        .map(([name, [x,y]]) => [name,[...ctx.getImageData(x,y,1,1).data]]));
    }, png.toString('base64'));
    return {...state, pixels};
  };
  const full = [0,0,100,100];
  await run('AZ4 per-element simultaneous fill/stroke alpha composition', async () => {
    const svg = await fixturePage('svg', full, .5, 'alpha-svg');
    const canvas = await fixturePage('canvas', full, .5, 'alpha-canvas');
    const opaqueSvg = await fixturePage('svg', full, 1, 'opaque-svg');
    const opaqueCanvas = await fixturePage('canvas', full, 1, 'opaque-canvas');
    assert.equal(svg.route, 'svg');
    assert.equal(canvas.route, 'canvas-svg');
    for (const key of ['fill','exteriorStroke','paper']) {
      assert.ok(svg.pixels[key].every((value, channel) => Math.abs(value - canvas.pixels[key][channel]) <= 1));
    }
    assert.deepEqual(opaqueSvg.pixels, opaqueCanvas.pixels);
    assert.ok(svg.pixels.edge[1] - canvas.pixels.edge[1] > 50);
    return {svg, canvas, opaqueSvg, opaqueCanvas};
  });
  await run('AZ5 transparency, explicit hiding, overlap and click radius across zoom', async () => {
    const configurations = [];
    for (const renderer of ['svg','canvas','webgl']) {
      for (const [label, view] of [['full',full], ['zoom',[25,45,50,50]]]) {
        const state = await fixturePage(renderer, view, .5, `hits-${renderer}-${label}`);
        configurations.push({renderer, label, view, ...state});
        assert.ok(state.hits[0].includes('zero-alpha'));
        assert.ok(state.hits[0].includes('top') && state.hits[0].includes('bottom'));
        assert.ok(state.hits.every((set) => !set.includes('hidden-by-edit')));
        assert.ok(state.hits[0].indexOf('top') < state.hits[0].indexOf('bottom'));
        assert.equal(state.hits[1].includes('top'), label === 'full');
        assert.ok(state.hits[2].every((id) => id !== 'top' && id !== 'bottom'));
      }
    }
    return configurations;
  });
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
  trial.completedAt = new Date().toISOString();
  await writeFile(join(output, 'phase3-counterexamples.json'), JSON.stringify(trial, null, 2));
  process.stdout.write(JSON.stringify(trial.cases.map(({id,result,error}) => ({id,result,error})), null, 2) + '\n');
}
