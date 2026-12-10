export const WIDTH = 760;
export const HEIGHT = 470;
export const TAU = Math.PI * 2;
export const clamp = (value, lower, upper) => Math.min(upper, Math.max(lower, value));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

export const formulas = {
  bezier: 'B(u)=(1−u)³P₀+3(1−u)²uP₁+3(1−u)u²P₂+u³P₃',
  ellipse: '((x−cₓ)/a)²+((y−cᵧ)/b)²≤1。境界を回転・平行移動',
  line: 'P(u)=(1−u)P₀+uP₁',
  band: 'g(x)≤y≤h(x)。範囲内の上側・下側のグラフで囲む',
};

export function sample(fn, lo = 0, hi = 1, segments = 40) {
  if (![lo, hi].every(Number.isFinite) || lo >= hi || !Number.isInteger(segments) || segments < 1 || segments > 4096) {
    throw new RangeError('標本区間を確認してください。');
  }
  return Array.from({ length: segments + 1 }, (_, index) => {
    const point = fn(mix(lo, hi, index / segments));
    if (!point.every((coordinate) => Number.isFinite(coordinate) && Math.abs(coordinate) <= 10000)) {
      throw new RangeError('描画範囲内の有限値を指定してください。');
    }
    return point;
  });
}

export function bezierPoint(p0, p1, p2, p3, u) {
  const v = 1 - u;
  return [0, 1].map((i) => v ** 3 * p0[i] + 3 * v ** 2 * u * p1[i] + 3 * v * u ** 2 * p2[i] + u ** 3 * p3[i]);
}

const formatPoints = (points) => points.map((point) => '(' + point.map((value) => +value.toFixed(2)).join(', ') + ')').join(' ');
export function contour(points, fill, stroke = 'none', width = 1, closed = true, source = '') {
  return { points, fill, stroke, width, closed, opacity: 1, source };
}

// Each row is a source control polygon. The first point of a row is the previous endpoint.
export function ink(start, rows, fill, stroke = 'none', width = 1, closed = true) {
  const points = [start];
  const controls = [];
  let previous = start;
  for (const row of rows) {
    const first = row.slice(0, 2);
    const second = row.slice(2, 4);
    const end = row.slice(4, 6);
    controls.push(formatPoints([previous, first, second, end]));
    points.push(...sample((u) => bezierPoint(previous, first, second, end, u), 0, 1, 16).slice(1));
    previous = end;
  }
  if (closed && previous.some((value, i) => value !== start[i])) controls.push('閉じる線分 ' + formatPoints([previous, start]));
  return { ...contour(points, fill, stroke, width, closed, formulas.bezier), parameters: controls, domain: [0, 1] };
}

export const brush = (start, rows, color, width = 2) => ink(start, rows, 'none', color, width, false);
export const polygon = (points, fill, stroke = 'none', width = 1) => ({
  ...contour(points, fill, stroke, width, true, formulas.line), parameters: [formatPoints(points)], domain: [0, 1],
});
export const segment = (start, end, stroke, width = 1) => ({
  ...contour([start, end], 'none', stroke, width, false, formulas.line),
  parameters: [formatPoints([start, end])], domain: [0, 1],
});

export function ellipsePoint(cx, cy, rx, ry, angle, u) {
  const x = rx * Math.cos(u);
  const y = ry * Math.sin(u);
  return [cx + x * Math.cos(angle) - y * Math.sin(angle), cy + x * Math.sin(angle) + y * Math.cos(angle)];
}

export function oval(cx, cy, rx, ry, fill, stroke = 'none', width = 1, angle = 0) {
  const points = sample((u) => ellipsePoint(cx, cy, rx, ry, angle, u), 0, TAU, 48);
  return {
    ...contour(points, fill, stroke, width, true, formulas.ellipse),
    parameters: ['中心 ' + formatPoints([[cx, cy]]) + ' 半径 ' + formatPoints([[rx, ry]]) + ' 回転 ' + angle.toFixed(2)],
    domain: [0, TAU],
  };
}

export function graph(fn, lo, hi, stroke, width = 1, equation = '', segments = 56) {
  return { ...contour(sample((x) => [x, fn(x)], lo, hi, segments), 'none', stroke, width, false, equation), domain: [lo, hi] };
}

export function area(top, bottom, lo, hi, fill, equation = '', segments = 72) {
  const upper = sample((x) => [x, top(x)], lo, hi, segments);
  const lower = sample((x) => [x, bottom(x)], lo, hi, segments);
  if (upper.some((point, i) => point[1] > lower[i][1] + 1e-8)) throw new RangeError('色面の境界が交差しています。');
  return { ...contour([...upper, ...lower.reverse()], fill, 'none', 1, true, equation || formulas.band), domain: [lo, hi] };
}

export function transform(shape, { x = 0, y = 0, sx = 1, sy = sx, angle = 0, cx = WIDTH / 2, cy = HEIGHT / 2 } = {}) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { ...shape, points: shape.points.map(([px, py]) => {
    const dx = (px - cx) * sx;
    const dy = (py - cy) * sy;
    return [cx + dx * cos - dy * sin + x, cy + dx * sin + dy * cos + y];
  }) };
}

export function part(id, label, method, make, level = 1) {
  return { id, label, method, make, level };
}

export const paper = (color) => part('paper', '地色', '長方形領域 0≤x≤760、0≤y≤470', () => [
  polygon([[0, 0], [WIDTH, 0], [WIDTH, HEIGHT], [0, HEIGHT]], color),
]);

export const neutralEdit = Object.freeze({ x: 0, y: 0, scale: 1, angle: 0, width: 1, opacity: 1, trimStart: 0, trimEnd: 1, color: '' });
export function validateEdit(edit) {
  const limits = { x: [-760, 760], y: [-470, 470], scale: [.15, 3], angle: [-180, 180], width: [.1, 5], opacity: [0, 1], trimStart: [0, 1], trimEnd: [0, 1] };
  for (const [key, [low, high]] of Object.entries(limits)) {
    if (!Number.isFinite(edit[key]) || edit[key] < low || edit[key] > high) throw new RangeError('入力範囲を確認してください。');
  }
  if (edit.trimStart >= edit.trimEnd) throw new RangeError('定義域の始点を終点より小さくしてください。');
  if (edit.color && !/^#[0-9a-f]{6}$/i.test(edit.color)) throw new RangeError('色は #RRGGBB 形式で入力してください。');
  return edit;
}

export function editShape(shape, edit) {
  const { trimStart, trimEnd, color } = edit;
  const moved = transform(shape, { x: edit.x, y: edit.y, sx: edit.scale, angle: edit.angle * Math.PI / 180 });
  const last = moved.points.length - 1;
  const partial = !moved.closed && (trimStart > 0 || trimEnd < 1);
  return {
    ...moved,
    points: partial ? moved.points.slice(Math.floor(trimStart * last), Math.ceil(trimEnd * last) + 1) : moved.points,
    width: moved.width * edit.width,
    opacity: moved.opacity * edit.opacity,
    fill: color && moved.fill !== 'none' ? color : moved.fill,
    stroke: color && moved.fill === 'none' && moved.stroke !== 'none' ? color : moved.stroke,
  };
}

export function buildScene(work, { time = 0, level = work.levels ? 3 : 1, values = work.defaults, edits = {}, hidden = new Set(), muted = {}, count = Infinity, added = [], inspect } = {}) {
  const frame = { ...values, time, level };
  const scene = [];
  const layers = [...work.parts, ...added].filter((layer) => layer.level <= level).slice(0, count);
  for (const layer of layers) {
    const isHidden = hidden.has(layer.id);
    const isInspected = inspect?.id === layer.id;
    if (isHidden && !isInspected) continue;
    const edit = edits[layer.id];
    const shapes = layer.make(frame).map((shape, index) => ({ ...(edit ? editShape(shape, edit) : shape), index }));
    if (isInspected) inspect.shapes = shapes;
    if (!isHidden) {
      const excluded = muted[layer.id];
      scene.push({ ...layer, shapes: excluded?.size ? shapes.filter(({ index }) => !excluded.has(index)) : shapes });
    }
  }
  return scene;
}

export function quadratic(id, { a, b, c, lo, hi, minY, maxY, color }) {
  if (![a, b, c, lo, hi, minY, maxY].every(Number.isFinite) ||
      Math.abs(a) > 1 || Math.abs(b) > 10 || Math.abs(c) > 1000 ||
      lo < 0 || hi > WIDTH || lo >= hi || minY < 0 || maxY > HEIGHT || minY >= maxY ||
      !/^#[0-9a-f]{6}$/i.test(color)) throw new RangeError('係数・定義域・値域を確認してください。');
  const formula = 'y=' + a + '(x−380)²+(' + b + ')(x−380)+(' + c + ')';
  const fn = (x) => a * (x - 380) ** 2 + b * (x - 380) + c;
  // Split at the exact intersections with both horizontal range boundaries.
  const roots = [minY, maxY].flatMap((y) => {
    if (a === 0) return b === 0 ? [] : [380 + (y - c) / b];
    const discriminant = b * b - 4 * a * (c - y);
    return discriminant < 0 ? [] : [-1, 1].map((sign) => 380 + (-b + sign * Math.sqrt(discriminant)) / (2 * a));
  });
  const cuts = [...new Set([lo, ...roots.filter((x) => x > lo && x < hi), hi])].sort((p, q) => p - q);
  const ranges = cuts.slice(0, -1).map((x, i) => [x, cuts[i + 1]]).filter(([x, y]) => {
    const value = fn((x + y) / 2);
    return value >= minY && value <= maxY;
  });
  if (!ranges.length) throw new RangeError('指定した定義域・値域に描ける区間がありません。');
  return {
    ...part(id, '追加した放物線', formula + '、' + lo + '≤x≤' + hi + '、' + minY + '≤y≤' + maxY,
      () => ranges.map(([x, y]) => graph(fn, x, y, color, 3, formula))),
    userInput: { a, b, c, lo, hi, minY, maxY, color },
  };
}
