import { works } from '../ukiyoe/catalog.mjs';
import { WIDTH, HEIGHT, buildScene, clamp, contour, graph, oval, segment, smooth, transform } from '../ukiyoe/geometry.mjs';
import { frogPose } from '../ukiyoe/animals.mjs';

export const materials = {
  fibre: ['和紙の繊維', '細い繊維で、明るい地の余白に方向を作る。'],
  paper: ['紙の色むら', '広い明暗を緩やかに変え、白地と色面を馴染ませる。'],
  grain: ['木目', '一定方向の繰り返しを入れ、版面の流れを示す。'],
  bleed: ['顔料のにじみ', '隣り合う色面の境界に淡い刷りを重ねる。'],
  wear: ['摺りのかすれ', 'まとまりのある小さな印刷抜けで面の均一さを崩す。'],
  offset: ['版ずれ', '元の輪郭を保ち、色版を横にずらして二重縁を作る。'],
  gradient: ['ぼかし摺り', '上から下への調子で空と前景の奥行きを分ける。'],
  line: ['輪郭の強弱', '線幅と濃淡を変え、輪郭に前後の優先度を作る。'],
  age: ['古版画の色調', '白と明るい色に暖色を重ね、色の対比を和らげる。'],
};
export const printPresets = {
  plain: {},
  quiet: { fibre: .46, paper: .62, gradient: .55, age: .15 },
  impression: { grain: .55, wear: .62, offset: .5, line: .55, bleed: .28 },
};
export const rigModes = { path: '基準軌道', angles: '直接角度', ease: '補間角度', ik: '接地点から逆算' };
export const moods = { morning: '朝', noon: '昼', evening: '夕方', night: '夜・月光', cycle: '朝から夜' };
export const skies = { clear: '澄んだ空', clouds: '雲', mist: '霧', rain: '雨' };
export const cameras = { fixed: '固定', pan: 'パン', zoom: '寄り', layers: '層の視差' };
export const worksById = Object.fromEntries(works.map(work => [work.id, work]));
export const timings = { linear: '等速', pause: '静止と動き', ease: '緩急', hold: '余韻' };

const cases = {
  fuji: '赤富士', wave: '神奈川沖浪裏', frog: '蛙', cat: '猫', ghost: '妖怪',
};
export const worksOfStudy = cases;
const bounded = (value, min, max, label) => {
  if (!Number.isFinite(value) || value < min || value > max) throw new RangeError(label + 'の範囲を確認してください。');
  return value;
};
const choice = (value, options, label) => {
  if (typeof value !== 'string' || !Object.hasOwn(options, value)) throw new RangeError(label + 'を確認してください。');
  return value;
};
const mix = (a, b, time) => a + (b - a) * time;
const timeAt = (t, mode) => ({
  linear: t, pause: t < .32 ? 0 : t > .8 ? 1 : (t - .32) / .48,
  ease: smooth(t), hold: smooth(t / .7),
})[mode];

export function newProject(work = 'fuji') {
  return { schema: 'ukiyoe-studio/4', work, seed: 1974, level: 2, duration: 7,
    timing: 'hold', rig: 'ik', motion: .75, overlay: false, mood: 'cycle',
    sky: 'clouds', camera: 'fixed', light: .55, shapeMotion: false, print: { ...printPresets.quiet } };
}

export function validateProject(project) {
  if (project?.schema !== 'ukiyoe-studio/4') throw new RangeError('第4次の設定JSONを選択してください。');
  const work = choice(project.work, cases, '作品');
  if (![1, 2, 3].includes(project.level) || ![3, 7, 15].includes(project.duration) || !Number.isInteger(project.seed) ||
    typeof project.overlay !== 'boolean' || typeof project.shapeMotion !== 'boolean') throw new RangeError('時刻・精細度・seedを確認してください。');
  const output = { ...newProject(work), level: project.level, duration: project.duration,
    seed: bounded(project.seed, 0, 4294967295, 'seed'), timing: choice(project.timing, timings, '緩急'),
    rig: choice(project.rig, rigModes, '関節方式'), motion: bounded(project.motion, 0, 1, '動き'),
    overlay: project.overlay, mood: choice(project.mood, moods, '光の時間帯'),
    sky: choice(project.sky, skies, '空気'), camera: choice(project.camera, cameras, 'カメラ'),
    light: bounded(project.light, 0, 1, '光'), shapeMotion: project.shapeMotion, print: {} };
  for (const key of Object.keys(materials)) output.print[key] = bounded(project.print?.[key] ?? 0, 0, 1, materials[key][0]);
  return output;
}

export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function solveLeg(hip, goal, first, next, turn = 1) {
  const dx = goal[0] - hip[0], dy = goal[1] - hip[1];
  const direction = Math.atan2(dy, dx);
  const length = clamp(Math.hypot(dx, dy), Math.abs(first - next) + .001, first + next - .001);
  const bend = Math.acos(clamp((first * first + length * length - next * next) / (2 * first * length), -1, 1));
  const angle = direction + bend * turn;
  return { knee: [hip[0] + first * Math.cos(angle), hip[1] + first * Math.sin(angle)],
    foot: [hip[0] + length * Math.cos(direction), hip[1] + length * Math.sin(direction)] };
}

const drawLayer = (id, label, shapes) => ({ id, label, method: label, shapes });
function reasonedRig(project, t, jump) {
  const geometry = frogPose(t, jump);
  const x = geometry.x;
  const y = project.rig === 'path' ? geometry.baseY : geometry.y;
  const up = 4 * t * (1 - t);
  const lengths = [48, 52];
  const hip = [x - 24, y + 9];
  let knee, foot;
  if (project.rig === 'ik') {
    ({ knee, foot } = solveLeg(hip, [x + mix(-40, 47, t), 332 - 55 * up * project.motion], ...lengths));
  } else {
    const bound = project.rig === 'ease' ? smooth(up) : up;
    const a = (2.69 - 1.72 * bound) * project.motion + .22;
    const b = a - 1.96 + .85 * bound;
    knee = [hip[0] + lengths[0] * Math.cos(a), hip[1] + lengths[0] * Math.sin(a)];
    foot = [knee[0] + lengths[1] * Math.cos(b), knee[1] + lengths[1] * Math.sin(b)];
  }
  return { x, y, hip, knee, foot, lengths, geometry,
    fore: [[x + 27, y + 1], [x + 40 + 13 * up, y + 19], [x + 55 + 16 * up, y + 36 - 38 * up]] };
}

function creature(project, time, enabled) {
  const t = enabled ? time : 0;
  const work = worksById[project.work];
  const jump = work.id === 'frog' ? work.defaults.jump * (enabled ? .75 + .5 * project.motion : 1) : null;
  const values = jump === null ? work.defaults : { ...work.defaults, jump };
  const scene = buildScene(work, { time: project.work === 'frog' ? t : 0, level: project.level, values });
  if (!enabled) return scene;
  const amplitude = project.motion;
  if (work.id === 'cat') {
    const stretch = Math.sin(Math.PI * t) ** 2 * amplitude;
    return scene.map(layer => layer.id === 'paper' || layer.id.includes('ground') || layer.id.includes('shadow') ? layer : ({
      ...layer, shapes: layer.shapes.map(shape => transform(shape, { sx: 1 + .22 * stretch, sy: 1 - .14 * stretch,
        x: 9 * stretch, y: 12 * stretch, cx: 365, cy: 291,
        angle: layer.id.includes('tail') ? .18 * stretch * Math.sin(t * Math.PI * 4) : 0 })),
    }));
  }
  if (work.id === 'ghost') {
    const apparition = amplitude * Math.sin(Math.PI * t) ** 2;
    return scene.map(layer => {
      if (['paper', 'moon', 'mist', 'frame'].includes(layer.id)) return layer;
      const floating = layer.id !== 'net';
      return { ...layer, shapes: layer.shapes.map(shape => ({ ...transform(shape, {
        x: 26 * apparition * Math.sin(t * Math.PI * 2), y: floating ? -24 * apparition : 0,
        sx: 1 + .16 * apparition, sy: 1 + .19 * apparition, angle: .11 * apparition }),
      opacity: shape.opacity * (floating ? .64 + .36 * apparition : 1) })) };
    });
  }
  const rig = reasonedRig(project, t, jump);
  if (project.rig === 'path') {
    const body = new Set(['farLimbs', 'body', 'frontLimbs', 'face']);
    return scene.map(layer => !body.has(layer.id) ? layer :
      { ...layer, shapes: layer.shapes.map(shape => transform(shape, { y: rig.y - rig.geometry.y })) });
  }
  const line = '#30473b', lit = '#a2a45a';
  const limbs = [
    segment(rig.hip, rig.knee, '#293d35', 16), segment(rig.hip, rig.knee, '#879450', 10),
    segment(rig.knee, rig.foot, line, 10), segment(rig.knee, rig.foot, lit, 5),
    segment(rig.fore[0], rig.fore[1], line, 9), segment(rig.fore[1], rig.fore[2], '#79884a', 7),
    oval(...rig.foot, 10, 3.2, lit, line, 1, -.3),
  ];
  if (project.overlay) {
    limbs.push(graph(u => {
      const n = (u - 249) / 274;
      return 318 - 552 * jump * n * (1 - n);
    }, 249, 523, '#9b392c', 1.5, 'y=318−552·jump·u(1−u)'));
    limbs.push(...[rig.hip, rig.knee, rig.foot, ...rig.fore].map(([x, y]) => oval(x, y, 4.2, 4.2, '#f7e0ad', line, 1)));
    limbs.push(oval(rig.x, rig.y, 5.5, 5.5, '#e3a94d', '#693a2b', 2));
  }
  return scene.filter(layer => layer.id !== 'trajectory').map(layer => layer.id === 'frontLimbs'
    ? drawLayer('rig', '関節・接地の対照', limbs) : layer);
}

export const characterWorks = new Set(['frog', 'cat', 'ghost']);
export function frameData(source, mode, seconds, right = true) {
  const project = validateProject(source);
  const time = clamp(seconds, 0, project.duration);
  const phase = timeAt(time / project.duration, project.timing);
  const work = worksById[project.work];
  let scene;
  if (mode === 'character' && characterWorks.has(work.id)) scene = creature(project, phase, right);
  else {
    const motion = right && mode === 'cinema' && project.shapeMotion;
    scene = buildScene(work, { time: motion ? phase * project.motion : 0, level: project.level, values: work.defaults });
    if (motion && work.id === 'fuji') scene = scene.map(layer => layer.id === 'cloudBand'
      ? { ...layer, shapes: layer.shapes.map(shape => transform(shape, { x: phase * project.motion * 32 })) } : layer);
  }
  return { schema: 'ukiyoe-sampled-scene/1', work: work.code, workId: work.id, coordinates: {
    units: 'sample-space', origin: 'top-left', width: WIDTH, height: HEIGHT, positiveX: 'right', positiveY: 'down',
  }, time, phase, mode, side: right ? 'variation' : 'reference', level: project.level, project,
  layers: scene.map(({ id, label, method, shapes }) => ({ id, label, method, shapes })) };
}

export function shapeIdentity(frame) {
  return JSON.stringify(frame.layers.map(layer => [layer.id, layer.shapes.map(shape => [shape.closed, shape.points])]));
}

export function readProject(value) {
  if (value?.version !== 'ukiyoe-comparison/1') return { project: validateProject(value), legacy: false };
  const work = choice(value.work, cases, '作品');
  const current = newProject(work);
  if ([3, 7, 15].includes(value.duration)) current.duration = value.duration;
  if ([1, 2, 3].includes(value.detail)) current.level = value.detail;
  return { project: validateProject(current), legacy: true };
}
