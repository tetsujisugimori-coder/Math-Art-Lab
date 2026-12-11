import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, statfs, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { assertDependencies, assertFixedGit, assertInput, assertToolchain, inspectDependencies, inspectGit, recordBrowserReads, sealSource,
  startCapture, toolchain } from './source-seal.mjs';

const { values } = parseArgs({ options: {
  'source-root': { type: 'string' }, project: { type: 'string' }, preset: { type: 'string' },
  output: { type: 'string' }, ffmpeg: { type: 'string', default: 'ffmpeg' },
  ffprobe: { type: 'string', default: 'ffprobe' }, codecs: { type: 'string', default: 'h264,vp8' },
  fps: { type: 'string', default: '24' }, width: { type: 'string', default: '640' },
  height: { type: 'string', default: '396' }, side: { type: 'string', default: 'both' },
  mode: { type: 'string', default: 'draft' }, head: { type: 'string' }, tree: { type: 'string' },
  'input-sha256': { type: 'string' }, toolchain: { type: 'string' }, 'write-toolchain': { type: 'string' },
} });
const runnerRoot = fileURLToPath(new URL('../..', import.meta.url));
const sourceRoot = resolve(values['source-root'] ?? runnerRoot);
const require = createRequire(join(sourceRoot, 'package.json'));
const fps = Number(values.fps), width = Number(values.width), height = Number(values.height);
const codecs = {
  h264: ['mp4', '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-movflags', '+faststart'],
  vp8: ['webm', '-c:v', 'libvpx', '-crf', '12', '-b:v', '0', '-deadline', 'good', '-cpu-used', '4'],
  vp9: ['webm', '-c:v', 'libvpx-vp9', '-crf', '22', '-b:v', '0', '-deadline', 'good', '-cpu-used', '4'],
  hevc: ['mp4', '-c:v', 'libx265', '-crf', '23', '-preset', 'fast', '-tag:v', 'hvc1', '-x265-params', 'pools=2:frame-threads=2'],
  av1: ['mp4', '-c:v', 'libaom-av1', '-crf', '28', '-b:v', '0', '-cpu-used', '6'],
  apng: ['png', '-c:v', 'apng', '-plays', '0', '-f', 'apng'],
  webp: ['webp', '-c:v', 'libwebp_anim', '-quality', '85', '-loop', '0'],
};
const requested = [...new Set(values.codecs.split(',').filter(Boolean))];
if (!values['write-toolchain'] && (!values.output || Boolean(values.project) === Boolean(values.preset) ||
    !['left', 'right', 'both'].includes(values.side) ||
    !Number.isInteger(fps) || fps < 1 || fps > 60 ||
    ![width, height].every(n => Number.isInteger(n) && n >= 100 && n <= 1920 && n % 2 === 0) ||
    !requested.length || requested.some(codec => !Object.hasOwn(codecs, codec)) ||
    !['draft', 'fixed'].includes(values.mode))) {
  throw new Error('Choose --project or --preset, --output, even dimensions, --fps 1..60, and supported codec names.');
}
const output = values.output ? resolve(values.output) : null;
const cancel = new AbortController();
process.once('SIGINT', () => cancel.abort());
const spawnText = (command, args, timeout = 240000) => new Promise((resolve, reject) => {
  const input = spawn(command, args, { signal: cancel.signal, timeout, windowsHide: true });
  const stdout = [], stderr = [];
  input.stdout.on('data', chunk => stdout.push(chunk));
  input.stderr.on('data', chunk => stderr.push(chunk));
  input.on('error', reject);
  input.on('close', code => {
    if (code === 0) resolve(Buffer.concat(stdout).toString('utf8'));
    else reject(new Error(basename(command) + ' exit ' + code + ': ' + Buffer.concat(stderr).toString('utf8').slice(-1200)));
  });
});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function identify(file) {
  const hash = createHash('sha256');
  for await (const part of createReadStream(file)) hash.update(part);
  return { file: basename(file), bytes: (await stat(file)).size, sha256: hash.digest('hex') };
}
async function saveJson(file, data) {
  await writeFile(join(output, file), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
}
async function assertSpace(frameBytes, count) {
  const space = await statfs(output, { bigint: true });
  if (space.bavail * space.bsize < BigInt(frameBytes) * BigInt(count)) throw new Error('Insufficient free space for uncompressed frames.');
}

async function verifyFrameInputs(frames) {
  for (const frame of frames) {
    const bytes = await readFile(join(output, 'frames', frame.file));
    if (bytes.length !== frame.bytes || sha(bytes) !== frame.sha256) throw new Error('FRAME_INPUT_MISMATCH: ' + frame.file);
  }
}
const fixed = values.mode === 'fixed';
const seal = await sealSource({ sourceRoot, runnerRoot, mode: values.mode, head: values.head, tree: values.tree });
if (fixed && !values.toolchain) throw new Error('FIXED_TOOLCHAIN_REQUIRED: use --toolchain with an independently checked profile.');
const expectedTools = fixed ? JSON.parse(await readFile(values.toolchain, 'utf8')) : null;
if (fixed) assertDependencies(await inspectDependencies(require, seal.lockfile), expectedTools.dependencies);
const { chromium } = require('playwright');
const getTools = () => toolchain({ require, chromium, ffmpeg: values.ffmpeg, ffprobe: values.ffprobe,
  lockfile: seal.lockfile, command: spawnText });
if (values['write-toolchain']) {
  const tools = await getTools();
  await writeFile(resolve(values['write-toolchain']), JSON.stringify(tools.info, null, 2) + '\n', { flag: 'wx' });
} else {
  await generate();
}

async function generate() {
  const originalInput = values.project ? await readFile(values.project) : Buffer.from(values.preset, 'utf8');
  const inputName = values.project ? 'input-project.json' : 'input-preset.txt';
  if (fixed) assertInput(originalInput, values['input-sha256']);
  const input = values.project ? JSON.parse(originalInput) : null;
  const tools = await getTools();
  if (fixed) assertToolchain(tools.info, expectedTools);
  const { ffmpeg, ffprobe } = tools.binaries;
  await mkdir(dirname(output), { recursive: true });
  await mkdir(output);
  await writeFile(join(output, inputName), originalInput, { flag: 'wx' });
  const preview = await startCapture(seal.browserFiles);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: tools.binaries.chromium, timeout: 15000 });
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    const readBrowser = await recordBrowserReads(page, preview.origin, seal.browserFiles);
    await page.goto(preview.url);
    await page.waitForFunction(() => Boolean(window.ukiyoeComparison), { timeout: 15000 });
    await readBrowser();
    const project = await page.evaluate(({ input, preset }) => {
      const { validateProject, defaultProject } = window.ukiyoeComparison;
      if (input) return validateProject(input);
      const [work, motion, pacing, camera] = preset.split('/');
      const configured = defaultProject(work);
      if (motion) configured.right.motion = motion;
      if (pacing) configured.right.pacing = pacing;
      if (camera) configured.right.camera = camera;
      return validateProject(configured);
    }, { input, preset: values.preset });
    const count = Math.round(project.duration * fps);
    if (Math.abs(count - project.duration * fps) > 1e-6) throw new Error('Duration must be a whole number of frames at this FPS.');
    const combinedWidth = width * (values.side === 'both' ? 2 : 1);
    await assertSpace(combinedWidth * height * 4, count * 4);
    await saveJson('project.json', project);
    const startedAt = new Date().toISOString();
    const frames = [];
    await mkdir(join(output, 'frames'));
    await page.evaluate(config => { window.renderSettings = config; }, {
      project, fps, width, height, side: values.side,
    });
    const frameStart = performance.now();
    for (let i = 0; i < count; i += 1) {
      cancel.signal.throwIfAborted();
      const seconds = i / fps;
      const frame = await page.evaluate(seconds => {
        const { project, width, height, side } = window.renderSettings;
        const result = document.querySelector('canvas');
        const panels = side === 'both' ? ['left', 'right'] : [side];
        result.width = width * panels.length;
        result.height = height;
        const ctx = result.getContext('2d');
        const surface = document.createElement('canvas');
        const states = {};
        panels.forEach((panel, index) => {
          states[panel] = window.ukiyoeComparison.paintFrame(surface, project, panel, seconds, { width, height });
          ctx.drawImage(surface, index * width, 0);
        });
        return { png: result.toDataURL('image/png').split(',')[1], states };
      }, seconds);
      const file = String(i).padStart(5, '0') + '.png';
      const bytes = Buffer.from(frame.png, 'base64');
      await writeFile(join(output, 'frames', file), bytes, { flag: 'wx' });
      if ([0, Math.floor(count / 2)].includes(i)) await writeFile(join(output, 'frame-' + file), bytes, { flag: 'wx' });
      frames.push({ index: i, seconds, file, bytes: bytes.length, sha256: sha(bytes), states: frame.states });
    }
    const frameGenerationMs = Math.round(performance.now() - frameStart);
    const assets = [];
    for (const codec of requested) {
      cancel.signal.throwIfAborted();
      const [ext, ...encoding] = codecs[codec];
      const file = join(output, codec + '.' + ext);
      const args = ['-hide_banner', '-loglevel', 'error', '-n', '-framerate', String(fps), '-i',
        join(output, 'frames', '%05d.png'), '-frames:v', String(count), '-an', '-threads', '2'];
      if (!['apng', 'webp'].includes(codec)) {
        args.push('-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
          '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1');
      }
      await verifyFrameInputs(frames);
      const start = performance.now();
      try {
        await spawnText(ffmpeg, [...args, ...encoding, file]);
        const encodeMs = Math.round(performance.now() - start);
        await verifyFrameInputs(frames);
        const measured = JSON.parse(await spawnText(ffprobe, ['-v', 'error', '-select_streams', 'v:0',
          '-show_format', '-show_streams', '-show_frames', '-of', 'json', file]));
        const { width: actualWidth, height: actualHeight, codec_name, color_space, color_range, color_transfer,
          avg_frame_rate, r_frame_rate, time_base } = measured.streams?.[0] ?? {};
        const pts = (measured.frames ?? []).map(frame => Number(frame.best_effort_timestamp_time ?? frame.pts_time));
        const seconds = Number(measured.format?.duration ?? measured.streams?.[0]?.duration);
        const video = !['apng', 'webp'].includes(codec);
        const ordered = pts.length === count && pts.every((timestamp, i) => Math.abs(timestamp - i / fps) <= 0.0011);
        const hashes = await spawnText(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', file, '-map', '0:v:0', '-f', 'framemd5', '-']);
        const decodedFrames = hashes.split('\n').filter(line => /^\d+,/.test(line));
        const distinctDecodedFrames = new Set(decodedFrames.map(line => line.split(',').at(-1).trim())).size;
        const valid = ordered && actualWidth === combinedWidth && actualHeight === height &&
          decodedFrames.length === count && (!video || Math.abs(seconds - project.duration) <= 1 / fps);
        assets.push({ codec, ...await identify(file), status: valid ? 'PASS' : codec === 'webp' ? 'UNKNOWN' : 'FAIL',
          encodeMs, codec_name, avg_frame_rate, r_frame_rate, time_base, seconds, actualWidth, actualHeight,
          color_space, color_range, color_transfer, ordered, pts, decodedFrames: decodedFrames.length, distinctDecodedFrames,
          encoderArguments: [...args.slice(0, 7), 'frames/%05d.png', ...args.slice(8), ...encoding, basename(file)] });
        await writeFile(join(output, codec + '-decoded.md5'), hashes, { flag: 'wx' });
      } catch (error) {
        cancel.signal.throwIfAborted();
        assets.push({ codec, status: 'FAIL', reason: error.message });
      }
    }
    const worktreeEnd = await inspectGit(sourceRoot);
    if (fixed) {
      assertFixedGit(worktreeEnd, values.head, values.tree);
      assertToolchain((await getTools()).info, expectedTools);
    }
    const manifest = { schema: 'ukiyoe-fixed-frame/2', mode: values.mode, startedAt, finishedAt: new Date().toISOString(),
      tool: { ...tools.info, chromium: { ...tools.info.chromium, version: browser.version() },
        blender: 'NOT_INVOLVED' },
      source: { ...seal.serial, exporterWorktree: seal.runner, worktreeEnd, files: seal.sources, runner: seal.runnerFiles,
        lockfileDiskSha256: seal.diskLockSha256,
        browserResponses: await readBrowser(), browserConsumption: 'APPLICATION_RENDER_OBSERVED',
        independentOperandProvenance: 'NOT_TESTED' },
      originalInput: { kind: values.project ? 'project-json' : 'preset', file: inputName, bytes: originalInput.length, sha256: sha(originalInput) },
      project: await identify(join(output, 'project.json')), dimensions: [combinedWidth, height], fps,
      duration: project.duration, selection: values.side, frameGenerationMs, frameCount: count,
      frameClock: 'zero-based frame index divided by FPS; end instant is excluded', frames, assets };
    await saveJson('manifest.json', manifest);
    console.log(JSON.stringify({ output, frameCount: count, frameGenerationMs, assets: assets.map(({ pts, ...details }) => details) }));
    if (assets.some(asset => asset.status !== 'PASS')) process.exitCode = 1;
  } catch (error) {
    await saveJson('incomplete.json', { state: cancel.signal.aborted ? 'CANCELLED' : 'FAILED',
      time: new Date().toISOString(), reason: error.message });
    throw error;
  } finally {
    await browser?.close();
    await preview.close();
  }
}
