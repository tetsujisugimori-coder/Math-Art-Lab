import { describe, expect, it } from 'vitest';
import { invertCircle, invertPoint, nearImageX } from './circle-inversion';

describe('unit circle inversion', () => {
  it('preserves direction, reverses distances, and is its own inverse', () => {
    const p = { x: 2, y: -1 };
    const image = invertPoint(p)!;
    expect(image).toEqual({ x: 0.4, y: -0.2 });
    expect(Math.hypot(p.x, p.y) * Math.hypot(image.x, image.y)).toBeCloseTo(1, 14);
    const restored = invertPoint(image)!;
    expect(restored.x).toBeCloseTo(p.x, 14);
    expect(restored.y).toBeCloseTo(p.y, 14);
    expect(invertPoint({ x: 0, y: 0 })).toBeNull();
  });

  it.each([0.42, 0.79, 0.8, 0.81, 1.4])('maps sampled circle points to the exact image for d=%s', distance => {
    const radius = 0.8;
    const image = invertCircle(distance, radius);
    for (let index = 0; index < 24; index++) {
      const angle = Math.PI * index / 12;
      if (distance === radius && index === 12) continue;
      const p = invertPoint({ x: distance + radius * Math.cos(angle), y: radius * Math.sin(angle) })!;
      if (image.kind === 'line') expect(p.x).toBeCloseTo(image.x, 12);
      else expect(Math.hypot(p.x - image.center, p.y)).toBeCloseTo(image.radius, 10);
    }
    expect(image.kind).toBe(distance === radius ? 'line' : 'circle');
  });

  it('evaluates the plotted near branch continuously through the exact line case', () => {
    for (const q of [-0.02, -1e-12, 0, 1e-12, 0.02]) {
      for (const y of [-2.55, 0, 2.55]) {
        const x = nearImageX(0.8, q, y);
        expect(q * (x * x + y * y) - 1.6 * x + 1).toBeCloseTo(0, 14);
        if (Math.abs(q) < 1e-10) expect(x).toBeCloseTo(0.625, 10);
      }
    }
  });
});
