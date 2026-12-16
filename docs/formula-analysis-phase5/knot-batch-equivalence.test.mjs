import { expect, it } from 'vitest';
import { inspectKnotSamples, surfaceTolerance } from '../knot-batch.mjs';

const settings = { R: 3, r: 1 };
const make = (positions, segments = 2) => ({ positions: new Float32Array(positions), segments });
const onSurface = [4, 0, 0, 2, 0, 0, 3, 0, 1];

function originalChecks(a, b) {
  expect(a.positions).toEqual(b.positions);
  expect(a.segments).toBeLessThanOrEqual(2304);
  for (let i = 0; i < a.positions.length; i += 3) {
    const [x, y, z] = a.positions.subarray(i, i + 3);
    expect([x, y, z].every(Number.isFinite)).toBe(true);
    expect((Math.hypot(x, y)-settings.R)**2 + z*z).toBeCloseTo(settings.r*settings.r, 5);
  }
}

function verifyPair(first, second, kind) {
  if (kind === null) expect(() => originalChecks(first, second)).not.toThrow();
  else expect(() => originalChecks(first, second)).toThrow();
  const result = inspectKnotSamples(first, second, settings);
  expect(result?.kind ?? null).toBe(kind);
  return result;
}

it('keeps the original healthy result and detects damage to each sample region', () => {
  verifyPair(make(onSurface), make(onSurface), null);
  for (const [index, coordinate] of [[0, 4.001], [3, 2.001], [8, 1.001]]) {
    const changed = [...onSurface];
    changed[index] = coordinate;
    expect(verifyPair(make(onSurface), make(changed), 'determinism-value').index).toBe(index);
    expect(verifyPair(make(changed), make(changed), 'off-surface').point).toBe(Math.floor(index / 3));
  }
});

it('keeps length, signed-zero, finite, and segment-limit checks', () => {
  verifyPair(make(onSurface), make(onSurface.slice(0, -3)), 'determinism-length');
  verifyPair(make([4, +0, 0]), make([4, -0, 0]), 'determinism-value');
  for (const invalid of [NaN, Infinity, -Infinity]) {
    verifyPair(make([4, 0, invalid]), make([4, 0, invalid]), 'nonfinite');
  }
  verifyPair(make(onSurface, 2304), make(onSurface, 2304), null);
  verifyPair(make(onSurface, 2305), make(onSurface, 2305), 'segment-cap');
});

it('keeps the original tolerance near both acceptance boundaries', () => {
  expect(surfaceTolerance).toBe(Math.pow(10, -5) / 2);
  for (const direction of [-1, 1]) {
    for (const factor of [0.90, 1.11]) {
      const z = Math.sqrt(1 + direction * surfaceTolerance * factor);
      const sample = make([3, 0, z]);
      verifyPair(sample, sample, factor < 1 ? null : 'off-surface');
    }
  }
});
