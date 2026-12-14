import {makeSynthetic} from '/baseline/synthetic.js';
import {createStage, pathData, svg} from '/baseline/stage.js';
import {evaluateFormula} from '/baseline/engine.js';

const surface = document.querySelector('#surface');
const width = 760;
const height = 470;
const raf = () => new Promise(requestAnimationFrame);
const svgOptions = (work, view) => ({
  edits: {}, graph: false, raw: false, selection: '', pins: new Set(), solo: false, overlay: false,
  count: work.formulas.length, unit: 'formula', view, dim: false,
});

function baseline(work, view, forceAll) {
  const root = svg('svg');
  const stage = createStage(root, () => {});
  stage.reset(work);
  return {root, draw: (t) => stage.render(work, {...svgOptions(work, view), t, forceAll})};
}

function intersects(formula, [x, y, w, h]) {
  const [lo, hi] = formula.domain;
  const baseline = formula.elements[0].geometry.y[1];
  // The fixed fixture has amplitude 2, shift at most 1, and stroke width 1.1.
  // Four units conservatively enclose its continuous curve and stroke.
  return lo - 4 <= x + w && hi + 4 >= x && baseline - 4 <= y + h && baseline + 4 >= y;
}

function registeredSvg(work, view, {crop = false, worker = false} = {}) {
  const root = svg('svg', {viewBox: view.join(' '), preserveAspectRatio: 'none'});
  const formulas = crop ? work.formulas.filter((formula) => intersects(formula, view)) : work.formulas;
  const animated = [];
  for (const formula of formulas) {
    const item = evaluateFormula(formula, 0, work).elements[0];
    const path = svg('path', {d: pathData(item.points, item.closed), fill: item.style.fill, stroke: item.style.stroke,
      'stroke-width': item.style.width, opacity: item.style.opacity, 'stroke-linecap': 'round',
      'stroke-linejoin': 'round', 'data-element': item.id});
    root.append(path);
    if (formula.motion.length) animated.push({formula, path});
  }
  const workerThread = worker ? new Worker('./performance-worker.mjs', {type: 'module'}) : null;
  workerThread?.postMessage({work: {...work, formulas: animated.map(({formula}) => formula)}});
  const updatePath = (element, points) => {
    const next = pathData(points, false);
    if (element.getAttribute('d') !== next) element.setAttribute('d', next);
  };
  const draw = workerThread ? (time) => new Promise((resolve, reject) => {
    workerThread.onmessage = ({data: {positions, workerMs}}) => {
      const start = performance.now();
      animated.forEach(({path}, formulaIndex) => {
        const points = Array.from({length: 9}, (_, i) => {
          const offset = formulaIndex * 18 + 2 * i;
          return [positions[offset], positions[offset + 1]];
        });
        updatePath(path, points);
      });
      resolve({workerMs, mainCommitMs: performance.now() - start});
    };
    workerThread.onerror = reject;
    workerThread.postMessage({time});
  }) : (time) => {
    for (const {formula, path} of animated) updatePath(path, evaluateFormula(formula, time, work).elements[0].points);
  };
  return {root, draw, renderedCount: formulas.length, dispose: () => workerThread?.terminate()};
}

function cachedCanvas(work, view) {
  const root = document.createElement('canvas');
  root.width = width;
  root.height = height;
  const ctx = root.getContext('2d', {alpha: true});
  const toPath = (item) => new Path2D(pathData(item.points, item.closed));
  const entries = work.formulas.map((formula) => {
    const item = evaluateFormula(formula, 0, work).elements[0];
    return {formula, item, path: toPath(item)};
  });
  const [x, y, w, h] = view;
  const draw = (t) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(width / w, 0, 0, height / h, -x * width / w, -y * height / h);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const {formula, item, path} of entries) {
      const {style} = item;
      const shape = formula.motion.length ? toPath(evaluateFormula(formula, t, work).elements[0]) : path;
      ctx.globalAlpha = style.opacity;
      if (style.fill !== 'none') { ctx.fillStyle = style.fill; ctx.fill(shape); }
      if (style.stroke !== 'none') { ctx.strokeStyle = style.stroke; ctx.lineWidth = style.width; ctx.stroke(shape); }
    }
  };
  return {root, draw, renderedCount: entries.length};
}

function linkProgram(gl) {
  const vertex = `#version 300 es
in vec2 point;
in vec4 paint;
out vec4 linePaint;
uniform vec4 viewBox;
void main() {
  vec2 normalized = (point - viewBox.xy) / viewBox.zw;
  gl_Position = vec4(normalized.x * 2.0 - 1.0, 1.0 - normalized.y * 2.0, 0.0, 1.0);
  linePaint = paint;
}`;
  const fragment = `#version 300 es
precision mediump float;
in vec4 linePaint;
out vec4 color;
void main() { color = linePaint; }`;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function webglLines(work, view) {
  const root = document.createElement('canvas');
  root.width = width;
  root.height = height;
  const gl = root.getContext('webgl2');
  if (!gl) throw new Error('WebGL2 unavailable');
  const program = linkProgram(gl);
  const rowSize = 8 * 2 * 6;
  const vertexData = new Float32Array(work.formulas.length * rowSize);
  const moving = [];
  const writeVertices = (formula, index, time) => {
    const {points, style} = evaluateFormula(formula, time, work).elements[0];
    const numeric = parseInt(style.stroke.slice(1), 16);
    const color = [(numeric >> 16) / 255, (numeric >> 8 & 255) / 255, (numeric & 255) / 255, style.opacity];
    let offset = index * rowSize;
    for (let edge = 1; edge < points.length; edge++) {
      for (const point of [points[edge - 1], points[edge]]) {
        vertexData.set(point, offset);
        vertexData.set(color, offset + 2);
        offset += 6;
      }
    }
  };
  work.formulas.forEach((formula, index) => {
    writeVertices(formula, index, 0);
    if (formula.motion.length) moving.push({formula, index});
  });
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertexData, gl.DYNAMIC_DRAW);
  for (const [name, components, offset] of [['point', 2, 0], ['paint', 4, 8]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, components, gl.FLOAT, false, 24, offset);
  }
  gl.useProgram(program);
  gl.viewport(0, 0, width, height);
  gl.uniform4fv(gl.getUniformLocation(program, 'viewBox'), view);
  gl.clearColor(0, 0, 0, 0);
  const draw = (time) => {
    for (const {formula, index} of moving) writeVertices(formula, index, time);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertexData);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.LINES, 0, vertexData.length / 6);
  };
  const dispose = () => {
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  return {root, draw, dispose, renderedCount: work.formulas.length,
    rendering: 'Float32 segments and implementation-native one-pixel lines. No stroke equivalence with SVG or Canvas.'};
}

const strategies = {
  'svg-full': (work, view) => baseline(work, view, true),
  'svg-existing': (work, view) => baseline(work, view, false),
  'svg-registered': (work, view) => registeredSvg(work, view),
  'svg-cropped': (work, view) => registeredSvg(work, view, {crop: true}),
  'svg-worker': (work, view) => registeredSvg(work, view, {worker: true}),
  'canvas-cached': cachedCanvas,
  'webgl-lines': webglLines,
};

async function validatePaths(renderer, work, view, cropped) {
  const cropAllows = (formula) => !cropped || intersects(formula, view);
  const expected = work.formulas.filter(cropAllows);
  if (renderer.root.tagName === 'CANVAS') {
    await renderer.draw(0);
    const first = renderer.root.toDataURL();
    await renderer.draw(1);
    if (first === renderer.root.toDataURL()) throw new Error('Canvas content did not change');
    return {canvasFrameChanged: true, pathOrdering: 'not instrumented', rendering: renderer.rendering ?? 'Canvas Path2D'};
  }
  const actual = [...renderer.root.querySelectorAll('[data-element]')];
  if (actual.length !== expected.length) throw new Error('Unexpected SVG path count');
  let points = 0;
  for (const t of [0, .743, 2.25, 3.972]) {
    await renderer.draw(t);
    for (let i = 0; i < expected.length; i++) {
      const item = evaluateFormula(expected[i], t, work).elements[0];
      const entry = actual[i];
      if (entry.dataset.element !== item.id || entry.getAttribute('d') !== pathData(item.points, item.closed)
        || entry.getAttribute('stroke') !== item.style.stroke || entry.getAttribute('fill') !== item.style.fill
        || Number(entry.getAttribute('stroke-width')) !== item.style.width) throw new Error('SVG geometry, order or style mismatch at ' + item.id);
      points += item.points.length;
    }
  }
  return {svgPointChecks: points, pathOrdering: 'all currently rendered IDs'};
}

function graphicsProbe() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  if (!gl) return {webgl2: false};
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const result = {webgl2: true, renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
    aliasedLineWidth: [...gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE)]};
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return result;
}

window.formulaPerformance = {graphicsProbe, run: async ({strategy, count, frames, warmup, cropped, durationMs}) => {
  const work = makeSynthetic(count);
  const view = cropped ? [160, 55, 380, 235] : work.viewBox;
  document.querySelector('#case').value = `${strategy} · ${count} · ${cropped ? 'cropped' : 'full'}`;
  const start = performance.now();
  const renderer = strategies[strategy](work, view);
  surface.replaceChildren(renderer.root);
  try {
    await renderer.draw(0);
    const setupMs = performance.now() - start;
    await raf();
    await raf();
    const readinessMs = performance.now() - start;
    const correctness = await validatePaths(renderer, work, view, strategy === 'svg-cropped');
    for (let index = 1; index <= warmup; index++) {
      await raf();
      await renderer.draw(index / 30);
    }
    const frameIntervals = [];
    const drawDurations = [];
    const workerDurations = [];
    const mainCommitDurations = [];
    const memory = [];
    let previous;
    let first;
    let nextMemory = 0;
    const usedHeap = () => performance.memory?.usedJSHeapSize ?? null;
    await window.recordMetrics('start');
    for (let index = 1; durationMs || index <= frames; index++) {
      const timestamp = await raf();
      first ??= timestamp;
      const elapsed = timestamp - first;
      if (previous !== undefined) frameIntervals.push(timestamp - previous);
      previous = timestamp;
      const drawStart = performance.now();
      const workload = await renderer.draw((index / 30) % work.duration);
      drawDurations.push(performance.now() - drawStart);
      if (workload) { workerDurations.push(workload.workerMs); mainCommitDurations.push(workload.mainCommitMs); }
      if (elapsed >= nextMemory) {
        memory.push({atMs: elapsed, jsUsedHeapBytes: usedHeap()});
        nextMemory = elapsed + 1000;
      }
      if (durationMs && elapsed >= durationMs) break;
    }
    await window.recordMetrics('finish');
    return {count, strategy, view, expectedMotion: work.formulas.filter(({motion}) => motion.length).length,
      renderedCount: renderer.renderedCount ?? count, setupMs, readinessMs, correctness, observedMs: previous - first,
      frameIntervals, drawDurations, workerDurations, mainCommitDurations, memory,
      svgNodes: renderer.root.querySelectorAll('[data-element]').length, lastJsUsedHeapBytes: usedHeap()};
  } finally {
    renderer.dispose?.();
  }
}};
