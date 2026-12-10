import { HEIGHT, WIDTH } from '../../ukiyoe/geometry.mjs';
import { paintCanvas } from '../../ukiyoe/render.mjs';

export const printEffects = Object.freeze([
  { id: 'paper', label: '和紙の繊維' },
  { id: 'wood', label: '木版の木目' },
  { id: 'dry', label: '墨のかすれ' },
  { id: 'bleed', label: '墨のにじみ' },
  { id: 'pigment', label: '顔料の濃淡' },
  { id: 'gradation', label: 'ぼかし摺り' },
  { id: 'offset', label: '版ずれ' },
  { id: 'inkPasses', label: '多色刷り' },
  { id: 'overprint', label: '色面の重なり' },
  { id: 'age', label: '古色' },
  { id: 'keyBlock', label: '主版の輪郭線' },
  { id: 'foil', label: '金箔・銀箔風' },
]);

function preset(id, label, level, effects) {
  return Object.freeze({ id, label, level, effects: Object.freeze(Object.fromEntries(effects.map((effect) => [effect, true]))) });
}

export const printPresets = Object.freeze([
  preset('pure', '数式のみ', 0, []),
  preset('restrained', '控えめな版画演出', .65, ['paper', 'pigment', 'gradation']),
  preset('detailed', '精細な版画演出', .85, ['paper', 'wood', 'dry', 'bleed', 'pigment', 'gradation', 'inkPasses', 'overprint', 'age', 'keyBlock']),
  preset('expressive', '大胆な独自演出', 1.28, printEffects.map(({ id }) => id)),
]);

const accents = /mountain|forest|wave|sea|boat|snow|foam|foreground/i;
const range = (random, start, end) => start + (end - start) * random();
const textures = new Map();

function generator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function texture(id, seed) {
  const key = id + ':' + seed;
  if (textures.has(key)) return textures.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  const random = generator(seed);
  if (id === 'paper') {
    for (let i = 0; i < 4600; i++) {
      const x = random() * WIDTH;
      const y = random() * HEIGHT;
      const dx = range(random, -8, 11);
      const dy = range(random, -4, 4);
      context.strokeStyle = i % 4 === 0 ? 'rgba(51,33,21,.35)' : 'rgba(255,248,225,.40)';
      context.lineWidth = range(random, .25, .8);
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + dx * .45, y - dy, x + dx, y + dy);
      context.stroke();
    }
  } else if (id === 'wood') {
    for (let y = -8; y < HEIGHT; y += 2.6) {
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 4; x <= WIDTH; x += 4) {
        const grain = Math.sin(x * .018 + y * .032) * 4.5 + Math.sin(x * .053 - y * .024) * .8;
        context.lineTo(x, y + grain);
      }
      context.strokeStyle = random() > .69 ? 'rgba(255,232,189,.30)' : 'rgba(78,44,31,.15)';
      context.lineWidth = range(random, .3, .8);
      context.stroke();
    }
  } else if (id === 'dry' || id === 'pigment') {
    const count = id === 'dry' ? 4900 : 1500;
    for (let i = 0; i < count; i++) {
      const x = random() * WIDTH;
      const y = random() * HEIGHT;
      const w = range(random, .4, id === 'dry' ? 4 : 23);
      const h = range(random, .3, id === 'dry' ? 1.2 : 2.2);
      context.fillStyle = id === 'dry' ? 'rgba(255,244,212,.37)'
        : i % 3 ? 'rgba(91,47,21,.17)' : 'rgba(255,248,222,.25)';
      context.fillRect(x, y, w, h);
    }
  } else if (id === 'foil') {
    const palette = ['#e1bc5c', '#f4df9e', '#9d6c25', '#e8e5d7', '#fff8dd'];
    for (let i = 0; i < 320; i++) {
      const x = range(random, 5, WIDTH - 5);
      const pathY = 145 + 22 * Math.sin(x * .016) + 18 * Math.sin(x * .0055 + .9);
      const y = pathY + (random() - random()) * 58;
      const radius = range(random, .6, 2.6);
      context.fillStyle = palette[Math.floor(random() * palette.length)];
      context.globalAlpha = range(random, .38, 1);
      context.beginPath();
      context.moveTo(x - radius, y);
      context.lineTo(x + radius * .35, y - radius * .76);
      context.lineTo(x + radius * 1.4, y + radius * .15);
      context.lineTo(x, y + radius * .62);
      context.closePath();
      context.fill();
    }
  }
  if (textures.size >= 24) textures.delete(textures.keys().next().value);
  textures.set(key, canvas);
  return canvas;
}

function trace(context, shape) {
  const { points, closed } = shape;
  if (points.length < 2) return false;
  context.beginPath();
  context.moveTo(...points[0]);
  for (let index = 1; index < points.length; index++) context.lineTo(...points[index]);
  if (closed) context.closePath();
  return true;
}

function stamp(context, scene, mode, strength, mapTone) {
  context.save();
  context.globalCompositeOperation = 'multiply';
  context.lineCap = 'round';
  context.lineJoin = 'round';
  if (mode === 'offset') context.translate(3.1 * strength, .95 * strength);
  for (const [layerIndex, layer] of scene.entries()) {
    if (layer.id === 'paper' || (mode !== 'inkPasses' && !accents.test(layer.id))) continue;
    for (const [index, shape] of layer.shapes.entries()) {
      if (mode !== 'keyBlock' && (index * 3 + layerIndex) % 2 === 1) continue;
      if (!trace(context, shape)) continue;
      const color = mapTone(layerIndex);
      if (mode === 'overprint' && shape.closed && shape.fill !== 'none') {
        context.fillStyle = color;
        context.globalAlpha = .08 * strength;
        context.fill();
      }
      if (mode === 'inkPasses' && shape.closed && shape.fill !== 'none') {
        context.fillStyle = color;
        context.globalAlpha = .085 * strength;
        context.fill();
      }
      context.strokeStyle = color;
      context.globalAlpha = (mode === 'keyBlock' ? .30 : mode === 'bleed' ? .10 : .105) * strength;
      context.lineWidth = (mode === 'bleed' ? 3.2 : mode === 'offset' ? 2.1 : mode === 'overprint' ? 5.4 : 1.12) * strength;
      context.stroke();
    }
  }
  context.restore();
}

function overlay(context, id, seed, strength, opacity, composite = 'source-over') {
  context.save();
  context.globalCompositeOperation = composite;
  context.globalAlpha = Math.min(1, opacity * strength);
  context.drawImage(texture(id, seed), 0, 0);
  context.restore();
}

export function paintPrint(canvas, scene, { effects = {}, pixelWidth, seed = 73919, strength = 1 } = {}) {
  const size = pixelWidth ?? Math.round((canvas.clientWidth || WIDTH) * Math.min(2, window.devicePixelRatio || 1));
  paintCanvas(canvas, scene, size);
  if (!Object.values(effects).some(Boolean)) return canvas;
  const amount = Number.isFinite(strength) ? Math.min(1.5, Math.max(0, strength)) : 1;
  const context = canvas.getContext('2d');
  context.save();
  context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);

  if (effects.inkPasses) stamp(context, scene, 'inkPasses', amount, (index) => ['#916c3a', '#396a73', '#a84c36'][index % 3]);
  if (effects.overprint) stamp(context, scene, 'overprint', amount, () => '#75593b');
  if (effects.bleed) stamp(context, scene, 'bleed', amount, () => '#372527');
  if (effects.offset) stamp(context, scene, 'offset', amount, (index) => index % 2 ? '#b04d3a' : '#386c73');
  if (effects.keyBlock) stamp(context, scene, 'keyBlock', amount, () => '#493638');
  if (effects.gradation) {
    const gradient = context.createLinearGradient(0, 0, 18, HEIGHT * .91);
    gradient.addColorStop(0, 'rgba(24,59,93,.30)');
    gradient.addColorStop(.35, 'rgba(69,88,105,.10)');
    gradient.addColorStop(.68, 'rgba(125,79,46,0)');
    gradient.addColorStop(1, 'rgba(116,72,39,.17)');
    context.globalCompositeOperation = 'multiply';
    context.globalAlpha = Math.min(1, amount);
    context.fillStyle = gradient;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }
  if (effects.age) {
    const radial = context.createRadialGradient(WIDTH * .48, HEIGHT * .53, 130, WIDTH * .48, HEIGHT * .53, 420);
    radial.addColorStop(0, 'rgba(255,239,187,.09)');
    radial.addColorStop(1, 'rgba(112,60,35,.32)');
    context.globalCompositeOperation = 'multiply';
    context.globalAlpha = Math.min(1, amount);
    context.fillStyle = radial;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }
  if (effects.paper) overlay(context, 'paper', seed, amount, .52);
  if (effects.wood) overlay(context, 'wood', seed + 1, amount, .74, 'soft-light');
  if (effects.pigment) overlay(context, 'pigment', seed + 2, amount, .70, 'soft-light');
  if (effects.dry) overlay(context, 'dry', seed + 3, amount, .62, 'screen');
  if (effects.foil) overlay(context, 'foil', seed + 4, amount, .92);
  context.restore();
  return canvas;
}
