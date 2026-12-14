import {certifyEdit} from './bounds.js';

export const EPSILON = 1e-8;
export const identity = Object.freeze([1, 0, 0, 1, 0, 0]);
export const labels = {
  expression: '関数形式・式', coefficients: '入力係数', domain: '定義域', time: '時間変数',
  effective: '実効値', local: '局所変換', parent: '親部位の変換', coordinates: '描画座標',
  visibility: '表示状態', camera: 'カメラ', style: '色彩・描画効果',
};
export const kinds = {
  bezier: '三次ベジェ', ellipse: '媒介変数・楕円', explicit: '明示関数', parametric: '媒介変数',
  polyline: '折れ線・手動座標', manual: '手動座標・地色',
  area: '関数の間の領域',
};

const sum = (values) => values.reduce((a, b) => a + b, 0);
const product = (values) => values.reduce((a, b) => a * b, 1);
const operations = {
  '+': sum, '*': product, '-': ([a, b]) => b === undefined ? -a : a - b,
  '/': ([a, b]) => a / b, '^': ([a, b]) => a ** b,
  sin: ([a]) => Math.sin(a), cos: ([a]) => Math.cos(a),
  min: (v) => Math.min(...v), max: (v) => Math.max(...v),
  '<': ([a, b]) => a < b, '<=': ([a, b]) => a <= b,
  smooth: ([a]) => { const u = Math.min(1, Math.max(0, a)); return u * u * (3 - 2 * u); },
};

export function evaluate(expression, variables) {
  if (typeof expression === 'number') return expression;
  if (typeof expression === 'string') return variables[expression];
  const [operator, ...operands] = expression;
  if (operator === 'case') return evaluate(operands[evaluate(operands[0], variables) ? 1 : 2], variables);
  return operations[operator](operands.map((operand) => evaluate(operand, variables)));
}

export function latex(expression, independent = 'u') {
  if (!Array.isArray(expression)) return typeof expression === 'number'
    ? String(+expression.toPrecision(11)) : '\\mathrm{' + (expression === 'u' ? independent : expression).replaceAll('_', '\\_') + '}';
  const [operator, ...args] = expression;
  const terms = args.map((argument) => latex(argument, independent));
  if (operator === 'case') return '\\begin{cases}' + terms[1] + '&' + terms[0] + '\\\\' + terms[2] + '&\\text{otherwise}\\end{cases}';
  if (operator === '<' || operator === '<=') return terms[0] + (operator === '<' ? '<' : '\\le ') + terms[1];
  if (operator === '^') return '\\left(' + terms[0] + '\\right)^{' + terms[1] + '}';
  if (operator === '/') return '\\frac{' + terms[0] + '}{' + terms[1] + '}';
  if (operator === '-' && terms.length === 1) return '-\\left(' + terms[0] + '\\right)';
  if (['+', '-', '*'].includes(operator)) return '\\left(' + terms.join(operator === '*' ? ' \\cdot ' : operator) + '\\right)';
  return '\\operatorname{' + operator + '}\\left(' + terms.join(', ') + '\\right)';
}

export function applyMatrix([x, y], [a, b, c, d, e, f]) {
  return [a * x + c * y + e, b * x + d * y + f];
}

function bezierPoint(points, u) {
  const v = 1 - u;
  return [0, 1].map((i) => v ** 3 * points[0][i] + 3 * v ** 2 * u * points[1][i]
    + 3 * v * u ** 2 * points[2][i] + u ** 3 * points[3][i]);
}

function samples(fn, [min, max], count) {
  return Array.from({length: count + 1}, (_, index) => fn(min + (max - min) * index / count));
}

function segmentSamples(segments, domain, count, pointAt) {
  const points = [];
  for (let index = 0; index < segments.length; index++) {
    const lo = Math.max(0, domain[0] * segments.length - index);
    const hi = Math.min(1, domain[1] * segments.length - index);
    if (hi > lo) {
      const next = samples((u) => pointAt(segments[index], u), [lo, hi], count);
      points.push(...(points.length ? next.slice(1) : next));
    }
  }
  return points;
}

function geometryPoints(geometry, domain, variables) {
  const point = (coordinates) => coordinates.map((item) => evaluate(item, variables));
  switch (geometry.kind) {
    case 'bezier': {
      const segments = (geometry.segments ?? [geometry.points]).map((segment) => segment.map(point));
      return segmentSamples(segments, domain, geometry.samples ?? 16, bezierPoint);
    }
    case 'ellipse': {
      const center = point(geometry.center);
      const [rx, ry] = point(geometry.radii);
      const angle = evaluate(geometry.angle ?? 0, variables);
      return samples((u) => applyMatrix([rx * Math.cos(u), ry * Math.sin(u)],
        [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), ...center]), domain, geometry.samples ?? 48);
    }
    case 'manual':
    case 'polyline': {
      const points = geometry.points.map(point);
      return segmentSamples(points.slice(1).map((end, i) => [points[i], end]), domain, 1,
        ([a, b], u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
    }
    case 'explicit':
    case 'parametric':
      return samples((u) => {
        const scope = {...variables, u, x: u};
        return [geometry.kind === 'explicit' ? u : evaluate(geometry.x, scope), evaluate(geometry.y, scope)];
      }, domain, geometry.samples ?? 56);
    case 'area': {
      const boundary = (expression) => samples((u) => [u, evaluate(expression, {...variables, u, x: u})], domain, geometry.samples ?? 72);
      const upper = boundary(geometry.top);
      const lower = boundary(geometry.bottom);
      if (upper.some((point, i) => point[1] > lower[i][1] + EPSILON)) throw new RangeError('領域の上下の境界が交差しています。');
      return [...upper, ...lower.reverse()];
    }
    default:
      throw new TypeError('描画形式を確認してください。');
  }
}

export function evaluateFormula(formula, t, work, edit = {}, includePoints = true) {
  const params = {...formula.params, ...edit.params};
  const variables = {...params, t, phase: t / work.duration, pi: Math.PI};
  const effective = {};
  for (const [key, expression] of Object.entries(formula.parameterExpressions ?? {})) {
    effective[key] = variables[key] = evaluate(expression, variables);
  }
  const frame = formula.frame?.(t, params) ?? {};
  Object.assign(effective, frame.params);
  Object.assign(variables, frame.params);
  const local = frame.local ?? formula.localExpressions?.map((item) => evaluate(item, variables)) ?? identity;
  const parent = frame.parent ?? formula.parentExpressions?.map((item) => evaluate(item, variables)) ?? identity;
  if (![...Object.values(effective), ...local, ...parent].every(Number.isFinite)) throw new RangeError('実効値・変換の有限値を確認してください。');
  const originalVisibility = frame.visible ?? (formula.visibleExpression === undefined || Boolean(evaluate(formula.visibleExpression, variables)));
  const visible = edit.hidden === undefined ? originalVisibility : !edit.hidden;
  const domain = edit.domain ?? frame.domain ?? formula.domain;
  const fullDomain = domain.every((n, i) => n === formula.domain[i]);
  const elements = formula.elements.map((element) => {
    const geometry = edit.expression === undefined ? element.geometry : {...element.geometry, y: edit.expression};
    const style = {...element.style, ...frame.style, ...edit.style};
    const elementLocal = element.localExpressions?.map((item) => evaluate(item, variables)) ?? identity;
    if (!elementLocal.every(Number.isFinite)) throw new RangeError('描画要素の変換が有限ではありません。');
    const common = {id: element.id, geometry, style, local: elementLocal, closed: Boolean(element.closed && (fullDomain || geometry.kind === 'area'))};
    if (!includePoints) return common;
    const rawPoints = geometryPoints(geometry, domain, variables);
    const points = rawPoints.map((point) => applyMatrix(applyMatrix(applyMatrix(point, elementLocal), local), parent));
    if (points.some((point) => point.some((value) => !Number.isFinite(value) || Math.abs(value) > 10000))) {
      throw new RangeError('描画範囲内の有限値を指定してください。');
    }
    return {...common, rawPoints, points};
  });
  return {id: formula.id, t, domain, params, effective, local, parent, elements, visible};
}

export function expressionLatex(geometry) {
  switch (geometry.kind) {
    case 'bezier': return 'B_j(u)=(1-u)^3P_{j,0}+3(1-u)^2uP_{j,1}+3(1-u)u^2P_{j,2}+u^3P_{j,3},\\quad 0\\le u\\le1';
    case 'ellipse': return 'P(u)=C+R_{\\theta}(r_x\\cos u,\\,r_y\\sin u),\\quad C=' + vectorLatex(geometry.center)
      + ',\\quad (r_x,r_y)=' + vectorLatex(geometry.radii) + ',\\quad \\theta=' + latex(geometry.angle ?? 0);
    case 'explicit': return 'y=' + latex(geometry.y, 'x');
    case 'parametric': return 'x(u)=' + latex(geometry.x) + ',\\qquad y(u)=' + latex(geometry.y);
    case 'area': return latex(geometry.top, 'x') + '\\le y\\le ' + latex(geometry.bottom, 'x');
    case 'polyline': return 'P_j(u)=(1-u)P_j+uP_{j+1}';
    default: return '';
  }
}

export const vectorLatex = (point) => '\\left(' + point.map((coordinate) => latex(coordinate)).join(',') + '\\right)';

export function geometryValues(geometry) {
  if (geometry.kind === 'bezier') return (geometry.segments ?? [geometry.points]).map((segment, i) =>
    'B' + (i + 1) + '　' + segment.map(vectorLatex).join(', '));
  if (geometry.points) return [geometry.points.map(vectorLatex).join(', ')];
  return [];
}

function equal(a, b) {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= EPSILON * Math.max(1, Math.abs(a), Math.abs(b));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && equal(a[key], b[key]));
  }
  return false;
}

export function compare(a, b) {
  const fields = {
    expression: [a.elements.map(({geometry}) => geometry), b.elements.map(({geometry}) => geometry)],
    coefficients: [a.params, b.params], domain: [a.domain, b.domain], effective: [a.effective, b.effective],
    local: [[a.local, ...a.elements.map((element) => element.local)], [b.local, ...b.elements.map((element) => element.local)]],
    parent: [a.parent, b.parent], visibility: [a.visible, b.visible],
    style: [a.elements.map(({style}) => style), b.elements.map(({style}) => style)],
  };
  const changed = Object.entries(fields).filter(([, [before, after]]) => !equal(before, after))
    .map(([key, [before, after]]) => ({key, before, after}));
  if (a.t !== b.t && changed.some(({key}) => ['effective', 'local', 'parent', 'domain', 'visibility', 'style'].includes(key))) {
    changed.unshift({key: 'time', before: a.t, after: b.t});
  }
  return changed;
}

export function compareCoordinates(a, b) {
  let max = 0;
  let first;
  let countA = 0;
  let countB = 0;
  let changed = false;
  a.elements.forEach(({points}, elementIndex) => {
    const next = b.elements[elementIndex]?.points ?? [];
    countA += points.length;
    countB += next.length;
    changed ||= points.length !== next.length;
    for (let i = 0; i < Math.min(points.length, next.length); i++) {
      const displacement = Math.hypot(next[i][0] - points[i][0], next[i][1] - points[i][1]);
      max = Math.max(max, displacement);
      if (!equal(points[i], next[i])) {
        changed = true;
        first ??= {before: points[i], after: next[i]};
      }
    }
  });
  if (changed) return {key: 'coordinates', before: {sampleCount: countA, ...first?.before && {point: first.before}},
    after: {sampleCount: countB, maxDisplacement: max, ...first?.after && {point: first.after}}};
}

const plain = (value) => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
const editableOps = new Map([['+', [2, 4]], ['-', [1, 2]], ['*', [2, 4]], ['sin', [1, 1]], ['cos', [1, 1]]]);

function validateExpression(expression, variables, budget, depth = 0) {
  if (--budget.nodes < 0 || depth > 8) throw new RangeError('数式は64ノード・深さ8までです。');
  if (typeof expression === 'number' && Number.isFinite(expression) && Math.abs(expression) <= 10000) return;
  if (typeof expression === 'string' && variables.includes(expression)) return;
  if (Array.isArray(expression) && editableOps.has(expression[0])) {
    const [min, max] = editableOps.get(expression[0]);
    if (expression.length - 1 >= min && expression.length - 1 <= max) {
      for (const term of expression.slice(1)) validateExpression(term, variables, budget, depth + 1);
      return;
    }
  }
  throw new TypeError('数式の数値・変数・演算子を確認してください。');
}

export function validateEdit(formula, candidate, work) {
  if (!plain(candidate) || Object.keys(candidate).some((key) => !['params', 'domain', 'expression', 'hidden'].includes(key))) {
    throw new TypeError('未対応の編集項目があります。');
  }
  const edit = {};
  if (Object.hasOwn(candidate, 'params')) {
    if (!plain(candidate.params)) throw new TypeError('係数はオブジェクトで指定してください。');
    edit.params = {};
    for (const [key, value] of Object.entries(candidate.params)) {
      const [min, max] = formula.paramLimits?.[key] ?? (key === 'cx' ? [-760, 1520] : [-470, 940]);
      if (!Object.hasOwn(formula.params ?? {}, key) || !Number.isFinite(value) || value < min || value > max) {
        throw new RangeError('係数の範囲を確認してください。');
      }
      edit.params[key] = value;
    }
  }
  if (Object.hasOwn(candidate, 'domain')) {
    const domain = candidate.domain;
    if (!Array.isArray(domain) || domain.length !== 2 || !domain.every(Number.isFinite)
      || domain[0] >= domain[1] || domain[0] < formula.domain[0] || domain[1] > formula.domain[1]) {
      throw new RangeError('元の範囲内で、終点を始点より大きくしてください。');
    }
    edit.domain = [...domain];
  }
  if (Object.hasOwn(candidate, 'expression')) {
    if (formula.elements.length !== 1 || formula.elements[0].geometry.kind !== 'explicit'
      || formula.motion.length !== 0) throw new TypeError('静的な明示関数の右辺を編集できます。');
    validateExpression(candidate.expression, ['x', 'u', 'pi', ...Object.keys(formula.params ?? {})], {nodes: 64});
    edit.expression = structuredClone(candidate.expression);
  }
  if (Object.hasOwn(candidate, 'hidden')) {
    if (typeof candidate.hidden !== 'boolean') throw new TypeError('表示設定を確認してください。');
    edit.hidden = candidate.hidden;
  }
  certifyEdit(formula, edit, work);
  evaluateFormula(formula, 0, work, edit);
  return edit;
}

export function validateSettings(payload, work) {
  if (!plain(payload) || Object.keys(payload).length !== 3 || payload.schemaVersion !== 1 || payload.artworkId !== work.id
    || !plain(payload.edits) || Object.keys(payload.edits).length > work.formulas.length) {
    throw new TypeError('この作品の設定JSON v1を指定してください。');
  }
  const formulas = new Map(work.formulas.map((formula) => [formula.id, formula]));
  return Object.fromEntries(Object.entries(payload.edits).map(([id, edit]) => {
    if (!formulas.has(id)) throw new TypeError('作品に存在しない数式IDです。');
    return [id, validateEdit(formulas.get(id), edit, work)];
  }));
}
