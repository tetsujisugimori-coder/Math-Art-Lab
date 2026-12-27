const point = (number) => [number, number];
const extrema = (values) => [Math.min(...values), Math.max(...values)];
const hull = (a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
const plus = (a, b) => [a[0] + b[0], a[1] + b[1]];
const product = (a, b) => extrema(a.flatMap((x) => b.map((y) => x * y)));
const magnitude = (interval) => Math.max(...interval.map(Math.abs));

function enclosure(interval) {
  if (interval.some((number) => !Number.isFinite(number))) throw new RangeError('連続区間で有限値を保証できません。');
  const margin = 2 * Number.EPSILON * Math.max(1, magnitude(interval));
  return [interval[0] - margin, interval[1] + margin];
}

function trig([lo, hi], cosine) {
  const turn = 2 * Math.PI;
  if (hi - lo >= turn || Math.max(Math.abs(lo), Math.abs(hi)) > 1e8) return [-1, 1];
  const fn = cosine ? Math.cos : Math.sin;
  const [min, max] = extrema([fn(lo), fn(hi)]);
  const crest = cosine ? 0 : Math.PI / 2;
  const contains = (phase) => Math.ceil((lo - phase) / turn) <= Math.floor((hi - phase) / turn);
  return [contains(crest + Math.PI) ? -1 : min, contains(crest) ? 1 : max];
}

const smooth = (a) => {
  const u = Math.max(0, Math.min(1, a));
  return u * u * (3 - 2 * u);
};

export function bound(expression, variables) {
  if (typeof expression === 'number') return point(expression);
  if (typeof expression === 'string') {
    if (!Object.hasOwn(variables, expression)) throw new RangeError('連続区間の変数が不明です。');
    return variables[expression];
  }
  const [operator, ...terms] = expression;
  if (operator === 'case') {
    const [condition, yes, no] = terms;
    const [, left, right] = condition;
    const x = bound(left, variables);
    const y = bound(right, variables);
    if (x[1] < y[0]) return bound(yes, variables);
    if (x[0] > y[1]) return bound(no, variables);
    return hull(bound(yes, variables), bound(no, variables));
  }
  const args = terms.map((term) => bound(term, variables));
  const [a, b] = args;
  switch (operator) {
    case '+': return enclosure(args.reduce(plus, [0, 0]));
    case '-': return enclosure(b ? [a[0] - b[1], a[1] - b[0]] : [-a[1], -a[0]]);
    case '*': return enclosure(args.reduce(product, [1, 1]));
    case '/': {
      if (b[0] <= 0 && b[1] >= 0) throw new RangeError('分母が区間内でゼロになり得ます。');
      return enclosure(product(a, [1 / b[1], 1 / b[0]]));
    }
    case '^': {
      const base = terms[0];
      const exp = terms[1];
      if (exp === 0.5 && a[0] >= 0 && a.every(Number.isFinite)) return enclosure(a.map(Math.sqrt));
      // A positive literal raised to a bounded real exponent is monotone in that exponent.
      if (typeof base === 'number' && Number.isFinite(base) && base > 0) {
        if (!b.every(Number.isFinite) || b[0] > b[1] || magnitude(b) > 128) {
          throw new RangeError('連続区間で証明できる指数の範囲を超えています。');
        }
        return enclosure(extrema(b.map((exponent) => base ** exponent)));
      }
      if (!Number.isInteger(exp) || exp < 0 || exp > 128) throw new RangeError('連続区間で証明できる指数の範囲を超えています。');
      const values = a.map((x) => x ** exp);
      if (exp > 0 && exp % 2 === 0 && a[0] <= 0 && a[1] >= 0) values.push(0);
      return enclosure(extrema(values));
    }
    case 'sin': return enclosure(trig(a, false));
    case 'cos': return enclosure(trig(a, true));
    case 'min': return [Math.min(...args.map(([lo]) => lo)), Math.min(...args.map(([, hi]) => hi))];
    case 'max': return [Math.max(...args.map(([lo]) => lo)), Math.max(...args.map(([, hi]) => hi))];
    case 'smooth': return enclosure(a.map(smooth));
    default: throw new RangeError('連続区間で評価できる数式形式の範囲を超えています。');
  }
}

function geometryBounds(geometry, domain, scope) {
  const variables = {...scope, u: domain, x: domain};
  const range = (expression) => bound(expression, variables);
  switch (geometry.kind) {
    case 'explicit': return [domain, range(geometry.y)];
    case 'parametric': return [range(geometry.x), range(geometry.y)];
    case 'area': return [domain, hull(range(geometry.top), range(geometry.bottom))];
    case 'ellipse': {
      // The rotated ellipse lies inside a disk of radius max(|rx|, |ry|).
      const radius = Math.max(...geometry.radii.map((value) => magnitude(range(value))));
      return geometry.center.map((value) => plus(range(value), [-radius, radius]));
    }
    default: {
      const points = geometry.segments?.flat() ?? geometry.points;
      return [0, 1].map((axis) => points.map((p) => range(p[axis])).reduce(hull));
    }
  }
}

function transform([x, y], matrix, scope) {
  if (!matrix) return [x, y];
  const [a, b, c, d, e, f] = matrix.map((item) => bound(item, scope));
  return [plus(plus(product(a, x), product(c, y)), e), plus(plus(product(b, x), product(d, y)), f)];
}

export function certifyEdit(formula, edit, work) {
  if (!edit.params && !edit.domain && edit.expression === undefined) return;
  if (formula.frame) throw new RangeError('この描画の連続区間を証明できないため、係数・定義域の編集を保留しました。');
  const parameters = Object.fromEntries(Object.entries({...formula.params, ...edit.params}).map(([key, value]) => [key, point(value)]));
  const pieces = formula.motion.length ? 64 : 1;
  for (let i = 0; i < pieces; i++) {
    const phase = [i / pieces, (i + 1) / pieces];
    const scope = {...parameters, phase, t: phase.map((u) => u * work.duration), pi: point(Math.PI)};
    for (const [key, value] of Object.entries(formula.parameterExpressions ?? {})) scope[key] = bound(value, scope);
    for (const element of formula.elements) {
      const geometry = edit.expression === undefined ? element.geometry : {...element.geometry, y: edit.expression};
      let coordinates = geometryBounds(geometry, edit.domain ?? formula.domain, scope);
      for (const matrix of [element.localExpressions, formula.localExpressions, formula.parentExpressions]) {
        coordinates = transform(coordinates, matrix, scope);
      }
      if (coordinates.some((interval) => !interval.every(Number.isFinite) || magnitude(interval) > 10000)) {
        throw new RangeError('定義域・動作区間内の座標が安全範囲（±10000）に収まることを確認できません。');
      }
    }
  }
}
