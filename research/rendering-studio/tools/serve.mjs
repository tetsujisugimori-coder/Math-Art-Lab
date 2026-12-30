import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';

const root = fileURLToPath(new URL('../',import.meta.url));
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.mp4':'video/mp4', '.webm':'video/webm', '.md':'text/plain; charset=utf-8' };

export async function serve({host='127.0.0.1',port=0,folder=root} = {}) {
  const base = resolve(folder);
  const server = createServer(async (req,res)=>{
    try {
      const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const name = resolve(base,`.${path==='/'?'/index.html':path}`);
      if (!name.startsWith(base+sep)) {res.writeHead(403).end(); return;}
      const {size} = await stat(name);
      const type = mime[extname(name)] ?? 'application/octet-stream';
      if (['.mp4','.webm'].includes(extname(name))) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
        if (match) {
          const start = +match[1], end = match[2] ? Math.min(+match[2],size-1) : size-1;
          if (start > end || start >= size) {res.writeHead(416,{'Content-Range':`bytes */${size}`}).end(); return;}
          res.writeHead(206,{'Content-Type':type,'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1});
          if (req.method==='HEAD') res.end(); else createReadStream(name,{start,end}).pipe(res);
          return;
        }
        res.writeHead(200,{'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':size});
        if (req.method==='HEAD') res.end(); else createReadStream(name).pipe(res);
        return;
      }
      res.writeHead(200,{'Content-Type':type});
      res.end(req.method==='HEAD' ? undefined : await readFile(name));
    } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
  });
  await new Promise((yes,no)=>{server.once('error',no); server.listen(port,host,yes);});
  return {server,url:`http://${host}:${server.address().port}`};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.argv[2] ?? '127.0.0.1';
  const port = Number(process.argv[3] ?? 4176);
  const {url} = await serve({host,port});
  console.log(url);
  if (host === '0.0.0.0') for (const entry of Object.values(networkInterfaces()).flat()) {
    if (entry?.family === 'IPv4' && !entry.internal) console.log(`iPhone: http://${entry.address}:${port}/iphone.html`);
  }
}
