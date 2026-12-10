import { fuji, wave } from '../ukiyoe/landscapes.mjs';
import { frog } from '../ukiyoe/animals.mjs';

export const VERSION = 'ukiyoe-comparison/1';
export const works = { wave, fuji, frog };
export const motions = {
  still: '静止', subtle: '微動', natural: '連続運動', bold: '誇張',
  formation: '数式の生成', depth: '層の視差（2.5D）', cinema: '映画的演出',
};
export const pacing = {
  linear: '等速', accelerate: '加速', decelerate: '減速', smoothstep: '加速・減速（Smoothstep）',
  pause: '静止と動きの交替', 'hold-end': '終端の余韻', swell: '徐々に強まる',
  return: '始点へ収束', sine: '正弦波で往復',
};
export const cameraModes = { fixed: '固定', zoom: '寄り', pan: 'パン', follow: '被写体を追随' };
export const formats = {
  original: { label: '数式版面 760:470', width: 760, height: 470 },
  '3:2': { label: '3:2（風景原典に近い）', width: 720, height: 480 },
  '16:9': { label: '16:9', width: 768, height: 432 },
  '4:3': { label: '4:3', width: 640, height: 480 },
  '1:1': { label: '1:1', width: 480, height: 480 },
  '9:16': { label: '9:16', width: 396, height: 704 },
};
export const subjects = {
  fuji: { auto: '動作方式の既定', cloud: '雲だけ', light: '光と色だけ' },
  frog: { auto: '動作方式の既定', 'base-path': '基準放物線', 'pose-path': '基準と姿勢補正の重ね描き' },
  wave: { auto: '動作方式の既定', spray: '飛沫だけ', boat: '舟だけ' },
};
export const easings = { linear: '直線', smooth: 'Smoothstep', hold: '次点まで停止' };
export const fits = { contain: '全景・余白あり', cover: '画面を満たす・見切れあり' };
export const papers = { 0: '均一', 1: '紙粒・擦れ', 2: '紙粒・移動光' };

export const comparisons = {
  fuji: {
    still: '山も雲も固定し、左右の稜線と樹海のバランスを観察する。',
    subtle: '山の座標を固定し、雲だけを小さく横に送る。',
    natural: '山を固定したまま、雲の流れと光の色を変える。',
    bold: '雲の移動距離と斜面の色差を増やして静けさへの影響を見る。',
    formation: '輪郭の標本点から、地色・空・山・樹海の順に重ねる。',
    depth: '空・山・樹海を平面層に分け、移動量の差で奥行きを比べる。',
    cinema: '山を固定して朝から夕方まで色を移し、光と雲で時間をつくる。',
  },
  frog: {
    still: '静止した胴と折りたたんだ後脚、着地面との高さを読む。',
    subtle: '跳ばずにしゃがみ込みの初期区間だけを使う。',
    natural: 'しゃがみ、放物線、四肢と胴の伸縮、着地を一続きに見る。',
    bold: '基準の跳躍高を上げ、滞空中の姿勢の変化が読み取りやすいか比べる。',
    formation: '水辺の上に重心軌道、影、奥の脚、胴、手前の脚、顔を組み立てる。',
    depth: '水辺、影、前後の脚を固定した絵の層としてずらす。',
    cinema: '滞空中の位相を遅くし、着地後に動きの余韻を残す。',
  },
  wave: {
    still: '爪のような波頭と遠くの富士、三艘の舟の位置関係を見る。',
    subtle: '波の輪郭と舟を固定し、楕円で描いた飛沫だけを動かす。',
    natural: '大波の胴と波頭の幾何を成長・収束させる。流体を解く計算は行っていない。',
    bold: '波体を大きく変形し、見切れや原画の構図への影響を見る。',
    formation: '標本点、藍の輪郭、地色から飛沫までの版を順に見せる。',
    depth: '富士・舟・波頭・前景を異なる距離の紙面として横に移動する。',
    cinema: '波頭を溜めて崩し、舟の揺れと光を同じ時刻で合わせる。流体を解く計算は行っていない。',
  },
};

const clamp = value => Math.max(0, Math.min(1, value));
export const smooth = value => clamp(value) ** 2 * (3 - 2 * clamp(value));
export const mix = (left, right, t) => left + (right - left) * t;
const into = (t, start, end) => smooth((t - start) / (end - start));

export function phaseAt(mode, t) {
  const u = clamp(t);
  switch (mode) {
    case 'accelerate': return u ** 2;
    case 'decelerate': return 1 - (1 - u) ** 2;
    case 'smoothstep': return smooth(u);
    case 'pause': return .45 * into(u, .12, .38) + .55 * into(u, .62, .92);
    case 'hold-end': return into(u, .05, .72);
    case 'swell': return u ** 3;
    case 'return': return u < .63 ? into(u, .10, .63) : 1 - into(u, .70, 1);
    case 'sine': return (1 - Math.cos(2 * Math.PI * u)) / 2;
    default: return u;
  }
}

const sharedTracks = [
  { key: 'motion', label: '動作の強さ', min: 0, max: 1, step: .01, defaultValue: 1 },
  { key: 'zoom', label: 'カメラの倍率', min: 1, max: 2, step: .01, defaultValue: 1 },
  { key: 'x', label: 'カメラの横位置', min: -150, max: 150, step: 1, defaultValue: 0 },
  { key: 'y', label: 'カメラの縦位置', min: -120, max: 120, step: 1, defaultValue: 0 },
  { key: 'light', label: '光の強さ', min: -1, max: 1, step: .01, defaultValue: 0 },
];

export function trackFields(workId) {
  const work = works[workId];
  return [...work.controls.map(field => ({ ...field, defaultValue: work.defaults[field.key] })), ...sharedTracks];
}

export function defaultProject(work = 'fuji') {
  if (!Object.hasOwn(works, work)) throw new RangeError('作品を確認してください。');
  const panel = { motion: 'still', pacing: 'linear', camera: 'fixed', subject: 'auto',
    format: 'original', fit: 'contain', paper: 0, tracks: {} };
  return {
    version: VERSION, work, duration: 7, detail: works[work].levels ? 2 : 1, rate: 1, loop: false,
    values: { ...works[work].defaults }, left: structuredClone(panel),
    right: { ...structuredClone(panel), motion: 'subtle' },
  };
}

function number(value, min, max, label) {
  if (!Number.isFinite(value) || value < min || value > max) throw new RangeError(label + 'の入力範囲を確認してください。');
  return value;
}

function choice(value, values, label) {
  if (typeof value !== 'string' || !Object.hasOwn(values, value)) throw new RangeError(label + 'を確認してください。');
  return value;
}

export function validateProject(candidate) {
  if (candidate?.version !== VERSION) throw new RangeError('第3次比較工房の設定JSONを指定してください。');
  const workId = choice(candidate.work, works, '作品');
  const work = works[workId];
  const result = defaultProject(workId);
  if (![1, 2, 3].includes(candidate.detail) || (!work.levels && candidate.detail !== 1)) throw new RangeError('精細度を確認してください。');
  result.detail = candidate.detail;
  result.duration = number(candidate.duration, 1, 30, '映像時間');
  result.rate = number(candidate.rate, .25, 2, '再生倍率');
  if (typeof candidate.loop !== 'boolean') throw new RangeError('ループ設定を確認してください。');
  result.loop = candidate.loop;
  for (const { key, min, max, label } of work.controls) result.values[key] = number(candidate.values?.[key], min, max, label);
  const fields = new Map(trackFields(workId).map(field => [field.key, field]));
  for (const side of ['left', 'right']) {
    const panel = candidate[side];
    if (!panel || !panel.tracks || typeof panel.tracks !== 'object' || Array.isArray(panel.tracks)) throw new RangeError('比較枠とキーフレームを確認してください。');
    const target = result[side];
    target.motion = choice(panel.motion, motions, '動作');
    target.pacing = choice(panel.pacing, pacing, '時間関数');
    target.camera = choice(panel.camera, cameraModes, 'カメラ');
    target.subject = choice(panel.subject, subjects[workId], '変化する対象');
    target.format = choice(panel.format, formats, '画面比率');
    target.fit = choice(panel.fit, fits, '構図');
    if (!Number.isInteger(panel.paper) || !Object.hasOwn(papers, panel.paper)) throw new RangeError('版画質感を確認してください。');
    target.paper = panel.paper;
    for (const [key, frames] of Object.entries(panel.tracks)) {
      const field = fields.get(key);
      if (!field || !Array.isArray(frames) || frames.length < 1 || frames.length > 12) throw new RangeError('キーフレームの項目と点数を確認してください。');
      const sorted = frames.map(frame => ({
        time: number(frame?.time, 0, result.duration, 'キーフレーム時刻'),
        value: number(frame?.value, field.min, field.max, field.label),
        easing: choice(frame?.easing, easings, 'イージング'),
      })).sort((a, b) => a.time - b.time);
      if (new Set(sorted.map(frame => frame.time)).size !== sorted.length) throw new RangeError('同じ項目に同時刻の点を配置できません。');
      target.tracks[key] = sorted;
    }
  }
  return result;
}

export function valueAt(frames, t, fallback) {
  if (!frames?.length) return fallback;
  const after = frames.findIndex(frame => frame.time > t);
  if (after === 0) return frames[0].value;
  if (after < 0) return frames.at(-1).value;
  const a = frames[after - 1], b = frames[after];
  let u = (t - a.time) / (b.time - a.time);
  if (a.easing === 'hold') u = 0;
  if (a.easing === 'smooth') u = smooth(u);
  return mix(a.value, b.value, u);
}

export function mapTime(project, side, t) {
  if (side !== 'left' && side !== 'right') throw new RangeError('比較枠を確認してください。');
  const time = clamp(t / project.duration) * project.duration;
  const phase = phaseAt(project[side].pacing, time / project.duration);
  return { time, phase };
}
