import { createReadStream } from 'node:fs';
import { stat, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../..');
export const gallery = '/research/ukiyoe-fourth/';
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.glb': 'model/gltf-binary', '.blend': 'application/octet-stream', '.csv': 'text/csv; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};
const readable = [
  /^\/research\/ukiyoe-fourth\/(?:index\.html|capture\.html|app\.mjs|charts\.mjs|scene\.mjs|paint\.mjs|studio\.css|README\.md|STUDY\.md|device\.html)$/,
  /^\/research\/ukiyoe-fourth\/media\/[A-Za-z0-9_-]+\.(?:png|jpg|webp|mp4|webm|json|csv|glb)$/,
  /^\/research\/ukiyoe-fourth\/paper\/(?:index\.html|viewer\.css|viewer\.js|LICENSE-Three\.js\.txt|release\/(?:wave|fuji|frog)\/[a-z.-]+\.(?:png|glb|json|blend))$/,
  /^\/research\/ukiyoe\/(?:index\.html|[A-Za-z0-9_-]+\.(?:mjs|css|md)|reference\/(?:fuji|wave)\.jpg)$/,
  /^\/research\/ukiyoe-comparison\/(?:index\.html|capture\.html|[a-z-]+\.mjs|studio\.css|README\.md|STUDY-NOTES\.md|relief\/(?:index\.html|compare\.js)|media\/[A-Za-z0-9_-]+\.(?:mp4|webm|webp|png|json))$/,
  /^\/research\/ukiyoe-motion\/edition\.mjs$/,
];

export async function startStudio({ port = 0, host = '127.0.0.1' } = {}) {
  const content = await realpath(root);
  const server = createServer(async (request, response) => {
    try {
      if (!['GET','HEAD'].includes(request.method)) { response.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
      const raw = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (raw === '/') { response.writeHead(302, { Location: gallery }).end(); return; }
      const path = raw.endsWith('/') ? raw + 'index.html' : raw;
      if (!readable.some(rule => rule.test(path))) { response.writeHead(404).end(); return; }
      const file = await realpath(resolve(content, '.' + path));
      const meta = await stat(file);
      const type = types[extname(file)];
      if (!file.startsWith(content + sep) || !meta.isFile() || !type) throw new Error('Unreadable asset.');
      const inputRange = request.headers.range;
      const match = inputRange && /^bytes=(\d*)-(\d*)$/.exec(inputRange);
      const end = match?.[1] && match[2] ? Math.min(Number(match[2]), meta.size - 1) : meta.size - 1;
      const start = match?.[1] ? Number(match[1]) : match?.[2] ? Math.max(0, meta.size - Number(match[2])) : 0;
      if (inputRange && (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(start) || start > end)) {
        response.writeHead(416, { 'Content-Range': 'bytes */' + meta.size }).end(); return;
      }
      const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 };
      if (match) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + meta.size;
      response.writeHead(match ? 206 : 200, headers);
      if (request.method === 'HEAD' || meta.size === 0) { response.end(); return; }
      const stream = createReadStream(file, { start, end });
      response.on('close', () => stream.destroy());
      stream.on('error', () => response.destroy());
      stream.pipe(response);
    } catch {
      if (!response.headersSent) response.writeHead(404);
      response.end();
    }
  });
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, host, done);
  });
  const actualPort = server.address().port;
  return { port: actualPort, url: 'http://127.0.0.1:' + actualPort + gallery,
    close: () => new Promise(done => { server.closeAllConnections(); server.close(done); }) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const lan = args.includes('--lan');
  const preview = await startStudio({ host: lan ? '0.0.0.0' : '127.0.0.1', port: 4178 });
  console.log(preview.url);
  if (lan) {
    for (const address of Object.values(networkInterfaces()).flat()) {
      if (address.family === 'IPv4' && !address.internal) console.log('LAN: http://' + address.address + ':' + preview.port + gallery);
    }
  }
  if (args.includes('--open') && !args.includes('--no-open') && !lan && process.platform === 'win32') {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', preview.url], { windowsHide: true });
  }
}
