import { brush, contour, HEIGHT, oval, WIDTH } from '../ukiyoe/geometry.mjs';

export const formulaTypes = {
  sine: { label: '正弦曲線', description: 'y = c + a sin(f(x − x₀))、左端から右端まで。', fields: [
    ['a', '振幅 a', 28, -200, 200], ['f', '角周波数 f', .025, 0, .25, .001], ['c', 'y 切片 c', 240, -150, 620],
    ['x0', '左端 x₀', 90, 0, WIDTH], ['x1', '右端 x₁', 670, 0, WIDTH],
  ] },
  quadratic: { label: '二次式', description: 'y = a(x − h)² + k、左端から右端まで。', fields: [
    ['a', '係数 a', .002, -.02, .02, .0005], ['h', '頂点位置 h', 380, 0, WIDTH], ['k', '頂点高さ k', 190, 0, HEIGHT],
    ['x0', '左端 x₀', 155, 0, WIDTH], ['x1', '右端 x₁', 605, 0, WIDTH],
  ] },
  ellipse: { label: '楕円', description: 'x = cx + rx cos t、y = cy + ry sin t。', fields: [
    ['cx', '中心 x', 380, 0, WIDTH], ['cy', '中心 y', 235, 0, HEIGHT], ['rx', '横半径', 85, 1, 380], ['ry', '縦半径', 44, 1, 235],
  ] },
  bezier: { label: '三次ベジェ', description: 'B(t) = (1−t)³P₀ + 3t(1−t)²P₁ + 3t²(1−t)P₂ + t³P₃、0 ≤ t ≤ 1。', fields: [
    ['x0', '始点 x', 140, 0, WIDTH], ['y0', '始点 y', 360, 0, HEIGHT], ['x1', '制御点1 x', 210, 0, WIDTH],
    ['y1', '制御点1 y', 120, 0, HEIGHT], ['x2', '制御点2 x', 450, 0, WIDTH], ['y2', '制御点2 y', 410, 0, HEIGHT],
    ['x3', '終点 x', 620, 0, WIDTH], ['y3', '終点 y', 124, 0, HEIGHT],
  ] },
};

export const keyFields = [
  ['time', '時刻', 0, 100, .1], ['zoom', 'ズーム', 1, 2.5, .01], ['x', '横移動', -30, 30, .5],
  ['y', '縦移動', -30, 30, .5], ['saturation', '彩度', 0, 180, 1], ['coefficient', '係数', -1000, 1000, .01],
];
const keyDefault = { zoom: 1, x: 0, y: 0, saturation: 100, coefficient: null };
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const clone = value => JSON.parse(JSON.stringify(value));

export function newProject(work, presetId) {
  return { version: 1, work: work.id, values: { ...work.defaults }, level: work.levels ? 3 : 1, renderer: 'canvas',
    print: presetId, effects: {}, added: [], easing: 'linear', track: '', keyed: false, keyframes: [
      { time: 0, ...keyDefault }, { time: 100, ...keyDefault },
    ] };
}

export function checkedCurve(kind, values) {
  if (!Object.hasOwn(formulaTypes, kind)) throw new RangeError('式の種類を確認してください。');
  const result = { kind };
  for (const [key, label, , min, max] of formulaTypes[kind].fields) {
    if (!inRange(values[key], min, max)) throw new RangeError(label + 'の範囲を確認してください。');
    result[key] = values[key];
  }
  if ((kind === 'sine' || kind === 'quadratic') && result.x0 >= result.x1) throw new RangeError('右端を左端より大きくしてください。');
  if (typeof values.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(values.color) || !inRange(values.width, .5, 12)) throw new RangeError('色と線幅を確認してください。');
  return { ...result, color: values.color, width: values.width, hidden: values.hidden === true };
}

export function curveShape(curve) {
  const { kind, color, width } = curve;
  if (kind === 'ellipse') return oval(curve.cx, curve.cy, curve.rx, curve.ry, 'none', color, width);
  if (kind === 'bezier') return brush([curve.x0, curve.y0], [[curve.x1, curve.y1, curve.x2, curve.y2, curve.x3, curve.y3]], color, width);
  const points = Array.from({ length: 121 }, (_, i) => {
    const x = curve.x0 + (curve.x1 - curve.x0) * i / 120;
    return [x, kind === 'sine' ? curve.c + curve.a * Math.sin(curve.f * (x - curve.x0)) : curve.a * (x - curve.h) ** 2 + curve.k];
  });
  return contour(points, 'none', color, width, false, kind === 'sine' ? 'y = c + a sin(f(x − x₀))' : 'y = a(x − h)² + k');
}

export function validateProject(candidate, works, presets, availableEffects) {
  const work = works.find(w => w.id === candidate?.work);
  if (!work || candidate.version !== 1) throw new RangeError('工房の設定ファイルを指定してください。');
  const clean = newProject(work, presets[0].id);
  for (const {key, min, max} of work.controls) {
    const value = candidate.values?.[key];
    if (!inRange(value, min, max)) throw new RangeError('係数の範囲を確認してください。');
    clean.values[key] = value;
  }
  if ([1, 2, 3].includes(candidate.level) && work.levels) clean.level = candidate.level;
  if (['canvas', 'svg'].includes(candidate.renderer)) clean.renderer = candidate.renderer;
  if (presets.some(p => p.id === candidate.print)) clean.print = candidate.print;
  for (const { id } of availableEffects) {
    if (typeof candidate.effects?.[id] === 'boolean') clean.effects[id] = candidate.effects[id];
  }
  if (!Array.isArray(candidate.added) || candidate.added.length > 12) throw new RangeError('追加曲線は12本までです。');
  clean.added = candidate.added.map(value => checkedCurve(value?.kind, value ?? {}));
  if (['linear', 'smooth', 'hold'].includes(candidate.easing)) clean.easing = candidate.easing;
  const control = work.controls.find(c => c.key === candidate.track);
  if (control) clean.track = control.key;
  if (!Array.isArray(candidate.keyframes) || !inRange(candidate.keyframes.length, 2, 12)) throw new RangeError('キーフレームは2〜12点にしてください。');
  clean.keyframes = candidate.keyframes.map(frame => {
    const result = {};
    for (const [key, label, min, max] of keyFields) {
      const value = frame?.[key];
      if (key === 'coefficient' && value === null) {
        result[key] = null;
        continue;
      }
      if (!(key === 'coefficient' && control ? inRange(value, control.min, control.max) : inRange(value, min, max))) throw new RangeError(label + 'の範囲を確認してください。');
      result[key] = value;
    }
    return result;
  }).sort((a, b) => a.time - b.time);
  if (new Set(clean.keyframes.map(k => k.time)).size !== clean.keyframes.length) throw new RangeError('同じ時刻にキーフレームを複数設定できません。');
  clean.keyed = candidate.keyed === true;
  return clean;
}

export function viewAt(project, time) {
  if (!project.keyed) return clone(keyDefault);
  const frames = [...project.keyframes].sort((a, b) => a.time - b.time);
  const percent = time * 100;
  const after = frames.findIndex(k => k.time > percent);
  if (after === 0) return frames[0];
  if (after < 0) return frames.at(-1);
  const a = frames[after - 1], b = frames[after];
  let f = (percent - a.time) / (b.time - a.time);
  if (project.easing === 'hold') f = 0;
  if (project.easing === 'smooth') f = f * f * (3 - 2 * f);
  return Object.fromEntries(Object.keys(keyDefault).map(key => [
    key, a[key] === null || b[key] === null ? a[key] : a[key] + (b[key] - a[key]) * f,
  ]));
}

export const snapshot = clone;
