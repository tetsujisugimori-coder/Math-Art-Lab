import { HEIGHT, WIDTH, smooth } from '../ukiyoe/geometry.mjs';
import { paintCanvas, svgScene } from '../ukiyoe/render.mjs';
import { frameData, random } from './scene.mjs';

const atmosphere = {
  morning: ['#ecad70', '#62575c'], noon: ['#e6d8a1', '#577e90'],
  evening: ['#f0a169', '#734858'], night: ['#a8c7d6', '#182f49'],
};
const printingCache = new WeakMap();

function mapInk(layers, value) {
  return layers.map(layer => ({ ...layer, shapes: layer.shapes.map((shape, index) => ({
    ...shape, width: shape.width * (1 + value * (index % 4 - .8) * .16),
    stroke: value > 0 && shape.stroke !== 'none' && layer.id !== 'rig' ? '#332d2a' : shape.stroke,
  })) }));
}

function ghostInk(layers, dx, dy) {
  return layers.filter(layer => layer.id !== 'paper').map(layer => ({ ...layer, shapes: layer.shapes.map(shape => ({
    ...shape, points: shape.points.map(([x, y]) => [x + dx, y + dy]), opacity: shape.opacity * .22,
  })) }));
}

function fibres(ctx, prng) {
  ctx.strokeStyle = '#59381f';
  for (let i = 0; i < 2350; i++) {
    const x = prng() * WIDTH, y = prng() * HEIGHT, len = 2 + 17 * prng();
    ctx.globalAlpha = .12 + .28 * prng();
    ctx.lineWidth = .18 + .55 * prng();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * .55, y + 2.7 * prng() - 1.2, x + len, y + 2.2 * prng());
    ctx.stroke();
  }
}

function paperTone(ctx, prng) {
  for (let i = 0; i < 27; i++) {
    const x = prng() * WIDTH, y = prng() * HEIGHT, r = 18 + prng() * 95;
    const shade = ctx.createRadialGradient(x, y, 0, x, y, r);
    shade.addColorStop(0, i % 2 ? '#5e381f40' : '#fff5d98a');
    shade.addColorStop(1, '#ab764900');
    ctx.fillStyle = shade;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}

function grain(ctx, prng) {
  for (let y = 3; y < HEIGHT; y += 3 + prng() * 6) {
    const sway = 3 + prng() * 25;
    ctx.lineWidth = .28 + prng() * 1.4;
    ctx.strokeStyle = prng() > .55 ? '#faf1c888' : '#51311e70';
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 12; x <= WIDTH + 12; x += 12) {
      ctx.lineTo(x, y + sway * (Math.sin(x / 210 + y / 79) * .28 + Math.sin(x / 90 - y / 63) * .14));
    }
    ctx.stroke();
  }
}

function wear(ctx, prng) {
  ctx.fillStyle = '#f6eacb';
  for (let patch = 0; patch < 80; patch++) {
    const x = prng() * WIDTH, y = prng() * HEIGHT, scale = 7 + prng() * 26;
    for (let i = 0; i < 23; i++) {
      ctx.globalAlpha = .28 + prng() * .45;
      ctx.fillRect(x + (prng() - .5) * scale, y + (prng() - .5) * scale * .3, .4 + prng() * 2.8, .4 + prng() * .75);
    }
  }
}

const texture = { fibre: fibres, paper: paperTone, grain, wear };
function textureAt(canvas, key, seed) {
  const cache = printingCache.get(canvas) ?? new Map();
  printingCache.set(canvas, cache);
  const id = key + ':' + seed;
  if (cache.has(id)) return cache.get(id);
  const surface = canvas.ownerDocument.createElement('canvas');
  surface.width = WIDTH;
  surface.height = HEIGHT;
  texture[key](surface.getContext('2d'), random(seed + key.length * 971));
  if (cache.size >= 12) cache.clear();
  cache.set(id, surface);
  return surface;
}

function wash(ctx, top, bottom, amount) {
  const grade = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  grade.addColorStop(0, top);
  grade.addColorStop(1, bottom);
  ctx.globalAlpha = amount;
  ctx.fillStyle = grade;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.globalAlpha = 1;
}

function printEffects(canvas, ctx, print, seed) {
  if (print.gradient) wash(ctx, '#e5b286', '#405265', print.gradient * .24);
  if (print.age) wash(ctx, '#f0c895', '#9b6536', print.age * .23);
  for (const key of Object.keys(texture)) {
    if (!print[key]) continue;
    ctx.globalAlpha = print[key] * (key === 'wear' ? .80 : .68);
    ctx.drawImage(textureAt(canvas, key, seed), 0, 0);
  }
  ctx.globalAlpha = 1;
}

function climate(ctx, frame) {
  const { project: p, phase: t } = frame;
  const warm = p.mood === 'cycle' ? (t < .32 ? 'morning' : t < .67 ? 'evening' : 'night') : p.mood;
  const [color, shade] = atmosphere[warm];
  if (p.mood === 'cycle') {
    const solar = Math.sin(Math.PI * t);
    wash(ctx, '#efb781', '#8b5e4c', solar * p.light * .31);
    wash(ctx, '#9cb9c8', '#132843', smooth((t - .53) / .47) * p.light * .70);
  } else {
    wash(ctx, color, shade, p.light * (warm === 'night' ? .65 : .32));
  }
  const direction = p.camera === 'pan' ? -1 : 1;
  const spotX = (direction === 1 ? 110 + 530 * t : 650 - 530 * t);
  const spot = ctx.createRadialGradient(spotX, 40, 15, spotX, 66, 555);
  spot.addColorStop(0, color + '78');
  spot.addColorStop(1, shade + '00');
  ctx.globalAlpha = p.light * .74;
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.globalAlpha = 1;
  if (warm === 'night' && (p.mood !== 'cycle' || t > .71)) {
    ctx.globalAlpha = p.mood === 'cycle' ? smooth((t - .71) / .2) * .6 : .8;
    ctx.fillStyle = '#e7dfb8';
    ctx.beginPath();
    ctx.arc(624, 81, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  const prng = random(p.seed + 301);
  if (p.sky === 'clouds') {
    ctx.fillStyle = warm === 'night' ? '#cdd0c323' : '#f7e2b83b';
    for (let i = 0; i < 15; i++) {
      const x = (prng() * WIDTH + t * 52) % WIDTH, y = 18 + prng() * 139;
      ctx.beginPath();
      ctx.ellipse(x, y, 19 + prng() * 63, 2 + prng() * 5, -.05, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (p.sky === 'mist') {
    const haze = ctx.createLinearGradient(0, 172, 0, 458);
    haze.addColorStop(0, '#e7e4ce00');
    haze.addColorStop(.72, '#e6e4cc85');
    haze.addColorStop(1, '#e7e4ce00');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 172, WIDTH, 286);
  }
  if (p.sky === 'rain') {
    ctx.lineWidth = .75;
    ctx.strokeStyle = '#d9dfd95e';
    ctx.beginPath();
    for (let i = 0; i < 100; i++) {
      const x = (prng() * WIDTH + 32 * t) % WIDTH;
      const y = (prng() * HEIGHT + 720 * t) % HEIGHT;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 13);
    }
    ctx.stroke();
  }
}

export function paintStudy(canvas, settings, mode, seconds, right, width = WIDTH) {
  const frame = frameData(settings, mode, seconds, right);
  let output = frame.layers;
  const { project, phase } = frame;
  const isPrint = right && mode === 'print';
  const isCinema = right && mode === 'cinema';
  if (isPrint && project.print.line) output = mapInk(output, project.print.line);
  if (isCinema && project.camera === 'layers') {
    output = output.map((layer, index) => ({
      ...layer, shapes: layer.shapes.map(shape => index === 0 ? shape :
        { ...shape, points: shape.points.map(([x, y]) => [x + (index / output.length) * phase * 18, y]) }),
    }));
  }
  const double = isPrint && (project.print.bleed || project.print.offset);
  const pan = isCinema && project.camera === 'pan';
  const zoom = isCinema && (project.camera === 'zoom' || pan);
  const needsCopy = double || zoom;
  const surface = needsCopy ? canvas.ownerDocument.createElement('canvas') : canvas;
  paintCanvas(surface, output, width);
  if (needsCopy) {
    if (canvas.width !== surface.width) canvas.width = surface.width;
    if (canvas.height !== surface.height) canvas.height = surface.height;
    const ctx = canvas.getContext('2d');
    const factor = zoom ? (pan ? 1.14 : 1 + .23 * phase) : 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(surface, (1 - factor) * canvas.width * (pan ? .13 + .71 * phase : .5),
      (1 - factor) * canvas.height / 2, canvas.width * factor, canvas.height * factor);
    if (double) {
      const ghost = canvas.ownerDocument.createElement('canvas');
      const layers = [];
      if (project.print.offset) layers.push(...ghostInk(output, 6 * project.print.offset, -2 * project.print.offset));
      if (project.print.bleed) for (const drift of [1, -1]) layers.push(...ghostInk(output, drift * 2.5 * project.print.bleed, 1.8));
      paintCanvas(ghost, layers, width);
      ctx.drawImage(ghost, 0, 0);
    }
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  if (isPrint) printEffects(canvas, ctx, project.print, project.seed);
  if (isCinema) climate(ctx, frame);
  return frame;
}

export function renderSvg(frame) {
  return svgScene(frame.layers);
}
