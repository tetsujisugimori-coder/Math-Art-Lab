export const WIDTH = 960;
export const HEIGHT = 540;
export const VERTICES = 16;
export const COLOR = '#1f416d';

// The limited AST is owned by this fixture. Names are inputs and each number is
// exactly a GLSL/JavaScript float after conversion. No editor text becomes GLSL.
export const AST = ['+', 'baseline', ['*', 0.0025, ['sin', ['*', 3.5, 'x']]],
  ['*', 'amplitude', ['sin', ['*', 6.28318530718, 'phase']]]];
const Names = new Set(['baseline', 'x', 'amplitude', 'phase']);

function compile(node) {
  if (typeof node === 'number') return () => Math.fround(node);
  if (Names.has(node)) return (values) => values[node];
  const [operation, ...children] = node;
  const [left, right, extra] = children.map(compile);
  if (operation === 'sin') return (values) => Math.fround(Math.sin(left(values)));
  if (operation === '*') return (values) => Math.fround(left(values) * right(values));
  if (operation === '+' && extra) return (values) => Math.fround(Math.fround(left(values) + right(values)) + extra(values));
  throw new Error('Unexpected fixture node: ' + operation);
}

export function shaderExpression(node) {
  if (typeof node === 'number') return Number.isInteger(node) ? node.toFixed(1) : String(node);
  if (Names.has(node)) return node;
  const [operation, ...children] = node;
  if (operation === 'sin') return 'sin(' + shaderExpression(children[0]) + ')';
  if (operation === '+' || operation === '*') return '(' + children.map(shaderExpression).join(operation) + ')';
  throw new Error('Unexpected fixture node: ' + operation);
}

const evaluate = compile(AST);

export function parameters(count) {
  const values = new Float32Array(count * VERTICES * 3);
  let index = 0;
  for (let formula = 0; formula < count; formula++) {
    const baseline = -.94 + 1.88 * formula / Math.max(1, count - 1);
    const amplitude = formula % 17 === 0 ? .003 : 0;
    for (let segment = 0; segment < 8; segment++) {
      for (const point of [segment, segment + 1]) {
        values[index++] = -.96 + 1.92 * point / 8;
        values[index++] = baseline;
        values[index++] = amplitude;
      }
    }
  }
  return values;
}

export function coordinates(input, time, out = new Float32Array(input.length / 3 * 2)) {
  const values = {x:0, baseline:0, amplitude:0, phase:Math.fround(time)};
  for (let from = 0, to = 0; from < input.length; from += 3, to += 2) {
    values.x = input[from];
    values.baseline = input[from + 1];
    values.amplitude = input[from + 2];
    out[to] = values.x;
    out[to + 1] = evaluate(values);
  }
  return out;
}

export function paintCanvas(context, vertices) {
  context.clearRect(0, 0, WIDTH, HEIGHT);
  context.lineWidth = 1;
  context.strokeStyle = COLOR;
  context.beginPath();
  const x = (index) => (vertices[index] + 1) * WIDTH / 2;
  const y = (index) => (1 - vertices[index]) * HEIGHT / 2;
  for (let first = 0; first < vertices.length; first += VERTICES * 2) {
    context.moveTo(x(first), y(first + 1));
    for (let index = first + 2; index < first + VERTICES * 2; index += 4) {
      context.lineTo(x(index), y(index + 1));
    }
  }
  context.stroke();
}

export function inkPixels(data) {
  let count = 0;
  for (let index = 3; index < data.length; index += 4) if (data[index] > 16) count++;
  return count;
}
