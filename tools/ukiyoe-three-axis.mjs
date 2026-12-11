import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright';

const output = resolve(process.argv[2] ?? 'test-results/ukiyoe-three-axis');
await mkdir(output);
const sources = new Map();
for (const filename of ['geometry.mjs', 'landscapes.mjs']) {
  sources.set('/' + filename, await readFile(resolve('research/ukiyoe', filename)));
}
for (const filename of ['three.module.js', 'three.core.js']) {
  sources.set('/' + filename, await readFile(resolve('node_modules/three/build', filename)));
}
const server = createServer((request, response) => {
  if (request.url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Wave geometry control</title>');
  } else if (sources.has(request.url)) {
    response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(sources.get(request.url));
  } else response.writeHead(404).end();
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const target = 'http://127.0.0.1:' + server.address().port;
const rows = [];
try {
  for (const driver of [chromium, webkit]) {
    const engine = driver.name();
    const args = engine === 'chromium' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [];
    const browser = await driver.launch({ timeout: 8000, args });
    try {
      const page = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: 1 });
      await page.goto(target, { timeout: 8000 });
      const result = await page.evaluate(async () => {
        const [{ buildScene, WIDTH, HEIGHT }, { wave }, THREE] = await Promise.all([
          import('/geometry.mjs'), import('/landscapes.mjs'), import('/three.module.js'),
        ]);
        const canvas = document.createElement('canvas');
        document.body.append(canvas);
        let renderer;
        try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); }
        catch (error) { return { status: 'UNKNOWN', reason: error.message, library: THREE.REVISION }; }
        renderer.setSize(821, 508, false);
        renderer.setClearColor('#f5ecd7');
        const camera = new THREE.OrthographicCamera(0, WIDTH, 0, -HEIGHT, .1, 2);
        camera.position.z = 1;
        const gl = renderer.getContext();
        const extension = gl.getExtension('WEBGL_debug_renderer_info');
        const contextDescription = extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        const measure = [];
        function draw(setting) {
          const start = performance.now();
          const source = buildScene(wave, { level: setting.level, time: setting.phase });
          const scene = new THREE.Scene();
          let renderOrder = 0, strokeOmissions = 0, elements = 0, vertices = 0;
          for (const layer of source) for (const part of layer.shapes) {
            vertices += part.points.length;
            if (part.points.length < 2) continue;
            const polyline = part.points.map(([x, y]) => new THREE.Vector3(x, -y, 0));
            if (part.fill !== 'none' && part.points.length >= 3) {
              const geometry = new THREE.ShapeGeometry(new THREE.Shape(polyline.map(p => new THREE.Vector2(p.x, p.y))));
              const material = new THREE.MeshBasicMaterial({ color: part.fill, opacity: part.opacity,
                depthTest: false, transparent: true, side: THREE.DoubleSide });
              const mesh = new THREE.Mesh(geometry, material);
              mesh.renderOrder = renderOrder++;
              scene.add(mesh);
              elements += 1;
            }
            if (part.stroke !== 'none') {
              // This flat prototype uses the line material's default width of one pixel.
              if (part.width !== 1) strokeOmissions += 1;
              if (part.closed) polyline.push(polyline[0]);
              const shape = new THREE.Line(new THREE.BufferGeometry().setFromPoints(polyline),
                new THREE.LineBasicMaterial({ color: part.stroke, opacity: part.opacity, depthTest: false, transparent: true }));
              shape.renderOrder = renderOrder++;
              scene.add(shape);
              elements += 1;
            }
          }
          renderer.render(scene, camera);
          const submission = performance.now() - start;
          const readStart = performance.now();
          const uri = canvas.toDataURL();
          const readback = performance.now() - readStart;
          for (const object of scene.children) { object.geometry.dispose(); object.material.dispose(); }
          return { ...setting, submissionMs: submission, readbackMs: readback, elements, vertices, strokeOmissions, uri };
        }
        for (const level of [1, 3]) {
          const times = [];
          let png;
          let elements, vertices, strokeOmissions;
          for (const phase of [.16, .26, .36, .46, .56, .66]) {
            await new Promise(done => requestAnimationFrame(done));
            const frame = draw({ level, phase });
            const { uri, ...observation } = frame;
            if (phase === .36) { png = uri; ({ elements, vertices, strokeOmissions } = frame); }
            times.push(observation);
          }
          measure.push({ level, times, png, elements, vertices, strokeOmissions });
        }
        renderer.dispose();
        return { status: 'PASS', contextDescription, library: THREE.REVISION, measure };
      });
      for (const row of result.measure ?? []) {
        const bytes = Buffer.from(row.png.split(',')[1], 'base64');
        await writeFile(resolve(output, `${engine}-three-${row.level}.png`), bytes, { flag: 'wx' });
        row.fixedFrameSha256 = createHash('sha256').update(bytes).digest('hex');
        delete row.png;
      }
      rows.push({ engine, browser: browser.version(), flags: args, ...result });
    } finally { await browser.close(); }
  }
} finally {
  server.closeAllConnections();
  await new Promise(done => server.close(done));
  await writeFile(resolve(output, 'three-axis.json'), JSON.stringify({ measuredAt: new Date().toISOString(),
    limit: 'same parametric source points, flat tessellation and fixed one-pixel strokes; rebuild cost and readback split; no claim of visual parity or hardware display throughput',
    rows }, null, 2) + '\n', { flag: 'wx' });
}
console.log(JSON.stringify(rows.map(({ measure, ...row }) => ({ ...row,
  sampleSizes: measure?.map(sample => [sample.level, sample.vertices, sample.strokeOmissions]) }))));
