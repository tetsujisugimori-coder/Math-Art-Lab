import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright';
import { classifyPlayback, observeMedia } from './media-probe.mjs';

const directory = dirname(fileURLToPath(import.meta.url));

function serve(files, request, response) {
  if (request.url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><meta charset="utf-8"><main></main>');
    return;
  }
  const data = files.get(request.url);
  if (!data) { response.writeHead(404).end(); return; }
  const mime = request.url.endsWith('.webm') ? 'video/webm' : request.url.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg';
  const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  if (!match) {
    response.writeHead(200, { 'Content-Type': mime, 'Content-Length': data.length, 'Accept-Ranges': 'bytes' });
    response.end(data);
    return;
  }
  const start = Number(match[1]);
  const end = match[2] === '' ? data.length - 1 : Math.min(Number(match[2]), data.length - 1);
  if (start > end || start >= data.length) {
    response.writeHead(416, { 'Content-Range': 'bytes */' + data.length }).end();
    return;
  }
  response.writeHead(206, { 'Content-Type': mime, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes',
    'Content-Range': 'bytes ' + start + '-' + end + '/' + data.length });
  response.end(data.subarray(start, end + 1));
}

async function readAsset(asset, mediaDirectory, files) {
  try {
    if (!asset?.file || basename(asset.file) !== asset.file || !/^[\w.-]+\.(webm|mp4|jpg|png)$/.test(asset.file)) {
      return { status: 'FAIL', reason: 'invalid asset name' };
    }
    const bytes = await readFile(join(mediaDirectory, asset.file));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const matches = bytes.length === asset.size && sha256 === asset.sha256;
    if (matches) files.set('/' + asset.file, bytes);
    return { status: matches ? 'PASS' : 'FAIL', file: asset.file, bytes: bytes.length, sha256,
      reason: matches ? undefined : 'size/SHA-256 mismatch' };
  } catch (error) {
    return { status: error.code === 'ENOENT' ? 'FAIL' : 'UNKNOWN', file: asset?.file, reason: error.code ?? error.message };
  }
}

function recordAsset(report, film, check, result) {
  report.push({ id: film.id, check, ...result, required: true });
  return result;
}

export async function verifyFilms({
  targets, mediaDirectory = directory, width, height, tolerance, deadline = 4000,
  engines = [{ engine: chromium, required: true }, { engine: webkit, required: true }],
}) {
  if (!targets.length || !engines.some(({ required }) => required)) throw new Error('Verification requires films and a required browser.');
  const files = new Map();
  const assets = [];
  const browsers = [];
  const eligible = [];
  for (const film of targets) {
    const metadata = Number.isFinite(film.seconds) && film.seconds > 0 &&
      Number.isFinite(tolerance) && tolerance >= 0 && Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0;
    recordAsset(assets, film, 'spec', { status: metadata ? 'PASS' : 'FAIL' });
    const source = recordAsset(assets, film, 'source', await readAsset(film.source, mediaDirectory, files));
    if (film.poster) recordAsset(assets, film, 'poster', await readAsset(film.poster, mediaDirectory, files));
    if (metadata && source.status === 'PASS') eligible.push(film);
  }

  const server = createServer((request, response) => serve(files, request, response));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  try {
    for (const { engine, required, knownConstraint } of engines) {
      if (!required && !knownConstraint?.reason) throw new Error('Optional browsers require a recorded reason.');
      const result = { browser: engine.name(), required, knownConstraint, films: [] };
      browsers.push(result);
      let browser;
      try {
        browser = await engine.launch({ timeout: 10000 });
      } catch (error) {
        Object.assign(result, { status: 'NOT_TESTED', reason: error.message.split('\n')[0] });
        continue;
      }
      try {
        result.version = browser.version();
        const page = await browser.newPage();
        await page.goto(origin, { timeout: 10000 });
        for (const film of eligible) {
          const observation = await page.evaluate(observeMedia, { path: '/' + film.source.file, duration: film.seconds, deadline });
          result.films.push({ id: film.id, required, ...classifyPlayback(observation,
            { width, height, duration: film.seconds, tolerance }) });
        }
        for (const film of targets.filter(film => !eligible.includes(film))) {
          result.films.push({ id: film.id, required, status: 'NOT_TESTED', reason: 'invalid specification or source' });
        }
        result.status = result.films.every(film => film.status === 'PASS') ? 'PASS' : 'INCOMPLETE';
      } catch (error) {
        Object.assign(result, { status: 'UNKNOWN', reason: error.message.split('\n')[0] });
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
  const pass = [...assets, ...browsers].every(result => !result.required || result.status === 'PASS');
  return { schemaVersion: 2, checkedAt: new Date().toISOString(), platform: process.platform,
    localHttpRange: true, deadlineMs: deadline, assets, browsers, requiredVerdict: pass ? 'PASS' : 'FAIL',
    optionalVerdict: browsers.some(browser => !browser.required)
      ? (browsers.filter(browser => !browser.required).every(browser => browser.status === 'PASS') ? 'PASS' : 'INCOMPLETE')
      : 'NOT_APPLICABLE' };
}

async function main() {
  const args = process.argv.slice(2);
  const mp4 = args.find(argument => argument.startsWith('--mp4='));
  const output = args.find(argument => argument !== mp4);
  const mediaDirectory = mp4 ? resolve(mp4.slice('--mp4='.length)) : directory;
  const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'));
  const recording = mp4 ? JSON.parse(await readFile(join(mediaDirectory, 'film-04-mp4.json'), 'utf8')) : undefined;
  const report = await verifyFilms({ mediaDirectory, targets: recording ? [recording] : manifest.films,
    width: manifest.width, height: manifest.height, tolerance: mp4 ? .2 : 1 / manifest.fps });
  if (recording) report.recording = recording;
  if (output) await writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  for (const browser of report.browsers) {
    for (const film of browser.films) console.log(JSON.stringify({ browser: browser.browser, version: browser.version, ...film }));
    console.log(JSON.stringify({ ...browser, films: browser.films.length }));
  }
  console.log(JSON.stringify({ requiredVerdict: report.requiredVerdict, optionalVerdict: report.optionalVerdict,
    failedAssets: report.assets.filter(asset => asset.status !== 'PASS') }));
  process.exitCode = report.requiredVerdict === 'PASS' ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
