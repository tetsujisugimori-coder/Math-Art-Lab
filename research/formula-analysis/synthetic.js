const makeFormula = (count, index) => {
  const n = 'sample-' + String(index + 1).padStart(4, '0');
  const row = Math.floor(index / 95);
  const start = (index % 95) * 8;
  const animated = index % 17 === 0;
  return {
    id: n, artworkId: 'synthetic-' + count, schemaVersion: 1, name: '合成波形 ' + (index + 1),
    groupId: 'synthetic', partId: 'row-' + row, part: '集合 ' + (row + 1), kind: 'explicit',
    domain: [start, start + 8], params: {a: 2},
    motion: animated ? ['time'] : [], parameterExpressions: animated ? {shift: ['sin', ['*', 6.283185307179586, 'phase']]} : {},
    provenance: '性能測定用の合成データ', units: '合成展示座標',
    elements: [{
      id: n + '-1', style: {fill: 'none', stroke: animated ? '#a65336' : '#5b7868', width: 1.1, opacity: 1},
      geometry: {kind: 'explicit', samples: 8, y: ['+', 13 + row * 8.4, ['*', 'a', ['sin', ['*', .7, 'u']]], animated ? 'shift' : 0]},
    }],
  };
};

export const syntheticCounts = [100, 500, 1000, 5000, 10000];

export function makeSynthetic(count) {
  if (!syntheticCounts.includes(count)) throw new RangeError('既定の件数を選んでください。');
  return {
    id: 'synthetic-' + count, title: count.toLocaleString('ja-JP') + ' 数式の合成対照', subtitle: '性能研究 · 合成データ',
    description: '同じ明示関数を位置ごとに配置した計測用の対照。17件に1件だけ実効値が周期的に変化します。',
    viewBox: [0, 0, 760, 470], duration: 4, loop: true, groups: [{id: 'synthetic', name: '合成波形'}],
    keyframes: [{time: 0, label: '開始'}, {time: 1, label: '極大'}, {time: 3, label: '極小'}, {time: 4, label: '周期末'}],
    formulas: Array.from({length: count}, (_, i) => makeFormula(count, i)),
  };
}
