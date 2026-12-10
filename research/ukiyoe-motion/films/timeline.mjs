import * as THREE from 'three';
import { fuji, wave } from '../../ukiyoe/landscapes.mjs';
import { cat, frog, frogPose } from '../../ukiyoe/animals.mjs';
import { faces, dance, ghost, expressions } from '../../ukiyoe/people.mjs';
import { buildScene, WIDTH, HEIGHT, transform } from '../../ukiyoe/geometry.mjs';
import { paintCanvas } from '../../ukiyoe/render.mjs';
import { films } from './catalog.mjs';

const byWork = new Map([fuji, cat, faces, frog, wave, dance, ghost].map(work => [work.id, work]));
const byFilm = new Map(films.map(film => [film.id, film]));
const surfaces = new WeakMap();
const tau = Math.PI * 2;
const clamp = t => Math.min(1, Math.max(0, t));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const phase = (t, a, z) => ease((t - a) / (z - a));
const beat = (t, centre, width) => Math.exp(-((t - centre) ** 2) / (width ** 2));

function keys(time, table) {
  const last = table.length - 1;
  for (let i = 0; i < last; i++) {
    const [start, value] = table[i];
    const [next, target] = table[i + 1];
    if (time <= next) return lerp(value, target, phase(time, start, next));
  }
  return table[last][1];
}

function animatedLayers(scene, action) {
  return scene.map(layer => ({
    ...layer,
    shapes: layer.shapes.map((shape, index) => action(layer.id, shape, index)),
  }));
}

function colorShift(value, target, mix) {
  const [, hex] = /^(?:#([0-9a-f]{6}))$/i.exec(value) ?? [];
  const rgb = hex && [0, 2, 4].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
  const from = rgb || value.match(/^rgb\((\d+),(\d+),(\d+)\)$/)?.slice(1).map(Number);
  if (!from) return value;
  return 'rgb(' + from.map((channel, i) => Math.round(lerp(channel, target[i], mix))).join(',') + ')';
}

function tint(shape, target, amount) {
  return { ...shape, fill: colorShift(shape.fill, target, amount), stroke: colorShift(shape.stroke, target, amount) };
}

function makeScene(workId, time = 0, values, level) {
  const work = byWork.get(workId);
  return buildScene(work, { time, values: { ...work.defaults, ...values }, level });
}

function dawn(t, motion) {
  const glow = motion ? phase(t, .08, .82) : .65;
  const drift = motion ? 55 * t : 0;
  const scene = animatedLayers(makeScene('fuji'), (id, shape, index) => {
    if (id.startsWith('cloud')) shape = transform(shape, { x: drift * (.4 + ((index % 4) / 6)) });
    const target = id.startsWith('mountain') || id === 'snow' ? [178, 70, 90] : [42, 49, 93];
    return tint(shape, target, .5 * (1 - glow));
  });
  return { scene, caption: glow < .3 ? '山の影' : '朱が差す', camera: [1 + .04 * glow, -5 * glow, 2] };
}

function restingCat(t, motion) {
  const breath = motion ? Math.sin(tau * 2.35 * t) : 0;
  const clock = motion ? keys(t, [[0, .02], [.16, .12], [.45, .55], [.8, .95], [1, 1]]) : 0;
  const scene = makeScene('cat', clock, { arch: 3.8 * breath, swing: motion ? .68 : 0, blink: motion ? 1 : 0 });
  return { scene, caption: t < .45 ? '背の呼吸' : '尾先の揺れ', camera: [1.02 + .09 * phase(t, .15, .9), 8, 0] };
}

function changingFace(t, motion) {
  const poses = [expressions.喜, expressions.怒, expressions.哀, expressions.楽];
  const values = Object.fromEntries(Object.keys(expressions.喜).map(key => [
    key, motion ? keys(t, [[0, poses[0][key]], [.17, poses[0][key]], [.30, poses[1][key]], [.48, poses[1][key]],
      [.66, poses[2][key]], [.80, poses[2][key]], [.94, poses[3][key]], [1, poses[3][key]]]) : poses[0][key],
  ]));
  return { scene: makeScene('faces', 0, values), caption: '口角 ' + values.mouth.toFixed(2) + '　まぶた ' + values.eye.toFixed(2),
    camera: [1.06, 0, 2] };
}

function jumpingFrog(t, settings) {
  const time = settings.motion ? keys(t, [[0, 0], [.22, .08], [.38, .33], [.54, .52],
    [.72, .77], [.87, .93], [1, 1]]) : .49;
  const jump = 1;
  const pose = frogPose(time, jump);
  const showPath = settings.trajectory && t >= .19 && t < .92;
  const caption = time < .28 ? '沈み込み' : time < .77 ? '跳躍' : '着地';
  return { scene: makeScene('frog', time, { jump, trail: 0 }),
    camera: [1.025 + .05 * beat(t, .62, .27), (385 - pose.x) * .08, 0],
    caption: caption + (showPath ? '  /  破線：基準　朱線：姿勢補正' : ''), showPath, pose };
}

const waveBody = new Set(['mainWave', 'middleWave', 'foamCrown', 'foamFingers', 'foamRibs']);

function maturingWave(t, motion) {
  const rise = motion ? keys(t, [[0, .40], [.2, .48], [.55, 1], [.65, 1], [.91, .55], [1, .42]]) : 1;
  const scatter = motion ? phase(t, .49, .85) : 0;
  const scene = animatedLayers(makeScene('wave', motion ? t : 0, { spray: .8 + .5 * scatter }), (id, shape, index) => {
    if (waveBody.has(id)) {
      shape = transform(shape, { sx: .8 + .2 * rise, sy: rise, cx: 216, cy: 465,
        x: (1 - rise) * -38, angle: -.028 * scatter });
    }
    if (id === 'spray' || id === 'spume') {
      return { ...transform(shape, { x: 56 * scatter, y: 36 * scatter * (1 + (index % 7) / 7) }),
        opacity: shape.opacity * clamp((rise - .4) * 1.8 + scatter * (1 - phase(t, .86, 1))) };
    }
    return shape;
  });
  return { scene, caption: t < .38 ? 'せり上がる' : t < .74 ? '波頭が割れる' : 'あわへ崩れる',
    camera: [1.02 + .035 * rise, 10 * scatter, 2] };
}

function dancingFigure(t, motion) {
  const accent = motion ? beat(t, .25, .137) + beat(t, .72, .18) : 0;
  const cloth = motion ? beat(t, .31, .17) + .85 * beat(t, .82, .18) : 0;
  const time = motion ? keys(t, [[0, 0], [.45, .52], [.57, .55], [1, 1]]) : .27;
  const scene = makeScene('dance', time, { energy: .42 + .58 * accent, cloth: .52 + .62 * cloth });
  return { scene, camera: [1.08, 9 * (t - .5), 0], caption: t > .42 && t < .59 ? '間' : '身体と袖の拍' };
}

function elusiveGhost(t, motion) {
  const emerge = motion ? phase(t, .11, .72) : .35;
  const scene = animatedLayers(makeScene('ghost', motion ? t : 0, { haunt: .45 + .55 * emerge,
    jaw: motion ? .42 + .48 * beat(t, .69, .2) : .42 }), (id, shape) => {
    if (id !== 'net' || !motion) return shape;
    return { ...shape, points: shape.points.map(([x, y]) => [x + 5 * Math.sin(tau * t * 1.3 + y / 38) * clamp((y - 250) / 125), y]) };
  });
  return { scene, camera: [1.025 + .08 * emerge, 0, 5 * emerge], caption: '蚊帳越しの月明かり', shade: .42 - .23 * emerge };
}

function makingPrint(t, motion) {
  const scene = makeScene('wave', 0);
  if (!motion) return { scene, caption: '完成版', camera: [1, 0, 0] };
  const points = t < .14;
  const mainPlate = t < .46;
  const reveal = phase(t, .03, .44);
  const visible = Math.max(1, Math.ceil(scene.length * phase(t, .46, .9)));
  const reduced = mainPlate ? scene : scene.slice(0, visible);
  const art = animatedLayers(reduced, (id, shape, index) => {
    if (id === 'paper') return { ...shape, fill: '#ecdcb7' };
    if (!mainPlate) return translateInk(shape, t);
    if (/^(horizon|sea|distantFuji)$/.test(id)) return { ...shape, opacity: 0 };
    const count = Math.ceil(shape.points.length * clamp(reveal - (index % 11) * .018));
    return { ...shape, closed: false, fill: 'none', stroke: '#1e2933',
      width: points ? 1.25 : 1.75, opacity: points ? .65 : .84,
      points: points ? shape.points.slice(0, count).filter((_, p) => p % 4 === 0).flatMap(([x, y]) => [[x, y], [x + .7, y]]) :
        shape.points.slice(0, count) };
  });
  return { scene: art, camera: [1, 0, 0], grid: t < .26, points,
    caption: t < .14 ? '標本点' : t < .46 ? '主版・輪郭' : t < .91 ? '色版を順に重ねる' : '完成版' };
}

function translateInk(shape, t) {
  const offset = 3 * (1 - phase(t, .51, .93));
  return { ...transform(shape, { x: offset, y: .42 * offset }), opacity: shape.opacity };
}

const storyParts = [
  { from: 0, to: .28, make: (t, s) => dawn(t, s.motion) },
  { from: .28, to: .51, make: jumpingFrog },
  { from: .51, to: .77, make: (t, s) => maturingWave(t, s.motion) },
  { from: .77, to: 1, make: (t, s) => dancingFigure(t, s.motion) },
];

function dreamComposition(t, settings) {
  const index = storyParts.findIndex(part => t < part.to);
  const order = index < 0 ? storyParts.length - 1 : index;
  const section = storyParts[order];
  const progress = clamp((t - section.from) / (section.to - section.from));
  const frame = section.make(progress, settings);
  return { ...frame, caption: ['朝', '池', '沖', '舞'][order], wipe: order > 0 && progress < .23 ? phase(progress, 0, .23) : 1,
    fade: order === storyParts.length - 1 ? phase(t, .96, 1) : 0 };
}

function drawOrbitDots(ctx, scene) {
  ctx.save();
  ctx.fillStyle = '#243e50';
  for (const layer of scene) {
    if (layer.id === 'paper') continue;
    for (const shape of layer.shapes) {
      if (!shape.opacity) continue;
      for (let index = 0; index < shape.points.length; index += 2) {
        const [x, y] = shape.points[index];
        ctx.fillRect(x, y, 1.9, 1.9);
      }
    }
  }
  ctx.restore();
}

function drawGrid(ctx) {
  ctx.save();
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(85,82,69,.21)';
  ctx.lineWidth = .8;
  for (let x = 0; x < WIDTH; x += 38) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, HEIGHT);
  }
  for (let y = 0; y < HEIGHT; y += 35) {
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawTrajectory(ctx, pose) {
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#667975';
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const u = i / 80;
    ctx.lineTo(249 + 274 * u, 318 - 552 * u * (1 - u));
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#9d3d2b';
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const point = frogPose(i / 80, 1);
    ctx.lineTo(point.x, point.y);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = '#f2cd84';
  ctx.arc(pose.x, pose.y, 5, 0, tau);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

const reliefGroups = [
  ['paper', 'horizon', 'distantFuji', 'sea'], ['farBoat', 'mainWave', 'middleWave', 'foamRibs'],
  ['nearBoat', 'leftBoat', 'foamCrown', 'foamFingers', 'spray'], ['foreground', 'foregroundDetails', 'spume'],
];

function makeRelief(document) {
  const renderer = new THREE.WebGLRenderer({ alpha: false, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor('#e7d6b2', 1);
  const camera = new THREE.PerspectiveCamera(36, WIDTH / HEIGHT, .1, 90);
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight('#d7e5fe', 1.22));
  const light = new THREE.DirectionalLight('#fff2d3', 1.63);
  scene.add(light);
  const source = makeScene('wave');
  const lamps = [];
  const paper = new THREE.PlaneGeometry(8.9, 8.9 * HEIGHT / WIDTH);
  // Each transparent carving is produced from the corresponding mathematical layers.
  reliefGroups.forEach((ids, index) => {
    const flat = document.createElement('canvas');
    paintCanvas(flat, source.filter(layer => ids.includes(layer.id)), WIDTH);
    const texture = new THREE.CanvasTexture(flat);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshLambertMaterial({ map: texture, transparent: index > 0, alphaTest: .13,
      side: THREE.DoubleSide });
    const sheet = new THREE.Mesh(paper, material);
    sheet.position.z = index * .48;
    scene.add(sheet);
    lamps.push(material);
  });
  return { renderer, camera, scene, lamps, light };
}

function relief(state, ctx, document, t, options) {
  if (state.relief === undefined) {
    try { state.relief = makeRelief(document); } catch { state.relief = null; }
  }
  if (!state.relief) return false;
  const { renderer, camera, scene, lamps, light } = state.relief;
  const turn = options.camera ? keys(t, [[0, -2.7], [.4, 2.35], [1, .35]]) : 0;
  camera.position.set(turn, options.camera ? keys(t, [[0, 1.08], [.65, .42], [1, .07]]) : 0, 9.75);
  camera.lookAt(0, 0, .72);
  light.position.set(options.motion ? lerp(-4.3, 4.6, ease(t)) : 0, 3.2, 4);
  for (const [i, material] of lamps.entries()) {
    const luminous = options.motion ? .90 + .1 * beat(t, .2 + i * .17, .28) : 1;
    material.color.setRGB(luminous, luminous * .98, luminous * .94);
  }
  renderer.render(scene, camera);
  ctx.drawImage(renderer.domElement, 0, 0, WIDTH, HEIGHT);
  return true;
}

function embellish(ctx, strength) {
  ctx.save();
  ctx.fillStyle = 'rgba(244,207,142,.14)';
  ctx.globalAlpha = strength;
  for (let i = 0; i < 186; i++) {
    const x = (i * 137.67) % WIDTH;
    const y = (i * 101.83) % HEIGHT;
    ctx.fillRect(x, y, .52 + i % 5, .52);
  }
  const vignette = ctx.createRadialGradient(WIDTH * .47, HEIGHT * .46, WIDTH * .26, WIDTH * .5, HEIGHT * .49, WIDTH * .63);
  vignette.addColorStop(0, 'rgba(22,23,36,0)');
  vignette.addColorStop(1, 'rgba(22,23,36,.4)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.restore();
}

function paintArt(canvas, frame, state, options) {
  const ctx = state.art.getContext('2d');
  const [zoom, x, y] = options.camera ? frame.camera : [1, 0, 0];
  if (!frame.points) paintCanvas(state.art, frame.scene, WIDTH);
  else {
    ctx.fillStyle = '#ecdcb7';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    drawOrbitDots(ctx, frame.scene);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (frame.grid) drawGrid(ctx);
  if (frame.showPath) drawTrajectory(ctx, frame.pose);
  if (options.print) embellish(ctx, .45);
  if (frame.shade) embellish(ctx, frame.shade);
  const g = canvas.getContext('2d');
  g.drawImage(state.art, (1 - zoom) * WIDTH / 2 + x, (1 - zoom) * HEIGHT / 2 + y, WIDTH * zoom, HEIGHT * zoom);
}

function editorial(ctx, film, caption, t) {
  ctx.fillStyle = '#e3ce9f';
  ctx.fillRect(0, 0, WIDTH, 25);
  ctx.fillRect(0, HEIGHT - 29, WIDTH, 29);
  ctx.font = '14px "Yu Mincho", "MS PMincho", serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#322d27';
  ctx.fillText(film.title, 16, 13);
  ctx.textAlign = 'right';
  ctx.font = '12px "Yu Gothic UI", sans-serif';
  ctx.fillText('数式浮世絵工房   ' + film.id, WIDTH - 16, 13);
  ctx.textAlign = 'left';
  ctx.fillText(caption, 16, HEIGHT - 15);
  ctx.fillStyle = '#a58d61';
  ctx.fillRect(WIDTH - 147, HEIGHT - 15, 132, 1);
  ctx.fillStyle = '#a64737';
  ctx.fillRect(WIDTH - 147, HEIGHT - 16, 132 * t, 3);
}

export function paintFilm(canvas, id, seconds, { motion = true, camera = true, print = true, trajectory = true } = {}) {
  const film = byFilm.get(id);
  if (!film) throw new RangeError('映像IDが不明です。');
  const t = Number.isFinite(seconds) ? clamp(seconds / film.seconds) : 0;
  const options = { motion, camera, print, trajectory };
  if (canvas.width !== WIDTH) canvas.width = WIDTH;
  if (canvas.height !== HEIGHT) canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  let state = surfaces.get(canvas);
  if (!state) {
    state = { art: canvas.ownerDocument.createElement('canvas') };
    state.art.width = WIDTH;
    state.art.height = HEIGHT;
    surfaces.set(canvas, state);
  }
  ctx.fillStyle = '#e3ce9f';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const builders = {
    '01': () => dawn(t, motion),
    '02': () => restingCat(t, motion),
    '03': () => changingFace(t, motion),
    '04': () => jumpingFrog(t, options),
    '05': () => maturingWave(t, motion),
    '06': () => dancingFigure(t, motion),
    '07': () => elusiveGhost(t, motion),
    '08': () => makingPrint(t, motion),
    '09': () => ({ ...maturingWave(.56, false), caption: '数式の四層・遠景から手前へ' }),
    '10': () => dreamComposition(t, options),
  };
  const frame = builders[id]();
  ctx.save();
  if (frame.wipe !== undefined && frame.wipe < 1) {
    ctx.beginPath();
    ctx.arc(WIDTH * .56, HEIGHT * .49, lerp(12, Math.hypot(WIDTH, HEIGHT), frame.wipe), 0, tau);
    ctx.clip();
  }
  const actualRelief = id === '09' && relief(state, ctx, canvas.ownerDocument, t, options);
  if (!actualRelief) paintArt(canvas, frame, state, options);
  ctx.restore();
  if (frame.fade) {
    ctx.fillStyle = 'rgba(227,206,159,' + frame.fade + ')';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  editorial(ctx, film, id === '09' && !actualRelief ? '平面表示・3Dは利用不可' : frame.caption, t);
  return { id, seconds: t * film.seconds, renderer: actualRelief ? 'Three.js WebGL' : 'Canvas 2D' };
}
