export const surfaceTolerance = Math.pow(10, -5) / 2;

export function inspectKnotSamples(first, second, settings) {
  if (!(first.positions instanceof Float32Array) || !(second.positions instanceof Float32Array) ||
      first.positions.length !== second.positions.length) {
    return { kind: 'determinism-length' };
  }
  for (let index = 0; index < first.positions.length; index++) {
    if (!Object.is(first.positions[index], second.positions[index])) {
      return { kind: 'determinism-value', index };
    }
  }
  if (!(first.segments <= 2304)) return { kind: 'segment-cap', segments: first.segments };
  const { positions } = first;
  const expected = settings.r * settings.r;
  for (let index = 0; index < positions.length; index += 3) {
    const x = positions[index];
    const y = positions[index + 1];
    const z = positions[index + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      return { kind: 'nonfinite', point: index / 3 };
    }
    const actual = (Math.hypot(x, y) - settings.R) ** 2 + z * z;
    if (actual !== expected && !(Math.abs(actual - expected) < surfaceTolerance)) {
      return { kind: 'off-surface', point: index / 3, actual, expected };
    }
  }
  return null;
}
