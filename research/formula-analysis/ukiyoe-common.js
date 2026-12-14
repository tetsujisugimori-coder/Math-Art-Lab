// The adapters use these operators to build expression trees from the fixed artwork recipes.
// Operations over fixed values use ordinary JavaScript arithmetic during model assembly.
const revision = '1af9119e99b922e88c2446a33aec7a39721b4628';
const repository = 'https://github.com/tetsujisugimori-coder/Math-Art-Lab';
const sourceUrl = (file) => `${repository}/blob/${revision}/research/ukiyoe/${file}.mjs`;
export const TAU = Math.PI * 2;

class Expression {
  constructor(tree) { this.tree = tree; }
}

const isSymbolic = (value) => value instanceof Expression;
const tree = (value) => isSymbolic(value) ? value.tree : value;
const variable = (name) => new Expression(name);
const lift = (name, calculate) => (...operands) => operands.some(isSymbolic)
  ? new Expression([name, ...operands.map(tree)]) : calculate(...operands);

export const add = lift('+', (a, b) => a + b);
export const subtract = lift('-', (a, b) => a - b);
export const multiply = lift('*', (a, b) => a * b);
export const divide = lift('/', (a, b) => a / b);
export const power = lift('^', (a, b) => a ** b);
export const negate = lift('-', (a) => -a);
export const sine = lift('sin', Math.sin);
export const cosine = lift('cos', Math.cos);
export const maximum = lift('max', Math.max);
export const minimum = lift('min', Math.min);
export const less = lift('<', (a, b) => a < b);
export const lessEqual = lift('<=', (a, b) => a <= b);
export const absolute = (value) => isSymbolic(value) ? maximum(value, negate(value)) : Math.abs(value);
export const mix = (a, b, t) => add(a, multiply(subtract(b, a), t));

export function choose(condition, yes, no) {
  if (!isSymbolic(condition)) return condition ? yes() : no();
  return new Expression(['case', tree(condition), tree(yes()), tree(no())]);
}

const style = (fill, stroke = 'none', width = 1) => ({ fill, stroke, width, opacity: 1 });
const shape = (geometry, domain, fill, stroke, width, closed = false) => ({
  geometry, domain, style: style(fill, stroke, width), closed,
});

export function ink(start, rows, fill, stroke, width, closed = true) {
  let previous = start;
  const segments = rows.map(([x1, y1, x2, y2, x3, y3]) => {
    const end = [x3, y3];
    const segment = [previous, [x1, y1], [x2, y2], end];
    previous = end;
    return segment;
  });
  return shape({ kind: 'bezier', segments, samples: 16 }, [0, 1], fill, stroke, width, closed);
}

export const brush = (start, rows, color, width = 2) => ink(start, rows, 'none', color, width, false);
export const polygon = (points, fill, stroke, width) => shape({ kind: 'polyline', points }, [0, 1], fill, stroke, width, true);
export const segment = (start, end, stroke, width) => shape({ kind: 'polyline', points: [start, end] }, [0, 1], 'none', stroke, width);
export const oval = (cx, cy, rx, ry, fill, stroke, width, angle = 0) =>
  shape({ kind: 'ellipse', center: [cx, cy], radii: [rx, ry], angle, samples: 48 }, [0, TAU], fill, stroke, width, true);
export const graph = (y, lo, hi, stroke, width, samples = 56) =>
  shape({ kind: 'explicit', y: y(variable('x')), samples }, [lo, hi], 'none', stroke, width);
export const area = (top, bottom, lo, hi, fill, samples = 72) =>
  shape({ kind: 'area', top: top(variable('x')), bottom: bottom(variable('x')), samples }, [lo, hi], fill, 'none', 1, true);

export function transform(item, { x = 0, y = 0, sx = 1, sy = sx, angle = 0, cx = 380, cy = 235 } = {}) {
  const cos = cosine(angle);
  const sin = sine(angle);
  const a = multiply(sx, cos);
  const b = multiply(sx, sin);
  const c = multiply(negate(sy), sin);
  const d = multiply(sy, cos);
  return { ...item, parent: [a, b, c, d,
    subtract(add(cx, x), add(multiply(a, cx), multiply(c, cy))),
    subtract(add(cy, y), add(multiply(b, cx), multiply(d, cy))),
  ] };
}

export function part(id, name, method, make, level = 1) {
  return { id, name, method, make, level };
}

export const paper = (color) => part('paper', '地色', '4頂点を手動指定した背景色面', () => [
  shape({ kind: 'manual', points: [[0, 0], [760, 0], [760, 470], [0, 470]] }, [0, 1], color, 'none', 1, true),
]);

function references(expression, name) {
  return Array.isArray(expression) ? expression.some((item) => references(item, name)) : expression === name;
}

function compileShape(item, scope) {
  const { geometry, parent } = item;
  const params = {};
  const parameterExpressions = {};
  const dynamicExpressions = new Map();
  const absorb = (value, aliasTime) => {
    const expression = tree(value);
    for (const [name, initial] of Object.entries(scope)) {
      if (references(expression, name)) params[name] = initial;
    }
    if (!aliasTime || !references(expression, 'phase')) return expression;
    const serialized = JSON.stringify(expression);
    if (!dynamicExpressions.has(serialized)) {
      const name = `v_${dynamicExpressions.size + 1}`;
      dynamicExpressions.set(serialized, name);
      parameterExpressions[name] = expression;
    }
    return dynamicExpressions.get(serialized);
  };
  const visit = (value) => Array.isArray(value) ? value.map(visit) : absorb(value, true);
  const compiled = Object.fromEntries(Object.entries(geometry).map(([name, value]) => [name, visit(value)]));
  const parentExpressions = parent?.map((value) => absorb(value, false));
  const motion = [];
  if (dynamicExpressions.size) motion.push('time');
  if (references(parentExpressions, 'phase')) motion.push('parent');
  return { geometry: compiled, params, parameterExpressions, parentExpressions, motion };
}

export function makeWork(legacy, { file, section, groups, locations, keyframes = [], rawViewBox }) {
  const viewBox = [0, 0, 760, 470];
  const { id, title, code, sub, description, defaults, controls, parts, presets } = legacy;
  const values = Object.fromEntries(Object.keys(defaults).map((name) => [name, variable(name)]));
  const limits = Object.fromEntries(controls.map(({ key, min, max, step }) => [key, [min, max, step]]));
  const paramLabels = Object.fromEntries(controls.map(({ key, label }) => [key, label]));
  const source = `${sourceUrl(file)}#L${section}`;
  const groupIndex = new Map(groups.flatMap(({ id: groupId, parts: names }) => names.map((name) => [name, groupId])));
  const formulas = parts.flatMap((layer) => layer.make({ ...values, time: variable('phase'), level: 3 }).map((item, index) => {
    const formulaId = `${id}-${layer.id}-${String(index + 1).padStart(2, '0')}`;
    const { geometry, ...math } = compileShape(item, defaults);
    const sourceLink = layer.id === 'paper' ? `${sourceUrl('geometry')}#L107-L109` : `${sourceUrl(file)}#L${locations[layer.id]}`;
    const provenance = layer.id === 'paper' ? layer.method : `${layer.method}。固定ソースの描画生成手順から構造化。`;
    return {
      schemaVersion: 1, artworkId: id, id: formulaId, formulaId,
      name: `${layer.name} ${index + 1}`, groupId: groupIndex.get(layer.id), partId: layer.id, part: layer.name,
      kind: geometry.kind, domain: item.domain, source: sourceLink, provenance, units: '作品座標・下向きが正',
      ...math, paramLimits: Object.fromEntries(Object.keys(math.params).map((name) => [name, limits[name]])), paramLabels,
      elements: [{ id: `${formulaId}-1`, geometry, style: item.style, closed: item.closed }],
    };
  }));
  return {
    schemaVersion: 1, id, title, subtitle: `${code} · ${sub}`, description, source, viewBox, rawViewBox,
    duration: legacy.motion ?? 1, loop: Boolean(legacy.motion), keyframes, defaults, presets, paramLabels, formulas,
    groups: groups.map(({ id, name }) => ({ id, name })),
  };
}
