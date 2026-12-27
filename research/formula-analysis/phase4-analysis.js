import {compare, compareCoordinates, compareSampling, evaluateFormula} from './engine.js';
import {dependencies} from './presentation.js';

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const recordKeys = new Set(['expression', 'domain', 'effective', 'local', 'parent', 'coordinates', 'shape', 'visibility', 'style', 'sampling']);

export function predictImpact(work, formula, edit, time, root) {
  const frame = evaluateFormula(formula, time, work, edit, false);
  const edges = dependencies(formula, frame);
  const reached = new Set([root]);
  const paths = [];
  for (const node of reached) {
    for (const edge of edges) {
      if (edge[0] === node) { reached.add(edge[1]); paths.push(edge); }
    }
  }
  const derived = [...reached].filter((key) => key !== root);
  return {id: formula.id, part: formula.part, parts: [formula.partId], root, paths, derived,
    elements: reached.has('描画座標') || reached.has('表示状態') ? frame.elements.map((item) => item.id) : [],
    predicted: derived.length > 0};
}

export function comparePrediction(work, formula, before, after, time, forecast) {
  const a = evaluateFormula(formula, time, work, before, false);
  const b = evaluateFormula(formula, time, work, after, false);
  const changes = compare(a, b);
  const position = compareCoordinates(a, b);
  const sampling = compareSampling(a, b);
  if (position) changes.push(position);
  if (sampling) changes.push(sampling);
  const categories = changes.map(({key}) => key);
  const actual = categories.some((key) => recordKeys.has(key));
  const incompatible = categories.includes('incomparable');
  const verdict = incompatible ? 'unobserved' : forecast.predicted === actual ? 'match' : forecast.predicted ? 'unchanged' : 'unexpected';
  return {...forecast, actual, verdict, categories, maxDisplacement: position?.after?.maxDisplacement ?? null};
}

function boundaries(node, duration, output) {
  if (Array.isArray(node)) {
    const [operator, left, right] = node;
    if (['<', '<='].includes(operator)) {
      if (typeof right === 'number' && ['phase', 't'].includes(left)) output.add(left === 'phase' ? right * duration : right);
      if (typeof left === 'number' && ['phase', 't'].includes(right)) output.add(right === 'phase' ? left * duration : left);
    }
    for (const value of node) boundaries(value, duration, output);
  } else if (node && typeof node === 'object') {
    for (const value of Object.values(node)) boundaries(value, duration, output);
  }
}

// Exact breakpoints of supported comparisons supplement the finite probes.
export function probeFormula(work, formula, before, after, a, b, limit = 64) {
  if (!equal(before, after)) return {status: 'unobserved', reason: '異なる編集状態'};
  const lo = Math.min(a, b), hi = Math.max(a, b);
  if (lo === hi) return {status: 'unobserved', reason: '端点が同じ時刻'};
  const evaluate = (t) => evaluateFormula(formula, t, work, before, false);
  const same = (early, late) => !compare(early, late).some(({key}) => recordKeys.has(key));
  const first = evaluate(lo);
  if (!same(first, evaluate(hi))) return {status: 'endpoint', samples: 2};
  const edges = dependencies(formula, first);
  if (!formula.motion.length && !formula.frame && !edges.some(([from]) => ['phase', 't'].includes(from))) {
    return {status: 'fixed', samples: 2};
  }
  const cuts = new Set();
  boundaries(formula, work.duration, cuts);
  boundaries(before, work.duration, cuts);
  const points = [lo, ...[...cuts].filter((t) => t > lo && t < hi).sort((x, y) => x - y), hi];
  const candidates = points.slice(1).flatMap((end, i) => [(points[i] + end) / 2, end]).filter((t) => t < hi);
  for (let i = 1; i < 64; i++) candidates.push(lo + (hi - lo) * i / 64);
  const probes = [...new Set(candidates)].slice(0, limit);
  for (let i = 0; i < probes.length; i++) {
    if (!same(first, evaluate(probes[i]))) return {status: 'returned', at: probes[i], samples: i + 3, breakpoints: points.length - 2};
  }
  return {status: 'unobserved', reason: '有限観測点の間は未証明', samples: probes.length + 2, breakpoints: points.length - 2};
}

export function analysisStatus(streams, comparisonStamp, currentTime, model, running) {
  if (!comparisonStamp || comparisonStamp.epoch !== streams.epoch || comparisonStamp.model !== model) {
    return {state: running ? 'pending' : 'unobserved', drawTime: currentTime, analysisTime: null};
  }
  const aligned = Math.abs(currentTime - comparisonStamp.time) < 1e-7;
  return {state: aligned ? 'settled' : 'older', drawTime: currentTime, analysisTime: comparisonStamp.time,
    a: comparisonStamp.a, b: comparisonStamp.b, condition: comparisonStamp.condition};
}
