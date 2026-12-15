import {makeSynthetic as originalSynthetic} from '/baseline/synthetic.js';
import {evaluateFormula} from '/baseline/engine.js';
import {createStage, pathData, svg} from '/baseline/stage.js';

const width = 760;
const height = 470;
const root = document.querySelector('#fixture');
const raf = () => new Promise(requestAnimationFrame);

function synthetic(count) {
  if (count !== 10000) return originalSynthetic(count);
  const prototype = originalSynthetic(5000);
  const id = 'synthetic-10000';
  const formulas = Array.from({length: count}, (_, index) => {
    const recipe = structuredClone(prototype.formulas[index % 17]);
    const row = Math.floor(index / 95);
    const start = (index % 95) * 8;
    recipe.id = 'sample-' + String(index + 1).padStart(5, '0');
    recipe.artworkId = id;
    recipe.partId = 'row-' + row;
    recipe.part = 'Group ' + (row + 1);
    recipe.name = 'Synthetic line ' + (index + 1);
    recipe.domain = [start, start + 8];
    recipe.elements[0].id = recipe.id + '-1';
    recipe.elements[0].geometry.y[1] = 13 + row * 4.2;
    return recipe;
  });
  return {...prototype, id, title: '10,000 synthetic curves', formulas};
}

const viewBox = ([x, y, w, h]) => [x, y, w, h].join(' ');
const viewOptions = (work, view) => ({
  edits: {}, graph: false, raw: false, selection: '', pins: new Set(), solo: false, overlay: false,
  count: work.formulas.length, unit: 'formula', view, dim: false, cull: true,
});
const inView = (formula, [x, y, w, h]) => {
  const [start, stop] = formula.domain;
  const centerY = formula.elements[0].geometry.y[1];
  // The amplitude, animated vertical shift, and half stroke width are 2, 1 and .55.
  return start - 4 <= x + w && stop + 4 >= x && centerY - 4 <= y + h && centerY + 4 >= y;
};
const pathFor = (element) => svg('path', {d: pathData(element.points, element.closed), fill: element.style.fill,
  stroke: element.style.stroke, 'stroke-width': element.style.width, opacity: element.style.opacity,
  'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'data-element': element.id});
const getElement = (formula, t, work) => evaluateFormula(formula, t, work).elements[0];
const applyPath = (path, points) => {
  const data = pathData(points, false);
  if (data !== path.getAttribute('d')) path.setAttribute('d', data);
};

function baseline(work, view) {
  const surface = svg('svg', {viewBox: viewBox(view)});
  const stage = createStage(surface, () => {});
  stage.reset(work);
  return {surface, formulas: work.formulas, draw: t => stage.render(work, {...viewOptions(work, view), t})};
}

function svgRegistry(work, view, cull, useWorker) {
  const surface = svg('svg', {viewBox: viewBox(view)});
  const formulas = cull ? work.formulas.filter(item => inView(item, view)) : work.formulas;
  const paths = [];
  const moving = [];
  for (const formula of formulas) {
    const node = pathFor(getElement(formula, 0, work));
    paths.push(node);
    if (formula.motion.length) moving.push({node, formula});
  }
  for (const path of paths) surface.append(path);
  if (!useWorker) return {surface, formulas, draw: (t) => {
    for (const {formula, node} of moving) applyPath(node, getElement(formula, t, work).points);
  }};
  const worker = new Worker('/worker.mjs', {type: 'module'});
  worker.postMessage({work: {...work, formulas: moving.map(({formula}) => formula)}});
  return {surface, formulas, dispose: () => worker.terminate(), draw: (time) => new Promise((done, fail) => {
    worker.onerror = fail;
    worker.onmessage = ({data: {positions, workerMs}}) => {
      const start = performance.now();
      for (const [index, {node}] of moving.entries()) {
        const offset = 18 * index;
        const points = Array.from({length: 9}, (_, i) => [positions[offset + 2 * i], positions[offset + 2 * i + 1]]);
        applyPath(node, points);
      }
      done({workerMs, mainCommitMs: performance.now() - start});
    };
    worker.postMessage({time});
  })};
}

function canvas() {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  return surface;
}

function canvasRenderer(work, view) {
  const surface = canvas();
  const ctx = surface.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  const items = work.formulas.map(formula => {
    const element = getElement(formula, 0, work);
    return {formula, style: element.style, path: new Path2D(pathData(element.points, element.closed))};
  });
  const [x, y, w, h] = view;
  const draw = (t) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(width / w, 0, 0, height / h, -x * width / w, -y * height / h);
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const {formula, style, path} of items) {
      const element = formula.motion.length ? getElement(formula, t, work) : null;
      const shape = element ? new Path2D(pathData(element.points, element.closed)) : path;
      ctx.globalAlpha = style.opacity;
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = style.width;
      ctx.stroke(shape);
    }
  };
  return {surface, formulas: work.formulas, draw};
}

function glProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, '#version 300 es\n' + source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  return program;
}

function webgl() {
  const surface = canvas();
  const gl = surface.getContext('webgl2', {alpha: true, preserveDrawingBuffer: true});
  if (!gl) throw new Error('WebGL2 unavailable');
  gl.viewport(0, 0, width, height);
  return {surface, gl};
}

function wireframe(work, view) {
  const {surface, gl} = webgl();
  const program = glProgram(gl, `
in vec2 point;
in vec4 paint;
out vec4 linePaint;
uniform vec4 viewport;
void main(){
  vec2 p=(point-viewport.xy)/viewport.zw;
  gl_Position=vec4(p.x*2.0-1.0,1.0-p.y*2.0,0,1);
  linePaint=paint;
}`, `precision mediump float; in vec4 linePaint; out vec4 color;
void main(){color=linePaint;}`);
  const moving = [];
  const floatsPerCurve = 16 * 6;
  const vertices = new Float32Array(floatsPerCurve * work.formulas.length);
  const prepare = (formula, index, t) => {
    const {points, style} = getElement(formula, t, work);
    const hex = Number.parseInt(style.stroke.slice(1), 16);
    const tint = [(hex >> 16) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255, style.opacity];
    let offset = floatsPerCurve * index;
    for (let i = 1; i < points.length; i++) {
      for (const point of [points[i - 1], points[i]]) {
        vertices.set(point, offset);
        vertices.set(tint, offset + 2);
        offset += 6;
      }
    }
  };
  work.formulas.forEach((formula, index) => {
    prepare(formula, index, 0);
    if (formula.motion.length) moving.push({formula, index});
  });
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
  for (const [name, size, offset] of [['point', 2, 0], ['paint', 4, 8]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 24, offset);
  }
  gl.uniform4fv(gl.getUniformLocation(program, 'viewport'), view);
  const draw = (t) => {
    for (const {formula, index} of moving) prepare(formula, index, t);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.LINES, 0, vertices.length / 6);
  };
  return {surface, formulas: work.formulas, draw, readPixels: () => surface.toDataURL(),
    quality: '1 px implementation-native line segments, Float32',
    dispose: () => { gl.deleteBuffer(buffer); gl.deleteProgram(program); gl.getExtension('WEBGL_lose_context')?.loseContext(); }};
}

function graphicsTexture(raster) {
  const {surface, gl} = webgl();
  const program = glProgram(gl, `
out vec2 uv;
void main(){
  float x=(gl_VertexID==0)?-1.0:3.0;
  float y=(gl_VertexID==2)?3.0:-1.0;
  if(gl_VertexID==2) x=-1.0;
  gl_Position=vec4(x,y,0,1);
  uv=vec2((x+1.0)*.5,(1.0-y)*.5);
}`, `
precision mediump float;
in vec2 uv;
out vec4 color;
uniform sampler2D artwork;
void main(){ color=texture(artwork,uv); }`);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  return {surface, draw: () => {
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, raster);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }, dispose: () => {
    gl.deleteTexture(texture);
    gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }};
}

function mixed(work, view, compositeInGL) {
  const raster = canvasRenderer(work, view);
  const web = compositeInGL ? graphicsTexture(raster.surface) : null;
  const art = web?.surface ?? raster.surface;
  const surface = document.createElement('div');
  surface.className = 'layers';
  const overlay = svg('svg', {viewBox: viewBox(view)});
  const selected = work.formulas.find(formula => formula.motion.length && inView(formula, view));
  const path = selected && pathFor(getElement(selected, 0, work));
  if (path) {
    path.setAttribute('stroke', '#542482');
    path.setAttribute('stroke-width', '1.8');
    overlay.append(path);
  }
  surface.append(art, overlay);
  const alphaParity = web ? () => {
    const reference = raster.surface.getContext('2d').getImageData(0, 0, width, height).data;
    const copy = canvas().getContext('2d');
    copy.drawImage(art, 0, 0);
    const actual = copy.getImageData(0, 0, width, height).data;
    let union = 0;
    let intersection = 0;
    for (let alpha = 3; alpha < reference.length; alpha += 4) {
      const sourcePoint = reference[alpha] >= 16;
      const targetPoint = actual[alpha] >= 16;
      if (sourcePoint || targetPoint) union++;
      if (sourcePoint && targetPoint) intersection++;
    }
    return {union, intersection, alphaMaskIou: union ? intersection / union : 0};
  } : null;
  return {surface, formulas: work.formulas, overlayId: selected?.id, readPixels: () => art.toDataURL(), dispose: web?.dispose,
    alphaParity,
    quality: compositeInGL ? 'Canvas Path2D raster sampled as a WebGL texture; selected SVG overlay' : 'Canvas Path2D; selected SVG overlay',
    draw: (t) => {
      raster.draw(t);
      web?.draw();
      if (path) applyPath(path, getElement(selected, t, work).points);
    }};
}

const renderers = {
  A: baseline,
  B: (work, view) => svgRegistry(work, view, false, false),
  C: (work, view) => svgRegistry(work, view, true, false),
  D: canvasRenderer,
  E: (work, view) => svgRegistry(work, view, false, true),
  F: wireframe,
  G: (work, view) => mixed(work, view, true),
  H: (work, view) => mixed(work, view, false),
};

async function verify(renderer, work, method) {
  let groups = 0;
  let pixelsChanged = false;
  const readPixels = renderer.readPixels ?? (renderer.surface instanceof HTMLCanvasElement ? () => renderer.surface.toDataURL() : null);
  let previous;
  let alphaMask;
  for (const t of [0, 1, 2.713]) {
    await renderer.draw(t);
    if (readPixels) {
      const image = readPixels();
      pixelsChanged ||= Boolean(previous && previous !== image);
      previous = image;
      if (renderer.alphaParity && t === 0) {
        alphaMask = renderer.alphaParity();
        if (alphaMask.alphaMaskIou < .99) throw new Error('Canvas raster and texture-output alpha coverage disagree');
      }
      if (renderer.overlayId) {
        const formula = work.formulas.find(({id}) => id === renderer.overlayId);
        const expected = getElement(formula, t, work);
        if (renderer.surface.querySelector('[data-element]').getAttribute('d') !== pathData(expected.points, false)) {
          throw new Error('Overlay did not preserve exact evaluated SVG coordinates');
        }
        groups++;
      }
    } else {
      const nodes = [...renderer.surface.querySelectorAll('[data-element]')];
      if (nodes.length !== renderer.formulas.length) throw new Error('Unexpected number of paths');
      renderer.formulas.forEach((formula, index) => {
        const node = nodes[index];
        if (method === 'A' && node.style.display === 'none') return;
        const expected = getElement(formula, t, work);
        if (node.dataset.element !== expected.id || node.getAttribute('d') !== pathData(expected.points, false)) {
          throw new Error('Order or exact SVG coordinates changed at ' + expected.id);
        }
        groups++;
      });
    }
  }
  if (readPixels && !pixelsChanged) throw new Error('Raster samples remained unchanged');
  return {exactSvgPathChecks: groups, rasterFrameChanged: readPixels ? pixelsChanged : null, ...(alphaMask && {alphaMask})};
}

window.drawFixture = {
  probe() {
    const {gl} = webgl();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const report = {range: [...gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE)],
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'UNKNOWN'};
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return report;
  },
  async run({method, count, frames, warmup, cropped}) {
    const work = synthetic(count);
    const view = cropped ? [160, 55, 380, 235] : work.viewBox;
    const start = performance.now();
    const renderer = renderers[method](work, view);
    root.replaceChildren(renderer.surface);
    try {
      await renderer.draw(0);
      const setupMs = performance.now() - start;
      await raf();
      await raf();
      const readyMs = performance.now() - start;
      const checks = await verify(renderer, work, method);
      for (let i = 0; i < warmup; i++) { await raf(); await renderer.draw(i / 30); }
      const intervals = [];
      const updates = [];
      const workerEvaluation = [];
      const workerCommit = [];
      const heap = [];
      let last;
      let first;
      let nextMemoryAt = 0;
      await window.captureMetrics('before');
      for (let index = 0; index < frames; index++) {
        const ms = await raf();
        first ??= ms;
        if (last !== undefined) intervals.push(ms - last);
        last = ms;
        const updateStart = performance.now();
        const duration = await renderer.draw(((index + 1) / 30) % work.duration);
        updates.push(performance.now() - updateStart);
        if (duration) { workerEvaluation.push(duration.workerMs); workerCommit.push(duration.mainCommitMs); }
        if (ms - first >= nextMemoryAt) {
          heap.push({ms: ms - first, usedBytes: performance.memory?.usedJSHeapSize ?? null});
          nextMemoryAt = ms - first + 1000;
        }
      }
      await window.captureMetrics('after');
      return {setupMs, readyMs, view, checks, intervals, updates, workerEvaluation, workerCommit, heap,
        formulas: work.formulas.length, candidates: renderer.formulas.length,
        moving: work.formulas.filter(formula => formula.motion.length).length,
        svgPaths: renderer.surface.querySelectorAll('[data-element]').length,
        overlayFormula: renderer.overlayId, quality: renderer.quality};
    } finally { renderer.dispose?.(); }
  },
};
