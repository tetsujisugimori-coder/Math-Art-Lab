import { transfers } from './transfers.mjs';

export const SIZE = 640;
export const TAU = 2 * Math.PI;
export const SEGMENTS = 720;
export const shapes = {
  circle: ['単位円', 'x = cos t, y = sin t　(0 ≤ t ≤ 2π)', t => [Math.cos(t), Math.sin(t)]],
  line: ['直線', 'x = 2t − 1, y = 0.45x　(0 ≤ t ≤ 1)', t => [2*t-1, .45*(2*t-1)]],
  rose: ['バラ曲線', 'r = cos(3t)　(0 ≤ t ≤ 2π)', t => [Math.cos(3*t)*Math.cos(t), Math.cos(3*t)*Math.sin(t)]],
  lissajous: ['リサージュ曲線', 'x = cos(3t), y = sin(2t)　(0 ≤ t ≤ 2π)', t => [Math.cos(3*t), Math.sin(2*t)]],
  spiral: ['アルキメデスの螺旋', 'r = t/(4π)　(0 ≤ t ≤ 4π)', t => [t/(2*TAU)*Math.cos(t), t/(2*TAU)*Math.sin(t)]],
  ...Object.fromEntries(Object.entries(transfers).map(([id, item]) => [id, [item.name, item.formula]])),
};

export function geometry(id, variant = 0) {
  if (Object.hasOwn(transfers, id)) return transfers[id].models[variant];
  const [, , point] = shapes[id];
  const domain = { line: 1, spiral: 2*TAU }[id] ?? TAU;
  return { paths: [Array.from({ length: SEGMENTS + 1 }, (_, i) => point(domain*i/SEGMENTS))], points: [] };
}

// Uniformly project an unchanged mathematical model into the plate.
export function project(model) {
  const point = ([x,y]) => [320 + 222*x, 320 - 222*y];
  return { paths: model.paths.map(path => path.map(point)), points: model.points.map(([x,y,kind]) => [...point([x,y]),kind]) };
}

export function randomStream(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
