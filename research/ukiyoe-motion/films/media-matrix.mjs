import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { release } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, webkit } from 'playwright';

const [outputArg, ffmpeg, ffprobe, artworkArg] = process.argv.slice(2);
if (!outputArg || !ffmpeg || !ffprobe || !artworkArg) {
  throw Error('Usage: node media-matrix.mjs OUTPUT_DIR FFMPEG FFPROBE ARTWORK_DIR');
}
const root = resolve(outputArg);
const artwork = resolve(artworkArg);
await mkdir(root);
const emptyDocument = '<!doctype html><meta charset=utf-8><title>Media decode controls</title><base href="./"><main></main>';
await writeFile(resolve(root, 'player.html'), emptyDocument, { flag: 'wx' });
const engineFixtures = [
  ['h264', 'mp4', 'video/mp4', 'avc1.42E01E', ['-c:v', 'libx264', '-profile:v', 'baseline', '-level', '3.0', '-movflags', '+faststart']],
  ['vp8', 'webm', 'video/webm', 'vp8', ['-c:v', 'libvpx', '-b:v', '150k']],
  ['vp9', 'webm', 'video/webm', 'vp09.00.10.08', ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '30']],
  ['hevc', 'mp4', 'video/mp4', 'hvc1.1.6.L30.B0', ['-c:v', 'libx265', '-x265-params', 'pools=none:frame-threads=1', '-tag:v', 'hvc1']],
  ['av1', 'mp4', 'video/mp4', 'av01.0.00M.08', ['-c:v', 'libaom-av1', '-cpu-used', '8', '-crf', '34']],
  ['apng', 'png', 'image/apng', undefined, ['-c:v', 'apng', '-plays', '0', '-f', 'apng']],
  ['webp', 'webp', 'image/webp', undefined, ['-c:v', 'libwebp_anim', '-loop', '0']],
];

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const fixtures = new Map();
for (const [key, ext, mime, codec, params] of engineFixtures) {
  const filename = `fixture-${key}.${ext}`;
  const path = resolve(root, filename);
  const command = ['-hide_banner', '-loglevel', 'error', '-n', '-filter_threads', '1', '-f', 'lavfi', '-i',
    'testsrc2=size=192x108:rate=12:duration=2.5', '-an', '-threads', '2',
    ...(codec ? ['-pix_fmt', 'yuv420p'] : []), ...params, path];
  execFileSync(ffmpeg, command, { timeout: 20000, windowsHide: true });
  for (const [source, target] of [['synthetic', path], ['artwork', resolve(artwork, `${key}.${ext}`)]]) {
    const local = source === 'synthetic' ? filename : `artwork-${key}.${ext}`;
    const bytes = await readFile(target);
    if (source === 'artwork') await writeFile(resolve(root, local), bytes, { flag: 'wx' });
    const stream = JSON.parse(execFileSync(ffprobe, ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries',
      'stream=codec_name,pix_fmt,width,height,profile,level,nb_read_frames:format=duration,format_name', '-of', 'json', target],
    { timeout: 20000, encoding: 'utf8', windowsHide: true }));
    fixtures.set(local, { key, mime, codec, bytes, observation: { source, local, size: bytes.length, mime, codecHint: codec ?? null,
      sha256: digest(bytes), ffprobe: stream, encoding: source === 'synthetic' ? command.slice(0, -1) : null } });
  }
}
const observedHttp = [];
const server = createServer((rq, rs) => {
  if (rq.url === '/') { rs.writeHead(200, { 'Content-Type': 'text/html' }).end(emptyDocument); return; }
  const [route, name] = rq.url.substring(1).split('/');
  const fixture = fixtures.get(name);
  if (!fixture || !['range', 'whole', 'mime'].includes(route)) { rs.writeHead(404).end(); return; }
  const { bytes } = fixture;
  const accept = route !== 'whole';
  const mime = route === 'mime' ? 'application/octet-stream' : fixture.mime;
  const requestRange = rq.headers.range ?? null;
  const match = /^bytes=(\d+)-(\d*)$/.exec(requestRange ?? '');
  const start = accept && match ? Number(match[1]) : 0;
  const end = accept && match?.[2] ? Math.min(Number(match[2]), bytes.length - 1) : bytes.length - 1;
  const validRange = start <= end && start < bytes.length;
  const status = !validRange ? 416 : accept && match ? 206 : 200;
  const delivered = validRange ? bytes.subarray(start, end + 1) : Buffer.alloc(0);
  const headers = { 'Content-Type': mime, 'Content-Length': delivered.length, 'Cache-Control': 'no-store' };
  if (accept) headers['Accept-Ranges'] = 'bytes';
  if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${bytes.length}`;
  if (status === 416) headers['Content-Range'] = `bytes */${bytes.length}`;
  observedHttp.push({ name, route, range: requestRange, status, mime, size: delivered.length });
  rs.writeHead(status, headers).end(delivered);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;

async function probeVideo({ url, mime, codec }) {
  const media = document.createElement('video');
  media.muted = true;
  media.preload = 'auto';
  document.querySelector('main').replaceChildren(media);
  const started = performance.now();
  const events = [];
  const status = {};
  for (const name of ['loadedmetadata', 'loadeddata', 'canplay', 'play', 'playing', 'pause', 'seeking', 'seeked',
    'ended', 'error', 'stalled', 'ratechange']) {
    media.addEventListener(name, () => events.push({ name, ms: Math.round(performance.now() - started),
      position: media.currentTime, code: media.error?.code ?? null }));
  }
  const capability = { mime: media.canPlayType(mime), subtype: media.canPlayType(`${mime}; codecs="${codec}"`) };
  const sleep = ms => new Promise(yes => setTimeout(yes, ms));
  const wait = async (check, limit = 2200) => {
    const stop = performance.now() + limit;
    while (performance.now() < stop) {
      if (media.error) return 'FAIL';
      if (check()) return 'PASS';
      await sleep(20);
    }
    return 'TIMEOUT';
  };
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 54;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const sample = () => {
    try {
      context.drawImage(media, 0, 0, 96, 54);
      return canvas.toDataURL();
    } catch (error) {
      // file: can prohibit reading pixels even when playback works.
      extra.pixelReadError = error.name;
      return null;
    }
  };
  let extra = {};
  try {
    media.src = url;
    status.loadedmetadata = await wait(() => media.readyState >= 1);
    status.loadeddata = await wait(() => media.readyState >= 2, status.loadedmetadata === 'TIMEOUT' ? 100 : 2200);
    if (status.loadeddata === 'PASS') {
      const initial = sample();
      const play = media.play().catch(error => { extra.playError = error.name; });
      status.play = await wait(() => !media.paused && media.currentTime >= .18);
      if (status.play === 'PASS') {
        const moving = sample();
        status.pixels = !moving || !initial ? 'UNKNOWN' : moving !== initial ? 'PASS' : 'FAIL';
        media.pause();
        const stopTime = media.currentTime;
        await sleep(130);
        status.pause = media.paused && media.currentTime === stopTime ? 'PASS' : 'FAIL';
        const seek = media.duration * .55;
        media.currentTime = seek;
        status.seek = await wait(() => !media.seeking && Math.abs(media.currentTime - seek) < .09);
        if (status.seek === 'PASS') {
          const sought = sample();
          status.seekPixels = !sought || !initial ? 'UNKNOWN' : sought !== initial ? 'PASS' : 'FAIL';
        } else status.seekPixels = 'NOT_TESTED';
        media.playbackRate = 2;
        const speedStart = media.currentTime;
        const clockStart = performance.now();
        void media.play().catch(error => { extra.rateError = error.name; });
        await sleep(260);
        const clockElapsed = (performance.now() - clockStart) / 1000;
        const positionElapsed = media.currentTime - speedStart;
        extra.rateObserved = positionElapsed / clockElapsed;
        status.rate = media.playbackRate === 2 && extra.rateObserved > 1.45 && extra.rateObserved < 2.55 ? 'PASS' : 'FAIL';
        media.currentTime = Math.max(0, media.duration - .24);
        status.end = await wait(() => media.ended && media.paused);
        media.loop = true;
        media.currentTime = Math.max(0, media.duration - .24);
        void media.play().catch(error => { extra.loopError = error.name; });
        status.loop = await wait(() => media.currentTime < media.duration / 2 && !media.paused);
      }
      // The pending initial play promise is observed without extending the finite per-operation deadlines.
      void play;
    }
  } catch (error) { extra.observerError = String(error); }
  const result = { capability, status, events, mediaError: media.error?.code ?? null,
    readyState: media.readyState, networkState: media.networkState, dimensions: [media.videoWidth, media.videoHeight],
    duration: Number.isFinite(media.duration) ? media.duration : null, ...extra };
  media.removeAttribute('src');
  media.load();
  return result;
}

const rows = [];
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch({ timeout: 10000 });
    try {
      for (const [name, fixture] of fixtures) {
        const routes = ['range'];
        if (fixture.observation.source === 'synthetic' && ['h264', 'vp8'].includes(fixture.key)) routes.push('whole', 'mime', 'file');
        for (const route of routes) {
          const page = await browser.newPage({ viewport: { width: 512, height: 355 } });
          const firstRequest = observedHttp.length;
          const row = { engine: engine.name(), browser: browser.version(), name, route };
          try {
            const path = route === 'file' ? pathToFileURL(resolve(root, 'player.html')).href : origin;
            const url = route === 'file' ? pathToFileURL(resolve(root, name)).href : `/${route}/${name}`;
            await page.goto(path, { waitUntil: 'domcontentloaded', timeout: 5500 });
            if (fixture.codec) {
              Object.assign(row, await page.evaluate(probeVideo, { url, mime: fixture.mime, codec: fixture.codec }));
            } else {
              const image = page.locator('img');
              await page.evaluate(url => {
                const img = new Image();
                img.src = url;
                document.querySelector('main').replaceChildren(img);
              }, url);
              await page.waitForFunction(() => document.querySelector('img').complete && document.querySelector('img').naturalWidth > 0, null, { timeout: 2200 });
              const samples = [digest(await image.screenshot({ timeout: 2500 }))];
              for (const pause of [300, 550, 900, 450]) {
                await new Promise(yes => setTimeout(yes, pause));
                samples.push(digest(await image.screenshot({ timeout: 2500 })));
                if (new Set(samples).size > 1) break;
              }
              row.status = { imageMotion: new Set(samples).size > 1 ? 'PASS' : 'UNKNOWN', seek: 'NOT_APPLICABLE',
                rate: 'NOT_APPLICABLE', pause: 'NOT_APPLICABLE', videoEnd: 'NOT_APPLICABLE' };
              row.imageCaptureSha256 = samples;
            }
          } catch (error) { row.error = error.message.split('\n')[0]; row.status ??= { navigationOrProbe: 'UNKNOWN' }; }
          finally { await page.close(); }
          row.http = observedHttp.slice(firstRequest);
          rows.push(row);
        }
      }
    } finally { await browser.close(); }
  }
} finally {
  server.closeAllConnections();
  await new Promise(done => server.close(done));
  const inputs = [...fixtures.values()].map(({ observation }) => observation);
  const versions = [ffmpeg, ffprobe].map(tool => execFileSync(tool, ['-version'], { encoding: 'utf8' }).split('\n')[0].trim());
  const report = { observedAt: new Date().toISOString(), host: { platform: process.platform, release: release(), node: process.version },
    routeExclusions: ['LAN: NOT_TESTED', 'iPhone Safari: NOT_TESTED', 'Windows installed decoder use: UNKNOWN'], versions, inputs, rows };
  await writeFile(resolve(root, 'media-matrix.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}
console.log(JSON.stringify(rows.map(row => ({ engine: row.engine, name: row.name, route: row.route, status: row.status,
  mediaError: row.mediaError ?? null }))));
