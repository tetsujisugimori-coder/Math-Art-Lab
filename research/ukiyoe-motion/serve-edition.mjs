import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(dirname(fileURLToPath(import.meta.url)));
await stat(join(root, 'edition-pin.json'));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.webm': 'video/webm', '.mp4': 'video/mp4', '.md': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.json': 'application/json' };
const allowed = /^(?:index\.html|studio\.js|edition-pin\.json|README\.md|ACCEPTANCE\.md|STUDY\.md|(?:reference|films|print\/evidence|bench\/evidence)\/[\w.-]+)$/;
const server = createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
  try {
    const name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname.slice(1)) || 'index.html';
    if (!allowed.test(name) || !mime[extname(name)]) throw new Error('Not in edition.');
    const file = await realpath(join(root, name));
    if (!file.startsWith(root + sep)) throw new Error('Outside edition.');
    const info = await stat(file);
    if (!info.isFile()) throw new Error('Not in edition.');
    const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
    const start = match ? Number(match[1]) : 0;
    const end = match?.[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1;
    if (request.headers.range && (!match || start > end || start >= info.size)) {
      response.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end();
      return;
    }
    const headers = { 'Content-Type': mime[extname(name)], 'Content-Length': Math.max(0, end - start + 1),
      'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (match) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + info.size;
    response.writeHead(match ? 206 : 200, headers);
    if (request.method === 'HEAD' || !info.size) response.end();
    else {
      const input = createReadStream(file, { start, end });
      input.on('error', () => response.destroy());
      response.on('close', () => input.destroy());
      input.pipe(response);
    }
  } catch {
    if (!response.headersSent) response.writeHead(404);
    response.end();
  }
});
server.listen(4178, '0.0.0.0', () => {
  console.log('Use the address below from the same home Wi-Fi. Close this window after the test.');
  console.log('http://127.0.0.1:4178');
  for (const address of Object.values(networkInterfaces()).flat()) {
    if (address.family === 'IPv4' && !address.internal) console.log('http://' + address.address + ':4178');
  }
});
