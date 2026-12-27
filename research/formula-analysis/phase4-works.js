// BH-01 and BH-02 are original works for the fourth Formula Analysis Studio study.
const viewBox = [0, 0, 760, 470];
const turn = 2 * Math.PI;
const sequence = (length) => Array.from({ length }, (_, index) => index);
const plus = (...values) => ['+', ...values];
const minus = (a, b) => ['-', a, b];
const times = (...values) => ['*', ...values];
const ratio = (a, b) => ['/', a, b];
const sin = (value) => ['sin', value];
const cos = (value) => ['cos', value];
const clockAngle = times(2, 'pi', 'phase');
const style = (fill, stroke = 'none', width = 1, opacity = 1) => ({ fill, stroke, width, opacity });
const outline = (color, width, opacity = 1) => style('none', color, width, opacity);
const shape = (geometry, ink, closed = false) => ({ geometry, style: ink, closed });
const polygon = (points, ink, closed = true) => shape({ kind: 'polyline', points }, ink, closed);
const path = (points, ink) => polygon(points, ink, false);
const plot = (y, ink, samples = 80) => shape({ kind: 'explicit', y, samples }, ink);
const region = (top, bottom, fill, samples = 80) => shape({ kind: 'area', top, bottom, samples }, style(fill), true);
const circle = (center, radius, ink, samples = 100) => shape({ kind: 'ellipse', center, radii: [radius, radius], samples }, ink, true);
const parameterized = ([x, y], ink, samples = 120) => shape({ kind: 'parametric', x, y, samples }, ink, true);
const paper = (fill) => shape({ kind: 'manual', points: [[0, 0], [760, 0], [760, 470], [0, 470]] }, style(fill), true);

function makeWork({ groups, controls, ...work }) {
  const paramLabels = Object.fromEntries(Object.entries(controls).map(([key, { label }]) => [key, label]));
  const formulas = groups.flatMap(({ id: groupId, parts }) => parts.flatMap(({ id: partId, name: part, records }) =>
    records.map(({ id: key, keys = [], motion = [], domain = [0, 1], elements, ...record }) => {
      const id = `${work.id}-${key}`;
      return {
        schemaVersion: 1, artworkId: work.id, formulaId: id, id, groupId, partId, part,
        sourceReference: 'research/formula-analysis/phase4-works.js', units: '作品座標・下向きが正',
        kind: elements[0].geometry.kind, domain, motion, paramLabels,
        params: Object.fromEntries(keys.map((key) => [key, controls[key].initial])),
        paramLimits: Object.fromEntries(keys.map((key) => [key, controls[key].range])),
        elements: elements.map((element, index) => ({ ...element, id: `${id}-${index + 1}` })), ...record,
      };
    })));
  return {
    schemaVersion: 1, viewBox, loop: true, sharedParameterScope: 'artwork', ...work, paramLabels, formulas,
    groups: groups.map(({ id, name }) => ({ id, name })),
  };
}

const ground = (fill) => ({ id: 'paper', name: '地色', elements: [paper(fill)], provenance: '画面の四隅を指定した単色の下地。' });

// BH-01: level anchors, catenary families, and vertical suspension cords.
const bridgeControls = {
  chainA: { initial: 330, range: [300, 435, 1], label: '懸垂線の基準係数 a' },
  breathing: { initial: 59, range: [0, 74, 1], label: '懸垂線の係数が揺れる幅' },
};
const cosh = (value) => times(.5, plus(['^', Math.E, value], ['^', Math.E, times(-1, value)]));
const bridgeMiddle = 380;
const bridgeHalf = 254;
const deckY = 294;
const chainY = (x) => plus(94, times('a', minus('anchorCosh', cosh(ratio(minus(x, bridgeMiddle), 'a')))));
const cableDrivers = {
  keys: ['chainA', 'breathing'], motion: ['time'],
  parameterExpressions: { a: plus('chainA', times('breathing', cos(clockAngle))), anchorCosh: cosh(ratio(bridgeHalf, 'a')) },
};
const bridgeHangers = () => sequence(39).map((index) => {
  const x = 139 + 482 * index / 38;
  const major = index % 5 === 4;
  return {
    id: `hanger-${index + 1}`, name: `ケーブルから橋桁へ ${index + 1}`, ...cableDrivers,
    elements: [path([[x, minus(chainY(x), 9)], [x, deckY - 8]], outline('#303954', .85, .9)),
      path([[x, chainY(x)], [x, deckY]], outline(major ? '#f0b580' : '#d69b80', major ? 1.28 : .72, major ? .9 : .7))],
    provenance: '同じ x で懸垂線を評価した上端と、橋桁の固定端を垂直に結ぶ。2列のケーブルの間隔は構図用の固定オフセット。',
  };
});

const riverLight = () => sequence(22).map((index) => {
  const height = 331 + index * 6.7;
  const span = 22 + index * 3.3;
  const center = 554 + 12 * Math.sin(index * 1.54);
  const y = plus(height, times(.75 + .04 * index, sin(plus(times(.072 - index * .001, 'x'), 'wavePhase'))));
  return {
    id: `water-light-${index + 1}`, name: `水面の光帯 ${index + 1}`, domain: [center - span, center + span], motion: ['time'],
    parameterExpressions: { wavePhase: plus(times(1.2, sin(clockAngle)), index * .53) },
    elements: [plot(y, outline(['#738295', '#b28a86', '#fac38e', '#bd9290'][index % 4], index % 4 === 2 ? 1.45 : .85, .61), 24)],
    provenance: '水面の演出。短い正弦曲線の位相が時間で動く。橋の構造計算は参照しない。',
  };
});

function tower(left) {
  const x = left ? 126 : 634;
  return {
    id: left ? 'west-tower' : 'east-tower', name: left ? '西の橋塔' : '東の橋塔',
    elements: [polygon([[x - 20, 354], [x - 13, 103], [x - 8, 74], [x + 8, 74], [x + 13, 103], [x + 19, 354]], style('#1b273c', '#3b3e50', 1.15)),
      polygon([[x - 8, 89], [x - 3, 80], [x + 4, 80], [x + 8, 89]], style('#a97572')),
      path([[x + 6, 105], [x + 10, 351]], outline('#b48178', 1.4, .7)),
      path([[x - 13, 110], [x + 13, 110]], outline('#cf967f', 1.5, .75))],
    provenance: '橋の前後を分けるために配置した多角形の橋塔。懸垂線の支持端は塔の x 座標に固定。',
  };
}

const bridge = makeWork({
  id: 'twilight-catenary', title: '薄明の吊橋', subtitle: 'BH-01 · 懸垂線と垂線', duration: 10,
  description: '残照の上に吊橋が渡る。鎖の係数を変えても固定点は動かず、川上に弧を描く中央と吊材の長さが変わる。',
  controls: bridgeControls,
  keyframes: [{ time: 0, label: '最も浅い弧' }, { time: 2.5, label: '基準の深さ' }, { time: 5, label: '最も深い弧' }, { time: 7.5, label: '基準の深さ' }],
  groups: [
    { id: 'evening', name: '残照と対岸', parts: [
      { id: 'paper', name: '地色', records: [ground('#e0aa95')] },
      { id: 'sky', name: '暮れゆく空', records: ['#222d4b', '#303452', '#3b3a57', '#4b435f', '#64516b', '#7a5e72', '#966c77', '#b47e81', '#c48a88', '#d49a91', '#e3ab97'].map((color, index) => ({
        id: `sky-${index + 1}`, name: `空の帯 ${index + 1}`, domain: [0, 760], elements: [region(index * 25, (index + 1) * 25 + .2, color, 1)],
        provenance: '細い水平帯に明度差を付けた版面。上下の境界は定数。',
      })) },
      { id: 'moon', name: '対岸の月', records: [
        { id: 'moon', name: '残照の月', domain: [0, turn], elements: [circle([554, 177], 55, style('#f3a78f', '#f6bea2', 1, .38)),
          circle([554, 177], 43, style('#ffc5a4', '#ffcfab', 1, .91)), circle([554, 177], 35, style('#ffd4ab'))],
          provenance: '同じ中心を持つ3円。半透明の外周と不透明な中心で柔らかい明暗を作る。' },
      ] },
      { id: 'horizon', name: '遠い丘と岸', records: [
        { id: 'hills', name: '対岸の丘', domain: [0, 760], elements: [region(plus(275, times(15, sin(plus(times(.012, 'x'), .5))), times(7, sin(plus(times(.029, 'x'), 2.2)))), 360, '#51445a')],
          provenance: '高さと周期が違う二つの正弦波を足した遠景の輪郭。' },
        { id: 'shore', name: '河岸の細い稜線', domain: [0, 760], elements: [region(plus(312, times(4, sin(times(.018, 'x')))), 372, '#263550')],
          provenance: '低く細い正弦の輪郭を前に重ねる。' },
      ] },
    ] },
    { id: 'river', name: '川面と反射', parts: [
      { id: 'bed', name: '川の色面', records: ['#34435d', '#303d56', '#29374e', '#233046', '#1f2b41', '#1c2639'].map((color, index) => ({
        id: `river-${index + 1}`, name: `川面の帯 ${index + 1}`, domain: [0, 760], elements: [region(320 + 25 * index, 345.3 + 25 * index, color, 1)],
        provenance: '河面に奥行きを与える定数境界。色は画面の距離感を作る固定の配色。',
      })) },
      { id: 'flecks', name: '月の反射', records: riverLight() },
    ] },
    { id: 'structure', name: '橋塔・主索・橋桁', parts: [
      { id: 'towers', name: '二基の橋塔', records: [tower(true), tower(false)] },
      { id: 'suspension', name: '主索と垂直の吊材', records: [
        ...bridgeHangers(),
        { id: 'far-cable', name: '奥側の懸垂線', domain: [126, 634], ...cableDrivers, elements: [plot(minus(chainY('x'), 9), outline('#66586d', 2.05))],
          provenance: '手前の主索を9座標単位上方に平行移動した曲線。固定点と曲線形状は同じ係数で決まる。' },
        { id: 'main-cable', name: '手前の懸垂線', domain: [126, 634], ...cableDrivers,
          elements: [plot(chainY('x'), outline('#6a4c54', 4.6), 128), plot(chainY('x'), outline('#ffbf8a', 2.05), 128)],
          provenance: '左右の支持点に毎時刻一致する双曲余弦の懸垂線。a と指数の形は造形のための係数で、固定支持点からの中央深さに反映する。' },
      ] },
      { id: 'deck', name: '橋桁と欄干', records: [
        { id: 'deck', name: '橋桁の断面', domain: [25, 735], elements: [region(deckY, deckY + 9, '#151c2d', 1), region(deckY + 2, deckY + 3.4, '#cf927c', 1)],
          provenance: '橋桁は水平のまま。吊材の下端と接する高さを固定した領域。' },
        { id: 'balustrade', name: '欄干の梁', elements: [path([[26, deckY - 9], [734, deckY - 9]], outline('#7c6671', 1.35)),
          path([[26, deckY + 11], [734, deckY + 11]], outline('#22293b', 2))], provenance: '橋桁の上下に水平な線分を置く。' },
        ...sequence(38).map((index) => {
          const x = 36 + index * 18.7;
          return { id: `rail-${index + 1}`, name: `欄干の柱 ${index + 1}`, elements: [path([[x, deckY - 9], [x, deckY + 2]], outline('#726173', .8))],
            provenance: '等間隔に置いた短い線分。動く吊材と区別するため、欄干は時間に依存させない。' };
        }),
      ] },
    ] },
  ],
});

// BH-02: convex odd-harmonic support function, rotation, and opposed tangent rails.
const moonCenter = [380, 235];
const [centerX, centerY] = moonCenter;
const moonControls = {
  radius: { initial: 143, range: [115, 159, 1], label: '幅の半分' },
  lobes: { initial: .092, range: [0, .105, .001], label: '三弁の強さ' },
  wobble: { initial: .31, range: [-.55, .68, .01], label: '回転速度の周期変化' },
};
const fifth = .005;
const support = (theta) => times('radius', plus(1, times('lobes', cos(times(3, theta))), times(fifth, sin(times(5, theta)))));
const supportSlope = (theta) => times('radius', plus(times(-3, 'lobes', sin(times(3, theta))), times(5 * fifth, cos(times(5, theta)))));

function moonPoint(theta, scale = 1) {
  const height = support(theta);
  const derivative = supportSlope(theta);
  return [plus(centerX, times(scale, minus(times(height, cos(theta)), times(derivative, sin(theta))))),
    plus(centerY, times(scale, plus(times(height, sin(theta)), times(derivative, cos(theta)))))];
}

const angle = plus(-.34, clockAngle, times('wobble', sin(clockAngle)));
const verticalShift = minus('radius', support(minus(Math.PI / 2, angle)));
const ca = cos(angle);
const sa = sin(angle);
const moonMotion = {
  keys: ['radius', 'lobes', 'wobble'], motion: ['parent'],
  parentExpressions: [ca, sa, times(-1, sa), ca,
    plus(centerX, times(-centerX, ca), times(centerY, sa)), plus(centerY, verticalShift, times(-centerX, sa), times(-centerY, ca))],
};

function localContactAngle(direction) {
  const normal = minus(direction * Math.PI / 2, angle);
  return ['case', ['<', normal, -Math.PI], plus(normal, turn), normal];
}

const calipers = [-1, 1].map((side, index) => {
  const border = plus(centerY, times(side, 'radius'));
  return {
    id: index ? 'lower-rail' : 'upper-rail', name: index ? '下の測定線' : '上の測定線', keys: ['radius'],
    elements: [path([[102, border], [658, border]], outline('#715369', 1.7)),
      path([[90, plus(border, times(4, side))], [669, plus(border, times(4, side))]], outline('#9e736c', .7, .63)),
      ...sequence(32).map((k) => {
        const x = 110 + k * 17.4;
        return path([[x, plus(border, times(8, side))], [x, plus(border, times(k % 5 === 0 ? 18 : 12, side))]], outline('#b4938d', k % 5 === 0 ? 1.45 : .72, .67));
      })],
    provenance: '水平の接線。上下の位置は中心 ± 半幅。同じレコードの横線と目盛りは測定表示。',
  };
});

const moon = makeWork({
  id: 'constant-width-moon', title: '月の幅', subtitle: 'BH-02 · 定幅曲線と支持線', duration: 9.4,
  description: '三弁の月が回転する。外枠の二本の線は、角の丸い形に触れたまま同じ間隔を保つ。',
  controls: moonControls,
  keyframes: [{ time: 0, label: '回転の始点' }, { time: 2.35, label: '最初の接点移動' }, { time: 4.7, label: '半周期' }, { time: 9.4, label: '始点と同じ形と位置' }],
  groups: [
    { id: 'plate', name: '夜の版面', parts: [
      { id: 'paper', name: '地色', records: [ground('#251e33')] },
      { id: 'grain', name: '版面の陰影と刻線', records: [
        { id: 'plate', name: '版の内側', elements: [polygon([[66, 40], [694, 40], [694, 430], [66, 430]], style('#30243b', '#473147', 1.1)),
          polygon([[75, 48], [685, 48], [685, 422], [75, 422]], style('none', '#5b3d51', .75))],
          provenance: '手動の四隅による内枠。月の横幅の測定線は別の部位。' },
        ...sequence(29).map((index) => {
          const gap = 10 + 11.8 * index;
          return { id: `etched-${index + 1}`, name: `版に刻んだ線 ${index + 1}`, elements: [
            path([[111, 67 + gap], [642, 47 + gap]], outline('#604058', .65, .32)),
            path([[112, 76 + gap], [650, 67 + gap]], outline('#a67075', .45, .13))],
          provenance: '版の傾斜を一定にした二本の刻線。明るさを変えた固定の装飾。' };
        }),
      ] },
    ] },
    { id: 'lunar', name: '定幅の月と内部の輪郭', parts: [
      { id: 'body', name: '回転する月', records: [
        { id: 'outline', name: '支持関数が作る定幅曲線', domain: [0, turn], ...moonMotion,
          elements: [parameterized(moonPoint('u'), style('#b46f71', '#e29a80', 7.5, .36), 180),
            parameterized(moonPoint('u'), style('#c38784', '#f5c197', 1.85), 180)],
          provenance: 'h とその微分から境界曲線を描く。回転後、縦方向の支持値を使って上下に平行移動し、固定レールへの接触を保つ。' },
        ...['#cc918c', '#d59d93', '#dda994', '#e6b393', '#ecc197', '#f3cc9f', '#f9daae'].map((color, index) => ({
          id: `contour-${index + 1}`, name: `月面の内側 ${index + 1}`, domain: [0, turn], ...moonMotion,
          elements: [parameterized(moonPoint('u', .89 - index * .103), style(color, '#f5c7a4', .8), 120)],
          provenance: '外周と同じ曲線を中心から一定比率で縮めた輪郭。幅の測定に使うのは外周だけ。',
        })),
      ] },
    ] },
    { id: 'measure', name: '測定線・月の接点', parts: [
      { id: 'rails', name: '平行な測定線', records: calipers },
      { id: 'contacts', name: '測定線との接点', records: [-1, 1].map((side, index) => ({
        id: index ? 'lower-contact' : 'upper-contact', name: index ? '下側の接触点' : '上側の接触点', domain: [0, turn],
        ...moonMotion, motion: ['time', 'parent'], parameterExpressions: { normal: localContactAngle(side) },
        elements: [circle(moonPoint('normal'), 4.05, style('#ffe5b6', '#925e66', 1.7), 32)],
        provenance: '回転角を差し引いた局所法線の向きで曲線を評価し、接点に小円を置く。基準点の計算と親の回転・平行移動を区別する。',
      })) },
    ] },
  ],
});

export const phase4Works = [bridge, moon];
