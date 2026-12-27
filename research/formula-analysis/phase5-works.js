// BY-01 and BY-02 use the shared expression and drawing model.
const viewBox = [0, 0, 760, 470];
const turn = 2 * Math.PI;
const indices = (count) => Array.from({ length: count }, (_, index) => index);
const add = (...terms) => ['+', ...terms];
const sub = (a, b) => ['-', a, b];
const mul = (...factors) => ['*', ...factors];
const div = (a, b) => ['/', a, b];
const square = (a) => ['^', a, 2];
const root = (a) => ['^', ['max', 0, a], .5];
const cos = (a) => ['cos', a];
const sin = (a) => ['sin', a];
const phaseAngle = mul(2, 'pi', 'phase');

const paint = (fill, stroke = 'none', width = 1, opacity = 1) => ({ fill, stroke, width, opacity });
const stroke = (color, width, opacity = 1) => paint('none', color, width, opacity);
const element = (geometry, style, closed = false) => ({ geometry, style, closed });
const polyline = (points, style, closed = false) => element({ kind: 'polyline', points }, style, closed);
const background = (fill) => element({ kind: 'manual', points: [[0, 0], [760, 0], [760, 470], [0, 470]] }, paint(fill), true);
const curve = ([x, y], style, samples, closed = false) => element({ kind: 'parametric', x, y, samples }, style, closed);
const ellipse = (center, radii, style, samples = 48) => element({ kind: 'ellipse', center, radii, samples }, style, true);
const disk = (center, radius, style, samples) => ellipse(center, [radius, radius], style, samples);

function artwork({ groups, controls, ...work }) {
  const paramLabels = Object.fromEntries(Object.entries(controls).map(([key, value]) => [key, value.label]));
  const formulas = groups.flatMap(({ id: groupId, parts }) => parts.flatMap(({ id: partId, name: part, records }) =>
    records.map(({ id: key, keys = [], motion = [], domain = [0, 1], elements, ...record }) => {
      const id = `${work.id}-${key}`;
      return {
        schemaVersion: 1, artworkId: work.id, formulaId: id, id, groupId, partId, part,
        sourceReference: 'research/formula-analysis/phase5-works.js', units: '作品座標・下向きが正',
        kind: elements[0].geometry.kind, domain, motion, paramLabels,
        params: Object.fromEntries(keys.map((key) => [key, controls[key].initial])),
        paramLimits: Object.fromEntries(keys.map((key) => [key, controls[key].range])),
        elements: elements.map((entry, index) => ({ ...entry, id: `${id}-${index + 1}` })), ...record,
      };
    })));
  return {
    schemaVersion: 1, viewBox, loop: true, sharedParameterScope: 'artwork', ...work, formulas, paramLabels,
    groups: groups.map(({ id, name }) => ({ id, name })),
  };
}

const ground = (color) => ({ id: 'paper', name: '地色', elements: [background(color)], provenance: '四隅を指定した版面の地色。' });

// BY-01. The two focal distances multiply to b² on each closed contour.
const focalX = 380;
const focalY = 235;
const focalControls = {
  halfFocus: { initial: 113, range: [87, 133, 1], label: '焦点間隔の半分 a' },
  baseRatio: { initial: 1, range: [.86, 1.26, .01], label: '基本の b/a' },
  breath: { initial: .19, range: [0, .24, .01], label: 'b/a の揺れ幅' },
};
const focalKeys = Object.keys(focalControls);

function focalDrivers(offset = 0) {
  return {
    keys: focalKeys, motion: ['time'], parameterExpressions: {
      productRadius: mul('halfFocus', add('baseRatio', offset, mul('breath', cos(phaseAngle)))),
      focusSquare: square('halfFocus'), productLimit: square('productRadius'),
    },
  };
}

function ovalQuarter(theta, sideX, sideY) {
  const real = add('focusSquare', mul('productLimit', cos(theta)));
  const sine = sin(theta);
  // The four branches share the exact real axis at the end of their common domain.
  const endpointTolerance = 8 * Number.EPSILON;
  const axialSine = ['case', ['<', theta, Math.PI - endpointTolerance], sine,
    ['case', ['<=', theta, Math.PI + endpointTolerance], 0, sine]];
  const imaginary = mul('productLimit', axialSine);
  const modulus = root(add(square(real), square(imaginary)));
  const x = root(mul(.5, add(modulus, real)));
  const y = root(mul(.5, sub(modulus, real)));
  return [add(focalX, mul(sideX, x)), add(focalY, mul(sideY, y))];
}

const quarterDirections = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
const quarterCurves = (style, samples) => quarterDirections.map(([sx, sy]) => curve(ovalQuarter('u', sx, sy), style, samples));
const focalPaints = ['#243f5f', '#335e7b', '#438899', '#57ab9e', '#84c5a9', '#d2d4a3', '#e8ac80'];

function nestedOvals() {
  return indices(14).map((index) => {
    const offset = (index - 7) * .041;
    const ink = focalPaints[Math.floor(index / 2)];
    return { id: `thread-${index + 1}`, name: `繭の等距離積線 ${index + 1}`, domain: [0, Math.PI], ...focalDrivers(offset),
      elements: quarterCurves(stroke(ink, 1.05, .8), 42),
      provenance: '同じ二焦点を使い、b/a の基準値だけを一定間隔でずらした距離積一定の曲線。' };
  });
}

const focalProbe = {
  ...focalDrivers(), parameterExpressions: {
    ...focalDrivers().parameterExpressions, probeAngle: add(1.55, mul(1.16, sin(add(phaseAngle, .72)))),
    probeX: ovalQuarter('probeAngle', 1, -1)[0], probeY: ovalQuarter('probeAngle', 1, -1)[1],
    distanceWest: root(add(square(sub('probeX', sub(focalX, 'halfFocus'))), square(sub('probeY', focalY)))),
    distanceEast: root(add(square(sub('probeX', add(focalX, 'halfFocus'))), square(sub('probeY', focalY)))),
  },
};

const cassini = artwork({
  id: 'cassini-loom', title: '二つ星の繭', subtitle: 'BY-01 · カッシーニの卵形線', duration: 10,
  description: '二つの星を結ぶ繭が、ひとつにつながり、ふたつに離れる。曲線上の光点から両焦点への距離を観察できる。',
  controls: focalControls,
  keyframes: [{ time: 0, label: '連結した外周' }, { time: 2.5, label: '中心で接する' }, { time: 5, label: '二つに分かれる' }, { time: 7.5, label: '再び中心で接する' }],
  groups: [
    { id: 'sky', name: '夜の色面', parts: [
      { id: 'paper', name: '下地', records: [ground('#101b32')] },
      { id: 'frame', name: '縁と細い刻線', records: [
        { id: 'border', name: '夜の版の縁', elements: [polyline([[40, 40], [720, 40], [720, 430], [40, 430]], stroke('#3d536d', .74), true),
          polyline([[51, 54], [709, 54], [709, 416], [51, 416]], stroke('#23394e', .55), true)], provenance: '四辺の周囲を囲う直線の枠。' },
        ...indices(17).map((index) => {
          const y = 84 + index * 18.9;
          const width = index % 4 === 0 ? 20 : 10;
          return { id: `edge-tick-${index + 1}`, name: `余白の刻線 ${index + 1}`,
            elements: [polyline([[64, y], [64 + width, y]], stroke('#697e91', .52, .64)),
              polyline([[696 - width, y], [696, y]], stroke('#697e91', .52, .64))], provenance: '左右の余白に置いた手動の目盛り。' };
        }),
      ] },
    ] },
    { id: 'ovals', name: '一定距離積の曲線群', parts: [
      { id: 'rings', name: '繭の織り目', records: nestedOvals() },
      { id: 'front', name: '観測する曲線', records: [
        { id: 'front', name: '二焦点の距離積一定', domain: [0, Math.PI], ...focalDrivers(),
          elements: [...quarterCurves(stroke('#ec9870', 7.5, .27), 88), ...quarterCurves(stroke('#fbe3a6', 1.8), 88)],
          provenance: '同一式の四象限を接続するとカッシーニ曲線になる。二重線の色と太さは光の演出。' },
      ] },
    ] },
    { id: 'foci', name: '焦点・距離・観測点', parts: [
      { id: 'distances', name: '二つの距離', records: [
        { id: 'distances', name: '光点から両焦点への距離', ...focalProbe,
          elements: [polyline([[sub(focalX, 'halfFocus'), focalY], ['probeX', 'probeY']], stroke('#d49089', .85, .78)),
            polyline([[add(focalX, 'halfFocus'), focalY], ['probeX', 'probeY']], stroke('#efbc89', 1.04, .83))],
          provenance: '両焦点と曲線上の同じ光点を結ぶ。2本の長さの積が b² になる。' },
      ] },
      { id: 'points', name: '焦点と曲線上の光点', records: [
        ...[-1, 1].map((side) => {
          const center = [add(focalX, mul(side, 'halfFocus')), focalY];
          return { id: side < 0 ? 'focus-west' : 'focus-east', name: side < 0 ? '左の焦点' : '右の焦点', domain: [0, turn], keys: ['halfFocus'],
            elements: [disk(center, 15, stroke('#a9b5a8', .8, .55), 44), disk(center, 9, paint('#e4a887', '#f1d099', .9, .36), 44),
              disk(center, 3.7, paint('#ffe8a4'), 28)], provenance: '距離の基準となる焦点。中心から a だけ離れた位置を示す。' };
        }),
        { id: 'probe', name: '曲線上の光点', domain: [0, turn], ...focalProbe,
          elements: [disk(['probeX', 'probeY'], 6.6, paint('#ffe6af', '#edab82', 1.7), 32)],
          provenance: '基準曲線の右上の枝を同じ式で評価した観察点。距離線と座標を共有する。' },
      ] },
    ] },
  ],
});

// BY-02. Project the idealized solar direction onto a horizontal gnomon plane.
const degrees = Math.PI / 180;
const shadowControls = {
  latitude: { initial: 35 * degrees, range: [27 * degrees, 39 * degrees, .005], label: '観測緯度（rad）' },
  obliquity: { initial: 23.44 * degrees, range: [0, .43, .005], label: '回転軸の傾斜（rad）' },
  orbitSkew: { initial: .034, range: [0, .055, .001], label: '公転角の一年周期の補正' },
};
const shadowKeys = Object.keys(shadowControls);
const eastScale = 4;
const shadowLength = 153;
const poleX = 380;
const poleY = 409;
const startAngle = -Math.PI / 2;
const yearLimit = [startAngle, startAngle + turn];

function sunDirection(mean, hourOffset) {
  const correction = mul('orbitSkew', sin(sub(mean, .18)));
  const longitude = add(mean, correction);
  const meridian = add(mean, hourOffset);
  const delta = sub(correction, hourOffset);
  const tiltReduction = mul(sub(1, cos('obliquity')), sin(longitude));
  const equatorward = sub(cos(delta), mul(tiltReduction, sin(meridian)));
  const polar = mul(sin(longitude), sin('obliquity'));
  return {
    east: sub(sin(delta), mul(tiltReduction, cos(meridian))),
    north: sub(mul(cos('latitude'), polar), mul(sin('latitude'), equatorward)),
    up: add(mul(cos('latitude'), equatorward), mul(sin('latitude'), polar)),
  };
}

function shadowPoint({ east, north, up }) {
  return [sub(poleX, div(mul(shadowLength * eastScale, east), up)), add(poleY, div(mul(shadowLength, north), up))];
}

const shadowMotion = { keys: shadowKeys, motion: ['time'], parameterExpressions: {
  season: ['case', ['<=', 1, 'phase'], startAngle, add(startAngle, phaseAngle)], ...sunDirection('season', 0),
  shadowX: shadowPoint({ east: 'east', north: 'north', up: 'up' })[0],
  shadowY: shadowPoint({ east: 'east', north: 'north', up: 'up' })[1],
} };
const yearline = shadowPoint(sunDirection('u', 0));

const hourTraces = [-.23, -.16, -.085, .085, .16, .23].map((offset, index) => ({
  id: `hour-${index + 1}`, name: `一定時刻の年周軌跡 ${index + 1}`, domain: yearLimit, keys: shadowKeys,
  elements: [curve(shadowPoint(sunDirection('u', offset)), stroke(index < 3 ? '#6e827a' : '#a26852', 1.17, .72), 140, true)],
  provenance: '正午からの時角だけを固定してずらした影の先端の年周曲線。',
}));

const annual = artwork({
  id: 'seasonal-shadow', title: '影の季節', subtitle: 'BY-02 · 太陽方向と年周の影', duration: 12,
  description: '同じ時刻に地面へ落ちる影を、一年分重ねた図。影の先端を追い、軸の傾斜と公転角の補正が軌跡にどう表れるかを見る。',
  controls: shadowControls,
  keyframes: [{ time: 0, label: '冬側の位相' }, { time: 3, label: '春側の位相' }, { time: 6, label: '夏側の位相' }, { time: 9, label: '秋側の位相' }],
  groups: [
    { id: 'sheet', name: '観測面と目盛り', parts: [
      { id: 'paper', name: '観測面の地色', records: [ground('#e7d6b9')] },
      { id: 'plate', name: '観測面の縁', records: [
        { id: 'plate', name: '影を受ける明るい面', elements: [polyline([[43, 36], [717, 36], [717, 434], [43, 434]], paint('#f2e5cc', '#a47b61', .95), true),
          polyline([[54, 46], [706, 46], [706, 424], [54, 424]], stroke('#bd9e80', .64), true)], provenance: '四隅を指定した観測用の版面。' },
      ] },
      { id: 'scale', name: '方位と奥行きの目盛り', records: [
        ...indices(11).map((index) => {
          const y = 66 + 32 * index;
          return { id: `scale-row-${index + 1}`, name: `横の測定線 ${index + 1}`, elements: [polyline([[69, y], [691, y]], stroke('#ab9174', index % 5 ? .48 : .93, .5))],
            provenance: '長さを見比べる水平補助線。年周曲線の計算には入らない。' };
        }),
        ...indices(17).map((index) => {
          const x = 76 + 38 * index;
          return { id: `scale-column-${index + 1}`, name: `縦の測定線 ${index + 1}`, elements: [polyline([[x, 65], [x, 409]], stroke(index === 8 ? '#8c5d4a' : '#bfa686', index === 8 ? 1.05 : .39, .55))],
            provenance: '幅を見比べる垂直補助線。中央の線は影を作る棒の位置を通る。' };
        }),
      ] },
    ] },
    { id: 'trajectories', name: '同じ時刻の年周軌跡', parts: [
      { id: 'hours', name: '正午前後の年周軌跡', records: hourTraces },
      { id: 'noon', name: '平均正午の年周軌跡', records: [
        { id: 'yearline', name: '平均正午の影の先端', domain: yearLimit, keys: shadowKeys,
          elements: [curve(yearline, stroke('#d69758', 8.3, .35), 176, true), curve(yearline, stroke('#864a37', 2.1), 176, true)],
          provenance: '一年分の影の座標を閉じた曲線として描く。現在の影はこの曲線上を動く。横の縮尺は影を読みやすくするため縦の4倍。' },
        ...indices(12).map((index) => ({
          id: `phase-${index + 1}`, name: `年周の等分点 ${index + 1}`, domain: [0, turn], keys: shadowKeys,
          elements: [disk(shadowPoint(sunDirection(startAngle + turn * index / 12, 0)), index % 3 ? 2.1 : 3.6,
            paint(index % 3 ? '#c77d4d' : '#a74c39', '#f4dfaf', .85), 24)],
          provenance: '平均経度を12等分した位置。現実の暦月の境界とは別の目盛り。' })),
      ] },
    ] },
    { id: 'shadow', name: '影の向きと先端', parts: [
      { id: 'beam', name: '現在の投影', records: [
        { id: 'gnomon', name: '棒の足元と現在の影', ...shadowMotion,
          elements: [polyline([[poleX, poleY], ['shadowX', 'shadowY']], stroke('#6f685d', 2.1, .62))],
          provenance: '太陽方向の東・北・上の成分から影を求め、棒の足元と影の先端を結ぶ。' },
        { id: 'tip', name: '現在の影の先端', domain: [0, turn], ...shadowMotion,
          elements: [disk(['shadowX', 'shadowY'], 6.7, paint('#b9593d', '#fff1c2', 2), 32)],
          provenance: '現在の時刻を年周曲線のパラメーターへ代入した先端座標。' },
        { id: 'origin', name: '固定した棒の足元', domain: [0, turn], elements: [disk([poleX, poleY], 6.3, paint('#695847', '#f6e4bc', 1.35), 24)],
          provenance: '影を写す棒の足元。観測面で固定する。' },
      ] },
    ] },
  ],
});

export const phase5Works = [cassini, annual];
