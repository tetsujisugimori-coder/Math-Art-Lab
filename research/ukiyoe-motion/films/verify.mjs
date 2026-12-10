import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { chromium, webkit } from 'playwright';

const directory = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'));
const args = process.argv.slice(2);
const mp4 = args.find(argument => argument.startsWith('--mp4='));
const output = args.find(argument => argument !== mp4);
const mediaDirectory = mp4 ? resolve(mp4.slice('--mp4='.length)) : directory;
const targets = mp4 ? [JSON.parse(await readFile(join(mediaDirectory, 'film-04-mp4.json'), 'utf8'))] : manifest.films;
if (!targets.length) throw new Error('検査対象が見つかりません。');
const files = new Map();
for (const film of targets) {
  for (const asset of [film.source, film.poster].filter(Boolean)) {
    const bytes = await readFile(join(mediaDirectory, asset.file));
    if (bytes.length !== asset.size || createHash('sha256').update(bytes).digest('hex') !== asset.sha256) {
      throw new Error('目録と素材のバイト不一致: ' + asset.file);
    }
    files.set('/' + asset.file, bytes);
  }
}

const server = createServer((request, response) => {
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
});

const address = await new Promise(resolve => {
  server.listen(0, '127.0.0.1', () => resolve(server.address()));
});
const origin = 'http://127.0.0.1:' + address.port;
const report = { checkedAt: new Date().toISOString(), localHttpRange: true, assetDigestChecks: files.size, browsers: [] };
if (mp4) report.recording = targets[0];
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch().catch(error => {
      const result = { browser: engine.name(), status: 'NOT_TESTED', reason: String(error.message).split('\n')[0] };
      report.browsers.push(result);
      console.log(JSON.stringify(result));
      return null;
    });
    if (!browser) continue;
    try {
      const page = await browser.newPage();
      await page.goto(origin);
      const results = [];
      report.browsers.push({ browser: engine.name(), version: browser.version(), films: results });
      for (const film of targets) {
        const result = await page.evaluate(async ({ path, duration }) => {
          const video = document.createElement('video');
          video.preload = 'auto';
          video.playsInline = true;
          video.muted = true;
          document.querySelector('main').append(video);
          const event = name => new Promise((resolve, reject) => {
            const timer = setTimeout(() => done(new Error(name + ' timeout')), 3000);
            function done(error) {
              clearTimeout(timer);
              video.removeEventListener(name, success);
              video.removeEventListener('error', failure);
              if (error) reject(error); else resolve();
            }
            const success = () => done();
            const failure = () => done(new Error(name + ' MediaError ' + video.error?.code));
            video.addEventListener(name, success, { once: true });
            video.addEventListener('error', failure, { once: true });
          });
          try {
            const ready = event('loadeddata');
            video.src = path;
            await ready;
            const ctx = Object.assign(document.createElement('canvas'), { width: 160, height: 100 }).getContext('2d');
            function checksum() {
              ctx.clearRect(0, 0, 160, 100);
              ctx.drawImage(video, 0, 26, video.videoWidth, video.videoHeight - 55, 0, 0, 160, 100);
              return ctx.getImageData(0, 0, 160, 100).data.reduce((sum, value, index) => (sum + value * (index % 17 + 1)) >>> 0, 0);
            }
            const opening = checksum();
            const seek = event('seeked');
            video.currentTime = duration * .66;
            await seek;
            const middle = checksum();
            video.currentTime = .1;
            try {
              await Promise.race([video.play(), new Promise((_, reject) => setTimeout(() => reject(new Error('play() timeout')), 1600))]);
            } catch (error) {
              return { media: 'decoded', playback: String(error.message), width: video.videoWidth,
                height: video.videoHeight, duration: video.duration, pixelsChanged: opening !== middle };
            }
            const start = video.currentTime;
            await new Promise(resolve => setTimeout(resolve, 310));
            return { media: 'decoded', playback: video.currentTime > start + .1 ? 'advanced' : 'not advanced',
              width: video.videoWidth, height: video.videoHeight, duration: video.duration, pixelsChanged: opening !== middle };
          } catch (error) {
            return { media: String(error.message), readyState: video.readyState };
          } finally {
            video.pause();
            video.removeAttribute('src');
            video.load();
            video.remove();
          }
        }, { path: '/' + film.source.file, duration: film.seconds });
        const matchesSpec = result.media === 'decoded' && result.width === manifest.width &&
          result.height === manifest.height && Math.abs(result.duration - film.seconds) <= (mp4 ? .2 : 1 / manifest.fps);
        const status = matchesSpec && result.pixelsChanged && result.playback === 'advanced' ? 'PASS' : 'FAIL';
        results.push({ id: film.id, status, ...result });
        console.log(JSON.stringify({ browser: engine.name(), version: browser.version(), id: film.id, status, ...result }));
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}
if (output) await writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
