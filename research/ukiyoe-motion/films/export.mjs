import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { release } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { films } from './catalog.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const [output = here, ...request] = process.argv.slice(2);
const probe = request.includes('--probe');
const comparison = request.includes('--compare');
const identifiers = request.filter(value => !['--probe', '--compare'].includes(value));
const choice = identifiers.length ? identifiers.map(id => films.find(film => film.id === id)) : films;
if (choice.some(film => !film)) throw new Error('映像IDは01〜10です。');
const fps = 24;
const frameSize = [760, 470];
const toolsRoot = process.env.PLAYWRIGHT_BROWSERS_PATH || join(process.env.LOCALAPPDATA || '', 'ms-playwright');
const ffmpeg = process.env.UKIYOE_FFMPEG || (process.platform === 'win32'
  ? join(toolsRoot, 'ffmpeg-1011', 'ffmpeg-win64.exe') : 'ffmpeg');
const encoder = spawnSync(ffmpeg, ['-version'], { encoding: 'utf8' });
if (encoder.status !== 0) throw new Error('FFmpegが見つかりません。UKIYOE_FFMPEGを指定してください。');
const out = resolve(output);
await mkdir(out, { recursive: true });

const { outputFiles } = await build({
  entryPoints: [join(here, 'timeline.mjs')], bundle: true, write: false, format: 'iife',
  globalName: 'UkiyoeFilm', minify: true,
});

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: frameSize[0], height: frameSize[1] } });
const record = {
  os: process.platform + '/' + process.arch, osRelease: release(), node: process.version,
  esbuild: require('esbuild/package.json').version, three: 'r' + require('three').REVISION,
  playwright: require('playwright/package.json').version,
  chromium: browser.version(), ffmpeg: encoder.stdout.split('\n')[0].trim(),
  width: frameSize[0], height: frameSize[1], fps, generatedAt: new Date().toISOString(), films: [],
};

function describeVideo(file) {
  const result = spawnSync(ffmpeg, ['-hide_banner', '-i', file], { encoding: 'utf8' });
  const match = result.stderr?.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
  const rate = result.stderr?.match(/([.\d]+) fps/);
  return {
    measuredSeconds: match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null,
    measuredFps: rate ? Number(rate[1]) : null,
  };
}

async function recordFile(file) {
  const data = await readFile(file);
  return { file: basename(file), size: data.length, sha256: createHash('sha256').update(data).digest('hex') };
}

async function draw(film, times, options) {
  return page.evaluate(({ id, times, options }) => {
    const canvas = document.querySelector('canvas');
    return times.map(time => {
      const state = window.UkiyoeFilm.paintFilm(canvas, id, time, options);
      return { image: canvas.toDataURL('image/jpeg', .91).split(',')[1], renderer: state.renderer };
    });
  }, { id: film.id, times, options });
}

async function proof(film, times, tag, options) {
  const frames = await draw(film, times, options);
  for (let i = 0; i < frames.length; i++) {
    await writeFile(join(out, 'film-' + film.id + '-' + tag + '-' + i + '.jpg'), Buffer.from(frames[i].image, 'base64'), { flag: 'wx' });
  }
  return frames;
}

async function writeComparison() {
  const ids = ['01', '02', '04', '05', '08', '09'];
  const panels = ids.map(id => {
    const film = films.find(item => item.id === id);
    return { id, title: film.title, seconds: film.seconds * (id === '09' ? .4 : .60) };
  });
  const jpeg = await page.evaluate(panels => {
    const live = document.querySelector('canvas');
    const contact = document.createElement('canvas');
    contact.width = 1100;
    contact.height = 1170;
    const ctx = contact.getContext('2d');
    ctx.fillStyle = '#eee2c3';
    ctx.fillRect(0, 0, contact.width, contact.height);
    ctx.fillStyle = '#263b46';
    ctx.font = 'bold 23px "Yu Mincho", serif';
    ctx.fillText('動きと版面　同じ時刻の六つの比較', 26, 43);
    ctx.font = '17px "Yu Gothic UI", sans-serif';
    ctx.fillText('静止・定点', 26, 82);
    ctx.fillText('短編の演出', 570, 82);
    for (let i = 0; i < panels.length; i++) {
      const { id, title, seconds } = panels[i];
      const row = i * 172 + 111;
      for (const [column, active] of [[26, false], [570, true]]) {
        window.UkiyoeFilm.paintFilm(live, id, seconds, { motion: active, camera: active, print: active });
        const panelWidth = 241;
        ctx.drawImage(live, column, row, panelWidth, Math.round(panelWidth * 470 / 760));
        ctx.fillStyle = '#44443e';
        ctx.font = '17px "Yu Mincho", serif';
        ctx.fillText(title, column + 264, row + 67, 250);
        ctx.font = '13px "Yu Gothic UI", sans-serif';
        ctx.fillText(seconds.toFixed(1) + ' 秒の時点', column + 264, row + 89, 250);
      }
    }
    return contact.toDataURL('image/jpeg', .94).split(',')[1];
  }, panels);
  await writeFile(join(out, 'motion-comparison.jpg'), Buffer.from(jpeg, 'base64'), { flag: 'wx' });
}

async function writeVideo(film, file) {
  const session = spawn(ffmpeg, ['-n', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe',
    '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0', '-c:v', 'libvpx', '-b:v', '0',
    '-crf', '28', '-g', '48', '-deadline', 'good', '-cpu-used', '4', '-threads', '2',
    '-pix_fmt', 'yuv420p', '-an', file], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  let log = '';
  session.stderr.on('data', chunk => { log += chunk; });
  const result = once(session, 'close');
  const total = film.seconds * fps;
  const observed = new Set();
  try {
    for (let start = 0; start < total; start += 12) {
      const times = Array.from({ length: Math.min(12, total - start) }, (_, i) => (start + i) / fps);
      const frames = await draw(film, times);
      for (const frame of frames) {
        observed.add(frame.renderer);
        if (!session.stdin.write(Buffer.from(frame.image, 'base64'))) await once(session.stdin, 'drain');
      }
    }
  } finally {
    session.stdin.end();
  }
  const [status] = await result;
  if (status !== 0) throw new Error('FFmpeg: ' + log.trim());
  if (film.id === '09' && !observed.has('Three.js WebGL')) throw new Error('映像09のWebGL初期化に失敗しました。');
  return { frames: total, renderer: [...observed], ...describeVideo(file) };
}

try {
  await page.setContent('<!doctype html><meta charset="utf-8"><canvas width="760" height="470"></canvas>');
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.evaluate(() => document.fonts.ready);
  if (comparison) {
    await writeComparison();
    process.exitCode = 0;
  }
  for (const film of choice) {
    if (comparison) break;
    if (probe) {
      const frames = await proof(film, [.05, .34, .61, .88].map(time => time * film.seconds), 'sample');
      console.log(film.id, [...new Set(frames.map(frame => frame.renderer))].join(', '));
      continue;
    }
    const poster = join(out, basename(film.poster));
    const file = join(out, basename(film.source));
    for (const asset of [poster, file]) {
      if (await access(asset).then(() => true, () => false)) throw new Error('既存素材があります。新しい出力先を指定してください。');
    }
    const posterAtSeconds = film.seconds * ({ '05': .61, '08': .99, '09': .38, '10': .61 }[film.id] || .51);
    const [still] = await draw(film, [posterAtSeconds]);
    await writeFile(poster, Buffer.from(still.image, 'base64'), { flag: 'wx' });
    const encoding = await writeVideo(film, file);
    const details = { id: film.id, title: film.title, seconds: film.seconds, posterAtSeconds, ...encoding,
      source: await recordFile(file), poster: await recordFile(poster) };
    record.films.push(details);
    console.log(film.id, encoding.renderer.join('/'), encoding.frames, details.source.size);
  }
  if (!probe && !comparison) {
    const name = choice.length === films.length ? 'manifest.json' : 'manifest-' + choice.map(film => film.id).join('-') + '.json';
    await writeFile(join(out, name), JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
  }
} finally {
  await browser.close();
}
