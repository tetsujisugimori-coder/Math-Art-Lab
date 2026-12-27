import {evaluateFormula} from './engine.js';
import {measureDisplacement} from './phase5-metrics.js';

function reading(name, baseline, predicted, unit) {
  return {name, baseline, predicted, unit};
}

export function numericForecast(work, formula, before, after, time) {
  const early = evaluateFormula(formula, time, work, before);
  const late = evaluateFormula(formula, time, work, after);
  const rows = Object.entries(late.effective).map(([name, value]) => reading(name, early.effective[name], value, '模型単位'));
  const points = (frame) => frame.elements[0]?.points[0];
  const a = points(early), b = points(late);
  const dist = (before, after) => Math.hypot(after[0] - before[0], after[1] - before[1]);
  if (a && b) rows.push(reading('先頭描画点の移動量', 0, dist(a, b), '作品座標単位'));
  return {rows, early: a, geometry: measureDisplacement(early, late, 24), pointId: late.elements[0]?.id,
    coordinateNote: !a || !b ? '描画点がありません' : undefined};
}

export function matchForecast(work, formula, edit, time, prediction, renderedPaths) {
  const metadata = evaluateFormula(formula, time, work, edit, false);
  const observed = renderedPaths?.find(({id, displayed, opacity}) => displayed && opacity > 0 && id === prediction.pointId);
  const path = observed?.path?.match(/^M\s*(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s+(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/i);
  return prediction.rows.map((row) => {
    const coordinate = row.name === '先頭描画点の移動量';
    const actual = coordinate ? path && Math.hypot(+path[1] - prediction.early[0], +path[2] - prediction.early[1]) : metadata.effective[row.name];
    if (!Number.isFinite(actual)) return {...row, reason: coordinate ? '表示座標なし（非表示・画面外・原形座標）' : '同名実効値なし'};
    const error = Math.abs(actual - row.predicted);
    const relative = Math.abs(row.predicted) < 1e-12 ? null : error / Math.abs(row.predicted);
    const tolerance = coordinate ? 1e-6 : 1e-8;
    return {...row, actual, error, relative, tolerance, correct: error <= tolerance,
      source: coordinate ? '描画SVGの先頭座標（六桁丸め）' : '編集中モデルの同一評価器'};
  });
}
