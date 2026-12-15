// AR-01 and AR-02 are original works authored for Formula Analysis Studio.
const viewBox = [0, 0, 760, 470];
const tau = 2 * Math.PI;
const range = (length) => Array.from({ length }, (_, index) => index);
const sum = (...terms) => ['+', ...terms];
const subtract = (a, b) => ['-', a, b];
const product = (...factors) => ['*', ...factors];
const divide = (a, b) => ['/', a, b];
const square = (value) => ['^', value, 2];
const sine = (value) => ['sin', value];
const cosine = (value) => ['cos', value];
const phaseAngle = product(2, 'pi', 'phase');

const coat = (fill, stroke = 'none', width = 1, opacity = 1) => ({ fill, stroke, width, opacity });
const line = (stroke, width, opacity = 1) => coat('none', stroke, width, opacity);
const paint = (geometry, style, closed = false) => ({ geometry, style, closed });
const area = (top, bottom, color, samples = 72) => paint({ kind: 'area', top, bottom, samples }, coat(color), true);
const explicit = (y, stroke, width, opacity, samples = 72) => paint({ kind: 'explicit', y, samples }, line(stroke, width, opacity));
const ellipse = (center, radius, style, samples = 96) => paint({ kind: 'ellipse', center, radii: [radius, radius], samples }, style, true);
const parametric = (x, y, style, samples = 88, closed = false) => paint({ kind: 'parametric', x, y, samples }, style, closed);
const ticks = (points, color, width, opacity = 1) => paint({ kind: 'polyline', points }, line(color, width, opacity));
const paper = (color) => paint({ kind: 'manual', points: [[0, 0], [760, 0], [760, 470], [0, 470]] }, coat(color), true);

function createWork({ layers, controls = {}, ...artwork }) {
  const groups = layers.map(({ id, name }) => ({ id, name }));
  const paramLabels = Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.label]));
  const formulas = layers.flatMap(({ id: groupId, parts }) => parts.flatMap(({ id: partId, name: part, records }) =>
    records.map(({ id: recordId, name, domain, elements, motion = [], keys = [], provenance, ...definition }) => {
      const id = `${artwork.id}-${recordId}`;
      return {
        schemaVersion: 1, artworkId: artwork.id, id, formulaId: id, name, groupId, partId, part,
        kind: elements[0].geometry.kind, domain, motion, units: '作品座標・下向きが正',
        provenance, sourceReference: 'research/formula-analysis/original-works.js',
        params: Object.fromEntries(keys.map((key) => [key, controls[key].initial])),
        paramLimits: Object.fromEntries(keys.map((key) => [key, controls[key].range])), paramLabels,
        elements: elements.map((element, index) => ({ ...element, id: `${id}-${index + 1}` })), ...definition,
      };
    })));
  return { schemaVersion: 1, viewBox, loop: true, sharedParameterScope: 'artwork', ...artwork, groups, formulas, paramLabels };
}

// AR-01. Analytic layers in a fictional sediment section.
const duneControls = {
  height: { label: '主稜線の起伏', initial: 126, range: [70, 158, 1] },
  spread: { label: '砂脈の幅', initial: 106, range: [68, 170, 1] },
  drift: { label: '稜線が往復する距離', initial: 91, range: [0, 132, 1] },
};
const duneKeys = Object.keys(duneControls);
const duneTime = { motion: ['time'], keys: duneKeys, parameterExpressions: {
  crest: sum(484, product('drift', sine(phaseAngle))),
  secondCrest: subtract('crest', 250), lensLeftCenter: subtract('crest', 96), lensRightCenter: sum('crest', 77),
  primaryWidth: 'spread', secondWidth: product(.66, 'spread'), lensLeftWidth: product(.96, 'spread'), lensRightWidth: product(.8, 'spread'),
} };
const ridge = (center, width) => divide(1, sum(1, square(divide(subtract('x', center), width))));
const mainRidge = sum(251, product(-.086, subtract('x', 380)), product(-1, 'height', ridge('crest', 'primaryWidth')),
  product(-63, ridge('secondCrest', 'secondWidth')));
const domeX = sum(162, product(-22, sine(phaseAngle)));
const domeY = sum(103, product(11, subtract(1, cosine(phaseAngle))));
const solarTime = { motion: ['time'], parameterExpressions: { sunX: domeX, sunY: domeY } };

const sandPalette = [
  ['#d9a16b', '#f6cf94'], ['#c98a59', '#f3bc83'], ['#ab6248', '#e9a77a'],
  ['#8b4e46', '#d68f73'], ['#744544', '#bd7a6a'], ['#5d3b45', '#a66a6a'],
  ['#523947', '#987079'], ['#3d3546', '#796277'], ['#352f41', '#675d78'],
  ['#302b3b', '#605166'],
];

// These two profiles are shared by all layers. The index-varying coefficients
// have a closed-form sum, so deeper boundaries need no recursive evaluation.
const lensLeft = ridge('lensLeftCenter', 'lensLeftWidth');
const lensRight = ridge('lensRightCenter', 'lensRightWidth');
function stratumBoundary(i, fraction = 0) {
  if (i === 0 && fraction === 0) return mainRidge;
  const triangular = i * (i - 1) / 2;
  return sum(mainRidge, 9 * i + 2.4 * triangular + fraction * (9 + 2.4 * i),
    product(16 * i - .85 * triangular + fraction * (16 - .85 * i), lensLeft),
    product(2 * i + .55 * triangular + fraction * (2 + .55 * i), lensRight));
}

function sedimentLayers() {
  const records = [];
  for (const [index, [fill, thread]] of sandPalette.entries()) {
    const upper = stratumBoundary(index);
    const lower = stratumBoundary(index + 1);
    records.push({ id: `stratum-${index + 1}`, name: `堆積層 ${index + 1}`, domain: [0, 760],
      elements: [area(upper, lower, fill)], ...duneTime,
      provenance: '上の境界に、正の基礎厚と有理関数の膨らみを足して下の境界を作る。' });
    for (const [layer, fraction] of [.29, .66].entries()) {
      const margin = 10 + ((index * 43 + layer * 91) % 82);
      records.push({ id: `vein-${index + 1}-${layer + 1}`, name: `砂脈 ${index + 1}・${layer + 1}`,
        domain: [layer ? margin : 0, layer ? 760 : 760 - margin],
        elements: [explicit(stratumBoundary(index, fraction), thread, layer ? .9 : .7, layer ? .7 : .48, 60)],
        ...duneTime, provenance: '層の上側から厚みの一定割合の位置に置く明示関数。端の切れ方は定義域で制御する。' });
    }
  }
  const upper = stratumBoundary(sandPalette.length);
  records.push({ id: 'bedrock', name: '基盤層', domain: [0, 760], elements: [area(upper, ['max', 470, upper], '#282633')],
    ...duneTime, provenance: '一番深い境界と画面下端の間。境界が画面外ならその深さで閉じる。' });
  return records;
}

const sunset = createWork({
  id: 'sediment-calendar', title: '砂脈の暦', subtitle: 'AR-01 · 堆積層の関数グラフ', duration: 9.2,
  description: '斜光の下で砂の稜線が動く。砂脈を選ぶと、どの境界からどれだけ離れて描かれるかを観察できる。',
  controls: duneControls,
  keyframes: [{ time: 0, label: '暮色' }, { time: 2.3, label: '稜線の右端' }, { time: 4.6, label: '太陽の最下点' }, { time: 6.9, label: '稜線の左端' }],
  layers: [
    { id: 'sky', name: '暮色の空', parts: [
      { id: 'paper', name: '地色', records: [{ id: 'paper', name: '地色', domain: [0, 1], elements: [paper('#edb783')], provenance: '構図の下地。4頂点を手動指定する。' }] },
      { id: 'air', name: '大気の帯', records: [
        ...['#84515a', '#965862', '#aa6667', '#bb746e', '#ce8676', '#df9b7b', '#e9a77c', '#efb382'].map((color, index) => ({
          id: `air-${index + 1}`, name: `薄暮の帯 ${index + 1}`, domain: [0, 760], elements: [area(index * 22, (index + 1) * 22 + .25, color, 1)],
          provenance: '帯の上下は定数。色は版画を意識した固定の配色。',
        })),
      ] },
      { id: 'solar', name: '太陽と光輪', records: [
        { id: 'halo-1', name: '外側の光輪', domain: [0, tau], elements: [ellipse(['sunX', 'sunY'], 68, line('#fbe0a2', .9, .56))], ...solarTime,
          provenance: '同じ太陽中心から描く円の境界。薄さは図案の設定値。' },
        { id: 'halo-2', name: '内側の光輪', domain: [0, tau], elements: [ellipse(['sunX', 'sunY'], 60, coat('#ffd99a', '#ffe4ae', .85, .39))], ...solarTime,
          provenance: '中心の移動を太陽と共有した円面。' },
        { id: 'solar-disk', name: '太陽の円盤', domain: [0, tau], elements: [ellipse(['sunX', 'sunY'], 47, coat('#ffe4ad', '#fff2c6', .85))], ...solarTime,
          provenance: '中心は横と縦の周期関数。半径は固定する。' },
      ] },
      { id: 'distance', name: '遠い尾根', records: [
        { id: 'distant-ridge', name: '遠い峰の色面', domain: [0, 760], elements: [area(sum(242, product(-93, ridge(100, 80)), product(-78, ridge(265, 105)), product(-43, ridge(701, 61))), 470, '#b27366')],
          provenance: '幅と高さの違う3つの有理関数を重ねて裾野をつなぐ。' },
      ] },
    ] },
    { id: 'dunes', name: '稜線と堆積層', parts: [
      { id: 'layers', name: '砂の断面と砂脈', records: sedimentLayers() },
      { id: 'crest', name: '表面の稜線', records: [
        { id: 'ridge', name: '砂丘の主稜線', domain: [0, 760], elements: [explicit(mainRidge, '#fbe5b6', 1.8, .86, 128)], ...duneTime,
          provenance: '傾いた基準線から主峰と副峰の有理関数を引く。上向きの起伏は画面座標では減算になる。' },
      ] },
    ] },
  ],
});

// AR-02. A collimated beam reflects inside a circular mirror.
const mirrorCenter = [380, 235];
const mirrorControls = {
  radius: { label: '円鏡の半径', initial: 153, range: [125, 168, 1] },
  sweep: { label: '光線方向の揺れ幅 (rad)', initial: .44, range: [0, 1.05, .01] },
  direction: { label: '入射方向の基準角 (rad)', initial: -.29, range: [-.92, .92, .01] },
};
const rotation = sum('direction', product('sweep', sine(phaseAngle)));
const rotateCos = cosine(rotation);
const rotateSin = sine(rotation);
const [cx, cy] = mirrorCenter;
const mirrorRotation = {
  keys: ['radius', 'sweep', 'direction'], motion: ['parent'],
  parentExpressions: [rotateCos, rotateSin, product(-1, rotateSin), rotateCos,
    sum(cx, product(-cx, rotateCos), product(cy, rotateSin)), sum(cy, product(-cx, rotateSin), product(-cy, rotateCos))],
};

const pointOnMirror = (theta, radius = 'radius') => [sum(cx, product(radius, cosine(theta))), sum(cy, product(radius, sine(theta)))];
const between = (a, b) => sum(a, product('u', subtract(b, a)));
const ray = (start, end, style) => parametric(between(start[0], end[0]), between(start[1], end[1]), style, 1);

function pairedRays() {
  return range(37).map((index) => {
    const angle = (index - 18) * Math.PI / 41;
    const nX = Math.cos(angle);
    const nY = Math.sin(angle);
    const contact = pointOnMirror(angle);
    const across = [sum(cx, product(-nX, 'radius')), contact[1]];
    const reflection = [sum(contact[0], product(2 * nX * (1 - 2 * nX ** 2), 'radius')),
      sum(contact[1], product(-4 * nX ** 2 * nY, 'radius'))];
    const primary = index % 6 === 0;
    return {
      id: `ray-${String(index + 1).padStart(2, '0')}`, name: `入射・反射 ${index + 1}`, domain: [0, 1], ...mirrorRotation,
      elements: [ray(across, contact, line('#86aabc', primary ? 1 : .55, primary ? .37 : .25)),
        ray(contact, reflection, line(index <= 18 ? '#e6aa78' : '#7dd4d1', primary ? 1.05 : .64, primary ? .77 : .57))],
      provenance: '灰青が入射、暖色または青緑が反射。同一接点と法線から生成する1組の光路。法線成分の符号だけを逆転した向きに進む。',
    };
  });
}

const causticX = sum(cx, product('radius', .25, subtract(product(3, cosine('u')), cosine(product(3, 'u')))));
const causticY = sum(cy, product('radius', .25, subtract(product(3, sine('u')), sine(product(3, 'u')))));
const halfArc = [-Math.PI / 2, Math.PI / 2];
const caustic = createWork({
  id: 'mirror-caustic', title: '灯が描く焦線', subtitle: 'AR-02 · 円鏡の鏡面反射', duration: 8.4,
  description: '平行な光を円鏡に当てる。反射線を選ぶと法線に沿う成分の反転と、焦線に接する関係を追える。',
  controls: mirrorControls,
  keyframes: [{ time: 0, label: '基準角' }, { time: 2.1, label: '回転角の最大' }, { time: 4.2, label: '基準角へ戻る' }, { time: 6.3, label: '回転角の最小' }],
  layers: [
    { id: 'mirror', name: '鏡の面と目盛り', parts: [
      { id: 'paper', name: '地色', records: [{ id: 'paper', name: '地色', domain: [0, 1], elements: [paper('#0a1423')], provenance: '4頂点を手動指定した藍の下地。' }] },
      { id: 'dial', name: '円鏡の面と円環', records: [
        { id: 'dial', name: '円鏡面', domain: [0, tau], keys: ['radius'], elements: [ellipse(mirrorCenter, 'radius', coat('#152d3b', '#d4a785', 1.6), 144)],
          provenance: '鏡の内面を囲む円。光がこの円の内側を進む。' },
        ...[10, 15, 26].map((offset, index) => ({ id: `rim-${index + 1}`, name: `同心の外環 ${index + 1}`, domain: [0, tau], keys: ['radius'],
          elements: [ellipse(mirrorCenter, sum('radius', offset), line(index === 2 ? '#775c54' : '#496575', index === 1 ? 1 : .72), 144)],
          provenance: '鏡面の見取り図。光学計算と区別した同心円環。' })),
      ] },
      { id: 'scale', name: '入射角の目盛り', records: range(60).map((index) => {
        const angle = index * tau / 60;
        const major = index % 5 === 0;
        return { id: `tick-${index + 1}`, name: `円周の目盛り ${index + 1}`, domain: [0, 1], keys: ['radius'],
          elements: [ticks([pointOnMirror(angle, sum('radius', major ? 16 : 19)), pointOnMirror(angle, sum('radius', 24))],
            major ? '#c99875' : '#6a8a91', major ? 1.3 : .74)],
          provenance: '一定間隔の角度に置く放射状の線分。長短で5目盛りごとを示す。' };
      }) },
    ] },
    { id: 'light', name: '入射と反射', parts: [
      { id: 'rays', name: '入射線と反射線', records: pairedRays() },
      { id: 'reflection', name: '反射する内周', records: [
        { id: 'rim-lit', name: '照らされた円弧', domain: halfArc, ...mirrorRotation,
          elements: [parametric(...pointOnMirror('u'), line('#f4c695', 1.45, .88), 96)],
          provenance: '入射方向からの法線角が −π/2 から π/2 の反射面。' },
      ] },
    ] },
    { id: 'focus', name: '反射線の包絡', parts: [
      { id: 'caustic', name: '焦線と尖点', records: [
        { id: 'envelope', name: '反射線の包絡曲線', domain: halfArc, ...mirrorRotation,
          elements: [parametric(causticX, causticY, line('#ce714f', 14, .24), 144), parametric(causticX, causticY, line('#f4a773', 6.8, .6), 144),
            parametric(causticX, causticY, line('#fff1cb', 2.1), 144)],
          provenance: '各反射光線上の接点を連ねる同一の媒介変数曲線。三層の線幅・色の重なりで明るさの印象を作る。' },
        { id: 'cusp', name: '焦線の尖点', domain: [0, tau], ...mirrorRotation,
          elements: [ellipse([sum(cx, product(.5, 'radius')), cy], 2.8, coat('#fff0cb'), 24)],
          provenance: '包絡曲線の u=0 に対応する座標。小円を観察位置の印にする。' },
      ] },
    ] },
  ],
});

export const originalWorks = [sunset, caustic];
