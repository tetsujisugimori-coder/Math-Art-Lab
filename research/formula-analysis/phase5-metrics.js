import {compare, coordinateTracks, evaluateFormula} from './engine.js';

export const coordinateTolerance = 1e-7;
const metadata = new Set(['expression', 'domain', 'effective', 'local', 'parent', 'visibility', 'style']);
const parameterNames = new Set(['u', 'x']);
const timeNames = new Set(['t', 'phase']);

export function syntaxVisits(node, test) {
  if (test(node)) return true;
  return node && typeof node === 'object' && Object.values(node).some((value) => syntaxVisits(value, test));
}

export function timeDependent(formula) {
  if (formula.frame || formula.motion.length) return true;
  return syntaxVisits([formula.parameterExpressions, formula.localExpressions, formula.parentExpressions, formula.visibleExpression,
    formula.elements.map(({geometry, localExpressions}) => [geometry, localExpressions])], (node) => timeNames.has(node));
}

function cutPoints(nodes, variableNames, scale = () => 1) {
  const cuts = new Set();
  syntaxVisits(nodes, (node) => {
    if (!Array.isArray(node) || !['<','<='].includes(node[0])) return false;
    const [, a, b] = node;
    for (const [name, value] of [[a, b], [b, a]]) {
      if (variableNames.has(name) && Number.isFinite(value)) cuts.add(value * scale(name));
    }
    return false;
  });
  return [...cuts].sort((a, b) => a - b);
}

function samples(min, max, cuts, divisions) {
  const margin = Math.max((max - min) * 1e-9, Number.EPSILON * Math.max(1, Math.abs(min), Math.abs(max)) * 8);
  const ends = [min, ...cuts.filter((cut) => min < cut && cut < max), max];
  const boundaries = ends.flatMap((value, index) => index
    ? [value - margin, value, value + margin, (ends[index - 1] + value) / 2] : [value, value + margin]);
  const grid = Array.from({length: divisions + 1}, (_, index) => min + (max - min) * index / divisions);
  return [...new Set([...grid, ...boundaries.filter((u) => u >= min && u <= max)])].sort((a, b) => a - b);
}

export function measureDisplacement(a, b, divisions = 96) {
  const domain = [Math.max(a.domain[0], b.domain[0]), Math.min(a.domain[1], b.domain[1])];
  const reason = (message) => ({reason: message, unit: '作品座標単位', tolerance: coordinateTolerance});
  if (domain[0] > domain[1]) return reason('共通パラメーター区間がありません');
  const next = new Map(b.elements.map((element) => [element.id, element]));
  if (a.elements.length !== b.elements.length) return reason('描画要素数が異なります');
  let maximum = 0, at = null, count = 0, largestGap = 0;
  for (const element of a.elements) {
    const other = next.get(element.id);
    if (!other) return reason('描画要素IDが対応しません');
    const start = coordinateTracks(a, element), end = coordinateTracks(b, other);
    if (start.layout !== end.layout) return reason('曲線のパラメーター構成が異なります');
    const cuts = cutPoints([element.geometry, other.geometry], parameterNames);
    for (const [index, track] of start.at.entries()) {
      const base = samples(...domain, cuts, divisions);
      const probe = (u) => {
        const p = track(u), q = end.at[index](u);
        const distance = Math.hypot(q[0] - p[0], q[1] - p[1]);
        count++;
        if (Number.isFinite(distance) && (at === null || distance > maximum)) {
          maximum = distance;
          at = {id: element.id, index, u, baseline: p, point: q};
        }
        return distance;
      };
      let prior = probe(base[0]);
      if (!Number.isFinite(prior)) return reason('有限値を得られません');
      for (let i = 1; i < base.length; i++) {
        const lo = base[i - 1], hi = base[i], mid = (lo + hi) / 2;
        const last = probe(hi), middle = probe(mid);
        if (!Number.isFinite(last) || !Number.isFinite(middle)) return reason('有限値を得られません');
        const refine = Math.abs(middle - (prior + last) / 2) > Math.max(coordinateTolerance * 8, .01 * Math.max(prior, last, middle));
        if (refine && ![probe((lo + mid) / 2), probe((mid + hi) / 2)].every(Number.isFinite)) return reason('有限値を得られません');
        largestGap = Math.max(largestGap, (hi - lo) / (refine ? 4 : 2));
        prior = last;
      }
    }
  }
  return {maximum, at, count, largestGap, domain, unit: '作品座標単位', tolerance: coordinateTolerance, proof: '有限観測'};
}

export function observeTime(work, formula, before = {}, after = {}, a, b, divisions = 64) {
  const unavailable=(reason)=>({status:'unobserved',reason,samples:0,cuts:[],changes:[],maximum:null,unknown:0,
    tolerance:coordinateTolerance,unit:'作品座標単位'});
  if (JSON.stringify(before) !== JSON.stringify(after)) return unavailable('編集状態が異なります');
  const min = Math.min(a, b), max = Math.max(a, b);
  if (!(max > min)) return unavailable('時間区間がありません');
  if (!timeDependent(formula) && !syntaxVisits(before, (node) => timeNames.has(node))) {
    return {...unavailable('式・変換・表示条件に時刻参照がない'),status:'fixed',maximum:0};
  }
  const cuts = cutPoints([formula, before], timeNames, (name) => name === 'phase' ? work.duration : 1)
    .filter((cut) => cut >= min && cut <= max);
  const times = samples(min, max, cuts, divisions);
  const first = evaluateFormula(formula, min, work, before, false);
  let maximum = 0, unknown = 0, endpoint = false, topTime = min;
  const changes = [];
  for (const [index, time] of times.entries()) {
    const frame = evaluateFormula(formula, time, work, before, false);
    const distance = measureDisplacement(first, frame, 4);
    if (distance.reason) unknown++;
    if (distance.maximum > maximum) { maximum = distance.maximum; topTime = time; }
    const altered = distance.maximum > coordinateTolerance || compare(first, frame).some(({key}) => metadata.has(key));
    if (time === max) endpoint = altered;
    const previous = changes.at(-1);
    if (altered && previous?.lastIndex === index - 1) {
      previous.to = time;
      previous.lastIndex++;
    } else if (altered) changes.push({from: time, to: time, lastIndex: index});
  }
  return {status: endpoint ? 'endpoint' : changes.length ? 'returned' : 'unobserved', samples: times.length,
    cuts, changes: changes.map(({from, to}) => ({from, to})), maximum, topTime, unknown,
    tolerance: coordinateTolerance, unit: '作品座標単位', reason: '有限標本と直接比較の境界を観測。標本間の変化は未証明'};
}
