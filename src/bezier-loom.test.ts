import {describe, expect, it} from 'vitest';
import {constructBezier, loomPresets, type ControlPoints} from './bezier-loom';

describe('Bézier Loom', () => {
  it('passes through the endpoints for every preset', () => {
    for (const points of Object.values(loomPresets)) {
      expect(constructBezier(points, 0).point).toEqual(points[0]);
      expect(constructBezier(points, 1).point).toEqual(points[3]);
    }
  });

  it('builds the intermediate points by successive midpoint operations at t = 1/2', () => {
    const corners: ControlPoints = [{x: 0, y: 0}, {x: 0, y: 1}, {x: 1, y: 1}, {x: 1, y: 0}];
    expect(constructBezier(corners, .5)).toEqual({
      first: [{x: 0, y: .5}, {x: .5, y: 1}, {x: 1, y: .5}],
      second: [{x: .25, y: .75}, {x: .75, y: .75}],
      point: {x: .5, y: .75},
    });
  });

  it('agrees with the independent cubic polynomial at 101 positions in each preset', () => {
    for (const points of Object.values(loomPresets)) {
      for (let i = 0; i <= 100; i++) {
        const t = i / 100;
        const u = 1 - t;
        const weights = [u ** 3, 3 * u ** 2 * t, 3 * u * t ** 2, t ** 3];
        const actual = constructBezier(points, t).point;
        for (const axis of ['x', 'y'] as const) {
          const expected = points.reduce((sum, point, j) => sum + weights[j] * point[axis], 0);
          expect(actual[axis]).toBeCloseTo(expected, 13);
        }
      }
    }
  });
});
