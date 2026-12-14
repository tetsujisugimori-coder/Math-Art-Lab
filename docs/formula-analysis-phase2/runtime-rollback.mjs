import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [sourceDirectory, output] = process.argv.slice(2);
if (!sourceDirectory || !output) throw new Error('Pass the Phase 2 source directory and a fresh evidence JSON path.');

const files = new Map();
for (const item of await readdir(sourceDirectory, {withFileTypes: true})) {
  if (item.isFile() && /^(index\.html|[a-z-]+\.(js|css))$/.test(item.name)) {
    files.set(item.name, await readFile(join(sourceDirectory, item.name)));
  }
}
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const sources = Object.fromEntries([...files].map(([name, bytes]) => [name, sha256(bytes)]));
const injection = `
// Test-only fault in the final formula, after all earlier formulas can be evaluated.
const fault = works.find(({id}) => id === 'cat').formulas.at(-1);
const previousFrame = fault.frame;
fault.motion.push('parent');
fault.frame = (time, params) => {
  const normal = previousFrame?.(time, params) ?? {};
  return time < .65 ? normal : {...normal, parent: [1, 0, 0, 1, 0, 10100]};
};
`;
files.set('works.js', Buffer.concat([files.get('works.js'), Buffer.from(injection)]));
const mime = {html: 'text/html', js: 'text/javascript', css: 'text/css'};
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://127.0.0.1').pathname.slice(1) || 'index.html';
  const bytes = files.get(path);
  if (request.method === 'GET' && bytes) {
    response.writeHead(200, {'Content-Type': mime[path.split('.').at(-1)] + '; charset=utf-8'}).end(bytes);
  } else response.writeHead(404).end();
});
await new Promise((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done); });
const browser = await chromium.launch();
const result = {measuredAt: new Date().toISOString(), sourceDigests: sources, injectedSourceSha256: sha256(files.get('works.js')),
  fault: {work: 'cat', position: 'last formula', when: 't >= .65', parentY: 10100}, chromium: browser.version(), status: 'FAIL', pageErrors: []};
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 960}});
  page.on('pageerror', (error) => result.pageErrors.push(error.message));
  await page.goto('http://127.0.0.1:' + server.address().port + '/', {waitUntil: 'domcontentloaded', timeout: 30000});
  const path = page.locator('#stage [data-formula="cat-eyes-01"]');
  await path.waitFor({state: 'attached'});
  const seek = (time) => page.locator('#time').evaluate((input, t) => {
    input.value = String(t);
    input.dispatchEvent(new Event('input', {bubbles: true}));
  }, time);
  await seek(.2);
  const previousSvg = await page.locator('#stage').innerHTML();
  const previousClock = await page.locator('#clock').textContent();
  await seek(.7);
  assert.equal(Number(await page.locator('#time').inputValue()), .2);
  assert.equal(await page.locator('#clock').textContent(), previousClock);
  assert.equal(await page.locator('#stage').innerHTML(), previousSvg);
  result.directSeek = {previousClock, unchangedSvgSha256: sha256(previousSvg), status: await page.locator('#status').textContent()};
  assert.match(result.directSeek.status, /安全停止/);
  await page.locator('#play').click();
  await page.waitForFunction(() => !document.querySelector('#play').disabled &&
    Number(document.querySelector('#time').value) > .3, null, {timeout: 8000});
  const stoppedAt = Number(await page.locator('#time').inputValue());
  assert.ok(stoppedAt > .3 && stoppedAt < .65);
  await page.waitForTimeout(100);
  assert.equal(Number(await page.locator('#time').inputValue()), stoppedAt);
  assert.match(await page.locator('#status').textContent(), /安全停止/);
  await seek(.12);
  assert.equal(Number(await page.locator('#time').inputValue()), .12);
  assert.deepEqual(result.pageErrors, []);
  result.playback = {stoppedAt, stayedPaused: true, recoveredSeekSeconds: .12};
  result.status = 'PASS';
} catch (error) {
  result.error = error.stack;
  process.exitCode = 1;
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  await writeFile(output, JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
}
console.log(JSON.stringify(result));
