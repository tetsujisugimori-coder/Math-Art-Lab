import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg' };
const root = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

export async function startPreview() {
  const server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      if (!/^\/research\/ukiyoe(?:-motion)?\//.test(path)) throw new Error('Unlisted route');
      const filename = resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
      const allowed = ['ukiyoe', 'ukiyoe-motion'].some((directory) => filename.startsWith(resolve(root, 'research', directory) + sep));
      if (!allowed || !mime[extname(filename)]) throw new Error('Unlisted file');
      const details = await stat(filename);
      if (!details.isFile()) throw new Error('File missing');
      response.writeHead(200, { 'Content-Type': mime[extname(filename)], 'Content-Length': details.size, 'Cache-Control': 'no-store' });
      createReadStream(filename).pipe(response);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done, fail) => {
    server.on('error', fail);
    server.listen(0, '127.0.0.1', done);
  });
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise((done) => server.close(done)),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await startPreview();
  console.log(server.url + '/research/ukiyoe-motion/print/');
}
