import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {hostname,platform,release} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [output] = process.argv.slice(2);
if (!output) throw new Error('Pass a fresh evidence directory.');
const available = ['main-canvas','cpu-vertices','worker-coordinates','worker-offscreen','vertex-direct','cpu-raster',
  'worker-offscreen-webgl','worker-offscreen-vertex'];
const methods = (process.env.FORMULA_METHODS?.split(',') ?? available);
const counts = (process.env.FORMULA_COUNTS ?? '100,500,1000,5000,10000').split(',').map(Number);
const ratios = (process.env.FORMULA_DPRS ?? '1,2').split(',').map(Number);
const frames = Number(process.env.FORMULA_FRAMES ?? 32);
const args = JSON.parse(process.env.FORMULA_CHROMIUM_ARGS ?? '[]');
const expectedDevice = process.env.FORMULA_GPU_EXPECT;
const channel = process.env.FORMULA_CHROMIUM_CHANNEL;
const power = process.env.FORMULA_GPU_POWER ?? 'default';
assert.ok(counts.every((x) => [100,500,1000,5000,10000].includes(x)) && ratios.every((ratio) => [1,2,3].includes(ratio)));
assert.ok(Number.isInteger(frames) && frames >= 8 && frames <= 480 && methods.every((method) => available.includes(method)));
assert.ok(Array.isArray(args) && ['default','low-power','high-performance'].includes(power));
await mkdir(output,{recursive:true});

const base = new URL('../formula-analysis-phase4/',import.meta.url);
const kernel = await readFile(new URL('render-kernel.mjs',base),'utf8');
const browserSource = await readFile(new URL('render-browser.mjs',base),'utf8');
const legacyWorker = await readFile(new URL('render-worker.mjs',base),'utf8');
const studyBrowser = await readFile(new URL('bench-gpu-browser.mjs',import.meta.url),'utf8');
const studyWorker = await readFile(new URL('bench-gpu-worker.mjs',import.meta.url),'utf8');
const glIdentity = `\nexport function glIdentity(gl) {
  const detail = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = detail ? gl.getParameter(detail.UNMASKED_RENDERER_WEBGL) : null;
  const vendor = detail ? gl.getParameter(detail.UNMASKED_VENDOR_WEBGL) : null;
  return {renderer,vendor,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight};
}\nexport {captureInk,vertexRenderer};\n`;
const powerOptions = JSON.stringify({powerPreference:power});
const wiredBrowser = browserSource.replace('alpha:true, antialias:false, preserveDrawingBuffer:true',
  `alpha:true, antialias:false, preserveDrawingBuffer:true, powerPreference:${JSON.stringify(power)}`)
  .replace(/getContext\('webgl2'\);\r?\n  const details/,`getContext('webgl2',${powerOptions});\n  const details`) + glIdentity;
const wiredLegacyWorker = legacyWorker.replace("getContext('webgl2')",`getContext('webgl2',${powerOptions})`);

const server = createServer((request,response) => {
  const parts = (request.url ?? '').split('/');
  const dpr = Number(parts[1]);
  if (!ratios.includes(dpr)) { response.writeHead(404).end(); return; }
  const width = 960*dpr, height = 540*dpr;
  const filename = parts[2] ?? '';
  if (!filename) {
    response.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(`<!doctype html><meta charset="utf-8"><title>DPR rendering study</title>
      <style>canvas{width:960px;height:540px}</style><canvas width="${width}" height="${height}"></canvas>
      <script type="module">import * as fixture from './bench-gpu-browser.mjs'; globalThis.fixture=fixture;</script>`);
    return;
  }
  const modules = {'bench-gpu-browser.mjs':studyBrowser,'bench-gpu-worker.mjs':studyWorker,'render-browser.mjs':wiredBrowser,
    'render-worker.mjs':wiredLegacyWorker,'render-kernel.mjs':kernel.replace('WIDTH = 960;',`WIDTH = ${width};`).replace('HEIGHT = 540;',`HEIGHT = ${height};`)};
  if (!Object.hasOwn(modules,filename)) { response.writeHead(404).end(); return; }
  response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end(modules[filename]);
});
await new Promise((done) => server.listen(0,'127.0.0.1',done));
const report = {startedAt:new Date().toISOString(),hostname:hostname(),node:process.version,platform:platform(),os:release(),
  settings:{counts,ratios,methods,frames,args,channel,power,expectedDevice},capabilities:[],cases:[]};
let browser;
const url = 'http://127.0.0.1:'+server.address().port;
const description = (items) => {
  const values = items.filter((item) => typeof item === 'number').sort((a,b) => a-b);
  return values.length ? {n:values.length,p50:values[Math.ceil(values.length*.5)-1],p95:values[Math.ceil(values.length*.95)-1],max:values.at(-1)} : null;
};
try {
  browser = await chromium.launch({channel,args,headless:process.env.FORMULA_HEADFUL !== '1'});
  report.chromium = browser.version();
  for (const dpr of ratios) {
    const options = {viewport:{width:1000,height:580},deviceScaleFactor:dpr};
    const probe = await browser.newPage(options);
    await probe.goto(`${url}/${dpr}/`);
    await probe.waitForFunction(() => Boolean(globalThis.fixture));
    const capabilities = await probe.evaluate(() => fixture.capabilities());
    const info = {dpr,capabilities,status:'PASS'};
    report.capabilities.push(info);
    if (expectedDevice && !capabilities.renderer?.toLowerCase().includes(expectedDevice.toLowerCase())) {
      info.status = 'SKIP'; info.reason = 'Browser renderer did not identify '+expectedDevice;
    } else if (capabilities.webGL2) {
      try { info.parity = await probe.evaluate(() => fixture.verifyCoordinates()); }
      catch (error) { info.status='FAIL'; info.reason=error.message; process.exitCode = 1; }
    }
    await probe.close();
    if (info.status === 'SKIP') continue;
    for (const count of counts) {
      const shift = (counts.indexOf(count)+dpr-1)%methods.length;
      for (const method of [...methods.slice(shift),...methods.slice(0,shift)]) {
        const item = {dpr,count,method,status:'FAIL',startedAt:new Date().toISOString(),errors:[]};
        report.cases.push(item);
        const inWorker = method.startsWith('worker-offscreen');
        const gl = !['main-canvas','worker-offscreen'].includes(method);
        if ((gl && !capabilities.webGL2) || (inWorker && !capabilities.transferableCanvas) ||
          (inWorker && gl && !capabilities.inWorker.offscreenWebGL2) || (inWorker && !gl && !capabilities.inWorker.offscreen2d)) {
          item.status = 'NOT_TESTED'; item.reason = 'Required WebGL2/OffscreenCanvas capability unavailable'; continue;
        }
        const page = await browser.newPage(options);
        page.on('pageerror',(error) => { item.errors.push(error.message); });
        let cdp;
        try {
          await page.goto(`${url}/${dpr}/`);
          await page.waitForFunction(() => Boolean(globalThis.fixture));
          cdp = await page.context().newCDPSession(page);
          await cdp.send('Performance.enable');
          const observeMetrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics
            .filter(({name}) => ['TaskDuration','ScriptDuration','JSHeapUsedSize'].includes(name)).map(({name,value}) => [name,value]));
          item.pageMetricsBefore = await observeMetrics();
          const {records,...summary} = await page.evaluate((config) => fixture.run(config),{method,count,frames});
          item.pageMetricsAfter = await observeMetrics();
          assert.equal(records.length,frames);
          assert.deepEqual(item.errors,[]);
          Object.assign(item,summary,{rAF:description(records.map(({rafMs}) => rafMs)),
            route:description(records.map(({routeReturnMs}) => routeReturnMs)),worker:description(records.map(({workerMs}) => workerMs))});
          item.status = 'PASS';
          if (expectedDevice && summary.workerDriver && !summary.workerDriver.renderer?.toLowerCase().includes(expectedDevice.toLowerCase())) {
            item.status = 'NOT_TESTED'; item.reason = 'Worker renderer did not identify '+expectedDevice;
          }
          item.raw = `gpu-${dpr}-${count}-${method}.jsonl`;
          await writeFile(join(output,item.raw),records.map((frame) => JSON.stringify(frame)).join('\n')+'\n',{flag:'wx'});
          console.log(JSON.stringify({dpr,count,method,status:item.status,p95:item.rAF.p95,routeP95:item.route.p95,renderer:item.workerDriver?.renderer}));
        } catch (error) { item.errors.push(error.stack); item.status = 'FAIL'; process.exitCode = 1; }
        finally { item.completedAt = new Date().toISOString(); await cdp?.detach(); await page.close(); }
      }
      await writeFile(join(output,'bench-gpu.json'),JSON.stringify(report,null,2));
    }
  }
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
  report.completedAt = new Date().toISOString();
  await writeFile(join(output,'bench-gpu.json'),JSON.stringify(report,null,2));
}
