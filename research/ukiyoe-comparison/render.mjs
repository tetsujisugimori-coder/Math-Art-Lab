import { HEIGHT, WIDTH, buildScene, transform } from '../ukiyoe/geometry.mjs';
import { frogPose } from '../ukiyoe/animals.mjs';
import { paintCanvas } from '../ukiyoe/render.mjs';
import { formats, mapTime, mix, smooth, valueAt, works } from './project.mjs';

const surfaces = new WeakMap();
const waveBody = new Set(['mainWave', 'middleWave', 'foamCrown', 'foamFingers', 'foamRibs']);
const frogBody = new Set(['farLimbs', 'body', 'frontLimbs', 'face']);
const boats = new Set(['farBoat', 'nearBoat', 'leftBoat']);
const paperColor = '#e9dbbf';
const tau = Math.PI * 2;
const pulse = u => Math.sin(Math.PI * u) ** 2;
const piece = (u, a, b) => smooth((u - a) / (b - a));
const shadeColor = (value, target, a) => {
  const hex = /^#([\da-f]{6})$/i.exec(value)?.[1];
  if (!hex) return value;
  const channels = [0, 2, 4].map(i => Number.parseInt(hex.slice(i, i + 2), 16));
  return 'rgb(' + channels.map((value, i) => Math.round(mix(value, target[i], a))).join(', ') + ')';
};

function lightScene(shape, layer, warmth) {
  if (!warmth || layer === 'paper') return shape;
  const mountain = /^mountain|^ridge|^snow/.test(layer);
  const tint = warmth < 0 ? [42, 52, 93] : mountain ? [192, 70, 42] : [241, 176, 114];
  const amount = Math.abs(warmth) * (mountain ? .31 : .43);
  return { ...shape, fill: shadeColor(shape.fill, tint, amount), stroke: shadeColor(shape.stroke, tint, amount) };
}

function aboveWater(u, motion) {
  if (motion !== 'cinema') return u;
  if (u < .35) return .37 * piece(u, 0, .35);
  if (u < .75) return .37 + .32 * (u - .35) / .4;
  return .69 + .31 * piece(u, .75, 1);
}

function partDepth(work, layer, index) {
  if (layer === 'paper') return 0;
  if (work === 'fuji') {
    if (layer.startsWith('cloud') || layer === 'upperSky') return .13;
    return layer === 'trees' || layer === 'forest' ? .88 : .35;
  }
  if (work === 'frog') return layer === 'water' ? .13 : layer === 'shadow' ? .32 : .7 + index * .03;
  if (['horizon', 'distantFuji', 'sea'].includes(layer)) return .08;
  if (['farBoat', 'mainWave', 'middleWave'].includes(layer)) return .28;
  if (['foreground', 'foregroundDetails', 'spume'].includes(layer)) return .96;
  return .62;
}

function assemble(scene, phase) {
  const paper = scene.filter(layer => layer.id === 'paper');
  const imageLayers = scene.filter(layer => layer.id !== 'paper');
  if (phase >= .45) {
    const count = Math.ceil(piece(phase, .45, .95) * imageLayers.length);
    return [...paper, ...imageLayers.slice(0, count)];
  }
  const visible = piece(phase, 0, .45);
  return [...paper, ...imageLayers.map(layer => ({
    ...layer,
    shapes: layer.shapes.map(shape => {
      const points = shape.points.slice(0, Math.floor(visible * shape.points.length));
      return { ...shape, closed: false, points, fill: 'none', stroke: '#273b56', width: phase < .18 ? 1.1 : 1.6 };
    }),
  }))];
}

export function createFrame(project, side, seconds) {
  if (!Number.isFinite(seconds)) throw new RangeError('描画時刻を確認してください。');
  const { time, phase } = mapTime(project, side, seconds);
  const work = works[project.work];
  const { motion, camera, paper, subject, tracks } = project[side];
  const track = (id, fallback) => valueAt(tracks[id], time, fallback);
  const intensity = track('motion', 1);
  const moving = !['still', 'depth', 'formation'].includes(motion);
  const values = Object.fromEntries(Object.entries(project.values).map(([key, value]) => [key, track(key, value)]));
  let artTime = 0;
  let warmth = 0;
  let focusX = WIDTH * .5;
  let focusY = HEIGHT * .5;
  if (work.id === 'fuji') {
    if (moving && subject !== 'cloud' && (motion !== 'subtle' || subject === 'light')) {
      const contrast = motion === 'bold' ? 1 : .66;
      warmth = (motion === 'cinema'
        ? mix(-.9, .84, piece(phase, .04, .92))
        : contrast * (2 * phase - 1)) * intensity;
    }
    focusX = 420;
    focusY = 178;
  }
  if (work.id === 'frog') {
    artTime = moving ? aboveWater(phase, motion) * intensity : 0;
    if (motion === 'subtle') artTime *= .25;
    if (motion === 'bold') values.jump = Math.min(1.28, values.jump * (1 + .28 * intensity));
    if (subject === 'pose-path') values.trail = 1;
    const pose = frogPose(artTime, values.jump);
    focusX = pose.x;
    focusY = subject === 'base-path' ? pose.baseY : pose.y;
  }
  if (work.id === 'wave') {
    artTime = moving && subject !== 'boat' ? phase * intensity : 0;
    focusX = 312;
    focusY = 164;
  }
  warmth = Math.max(-1, Math.min(1, warmth + track('light', 0)));
  const onlySpray = work.id === 'wave' && (subject === 'spray' || motion === 'subtle' && subject === 'auto');
  let scene = buildScene(work, { time: onlySpray ? 0 : artTime, level: project.detail, values });
  if (onlySpray && artTime) {
    const animated = buildScene(work, { time: artTime, level: project.detail, values,
      hidden: new Set(work.parts.map(part => part.id).filter(id => id !== 'spray')) });
    scene = scene.map(layer => layer.id === 'spray' ? animated[0] ?? layer : layer);
  }
  const rise = phase <= .6 ? piece(phase, .05, .60) : 1 - piece(phase, .62, .98);
  scene = scene.map((layer, index) => ({
    ...layer,
    shapes: layer.shapes.map(shape => {
      if (moving && work.id === 'fuji' && subject !== 'light' && layer.id.startsWith('cloud')) {
        const drift = { subtle: 16, natural: 46, bold: 98, cinema: 42 }[motion];
        shape = transform(shape, { x: drift * phase * intensity * (1 + .035 * shape.index) });
      }
      if (moving && work.id === 'wave') {
        if (!onlySpray && subject !== 'boat' && waveBody.has(layer.id)) {
          const scale = (motion === 'bold' ? .51 : motion === 'cinema' ? .38 : .27) * intensity;
          shape = transform(shape, { sx: 1 - .17 * (1 - rise) * intensity, sy: 1 - scale * (1 - rise), cx: 207, cy: 470,
            angle: .08 * (1 - rise) * intensity });
        }
        if (boats.has(layer.id) && (subject === 'boat' || subject === 'auto' && motion === 'cinema')) {
          const phaseOffset = phase * tau + index * .8;
          const envelope = intensity * pulse(phase);
          shape = transform(shape, { y: 9 * Math.sin(phaseOffset) * envelope, angle: .03 * Math.cos(phaseOffset) * envelope,
            cx: layer.id === 'leftBoat' ? 65 : layer.id === 'nearBoat' ? 381 : 596, cy: 338 });
        }
      }
      if (work.id === 'frog' && subject === 'base-path' && frogBody.has(layer.id)) {
        shape = transform(shape, { y: focusY - frogPose(artTime, values.jump).y });
      }
      if (motion === 'depth') {
        const depth = partDepth(work.id, layer.id, index);
        shape = transform(shape, { x: 56 * depth * Math.sin(tau * phase) * intensity, y: 9 * depth * pulse(phase) * intensity });
      }
      return lightScene(shape, layer.id, warmth);
    }),
  }));
  if (motion === 'formation') scene = assemble(scene, phase);

  const cameraZoom = camera === 'zoom' ? 1 + .35 * smooth(phase) : camera === 'pan' ? 1.22 : camera === 'follow' ? 1.26 : 1;
  const cameraX = camera === 'pan' ? mix(-70, 70, phase) : camera === 'follow' ? WIDTH / 2 - focusX : 0;
  const cameraY = camera === 'follow' ? HEIGHT / 2 - focusY : 0;
  const view = {
    zoom: track('zoom', cameraZoom),
    x: track('x', cameraX),
    y: track('y', cameraY),
  };
  return { scene, phase, time, view, values, paper, subject, artTime };
}

function basePath(ctx, phase, jump) {
  const expected = u => [249 + 274 * u, 318 - 552 * jump * u * (1 - u)];
  ctx.strokeStyle = '#274c55';
  ctx.fillStyle = '#f2d292';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(...expected(0));
  for (let i = 1; i <= 80; i++) ctx.lineTo(...expected(i / 80));
  ctx.stroke();
  ctx.setLineDash([]);
  const position = frogPose(phase, jump);
  ctx.beginPath();
  ctx.arc(position.x, position.baseY, 5, 0, tau);
  ctx.fill();
  ctx.stroke();
}

function paperTexture(ctx, paper, phase) {
  if (!paper) return;
  ctx.fillStyle = 'rgba(99,57,26,.14)';
  for (let i = 0; i < 260; i++) {
    const x = (i * 137.673) % WIDTH, y = (i * 102.838) % HEIGHT;
    ctx.fillRect(x, y, 1 + i % 5, 1);
  }
  if (paper === 2) {
    const center = mix(85, 670, phase);
    const glow = ctx.createRadialGradient(center, 180, 28, center, 180, 490);
    glow.addColorStop(0, 'rgba(255,231,182,.21)');
    glow.addColorStop(1, 'rgba(27,35,55,.2)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
}

export function paintFrame(canvas, project, side, seconds, dimensions = {}) {
  const frame = createFrame(project, side, seconds);
  const { format, fit } = project[side];
  const width = dimensions.width ?? formats[format].width;
  const height = dimensions.height ?? formats[format].height;
  if (![width, height].every(n => Number.isInteger(n) && n >= 2 && n <= 4096)) throw new RangeError('出力解像度を確認してください。');
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  let base = surfaces.get(canvas);
  if (!base) {
    base = canvas.ownerDocument.createElement('canvas');
    surfaces.set(canvas, base);
  }
  paintCanvas(base, frame.scene, WIDTH);
  const art = base.getContext('2d');
  if (frame.subject === 'base-path') basePath(art, frame.artTime, frame.values.jump);
  paperTexture(art, frame.paper, frame.phase);
  const { zoom, x, y } = frame.view;
  const scale = (fit === 'cover' ? Math.max : Math.min)(width / WIDTH, height / HEIGHT) * zoom;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = paperColor;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(base, (width - WIDTH * scale) / 2 + x * scale, (height - HEIGHT * scale) / 2 + y * scale, WIDTH * scale, HEIGHT * scale);
  return { phase: frame.phase, time: frame.time, width, height, view: frame.view, artTime: frame.artTime, values: frame.values };
}
