import { buildScene } from '../../ukiyoe/geometry.mjs';
import { wave } from '../../ukiyoe/landscapes.mjs';
import { paintCanvas, sceneStats, svgScene } from '../../ukiyoe/render.mjs';

const surface = document.getElementById('surface');
const probe = document.getElementById('probe');
const frame = () => new Promise((done) => requestAnimationFrame(done));
const round = (value) => Number(value.toFixed(2));
let backingCanvas;
let prepared;
let input;

probe.addEventListener('click', (event) => {
  const received = performance.now();
  const dispatch = Number.isFinite(event.timeStamp) && event.timeStamp <= received ? received - event.timeStamp : null;
  requestAnimationFrame(() => { input = { dispatch, handlerToRaf: performance.now() - received, isTrusted: event.isTrusted }; });
});

function sceneAt(time, level) {
  return buildScene(wave, { time, level }).map((layer) => ({
    ...layer,
    shapes: layer.shapes.map((shape) => ({ ...shape, points: shape.points.map(([x, y]) => [round(x), round(y)]) })),
  }));
}

async function identity(scenes) {
  const geometry = JSON.stringify(scenes.map((scene) => scene.map((layer) => layer.shapes.map(({ points }) => points))));
  const result = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(geometry));
  return Array.from(new Uint8Array(result), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function draw(backend, scene, width) {
  if (backend === 'canvas') {
    if (!backingCanvas) backingCanvas = document.createElement('canvas');
    if (surface.firstChild !== backingCanvas) surface.replaceChildren(backingCanvas);
    paintCanvas(backingCanvas, scene, width);
  } else {
    surface.replaceChildren(svgScene(scene));
  }
}

async function prepare(level, animated, count) {
  const started = performance.now();
  const scenes = Array.from({ length: animated ? count : 1 }, (_, index) => sceneAt(animated ? index / count : .28, level));
  prepared = { scenes, sampleCount: count, level };
  const generation = performance.now() - started;
  return {
    generation, geometryHash: await identity(scenes), geometry: sceneStats(scenes[0]),
    renderedWidth: Math.round(surface.getBoundingClientRect().width),
    renderedHeight: Math.round(surface.getBoundingClientRect().height),
    dpr: window.devicePixelRatio,
  };
}

async function idleIntervals(count = 18) {
  let previous = await frame();
  const samples = [];
  for (let index = 0; index < count; index++) {
    const timestamp = await frame();
    samples.push(timestamp - previous);
    previous = timestamp;
  }
  return samples;
}

async function run(backend, warmup, waitSeconds = 0) {
  backingCanvas = undefined;
  surface.replaceChildren();
  const width = Math.round(surface.getBoundingClientRect().width);
  const { scenes, sampleCount } = prepared;
  const first = performance.now();
  draw(backend, scenes[0], width);
  const firstSubmit = performance.now() - first;
  await frame();
  const firstToRaf = performance.now() - first;
  for (let index = 0; index < warmup; index++) {
    await frame();
    draw(backend, scenes[index % scenes.length], width);
  }
  input = null;
  document.body.dataset.measuring = 'true';
  const intervals = [];
  const submissions = [];
  let previous = await frame();
  const started = performance.now();
  let count = 0;
  do {
    const timestamp = await frame();
    const beginDraw = performance.now();
    draw(backend, scenes[count % scenes.length], width);
    if (!waitSeconds) {
      intervals.push(timestamp - previous);
      submissions.push(performance.now() - beginDraw);
    }
    previous = timestamp;
    count++;
  } while (waitSeconds ? performance.now() - started < waitSeconds * 1000 : count < sampleCount);
  delete document.body.dataset.measuring;
  return { firstSubmit, firstToRaf, intervals, submissions, elapsedMs: performance.now() - started, count,
    domNodes: surface.querySelectorAll('*').length, input };
}

globalThis.bench = { prepare, idleIntervals, run };
