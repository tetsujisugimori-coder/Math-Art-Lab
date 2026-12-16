// CN-01 and CN-02 use the shared expression and drawing model.
const viewBox = [0, 0, 760, 470];
const turn = 2 * Math.PI;
const sequence = (count) => Array.from({ length: count }, (_, index) => index);
const add = (...terms) => ['+', ...terms];
const sub = (a, b) => ['-', a, b];
const mul = (...terms) => ['*', ...terms];
const div = (a, b) => ['/', a, b];
const square = (a) => ['^', a, 2];
const root = (a) => ['^', ['max', 0, a], .5];
const cos = (value) => ['cos', value];
const sin = (value) => ['sin', value];

const paint = (fill, stroke = 'none', width = 1, opacity = 1) => ({ fill, stroke, width, opacity });
const ink = (color, width, opacity = 1) => paint('none', color, width, opacity);
const draw = (geometry, style, closed = false) => ({ geometry, style, closed });
const field = (color) => draw({ kind: 'manual', points: [[0, 0], [760, 0], [760, 470], [0, 470]] }, paint(color), true);
const polyline = (points, style, closed = false) => draw({ kind: 'polyline', points }, style, closed);
const band = (top, bottom, color, samples = 60) => draw({ kind: 'area', top, bottom, samples }, paint(color), true);
const shape = ([x, y], style, samples = 80) => draw({ kind: 'parametric', x, y, samples }, style);
const ellipse = (center, radii, style, samples = 60) => draw({ kind: 'ellipse', center, radii, samples }, style, true);
const disk = (center, radius, style, samples) => ellipse(center, [radius, radius], style, samples);

function createWork({ groups, controls, ...work }) {
  const paramLabels = Object.fromEntries(Object.entries(controls).map(([name, value]) => [name, value.label]));
  const formulas = groups.flatMap(({ id: groupId, parts }) => parts.flatMap(({ id: partId, name: part, records }) =>
    records.map(({ id: key, domain = [0, 1], keys = [], motion = [], elements, ...definition }) => {
      const id = `${work.id}-${key}`;
      return {
        schemaVersion: 1, artworkId: work.id, formulaId: id, id, groupId, partId, part,
        sourceReference: 'research/formula-analysis/phase6-works.js', units: '作品座標・下向きが正',
        kind: elements[0].geometry.kind, domain, motion, paramLabels,
        params: Object.fromEntries(keys.map((key) => [key, controls[key].initial])),
        paramLimits: Object.fromEntries(keys.map((key) => [key, controls[key].range])),
        elements: elements.map((entry, index) => ({ ...entry, id: `${id}-${index + 1}` })), ...definition,
      };
    })));
  return {
    schemaVersion: 1, viewBox, loop: false, sharedParameterScope: 'artwork', ...work, formulas, paramLabels,
    groups: groups.map(({ id, name }) => ({ id, name })),
  };
}

const ground = (color) => ({ id: 'paper', name: '地色', elements: [field(color)], provenance: '画面全体に敷く固定の地色。' });

// CN-01. Both trajectories share the same endpoints and the same dimensionless clock.
const start = [144, 93];
const chordFactor = Math.PI ** 2 + 4;
const clockExtent = 5.8;
const descentDuration = 8;
const descentControls = {
  scale: { initial: 116, range: [94, 134, 1], label: '軌道を作る円の半径 a' },
  gravityScale: { initial: 1, range: [.7, 1.5, .01], label: '重力の基準比' },
};
const cycloid = (theta) => [add(start[0], mul('scale', sub(theta, sin(theta)))), add(start[1], mul('scale', sub(1, cos(theta))))];
const chord = (parameter) => [add(start[0], mul(Math.PI, 'scale', parameter)), add(start[1], mul(2, 'scale', parameter))];
const finish = chord(1);
const commonClock = mul(clockExtent, 'phase', root(div(mul(116, 'gravityScale'), 'scale')));

function descentBead(id, name, point, progress, color) {
  const [x, y] = point('progress');
  return {
    id, name, domain: [0, turn], keys: ['scale', 'gravityScale'], motion: ['time'],
    parameterExpressions: { clock: commonClock, progress, markerX: x, markerY: y },
    elements: [disk(['markerX', 'markerY'], 12, paint(color, 'none', 1, .21), 48),
      disk(['markerX', 'markerY'], 5.7, paint(color, '#fff8dd', 1.4), 48)],
    provenance: '静止から同じ時刻で放し、摩擦なしの速度式で各軌道上を進む。終点到着後はその位置に留める。',
  };
}

const mountainPalette = ['#333f61', '#374a6a', '#38536e', '#42647f', '#4c738a', '#557e8f', '#6b8c9b', '#8a9aa8'];
const descent = createWork({
  id: 'cycloid-race', title: '雪の軌道', subtitle: 'CN-01 · サイクロイドと直線の滑降', duration: descentDuration,
  description: '同じ高さから光の粒を同時に放す。青い直線と金色のサイクロイドを下り、どちらが先に麓へ着くかを観察する。',
  controls: descentControls,
  keyframes: [{ time: 0, label: '同時に出発' }, { time: descentDuration * Math.PI / clockExtent, label: '既定係数のサイクロイド到着' },
    { time: descentDuration * Math.sqrt(chordFactor) / clockExtent, label: '既定係数の直線到着' }, { time: descentDuration, label: '到着後' }],
  groups: [
    { id: 'weather', name: '雪空と山影', parts: [
      { id: 'paper', name: '地色', records: [ground('#263851')] },
      { id: 'sky', name: '雪空の色面', records: mountainPalette.map((color, index) => ({
        id: `sky-${index + 1}`, name: `空の層 ${index + 1}`, domain: [0, 760],
        elements: [band(index * 43, (index + 1) * 43 + .2, color, 1)], provenance: '空の色を定数境界の帯で重ねる。',
      })) },
      { id: 'sun', name: '雪雲の前の太陽', records: [{
        id: 'sun', name: '淡い太陽と光輪', domain: [0, turn],
        elements: [disk([606, 127], 64, ink('#f4d4b0', .8, .5)), disk([606, 127], 56, paint('#e4bbab', '#f5d5b2', .9, .31)),
          disk([606, 127], 42, paint('#f5d7b9'))], provenance: '同じ中心から同心円の光を重ねる。',
      }] },
      { id: 'ridge', name: '尾根と雪原', records: [
        { id: 'far-ridge', name: '遠い山の連なり', domain: [0, 760],
          elements: [band(add(326, mul(37, sin(add(mul(.013, 'x'), .8))), mul(14, sin(sub(mul(.028, 'x'), 1)))), 470, '#497080')],
          provenance: '長い周期と短い周期の波を重ねた、遠景の山。' },
        { id: 'snow-ridge', name: '手前の雪面', domain: [0, 760],
          elements: [band(add(398, mul(26, cos(add(mul(.013, 'x'), .42))), mul(10, sin(mul(.023, 'x')))), 470, '#9db6ba')],
          provenance: '雪色を付けた前景。軌道と接触しない背景の造形。' },
        { id: 'snow-foreground', name: '近くの雪稜', domain: [0, 760],
          elements: [band(add(430, mul(18, sin(sub(mul(.017, 'x'), .25)))), 470, '#c6cccb')],
          provenance: '手前に淡い稜線を加え、背景の遠近を示す。' },
      ] },
    ] },
    { id: 'tracks', name: '同じ二点を結ぶ二経路', parts: [
      { id: 'lines', name: '金の下り坂と青の直線', records: [
        { id: 'chord', name: '二点を結ぶ直線', domain: [0, 1], keys: ['scale'],
          elements: [shape(chord('u'), ink('#16445c', 4.2, .68), 1), shape(chord('u'), ink('#a7e1e5', 2.0), 1)],
          provenance: '出発点から終点までを一定割合で補間した直線。サイクロイドと端点を共有。' },
        { id: 'cycloid', name: '半回転のサイクロイド', domain: [0, Math.PI], keys: ['scale'],
          elements: [shape(cycloid('u'), ink('#233c56', 7, .76), 130), shape(cycloid('u'), ink('#ffe2a0', 2.6), 130)],
          provenance: '半径 a の円を半回転転がした円周点の軌跡。直線と始点・終点を共有する。' },
      ] },
      { id: 'limits', name: '固定点と高さの印', records: [
        { id: 'start', name: '同時に出発する点', domain: [0, turn],
          elements: [disk(start, 14, ink('#f4cba3', .85, .72)), disk(start, 4.7, paint('#ffebca'))],
          provenance: '二本の経路が始まる固定座標。' },
        { id: 'finish', name: '二経路の合流点', domain: [0, turn], keys: ['scale'],
          elements: [disk(finish, 14, ink('#fbdbab', .95)), disk(finish, 4.7, paint('#f6dc9b'))],
          provenance: '直線とサイクロイドが到着する同じ点。' },
      ] },
    ] },
    { id: 'watch', name: '進む光の粒', parts: [
      { id: 'beads', name: '二つの滑降点', records: [
        descentBead('chord-bead', '直線上の光の粒', chord, ['min', 1, div(square('clock'), chordFactor)], '#b4ebed'),
        descentBead('cycloid-bead', 'サイクロイド上の光の粒', cycloid, ['min', Math.PI, 'clock'], '#ffcf80'),
      ] },
    ] },
  ],
});

// CN-02. Radially project a chord in R³ onto the globe, and compare its short arc to a parallel.
const mapCenter = [380, 235];
const globeRadius = 171;
const cameraLatitude = .43;
const mapControls = {
  latitude: { initial: .67, range: [.24, 1, .01], label: '両端の緯度（rad）' },
  halfLongitude: { initial: 1.12, range: [.45, 1.2, .01], label: '経度差の半分（rad）' },
};
const mapKeys = Object.keys(mapControls);

function globePoint(latitude, longitude) {
  return [mul(cos(latitude), cos(longitude)), mul(cos(latitude), sin(longitude)), sin(latitude)];
}

function sphereProject([x, y, z]) {
  return [add(mapCenter[0], mul(globeRadius, y)),
    add(mapCenter[1], mul(globeRadius, sub(mul(Math.sin(cameraLatitude), x), mul(Math.cos(cameraLatitude), z))))];
}

const parallel = (u) => globePoint('latitude', mul('halfLongitude', sub(mul(2, u), 1)));

function greatCircle(u) {
  const east = mul('equatorCos', sub(mul(2, u), 1));
  const length = root(add('fixedSquare', square(east)));
  return [div('meridianCos', length), div(east, length), div('poleSin', length)];
}

const greatCircleTerms = {
  meridianCos: mul(cos('latitude'), cos('halfLongitude')), equatorCos: mul(cos('latitude'), sin('halfLongitude')),
  poleSin: sin('latitude'), fixedSquare: add(square('meridianCos'), square('poleSin')),
};

function fleetMarker(id, name, vector, parameterExpressions, color) {
  const [x, y, z] = vector('progress');
  const [markerX, markerY] = sphereProject(['cartesianX', 'cartesianY', 'cartesianZ']);
  return {
    id, name, domain: [0, turn], keys: mapKeys, motion: ['time'], parameterExpressions: {
      ...parameterExpressions, progress: 'phase', cartesianX: x, cartesianY: y, cartesianZ: z, markerX, markerY,
    },
    elements: [disk(['markerX', 'markerY'], 11, paint(color, 'none', 1, .23), 44),
      disk(['markerX', 'markerY'], 5.15, paint(color, '#f9e6c4', 1.2), 44)],
    provenance: '軌道と同じ三次元式へ現在の u を代入し、同じ投影を通して点を描く。動く速度は経路ごとの標本パラメーターに従う。',
  };
}

const parallelGrid = [-.39, -.17, .07, .31, .53, .74, .93, 1.11, 1.29].map((latitude, index) => ({
  id: `grid-parallel-${index + 1}`, name: `緯線 ${index + 1}`, domain: latitude < 0 ? [-1.28, 1.28] : [-1.5, 1.5],
  elements: [shape(sphereProject(globePoint(latitude, 'u')), ink(index === 2 ? '#738f84' : '#527879', index === 2 ? 1.1 : .63, .77), 72)],
  provenance: '球面の同じ緯度を通る線を固定視点から投影。手前側に収まる範囲を描く。',
}));
const meridianGrid = [-1.18, -.92, -.62, -.32, 0, .32, .62, .92, 1.18].map((longitude, index) => ({
  id: `grid-meridian-${index + 1}`, name: `経線 ${index + 1}`, domain: [-.45, Math.PI / 2],
  elements: [shape(sphereProject(globePoint('u', longitude)), ink('#487073', index === 4 ? .96 : .63, .8), 68)],
  provenance: '球面の同じ経度を通る線。球面上の座標から直交投影する。',
}));

const crossing = createWork({
  id: 'polar-crossing', title: '白夜の航路', subtitle: 'CN-02 · 球面の大円と緯線', duration: 10,
  description: '同じ緯度の港を二つ結ぶ。淡い緑の航路は緯度を保ち、金色の航路は極に寄って近道を通る。',
  controls: mapControls,
  keyframes: [{ time: 0, label: '西の港' }, { time: 5, label: 'ふたつの航路の中央' }, { time: 10, label: '東の港' }],
  groups: [
    { id: 'chart', name: '夜の海図と球面', parts: [
      { id: 'paper', name: '夜の地色', records: [ground('#16283b')] },
      { id: 'border', name: '海図の端と星の刻印', records: [
        { id: 'frame', name: '海図の外枠', elements: [polyline([[38, 30], [722, 30], [722, 440], [38, 440]], ink('#617c7e', .74), true),
          polyline([[51, 45], [709, 45], [709, 425], [51, 425]], ink('#344d64', .62), true)], provenance: '地球の投影とは別の固定した図版の縁。' },
        ...sequence(28).map((index) => {
          const side = index % 2 ? 1 : -1;
          const x = 380 + side * (207 + (index * 23 % 123));
          const y = 61 + (index * 73 % 351);
          return { id: `sidelight-${index + 1}`, name: `余白の星 ${index + 1}`, domain: [0, turn],
            elements: [disk([x, y], index % 7 ? 1.25 : 2.15, paint(index % 3 ? '#6c8c8e' : '#c2ab8c', 'none', 1, .6), 16)],
            provenance: '海図の余白に置いた装飾。実在する星の位置を示さない。' };
        }),
      ] },
      { id: 'sphere', name: '球面の輪郭と円盤', records: [{
        id: 'limb', name: '単位球の直交投影の外周', domain: [0, turn],
        elements: [disk(mapCenter, 184, ink('#718a86', .7, .66), 160), disk(mapCenter, 177, ink('#9ca38d', .75, .72), 160),
          disk(mapCenter, globeRadius, paint('#294f57', '#a5aa8f', 1.55), 160)],
        provenance: '投影円盤の背景と細い二重の枠。半径171の円盤に球面の手前半分を描く。',
      }] },
      { id: 'grid', name: '緯度・経度の線', records: [...parallelGrid, ...meridianGrid] },
    ] },
    { id: 'routes', name: '大円・緯度一定の航路', parts: [
      { id: 'curves', name: '同じ港を結ぶ二つの航路', records: [
        { id: 'parallel', name: '同じ緯度を保つ航路', domain: [0, 1], keys: mapKeys,
          elements: [shape(sphereProject(parallel('u')), ink('#426f73', 6.2, .7), 112), shape(sphereProject(parallel('u')), ink('#b0ddc3', 1.85), 112)],
          provenance: '二端点と同じ緯度を固定し、東西の経度だけを一定割合で変える。' },
        { id: 'great-circle', name: '近い方の大円弧', domain: [0, 1], keys: mapKeys, parameterExpressions: greatCircleTerms,
          elements: [shape(sphereProject(greatCircle('u')), ink('#916c57', 6.7, .68), 128), shape(sphereProject(greatCircle('u')), ink('#f5cb8b', 2.1), 128)],
          provenance: '二端点の弦を球の中心から単位球上へ戻す。球の中心と両港を含む平面にある、短い方の大円弧。' },
      ] },
      { id: 'ports', name: '緯度が同じ二つの港', records: [-1, 1].map((side) => ({
        id: side < 0 ? 'west-port' : 'east-port', name: side < 0 ? '西の港' : '東の港', domain: [0, turn], keys: mapKeys,
        elements: [disk(sphereProject(globePoint('latitude', mul(side, 'halfLongitude'))), 9, ink('#fae4b9', 1.12, .78)),
          disk(sphereProject(globePoint('latitude', mul(side, 'halfLongitude'))), 3.6, paint('#fae4b9'))],
        provenance: '同じ緯度で、中央経線から左右対称の経度に置いた端点。',
      })) },
      { id: 'markers', name: '航路上の現在位置', records: [
        fleetMarker('parallel-marker', '緯線上の観測点', parallel, {}, '#abd9bf'),
        fleetMarker('great-marker', '大円上の観測点', greatCircle, greatCircleTerms, '#f6c37f'),
      ] },
    ] },
  ],
});

export const phase6Works = [descent, crossing];
