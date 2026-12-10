import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { films } from './catalog.mjs';

const destination = resolve(process.argv[2] ?? 'test-results/frog-video-mp4');
const frog = films.find(film => film.id === '04');
const filename = 'film-04.mp4';
const mime = 'video/mp4;codecs=avc1.42001E';
const source = await readFile(fileURLToPath(new URL('./film-04.webm', import.meta.url)));
const server = createServer((request, response) => {
  if (request.url === '/') {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><meta charset="utf-8"><video muted playsinline></video>');
  } else if (request.url === '/source.webm') {
    response.writeHead(200, { 'content-type': 'video/webm', 'content-length': source.length });
    response.end(source);
  } else response.writeHead(404).end();
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port);
  const data = await page.evaluate(async ({ mime }) => {
    const video = document.querySelector('video');
    const event = (target, name, timeout) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => done(new Error(name + ' timeout')), timeout);
      const pass = () => done();
      const failure = event => done(event.error ?? new Error(name + ' media error ' + video.error?.code));
      function done(error) {
        clearTimeout(timer);
        target.removeEventListener(name, pass);
        target.removeEventListener('error', failure);
        if (error) reject(error); else resolve();
      }
      target.addEventListener(name, pass, { once: true });
      target.addEventListener('error', failure, { once: true });
    });
    const ready = event(video, 'loadeddata', 5000);
    video.src = '/source.webm';
    await ready;
    const stream = video.captureStream();
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_000_000 });
    const chunks = [];
    recorder.addEventListener('dataavailable', event => chunks.push(event.data));
    const ended = event(recorder, 'stop', 23000);
    const playback = event(video, 'ended', 22000);
    const start = performance.now();
    try {
      recorder.start();
      await video.play();
      await playback;
      const elapsedSeconds = (performance.now() - start) / 1000;
      if (recorder.state !== 'inactive') recorder.stop();
      await ended;
      const blob = new Blob(chunks, { type: recorder.mimeType });
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener('load', () => resolve(reader.result), { once: true });
        reader.addEventListener('error', reject, { once: true });
        reader.readAsDataURL(blob);
      });
      return { base64: url.split(',')[1], mimeType: recorder.mimeType, elapsedSeconds };
    } finally {
      stream.getTracks().forEach(track => track.stop());
    }
  }, { mime });
  const bytes = Buffer.from(data.base64, 'base64');
  if (bytes.subarray(4, 8).toString('ascii') !== 'ftyp') throw new Error('MP4の署名を確認できません。');
  const metadata = { madeAt: new Date().toISOString(), id: frog.id, title: frog.title, seconds: frog.seconds,
    width: 760, height: 470, recorderElapsedSeconds: data.elapsedSeconds, browser: browser.version(), mime: data.mimeType,
    source: { file: filename, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') } };
  await mkdir(destination, { recursive: true });
  await writeFile(resolve(destination, filename), bytes, { flag: 'wx' });
  await writeFile(resolve(destination, 'film-04-mp4.json'), JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(metadata));
} finally {
  await browser?.close();
  server.close();
}
