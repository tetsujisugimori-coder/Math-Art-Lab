import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { appendFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { assertCaptureReads, assertInput, assertToolchain, inspectGit, recordBrowserReads, sealSource, sha256, startCapture } from './source-seal.mjs';

const [directory, ffmpeg, ffprobe] = process.argv.slice(2).map(name => resolve(name));
if (!directory || !ffmpeg || !ffprobe) throw new Error('Provide a new output directory, FFmpeg, and ffprobe.');
await mkdir(directory);
const sourceRoot = fileURLToPath(new URL('../..', import.meta.url));
const entry = fileURLToPath(new URL('./export.mjs', import.meta.url));
const { head, tree } = await inspectGit(sourceRoot);
const original = await sealSource({ sourceRoot, runnerRoot: sourceRoot, head, tree, mode: 'fixed' });
const report = { startedAt: new Date().toISOString(), head, tree, results: [] };

function command(program, args, cwd = directory) {
  return execFileSync(program, args, { cwd, encoding: 'utf8', timeout: 90000, windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'] });
}

function isolatedCheckout(fixture) {
  command('git', ['clone', '--config', 'core.longpaths=true', '--shared', '--no-checkout', '--', sourceRoot, fixture]);
  command('git', ['-C', fixture, 'checkout', '--detach', head]);
}

async function extend(name, assertion) {
  try { report.results.push({ name, status: 'PASS', observation: await assertion() }); }
  catch (error) {
    process.exitCode = 1;
    report.results.push({ name, status: 'FAIL', reason: error.message });
  }
}

const settings = join(sourceRoot, 'research', 'ukiyoe-comparison', 'samples', 'frog-still-natural-project.json');
const settingsBytes = await readFile(settings);
const toolchainPath = join(directory, 'toolchain.json');
const run = options => command(process.execPath, [entry, '--source-root', sourceRoot, '--ffmpeg', ffmpeg, '--ffprobe', ffprobe, ...options]);
const generate = (destination, extra = [], profile = toolchainPath) => run([
  '--output', destination, '--project', settings, '--fps', '3', '--width', '120', '--height', '100',
  '--side', 'right', '--codecs', 'h264', '--mode', 'fixed', '--head', head, '--tree', tree,
  '--input-sha256', sha256(settingsBytes), '--toolchain', profile, ...extra,
]);
const numericTime = () => new Date().toISOString();

await extend('preflight fixed revision and raw input substitution', () => {
  assertInput(settingsBytes, sha256(settingsBytes));
  assert.throws(() => assertInput(Buffer.concat([settingsBytes, Buffer.from(' ')]), sha256(settingsBytes)), /FIXED_INPUT_MISMATCH/);
  return { inputBytes: settingsBytes.length, changedOnlyJSONWhitespace: true };
});

await extend('tracked geometry and lockfile substitutions and untracked input', async () => {
  const fixture = join(directory, 'fixture-worktree');
  isolatedCheckout(fixture);
  const seal = (mode, requestedHead = head, requestedTree = tree) => sealSource({
    sourceRoot: fixture, runnerRoot: fixture, mode, head: requestedHead, tree: requestedTree,
  });
  await seal('fixed');
  await assert.rejects(seal('fixed', '0'.repeat(40)), /FIXED_REVISION_MISMATCH/);
  await assert.rejects(seal('fixed', head, '0'.repeat(40)), /FIXED_REVISION_MISMATCH/);
  const geometry = 'research/ukiyoe/geometry.mjs';
  const path = join(fixture, geometry);
  const disk = await readFile(path);
  const history = command('git', ['-C', fixture, 'log', '--format=%H', '--', geometry]).trim().split(/\s+/);
  const previous = history[1];
  assert.ok(previous);
  const oldGeometry = command('git', ['-C', fixture, 'show', previous + ':' + geometry]);
  await writeFile(path, oldGeometry);
  await assert.rejects(seal('fixed'), /FIXED_WORKTREE_DIRTY/);
  const draft = await seal('draft');
  assert.equal(draft.serial.clean, false);
  assert.equal(draft.sources[geometry].sha256, sha256(oldGeometry));
  await writeFile(path, disk);

  const lock = join(fixture, 'package-lock.json');
  const savedLock = await readFile(lock);
  await writeFile(lock, Buffer.concat([savedLock, Buffer.from(' ')]));
  await assert.rejects(seal('fixed'), /FIXED_WORKTREE_DIRTY/);
  await writeFile(lock, savedLock);
  await seal('fixed');

  const untracked = join(fixture, 'research', 'ukiyoe', 'untracked-fixture.mjs');
  await writeFile(untracked, 'export const fixture = true;\n', { flag: 'wx' });
  await assert.rejects(seal('fixed'), /FIXED_WORKTREE_DIRTY/);
  return { olderGeometryCommit: previous, changedGeometryDigest: draft.sources[geometry].sha256,
    fixedAndDraftDistinguished: true, lockfileRejected: true, untrackedRejected: true, retainedSyntheticCheckout: true };
});

await extend('browser actually reads stale response and detector refuses it', async () => {
  const replacement = new Map(original.browserFiles);
  const path = '/research/ukiyoe/geometry.mjs';
  replacement.set(path, Buffer.concat([original.browserFiles.get(path), Buffer.from('\n// simulated stale resource\n')]));
  const server = await startCapture(replacement);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    const audit = await recordBrowserReads(page, server.origin, original.browserFiles);
    await page.goto(server.url);
    await page.waitForFunction(() => Boolean(window.ukiyoeComparison));
    await assert.rejects(audit(), /BROWSER_SOURCE_MISMATCH.*geometry.mjs/);
    const expected = original.browserFiles.get(path);
    assert.throws(() => assertCaptureReads(new Map([[path, expected]]), [{ path, status: 200, bytes: expected.length,
      sha256: sha256(expected), serviceWorker: true }], []), /BROWSER_SOURCE_MISMATCH/);
    return { changedActualResponse: true, serviceWorkerFlagSimulation: true };
  } finally { await browser.close(); await server.close(); }
});

await extend('two fixed real generations and environment substitutions', async () => {
  run(['--write-toolchain', toolchainPath]);
  const profile = JSON.parse(await readFile(toolchainPath, 'utf8'));
  const changes = [
    changed => { changed.dependencies['playwright-core'].sha256 = 'f'.repeat(64); },
    changed => { changed.ffmpeg.sha256 = 'f'.repeat(64); },
    changed => { changed.chromium.sha256 = 'f'.repeat(64); },
  ];
  for (const change of changes) {
    const changed = structuredClone(profile);
    change(changed);
    assert.throws(() => assertToolchain(profile, changed), /FIXED_TOOLCHAIN_MISMATCH/);
  }
  const falseProfile = join(directory, 'wrong-toolchain.json');
  const mutated = structuredClone(profile);
  mutated.dependencies['playwright-core'].sha256 = 'f'.repeat(64);
  await writeFile(falseProfile, JSON.stringify(mutated), { flag: 'wx' });
  assert.throws(() => generate(join(directory, 'should-not-render'), [], falseProfile), /FIXED_DEPENDENCY_MISMATCH/);
  const runs = [join(directory, 'render-a'), join(directory, 'render-b')];
  for (const dir of runs) generate(dir);
  const [first, second] = await Promise.all(runs.map(dir => readFile(join(dir, 'manifest.json'), 'utf8').then(JSON.parse)));
  assert.equal(first.mode, 'fixed');
  assert.equal(first.originalInput.sha256, sha256(settingsBytes));
  assert.deepEqual(first.frames.map(frame => frame.sha256), second.frames.map(frame => frame.sha256));
  assert.deepEqual(first.assets.map(asset => asset.pts), second.assets.map(asset => asset.pts));
  const sameMedia = first.assets.every((asset, i) => asset.sha256 === second.assets[i].sha256);
  const firstBytes = await readFile(join(runs[0], first.assets[0].file));
  const secondBytes = await readFile(join(runs[1], second.assets[0].file));
  assert.equal(first.assets[0].sha256, sha256(firstBytes));
  assert.equal(sameMedia, firstBytes.equals(secondBytes));
  assert.deepEqual(first.source.browserResponses, second.source.browserResponses);
  return { startedAt: first.startedAt, finishedAt: second.finishedAt, repeatability: 'same host, separate processes',
    frames: first.frameCount, pngBytesMatch: true, ptsMatch: true, mp4BytesMatch: sameMedia, bodyCount: first.source.browserResponses.length,
    toolchainCounterexample: 'profile-only browser and FFmpeg changes, and an exporter refusal for a changed dependency profile',
    independentOperator: 'NOT_TESTED', differentEnvironment: 'NOT_TESTED' };
});

await extend('changed installed dependency is rejected before Node loads it', async () => {
  const fixture = join(directory, 'tool-fixture');
  isolatedCheckout(fixture);
  const npm = createRequire(join(sourceRoot, 'package.json'));
  const playwrightRoot = dirname(npm.resolve('playwright/package.json'));
  const playwrightCoreRoot = dirname(createRequire(join(playwrightRoot, 'package.json')).resolve('playwright-core/package.json'));
  const installed = join(fixture, 'node_modules');
  await mkdir(installed);
  await cp(playwrightRoot, join(installed, 'playwright'), { recursive: true });
  await cp(playwrightCoreRoot, join(installed, 'playwright-core'), { recursive: true });
  const dependency = join(installed, 'playwright', 'index.js');
  const originalSha256 = sha256(await readFile(dependency));
  const invocation = destination => command(process.execPath, [join(fixture, 'research', 'ukiyoe-comparison', 'export.mjs'),
    '--output', join(directory, destination), '--project', settings, '--fps', '3', '--width', '120', '--height', '100',
    '--side', 'right', '--codecs', 'h264', '--ffmpeg', ffmpeg, '--ffprobe', ffprobe, '--mode', 'fixed', '--head', head,
    '--tree', tree, '--input-sha256', sha256(settingsBytes), '--toolchain', toolchainPath]);
  invocation('copied-control');
  await appendFile(dependency, '\nthrow new Error("MUTATED_DEPENDENCY_EVALUATED");\n');
  const substitutedSha256 = sha256(await readFile(dependency));
  assert.notEqual(originalSha256, substitutedSha256);
  assert.throws(() => invocation('must-not-run-dependency'), error =>
    error.stderr.includes('FIXED_DEPENDENCY_MISMATCH') && !error.stderr.includes('MUTATED_DEPENDENCY_EVALUATED'));
  return { originalSha256, substitutedSha256, sameGitTree: (await inspectGit(fixture)).tree === tree,
    replacementNotEvaluated: true, retainedSyntheticCheckout: true };
});

report.finishedAt = numericTime();
await writeFile(join(directory, 'source-seal-report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(report.results.map(({ name, status }) => ({ name, status }))));
