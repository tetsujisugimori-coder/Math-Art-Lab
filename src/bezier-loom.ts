export interface Point {
  readonly x: number;
  readonly y: number;
}

export type ControlPoints = readonly [Point, Point, Point, Point];

export const loomPresets = {
  ribbon: [{x: .08, y: .73}, {x: .27, y: .05}, {x: .75, y: .95}, {x: .92, y: .27}],
  arch: [{x: .08, y: .78}, {x: .16, y: .06}, {x: .84, y: .06}, {x: .92, y: .78}],
  loop: [{x: .31, y: .81}, {x: .99, y: .12}, {x: .01, y: .09}, {x: .69, y: .81}],
} as const satisfies Record<string, ControlPoints>;

function interpolate(a: Point, b: Point, t: number): Point {
  return {x: a.x * (1 - t) + b.x * t, y: a.y * (1 - t) + b.y * t};
}

export function constructBezier(points: ControlPoints, t: number) {
  const [a, b, c, d] = points;
  const first = [interpolate(a, b, t), interpolate(b, c, t), interpolate(c, d, t)] as const;
  const second = [interpolate(first[0], first[1], t), interpolate(first[1], first[2], t)] as const;
  return {first, second, point: interpolate(second[0], second[1], t)};
}
