import { invertCircle, invertPoint } from '../../src/circle-inversion.ts';

export const SIZE = 480;
export const SCALE = 144;
export const SEGMENTS = 720;
export const SEED = 71031;
export const TAU = 2 * Math.PI;
export const SOURCED_CIRCLE = { distance: 1.25, radius: 0.65 };

const inversion = invertCircle(SOURCED_CIRCLE.distance, SOURCED_CIRCLE.radius);
export const materials = {
  circle: { label: '単位円', formula: 'x = cos t, y = sin t　(0 ≤ t ≤ 2π)', point: t => [Math.cos(t), Math.sin(t)] },
  line: { label: '一本の直線', formula: 'x = −1 + 2t, y = 0.45x　(0 ≤ t ≤ 1)', point: t => [2*t-1, 0.45*(2*t-1)], end: 1 },
  rose: { label: 'バラ曲線', formula: 'r = cos 3t, x = r cos t, y = r sin t　(0 ≤ t ≤ 2π)', point: t => [Math.cos(3*t)*Math.cos(t), Math.cos(3*t)*Math.sin(t)] },
  lissajous: { label: 'リサージュ曲線', formula: 'x = sin(3t + π/2), y = sin 2t　(0 ≤ t ≤ 2π)', point: t => [Math.cos(3*t), Math.sin(2*t)] },
  inversion: { label: '023 円反転の像', formula: 'P ↦ P/‖P‖²　(中心 1.25, 半径 0.65 の原像)', point: t => {
    const q = invertPoint({ x: SOURCED_CIRCLE.distance + SOURCED_CIRCLE.radius * Math.cos(t), y: SOURCED_CIRCLE.radius * Math.sin(t) });
    return [(q.x - inversion.center) / inversion.radius, q.y / inversion.radius];
  }},
};
export function samples(id) {
  const material = materials[id];
  if (!material) throw new RangeError('Unknown material');
  return Array.from({ length: SEGMENTS + 1 }, (_, i) => material.point((material.end ?? TAU) * i / SEGMENTS));
}
export function pixel([x,y]) { return [SIZE/2 + x*SCALE, SIZE/2 - y*SCALE]; }
export function stylize(points, settings) {
  if (!settings.effects.includes('displacement')) return points;
  return points.map(([x,y],i) => [x, y + 0.085 * settings.strength * Math.sin(TAU*11*i/SEGMENTS)]);
}
export function randomStream(seed = SEED) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export const effects = {
  gradient: 'グラデーション', glow: '発光', blur: 'ぼかし', echo: '残像', particles: '粒子',
  paper: '紙目', vignette: '周辺減光', aberration: '色収差', streaks: '光芒', displacement: '変位',
};
export const presets = [
  { label:'すっぴん', strength:1, width:2.0, effects:[] },
  { label:'薄化粧', strength:1, width:3.0, effects:[] },
  { label:'普通', strength:0.8, width:3.7, effects:['gradient','glow'] },
  { label:'厚化粧', strength:1, width:4.3, effects:['gradient','glow','echo','particles','vignette','streaks'] },
  { label:'過剰装飾', strength:1.8, width:7, effects:['gradient','glow','blur','echo','particles','paper','vignette','aberration','streaks'] },
];
export const defaults = { material:'circle', renderer:'canvas', level:2, strength:presets[2].strength, effects:presets[2].effects };
export const renderers = {
  canvas:'Canvas 2D', svg:'SVG', p5:'p5.js', paper:'Paper.js', rough:'Rough.js',
  three:'Three.js 標準', bloom:'Three.js · Unreal Bloom', afterimage:'Three.js · Afterimage',
  post:'pmndrs/postprocessing', pixi:'PixiJS', filters:'PixiJS · Filters', shader:'Three.js · GLSL',
};
export function validatedSettings(value) {
  if (!value || typeof value !== 'object' || !Object.hasOwn(materials,value.material) ||
      !Object.hasOwn(renderers,value.renderer) || !Number.isInteger(value.level) ||
      value.level < 0 || value.level >= presets.length || !Number.isFinite(value.strength) ||
      value.strength < 0 || value.strength > 2 || !Array.isArray(value.effects) ||
      !value.effects.every(effect => Object.hasOwn(effects,effect))) throw new Error('設定の形式が正しくありません。');
  return { material:value.material, renderer:value.renderer, level:value.level,
    strength:value.strength, effects:[...new Set(value.effects)] };
}
