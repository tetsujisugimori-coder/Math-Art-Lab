import { createReadStream } from 'node:fs';
import { execFile } from 'node:child_process';
import { stat, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const galleryPath = '/research/ukiyoe-comparison/';
const legacyPath = '/research/ukiyoe/';
const sourceFiles = new Set(['geometry.mjs', 'landscapes.mjs', 'animals.mjs', 'render.mjs',
  'catalog.mjs', 'people.mjs', 'reference/fuji.jpg', 'reference/wave.jpg']);
const galleryFiles = new Set(['index.html', 'capture.html', 'app.mjs', 'project.mjs', 'render.mjs', 'records.mjs', 'record-store.mjs', 'device.mjs', 'studio.css']);
const mime = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.webp': 'image/webp', '.json': 'application/json',
  '.md': 'text/plain; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

async function sendFile(request, response, root, name) {
  const actualRoot = await realpath(root);
  const file = await realpath(join(actualRoot, name));
  if (!file.startsWith(actualRoot + sep)) throw new Error('Scope mismatch');
  const details = await stat(file);
  if (!details.isFile()) throw new Error('Missing file');
  const size = details.size;
  const headers = { 'Content-Type': mime[extname(file)], 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes' };
  let start = 0, end = size - 1, status = 200;
  const requested = request.headers.range;
  if (requested !== undefined) {
    // Local MP4 and WebM need single byte-range requests for seek and playback.
    const match = /^bytes=(\d*)-(\d*)$/.exec(requested);
    if (!match || !(match[1] || match[2]) || size === 0) {
      response.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
      return;
    }
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
    if (start > end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
      response.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
      return;
    }
    status = 206;
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
  }
  response.writeHead(status, { ...headers, 'Content-Length': end - start + 1 });
  if (request.method === 'HEAD' || size === 0) response.end();
  else {
    const stream = createReadStream(file, { start, end });
    stream.on('error', () => response.destroy());
    response.on('close', () => stream.destroy());
    stream.pipe(response);
  }
}

export async function startPreview({ sourceRoot = resolve(here, '../..'), mediaRoot = join(here, 'media'),
  host = '127.0.0.1', port = 0 } = {}) {
  const legacy = join(sourceRoot, 'research', 'ukiyoe');
  await stat(join(legacy, 'geometry.mjs'));
  const server = createServer(async (request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      if (path === '/') {
        response.writeHead(302, { Location: galleryPath }).end();
        return;
      }
      if (path.startsWith(legacyPath) && sourceFiles.has(path.slice(legacyPath.length))) {
        await sendFile(request, response, legacy, path.slice(legacyPath.length));
        return;
      }
      if (path === '/research/ukiyoe-motion/edition.mjs') {
        await sendFile(request, response, join(sourceRoot, 'research', 'ukiyoe-motion'), 'edition.mjs');
        return;
      }
      if (path.startsWith(galleryPath)) {
        const name = path.slice(galleryPath.length) || 'index.html';
        if (galleryFiles.has(name) || ['README.md', 'STUDY-NOTES.md', 'relief/index.html', 'relief/compare.js'].includes(name)) {
          await sendFile(request, response, here, name);
          return;
        }
        const media = /^media\/([a-zA-Z0-9_-]+\.(mp4|webm|webp|png|json))$/.exec(name);
        if (media) {
          await sendFile(request, response, mediaRoot, media[1]);
          return;
        }
      }
      response.writeHead(404).end();
    } catch {
      if (!response.headersSent) response.writeHead(404);
      response.end();
    }
  });
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, host, () => {
      server.removeListener('error', fail);
      done();
    });
  });
  const url = 'http://127.0.0.1:' + server.address().port;
  return { url, galleryUrl: url + galleryPath, port: server.address().port,
    close: () => new Promise((done, fail) => server.close(error => error ? fail(error) : done())) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { values } = parseArgs({
    options: { 'source-root': { type: 'string' }, 'media-root': { type: 'string' },
      port: { type: 'string', default: '4177' }, lan: { type: 'boolean' }, open: { type: 'boolean' } },
  });
  const preview = await startPreview({ sourceRoot: values['source-root'], mediaRoot: values['media-root'],
    host: values.lan ? '0.0.0.0' : '127.0.0.1', port: Number(values.port) });
  console.log(preview.galleryUrl);
  if (values.open && process.platform === 'win32') {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', preview.galleryUrl], { windowsHide: true }, error => {
      if (error) console.log('Open the URL shown above in a browser.');
    });
  }
  if (values.lan) {
    for (const addr of Object.values(networkInterfaces()).flat()) {
      if (addr.family === 'IPv4' && !addr.internal) console.log('LAN: http://' + addr.address + ':' + preview.port + galleryPath);
    }
  }
}
