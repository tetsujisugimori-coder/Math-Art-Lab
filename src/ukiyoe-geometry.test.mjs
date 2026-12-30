import { describe, expect, it } from 'vitest';
import { works } from '../research/ukiyoe/catalog.mjs';
import { frogPose } from '../research/ukiyoe/animals.mjs';
import { area, bezierPoint, buildScene, ellipsePoint, neutralEdit, quadratic, validateEdit } from '../research/ukiyoe/geometry.mjs';
import { pathData, sceneStats } from '../research/ukiyoe/render.mjs';

describe('数式浮世絵工房', () => {
  it('三次曲線は制御点から端点・中点を評価し、出力座標に対応する', () => {
    const points = [[0, 0], [0, 8], [8, 8], [8, 0]];
    expect([0, .5, 1].map((u) => bezierPoint(...points, u))).toEqual([[0, 0], [4, 6], [8, 0]]);
    expect(pathData({ points: [bezierPoint(...points, .5)], closed: false })).toBe('M4.00 6.00');
  });

  it('回転した陰関数の境界は逆変換で楕円の等式を満たす', () => {
    const angle = .4;
    const [x, y] = ellipsePoint(7, 15, 12, 3, angle, .7);
    const u = Math.cos(angle) * (x - 7) + Math.sin(angle) * (y - 15);
    const v = -Math.sin(angle) * (x - 7) + Math.cos(angle) * (y - 15);
    expect((u / 12) ** 2 + (v / 3) ** 2).toBeCloseTo(1, 12);
  });

  it('不等式の領域は端を含み、交差境界を拒絶する', () => {
    const shape = area((x) => x, (x) => 2 * x, 0, 3, '#000000', '', 3);
    expect(shape.points).toEqual([[0, 0], [1, 1], [2, 2], [3, 3], [3, 6], [2, 4], [1, 2], [0, 0]]);
    expect(() => area(() => 2, () => 1, 0, 3, '#000000')).toThrow('交差');
  });

  it('追加した放物線は定義域と値域の交点で切り出す', () => {
    const input = { a: .01, b: 0, c: 0, lo: 300, hi: 460, minY: 9, maxY: 25, color: '#000000' };
    const result = quadratic('test-curve', input).make();
    expect(result.map((shape) => shape.domain)).toEqual([[330, 350], [410, 430]]);
    for (const shape of result) expect(shape.points.every(([, y]) => y >= 9 - 1e-8 && y <= 25 + 1e-8)).toBe(true);
    expect(() => quadratic('test-curve', { ...input, a: NaN })).toThrow('係数');
    expect(() => quadratic('test-curve', { ...input, lo: 400, hi: 200 })).toThrow('定義域');
    expect(() => quadratic('test-curve', { ...input, color: 'url(example)' })).toThrow('係数');
  });

  it('アートへの表示・編集・リセットは元データを保持する', () => {
    const work = works[0];
    const initial = buildScene(work);
    const edit = validateEdit({ ...neutralEdit, x: 20, y: 3, color: '#8f332a' });
    const edited = buildScene(work, { edits: { mountain: edit }, hidden: new Set(['paper']) });
    expect(edited.some(({ id }) => id === 'paper')).toBe(false);
    const old = initial.find(({ id }) => id === 'mountain').shapes[0];
    const changed = edited.find(({ id }) => id === 'mountain').shapes[0];
    expect(changed.points[0]).toEqual([old.points[0][0] + 20, old.points[0][1] + 3]);
    expect(changed.fill).toBe('#8f332a');
    expect(buildScene(work).find(({ id }) => id === 'mountain').shapes[0]).toEqual(old);
    expect(() => validateEdit({ ...neutralEdit, opacity: Infinity })).toThrow();
    expect(() => validateEdit({ ...neutralEdit, trimStart: .9, trimEnd: .8 })).toThrow('定義域');
  });

  it('7作品の既定・極端係数と全精細度で有限な図形を評価する', () => {
    expect(works).toHaveLength(7);
    for (const work of works) {
      for (const level of work.levels ? [1, 2, 3] : [1]) {
        const count = sceneStats(buildScene(work, { level }));
        expect(count.elements).toBeGreaterThan(10);
        for (const t of [0, .2, .52, .78, 1]) for (const bound of ['min', 'max']) {
          const values = Object.fromEntries(work.controls.map((control) => [control.key, control[bound]]));
          const geometry = buildScene(work, { level, values, time: t });
          expect(geometry.flatMap(({ shapes }) => shapes).every(({ points }) => points.flat().every(Number.isFinite))).toBe(true);
        }
      }
    }
  });

  it('蛙は足場から離れ、軌道の同じ端点高さへ戻る', () => {
    expect(frogPose(.27, 1).lift).toBeCloseTo(0);
    expect(frogPose(.52, 1).lift).toBeCloseTo(-138);
    expect(frogPose(.77, 1).lift).toBeCloseTo(0);
    expect(frogPose(1, 1)).toMatchObject({ x: 523, y: 318, stretch: expect.closeTo(0, 12) });
  });
});
