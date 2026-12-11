import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { access, readFile, readdir, realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { basename, delimiter, dirname, join, relative, resolve, sep } from 'node:path';
import { once } from 'node:events';

const capture = '/research/ukiyoe-comparison/capture.html';
export const browserPaths = [
  capture, '/research/ukiyoe-comparison/project.mjs', '/research/ukiyoe-comparison/render.mjs',
  '/research/ukiyoe/geometry.mjs', '/research/ukiyoe/animals.mjs',
  '/research/ukiyoe/landscapes.mjs', '/research/ukiyoe/render.mjs',
];
const revision = /^[0-9a-f]{40}$/;
const digest = /^[0-9a-f]{64}$/;

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function git(root, ...args) {
  return execFileSync('git', ['-C', root, ...args], { windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
}

export async function inspectGit(root) {
  const top = git(root, 'rev-parse', '--show-toplevel').toString('utf8').trim();
  if (await realpath(top) !== await realpath(root)) throw new Error('Source root must be the Git worktree root.');
  const [head, tree] = git(root, 'log', '-1', '--format=%H %T').toString('ascii').trim().split(' ');
  if (![head, tree].every(value => revision.test(value))) throw new Error('Cannot identify HEAD and tree.');
  const status = git(root, 'status', '--porcelain=v1', '-z', '--untracked-files=all').toString('utf8').split('\0').filter(Boolean);
  return { head, tree, status, clean: status.length === 0 };
}

export function assertFixedGit(observed, head, tree) {
  if (!revision.test(head) || !revision.test(tree) || observed.head !== head || observed.tree !== tree) {
    throw new Error('FIXED_REVISION_MISMATCH: requested HEAD/tree differs.');
  }
  if (!observed.clean) throw new Error('FIXED_WORKTREE_DIRTY: tracked or untracked changes were found.');
}

export function assertInput(bytes, expected) {
  if (!digest.test(expected) || sha256(bytes) !== expected) throw new Error('FIXED_INPUT_MISMATCH: original input SHA-256 differs.');
}

export async function sealSource({ sourceRoot, runnerRoot, mode, head, tree }) {
  const serial = await inspectGit(sourceRoot);
  const runner = (await realpath(runnerRoot) === await realpath(sourceRoot)) ? serial : await inspectGit(runnerRoot);
  if (mode === 'fixed') {
    if (runner !== serial) throw new Error('FIXED_RUNNER_MISMATCH: exporter and source must use the same checkout.');
    assertFixedGit(serial, head, tree);
  }
  const fixed = mode === 'fixed';
  const browserFiles = new Map();
  const sources = {};
  for (const url of browserPaths) {
    const root = url.startsWith('/research/ukiyoe-comparison/') ? runnerRoot : sourceRoot;
    const relativePath = url.slice(1);
    const disk = await readFile(join(root, relativePath));
    const buffer = fixed ? git(root, 'show', head + ':' + relativePath) : disk;
    if (fixed && !disk.equals(buffer) && disk.toString('utf8').replaceAll('\r\n', '\n') !== buffer.toString('utf8')) {
      throw new Error('FIXED_DISK_SOURCE_MISMATCH: ' + relativePath);
    }
    browserFiles.set(url, buffer);
    sources[relativePath] = { bytes: buffer.length, sha256: sha256(buffer), diskSha256: sha256(disk),
      origin: fixed ? 'git-blob' : 'worktree-snapshot' };
  }
  const diskLock = await readFile(join(sourceRoot, 'package-lock.json'));
  const normalizedLockfile = Buffer.from(diskLock.toString('utf8').replaceAll('\r\n', '\n'), 'utf8');
  const lockfile = fixed ? git(sourceRoot, 'show', head + ':package-lock.json') : normalizedLockfile;
  const runnerFiles = {};
  for (const name of ['export.mjs', 'source-seal.mjs']) {
    const relativePath = 'research/ukiyoe-comparison/' + name;
    const disk = await readFile(join(runnerRoot, relativePath));
    const blob = fixed ? git(runnerRoot, 'show', head + ':' + relativePath) : disk;
    if (fixed && !disk.equals(blob) && disk.toString('utf8').replaceAll('\r\n', '\n') !== blob.toString('utf8')) {
      throw new Error('FIXED_DISK_RUNNER_MISMATCH: ' + relativePath);
    }
    runnerFiles[relativePath] = { bytes: disk.length, sha256: sha256(disk), gitSha256: fixed ? sha256(blob) : null };
  }
  if (fixed && !normalizedLockfile.equals(lockfile)) throw new Error('FIXED_LOCKFILE_MISMATCH');
  return { serial, runner, browserFiles, sources, runnerFiles, lockfile, diskLockSha256: sha256(diskLock) };
}

async function identify(file) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const part of createReadStream(file)) { hash.update(part); bytes += part.length; }
  return { file: basename(file), sha256: hash.digest('hex'), bytes };
}

export async function executable(command) {
  const pathParts = command.includes('/') || command.includes('\\') || /^[A-Za-z]:/.test(command);
  const search = pathParts ? [resolve(command)] : (process.env.PATH ?? '').split(delimiter)
    .filter(Boolean).flatMap(directory => [join(directory, command),
      ...(process.platform === 'win32' && !/\.exe$/i.test(command) ? [join(directory, command + '.exe')] : [])]);
  for (const candidate of search) {
    try {
      await access(candidate, constants.X_OK);
      if ((await stat(candidate)).isFile()) return realpath(candidate);
    } catch { /* Try the next entry. */ }
  }
  throw new Error('Executable is unavailable: ' + basename(command));
}

async function packageFiles(root) {
  const snapshot = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.name === '.local-browsers' || entry.name === 'node_modules') continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) snapshot.push([relative(root, path).split(sep).join('/'), (await identify(path)).sha256]);
      else throw new Error('Unsupported entry in Playwright package.');
    }
  }
  await visit(root);
  snapshot.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return { files: snapshot.length, sha256: sha256(JSON.stringify(snapshot)) };
}

export async function inspectDependencies(require, lockfile) {
  const lock = JSON.parse(lockfile);
  const dependencies = {};
  const playwrightPackage = require.resolve('playwright/package.json');
  const playwrightRequire = createRequire(playwrightPackage);
  for (const name of ['playwright', 'playwright-core']) {
    const filename = name === 'playwright' ? playwrightPackage : playwrightRequire.resolve(name + '/package.json');
    const installed = JSON.parse(await readFile(filename));
    const declared = lock.packages?.['node_modules/' + name];
    dependencies[name] = { installedVersion: installed.version, lockVersion: declared?.version ?? null,
      integrity: declared?.integrity ?? null, ...await packageFiles(dirname(filename)) };
  }
  return dependencies;
}

export async function toolchain({ require, chromium, ffmpeg, ffprobe, lockfile, command }) {
  const dependencies = await inspectDependencies(require, lockfile);
  const binaries = { chromium: await executable(chromium.executablePath()), ffmpeg: await executable(ffmpeg), ffprobe: await executable(ffprobe) };
  const info = {
    schema: 'ukiyoe-export-toolchain/1',
    node: { version: process.version, ...await identify(process.execPath) },
    platform: process.platform, architecture: process.arch,
    lockfile: { bytes: lockfile.length, sha256: sha256(lockfile) },
    dependencies,
    chromium: await identify(binaries.chromium),
    ffmpeg: { banner: (await command(binaries.ffmpeg, ['-version'])).split('\n')[0].trim(), ...await identify(binaries.ffmpeg) },
    ffprobe: { banner: (await command(binaries.ffprobe, ['-version'])).split('\n')[0].trim(), ...await identify(binaries.ffprobe) },
  };
  return { info, binaries };
}

function same(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) && same(left[key], right[key]));
}

export function assertDependencies(actual, expected) {
  if (Object.values(actual).some(value => value.installedVersion !== value.lockVersion) || !same(actual, expected)) {
    throw new Error('FIXED_DEPENDENCY_MISMATCH: installed Playwright package tree differs.');
  }
}

export function assertToolchain(actual, expected) {
  if (Object.values(actual.dependencies).some(value => value.installedVersion !== value.lockVersion) || !same(actual, expected)) {
    throw new Error('FIXED_TOOLCHAIN_MISMATCH: installed dependencies, lockfile, or executable identity differs.');
  }
}

export async function startCapture(files) {
  const server = createServer((request, response) => {
    const bytes = files.get(request.url);
    if (request.method !== 'GET' || !bytes) { response.writeHead(404).end(); return; }
    response.writeHead(200, {
      'Content-Type': request.url.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store', 'Content-Length': bytes.length, 'X-Content-Type-Options': 'nosniff',
    });
    response.end(bytes);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  return { origin, url: origin + capture, close: () => new Promise(resolve => server.close(resolve)) };
}

export function assertCaptureReads(pending, reads, blocked) {
  if (blocked.length) throw new Error('BROWSER_UNDECLARED_SOURCE: ' + blocked[0]);
  for (const [url, bytes] of pending) {
    const observed = reads.filter(read => read.path === url);
    if (observed.length !== 1 || observed[0].status !== 200 || observed[0].serviceWorker ||
        observed[0].bytes !== bytes.length || observed[0].sha256 !== sha256(bytes)) {
      throw new Error('BROWSER_SOURCE_MISMATCH: ' + url);
    }
  }
}

export async function recordBrowserReads(page, origin, files) {
  const readings = [];
  const requests = [];
  const blocked = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && files.has(url.pathname) && !url.search) return route.continue();
    // A favicon has no role in the capture.
    if (!(url.origin === origin && url.pathname === '/favicon.ico')) blocked.push(url.pathname);
    return route.abort();
  });
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin !== origin || !files.has(url.pathname)) return;
    requests.push(response.body().then(bytes => readings.push({ path: url.pathname, status: response.status(),
      serviceWorker: response.fromServiceWorker(), bytes: bytes.length, sha256: sha256(bytes) })).catch(() => {
      readings.push({ path: url.pathname, status: response.status(), reason: 'response-body-unavailable' });
    }));
  });
  return async () => {
    await Promise.all(requests);
    assertCaptureReads(files, readings, blocked);
    return readings.sort((a, b) => a.path.localeCompare(b.path));
  };
}
