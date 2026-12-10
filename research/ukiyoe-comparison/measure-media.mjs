import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { once } from 'node:events';

const [sourceRoot, formats, output] = process.argv.slice(2).map(value => resolve(value));
const { chromium, webkit } = createRequire(join(sourceRoot, 'package.json'))('playwright');
const candidates = {
  h264: ['h264.mp4', 'video/mp4; codecs="avc1.64001e"'],
  hevc: ['hevc.mp4', 'video/mp4; codecs="hvc1.1.6.L93.B0"'],
  av1: ['av1.mp4', 'video/mp4; codecs="av01.0.05M.08"'],
  vp8: ['vp8.webm', 'video/webm; codecs="vp8"'],
  vp9: ['vp9.webm', 'video/webm; codecs="vp9"'],
  apng: ['apng.png', 'image/apng'],
  webp: ['webp.webp', 'image/webp'],
};
const files = new Map();
for (const [name, [file, mime]] of Object.entries(candidates)) {
  files.set('/' + file, { name, mime, bytes: await readFile(join(formats, file)) });
}
const server = createServer((request, response) => {
  if (request.url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><meta charset="UTF-8"><main></main>');
    return;
  }
  const asset = files.get(request.url);
  if (!asset) { response.writeHead(404).end(); return; }
  const { bytes, mime } = asset;
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
  if (start > end) { response.writeHead(416, { 'Content-Range': 'bytes */' + bytes.length }).end(); return; }
  const headers = { 'Content-Type': mime.split(';')[0], 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store',
    'Content-Length': end - start + 1 };
  if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + bytes.length;
  response.writeHead(range ? 206 : 200, headers).end(bytes.subarray(start, end + 1));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const report = { createdAt: new Date().toISOString(), transport: 'localhost with byte ranges', source: 'frog-formats', results: [] };
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 600, height: 410 } });
      for (const [codec, [file, mime]] of Object.entries(candidates)) {
        await page.goto(origin);
        let observation;
        if (mime.startsWith('image/')) {
          const load = await page.evaluate(async file => {
            const image = new Image();
            const start = performance.now();
            document.querySelector('main').append(image);
            image.src = '/' + file;
            try {
              await Promise.race([image.decode(), new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 3500))]);
              return { status: 'DECODED', width: image.naturalWidth, height: image.naturalHeight, loadMs: performance.now() - start };
            } catch (error) { return { status: error.message === 'TIMEOUT' ? 'TIMEOUT' : 'FAIL', reason: error.message }; }
          }, file);
          observation = load;
          if (load.status === 'DECODED') {
            const image = page.locator('img');
            const first = digest(await image.screenshot());
            await new Promise(resolve => setTimeout(resolve, 900));
            const second = digest(await image.screenshot());
            observation = { ...load, status: first !== second ? 'PASS' : 'UNKNOWN', observedMotion: first !== second,
              frames: [first, second], videoControls: 'NOT_APPLICABLE' };
          }
        } else {
          observation = await page.evaluate(async ({ file, mime }) => {
            const video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.preload = 'auto';
            document.querySelector('main').append(video);
            const start = performance.now();
            const result = { canPlayType: video.canPlayType(mime), eventLog: [] };
            for (const name of ['loadstart', 'loadedmetadata', 'loadeddata', 'canplay', 'playing', 'seeking', 'seeked', 'waiting', 'stalled', 'ended', 'error']) {
              video.addEventListener(name, () => result.eventLog.push({ event: name, ms: performance.now() - start, time: video.currentTime }));
            }
            const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
            async function wait(condition, deadline = 2500) {
              const end = performance.now() + deadline;
              while (performance.now() < end && !condition() && !video.error) await sleep(17);
              if (video.error) throw new Error('MEDIA_ERROR');
              if (!condition()) throw new Error('TIMEOUT');
            }
            const canvas = Object.assign(document.createElement('canvas'), { width: 96, height: 64 });
            const ctx = canvas.getContext('2d');
            function sample() {
              ctx.drawImage(video, 0, 0, 96, 64);
              return ctx.getImageData(0, 0, 96, 64).data;
            }
            let stage = 'loadeddata';
            try {
              video.src = '/' + file;
              await wait(() => video.readyState >= 2, 4000);
              Object.assign(result, { decodeMs: performance.now() - start, duration: video.duration,
                width: video.videoWidth, height: video.videoHeight });
              const initial = sample();
              stage = 'playing';
              const playAt = performance.now();
              // The clock observes actual presentation even if play() resolves early.
              const play = video.play();
              const settle = () => wait(() => video.currentTime > .09);
              await Promise.all([settle(), Promise.race([play, sleep(2500).then(() => {
                if (video.paused) throw new Error('TIMEOUT');
              })])]);
              result.advanceMs = performance.now() - playAt;
              video.pause();
              stage = 'seek';
              const seekAt = performance.now();
              video.currentTime = video.duration * .55;
              await wait(() => !video.seeking && video.readyState >= 2);
              result.seekMs = performance.now() - seekAt;
              const changed = sample();
              result.seekPixelsChanged = changed.some((value, index) => value !== initial[index]);
              stage = 'ended';
              video.currentTime = video.duration - .35;
              await wait(() => !video.seeking && video.readyState >= 2);
              await video.play();
              await wait(() => video.ended);
              result.ended = video.ended;
              stage = 'loop';
              video.loop = true;
              video.currentTime = video.duration - .3;
              await wait(() => !video.seeking && video.readyState >= 2);
              await video.play();
              await wait(() => video.currentTime < .4);
              result.looped = video.currentTime < .4;
              result.status = result.seekPixelsChanged && result.duration === 7 ? 'PASS' : 'FAIL';
            } catch (error) {
              Object.assign(result, { status: error.message === 'TIMEOUT' ? 'TIMEOUT' : 'FAIL', stage,
                reason: error.message, mediaErrorCode: video.error?.code, readyState: video.readyState });
            } finally {
              video.pause();
              video.removeAttribute('src');
              video.load();
            }
            return result;
          }, { file, mime });
        }
        report.results.push({ engine: engine.name(), version: browser.version(), codec, ...observation });
      }
    } finally { await browser.close(); }
  }
} finally {
  server.closeAllConnections();
  server.close();
  await writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}
console.table(report.results.map(({ engine, codec, status, canPlayType, decodeMs, advanceMs, seekMs, mediaErrorCode }) =>
  ({ engine, codec, status, canPlayType, decodeMs, advanceMs, seekMs, mediaErrorCode })));
