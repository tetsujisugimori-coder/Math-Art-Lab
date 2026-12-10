import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { chromium, webkit } from 'playwright';
import { films } from './films/catalog.mjs';

const out = resolve(process.argv[2] ?? 'test-results/ukiyoe-stage2-smoke');
// The bundled interface uses only system fonts. WebKit can leave the font-ready promise pending on Windows.
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY ||= '1';
const prepared = process.argv[3] ? resolve(process.argv[3]) : null;
const root = prepared ?? resolve(fileURLToPath(new URL('../../', import.meta.url)));
const route = prepared ? '/index.html' : '/research/ukiyoe-motion/index.html';
const threeRoot = dirname(createRequire(import.meta.url).resolve('three'));
const mime = { '.mjs': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webm': 'video/webm', '.mp4': 'video/mp4', '.md': 'text/plain; charset=utf-8' };
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (!prepared && pathname === route) {
      const html = await readFile(resolve(root, '.' + pathname), 'utf8');
      const mapping = '<script type="importmap">{"imports":{"three":"/_vendor/three.module.js"}}</script>';
      res.writeHead(200, { 'Content-Type': mime['.html'] }).end(html.replace('<head>', '<head>' + mapping));
      return;
    }
    const vendor = !prepared && /^\/_vendor\/three\.(module|core)\.js$/.test(pathname);
    const path = vendor ? join(threeRoot, pathname.split('/').at(-1)) : resolve(root, '.' + pathname);
    if ((!vendor && !path.startsWith(root + sep)) || !mime[extname(path)]) { res.writeHead(404).end(); return; }
    const meta = await stat(path);
    if (!meta.isFile()) { res.writeHead(404).end(); return; }
    const headers = { 'Content-Type': mime[extname(path)], 'Accept-Ranges': 'bytes' };
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const start = range ? Number(range[1]) : 0;
    const end = range && range[2] ? Math.min(Number(range[2]), meta.size - 1) : meta.size - 1;
    if (start > end) { res.writeHead(416).end(); return; }
    headers['Content-Length'] = end - start + 1;
    if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + meta.size;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD') res.end();
    else createReadStream(path, { start, end }).pipe(res);
  } catch { res.writeHead(404).end(); }
});
await mkdir(out, { recursive: true });
await new Promise((yes, no) => server.listen(0, '127.0.0.1', yes).once('error', no));
const report = [];
const article = 'http://127.0.0.1:' + server.address().port + route;
const asFile = prepared && pathToFileURL(join(prepared, 'index.html')).href;
const base = prepared ?? fileURLToPath(new URL('./', import.meta.url));
const hasFilm = Boolean(films[0]?.source) && await stat(join(base, films[0].source)).then(() => true, () => false);
try {
  for (const [engine, driver] of [['chromium', chromium], ['webkit', webkit]]) {
    const browser = await driver.launch();
    try {
      for (const width of [1350, 390]) {
        const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
        page.setDefaultTimeout(12000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        // WebKit's isolated file loader can differ from Windows browser file handling.
        await page.goto(asFile && engine === 'chromium' ? asFile : article, { waitUntil: 'domcontentloaded' });
        await page.locator('#picture canvas').waitFor();
        assert.equal(await page.locator('#gallery-list li').count(), 7);
        assert.equal(await page.locator('#frame img').count(), 0);
        const number = await page.locator('#original-image img').evaluate(img => img.complete && img.naturalWidth > 0);
        if (!number) await page.locator('#original-image img').scrollIntoViewIfNeeded();
        await page.waitForFunction(() => document.querySelector('#original-image img')?.naturalWidth > 0);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth ? null : ({
          innerWidth, documentWidth: document.documentElement.scrollWidth,
          outside: [...document.querySelectorAll('body *')].filter(el => (!el.closest('.table-wrap') || getComputedStyle(el).position === 'absolute') && el.getBoundingClientRect().right > innerWidth)
            .map(el => ({tag: el.tagName, id: el.id, right: Math.round(el.getBoundingClientRect().right)})).slice(0, 16),
        }));
        assert.equal(overflow, null, 'page horizontal overflow for ' + engine + ' width ' + width + ': ' + JSON.stringify(overflow));
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: join(out, engine + '-' + width + '.png') });
        await page.locator('#compare').click();
        assert.equal(await page.locator('#print-comparisons canvas').count(), 4);
        await page.locator('button[data-work=frog]').click();
        await page.locator('button[data-mode=math]').click();
        const range = page.locator('#time');
        await range.focus();
        await page.keyboard.press('End');
        await page.waitForFunction(() => document.getElementById('point-detail').textContent.includes('100.0%'));
        await page.locator('button[data-mode=assembly]').click();
        await page.locator('#assembly').evaluate(el => { el.value = '1'; el.dispatchEvent(new Event('input', {bubbles:true})); });
        assert.equal(await page.locator('#picture canvas').count(), 1);
        assert.match(await page.locator('#view-status').textContent(), /描画要素 1$/);
        await page.locator('button[data-mode=edit]').click();
        await page.locator('#mode-edit summary').click();
        await page.locator('#formula-form button[type=submit]').click();
        assert.equal(await page.locator('#added-layers li').count(), 1);
        await page.locator('#added-layers button').first().click();
        await page.locator('#formula-form input[name=a]').fill('40');
        await page.locator('#formula-save').click();
        assert.match(await page.locator('#project-status').textContent(), /曲線を更新/);
        await page.locator('#undo').click();
        assert.equal(await page.locator('#added-layers li').count(), 1);
        await page.locator('#undo').click();
        assert.equal(await page.locator('#added-layers li').count(), 0);
        await range.evaluate(el => { el.value = '.48'; el.dispatchEvent(new Event('input', {bubbles:true})); });
        await page.locator('#insert-key').click();
        assert.equal(await page.locator('#keyframes tr').count(), 3);
        await page.locator('#save-project').click();
        await page.locator('button[data-work=cat]').click();
        assert.equal(await page.locator('#work-title').textContent(), '弧を描く猫');
        await page.locator('#restore-project').click();
        assert.equal(await page.locator('#work-title').textContent(), '跳ねる蛙');
        const [settings] = await Promise.all([page.waitForEvent('download'), page.locator('#export-project').click()]);
        assert.equal(settings.suggestedFilename(), 'ukiyoe-motion-settings.json');
        await page.locator('#import-project').setInputFiles({name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{')});
        await page.waitForFunction(() => document.getElementById('project-status').textContent.includes('JSON形式'));
        await page.locator('#evaluation-form textarea').fill('余白を観察');
        await page.locator('#evaluation-form button[type=submit]').click();
        const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#eval-json').click()]);
        assert.equal(file.suggestedFilename(), 'ukiyoe-reviews-v2.json');
        let film = 'NOT_TESTED';
        if (hasFilm) {
          await page.locator('#film-list button').first().click();
          film = await page.locator('#video').evaluate(async el => {
            try {
              await Promise.race([el.play(), new Promise((_, reject) => setTimeout(() => reject(Error('timeout')), 2800))]);
              const state = { width: el.videoWidth, seconds: el.duration };
              el.pause();
              return state;
            } catch (e) { return { reason: e.message, mediaError: el.error?.code ?? null }; }
          });
          if (engine === 'chromium') assert.ok(film.width > 0, JSON.stringify(film));
        }
        await page.locator('#film-list button[data-film="03"]').click();
        await page.locator('#film-mode').click();
        const live = page.locator('#film-canvas');
        const frame0 = await live.evaluate(canvas => canvas.toDataURL());
        await page.locator('#movie-time').evaluate(el => { el.value = '.65'; el.dispatchEvent(new Event('input', { bubbles: true })); });
        assert.notEqual(await live.evaluate(canvas => canvas.toDataURL()), frame0);
        await page.locator('#film-play').click();
        await page.waitForFunction(() => Number(document.getElementById('movie-time').value) > .65);
        await page.locator('#film-play').click();
        assert.equal(await page.locator('#film-play').textContent(), '再生');
        assert.deepEqual(errors, []);
        report.push({ engine, version: browser.version(), width, transport: asFile && engine === 'chromium' ? 'file' : 'localhost', film, formulaFilm03: 'PASS' });
        await page.close();
      }
    } finally { await browser.close(); }
  }
} finally { server.close(); }
await writeFile(join(out, 'smoke-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
