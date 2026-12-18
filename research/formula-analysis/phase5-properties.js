import {coordinateTracks, evaluateFormula} from './engine.js';
import {coordinateTolerance} from './phase5-metrics.js';

const TAU = 2 * Math.PI;
const observationTolerance = 1e-6;
const equalCoordinates = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const modelPoint = (frame, u, index = 0, track = 0) => coordinateTracks(frame, frame.elements[index]).at[track](u);
const property = (name, value, target, unit = '作品座標単位') => {
  if (!Number.isFinite(value)) return {name, status: 'unobserved', unit};
  if (target === undefined) return {name, status: 'sampled', value, unit};
  const error = Math.abs(value - target);
  return {name, status: error <= observationTolerance ? 'tolerance' : 'broken', value, target, error, unit, tolerance: observationTolerance};
};
const missing = (name, reason) => ({name, status: 'unobserved', reason});
const statement = (name, explanation) => ({name, status: 'proven', explanation});

function pointsOn(frame, count, element = 0) {
  const sample = coordinateTracks(frame, frame.elements[element]).at[0];
  const [min, max] = frame.domain;
  return Array.from({length: count + 1}, (_, i) => sample(min + (max - min) * i / count));
}

function bridge(get, edits) {
  const cable = get('main-cable'), farCable = get('far-cable'), deck = get('deck');
  const center = 380;
  const start = modelPoint(cable, cable.domain[0]), finish = modelPoint(cable, cable.domain[1]);
  const anchors = [[126, 94], [634, 94]];
  const observations = [
    property('主索の固定点の最大ずれ', Math.max(equalCoordinates(start, anchors[0]), equalCoordinates(finish, anchors[1])), 0),
    cable.domain[0] <= center && cable.domain[1] >= center ? property('中央のたわみ', modelPoint(cable, center)[1] - 94)
      : missing('中央のたわみ', '中央が現在の定義域から外れています'),
    property('実効懸垂線係数 a', cable.effective.a),
  ];
  const lines = [{id: cable.id, points: pointsOn(cable, 72), role: 'curve'}];
  const markers = anchors.map((point) => ({point, role: 'reference'}));
  let maxTop = 0, maxBottom = 0, covered = 0;
  for (let i = 1; i <= 39; i++) {
    const hanger = get('hanger-' + i);
    for (const [index, chain] of [[0, farCable], [1, cable]]) {
      const [lo, hi] = hanger.domain;
      const upper = modelPoint(hanger, lo, index), lower = modelPoint(hanger, hi, index);
      const x = upper[0];
      if (x < chain.domain[0] || x > chain.domain[1] || x < deck.domain[0] || x > deck.domain[1]
        || !hanger.visible || !chain.visible || !deck.visible) continue;
      covered++;
      maxTop = Math.max(maxTop, equalCoordinates(upper, modelPoint(chain, x)));
      const [deckX, deckY] = modelPoint(deck, x);
      maxBottom = Math.max(maxBottom, equalCoordinates(lower, [deckX, deckY - (index === 0 ? 8 : 0)]));
      if (index === 1 && [1, 10, 20, 30, 39].includes(i)) {
        lines.push({id: hanger.id, points: [upper, lower], role: 'connection'});
      }
    }
  }
  observations.push(covered === 78 ? property('主索・吊材の最大接続ずれ（78端点）', maxTop, 0)
    : missing('主索・吊材の接続', '定義域または表示で対象外となる端点があります（' + covered + ' / 78）'));
  observations.push(covered === 78 ? property('吊材・橋桁の最大接続ずれ（奥列8単位補正）', maxBottom, 0)
    : missing('吊材・橋桁の接続', '一部の対象が表示・定義域外です'));
  const shapeOverride = edits[cable.id]?.domain || edits[cable.id]?.expression !== undefined;
  if (!shapeOverride) observations.push(statement('固定点と左右対称性', '支持点の x では二つの cosh 項が相殺し、cosh は偶関数です。係数 a を変えても成立します。'));
  return {observations, lines, markers, box: [111, 68, 538, 254]};
}

function difference(point, theta, h = 1e-4) {
  const a = point(theta - h), p = point(theta), b = point(theta + h);
  const dx = (b[0] - a[0]) / (2 * h), dy = (b[1] - a[1]) / (2 * h);
  const ddx = (b[0] + a[0] - 2 * p[0]) / h ** 2, ddy = (b[1] + a[1] - 2 * p[1]) / h ** 2;
  const speed = Math.hypot(dx, dy);
  return speed > coordinateTolerance ? {tangent: [dx / speed, dy / speed],
    curvature: Math.abs(dx * ddy - dy * ddx) / speed ** 3} : null;
}

function lunar(get, edits, rawAngle) {
  const outline = get('outline'), upper = get('upper-rail'), lower = get('lower-rail');
  const angle = Math.atan2(outline.parent[1], outline.parent[0]);
  const samples = pointsOn(outline, 720);
  const [min, max] = outline.domain;
  const full = Math.abs(max - min - TAU) < coordinateTolerance;
  const transformAngle = (normal) => ((normal - angle - min) % TAU + TAU) % TAU + min;
  const upperPoint = modelPoint(outline, transformAngle(-Math.PI / 2));
  const lowerPoint = modelPoint(outline, transformAngle(Math.PI / 2));
  const upperY = modelPoint(upper, upper.domain[0])[1], lowerY = modelPoint(lower, lower.domain[0])[1];
  const targetWidth = 2 * outline.params.radius;
  const contact = [['upper-contact', upperPoint, upperY], ['lower-contact', lowerPoint, lowerY]];
  const observations = [
    full ? property('曲線の縦幅', lowerPoint[1] - upperPoint[1], targetWidth) : missing('曲線の縦幅', '外周の定義域が一周ありません'),
    property('支持線間隔', lowerY - upperY, targetWidth),
  ];
  const lines = [{id: outline.id, points: samples, role: 'curve'}];
  for (const rail of [upper, lower]) if (rail.visible) lines.push({id: rail.id, points: pointsOn(rail, 1), role: 'reference'});
  const markers = [];
  for (const [id, expected, y] of contact) {
    const current = get(id);
    const oppositeAngles = [current.domain[0], current.domain[0] + Math.PI];
    // Use opposite exact ellipse points to recover the live marker centre.
    const [a, b] = oppositeAngles.map((u) => modelPoint(current, u));
    const marker = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const name = id.startsWith('upper') ? '上' : '下';
    const rail = id.startsWith('upper') ? upper : lower;
    const [railA, railB] = rail.domain.map((u) => modelPoint(rail, u));
    const withinRail = Math.min(railA[0], railB[0]) <= expected[0] && expected[0] <= Math.max(railA[0], railB[0]);
    observations.push(full && current.visible
      ? property(name + 'の接点マーカーのずれ', equalCoordinates(expected, marker), 0) : missing(name + 'の接点マーカー', '外周または接点が部分表示です'));
    observations.push(full && rail.visible && withinRail
      ? property(name + 'の支持線とのずれ', Math.abs(expected[1] - y), 0) : missing(name + 'の支持線', '接触候補が支持線の描画区間にありません'));
    if (full) markers.push({point: expected, role: 'reference'});
    if (current.visible) markers.push({point: marker, role: 'connection'});
  }
  if (full) {
    const r = outline.params.radius, lobes = outline.params.lobes;
    if (!edits[outline.id]?.domain && r > 0 && Math.abs(lobes) <= .105) {
      observations.push(statement('全方向の定幅性', '奇数調波の支持関数が対向方向で相殺し、h(θ)+h(θ+π)=2r。曲率半径の下限は r(1−8|lobes|−24×0.005)>0 です。'));
    }
    const area = samples.slice(1).reduce((total, point, i) => total + samples[i][0] * point[1] - samples[i][1] * point[0], 0);
    observations.push(property('外周の面積（720辺近似）', Math.abs(area) / 2, undefined, '作品座標単位²'));
    const u = transformAngle(rawAngle);
    const local = (theta) => modelPoint(outline, transformAngle(theta + angle));
    const tangent = difference(local, u);
    const p = modelPoint(outline, u);
    if (tangent) {
      observations.push(property('観測点の曲率（中心差分）', tangent.curvature, undefined, '1 / 作品座標単位'));
      observations.push(property('接線の角度', Math.atan2(tangent.tangent[1], tangent.tangent[0]) * 180 / Math.PI, undefined, '°'));
      observations.push(property('法線の角度', rawAngle * 180 / Math.PI, undefined, '°'));
      const line = (vector) => [p.map((v, i) => v - 32 * vector[i]), p.map((v, i) => v + 32 * vector[i])];
      lines.push({points: line(tangent.tangent), role: 'tangent'}, {points: line([Math.cos(rawAngle), Math.sin(rawAngle)]), role: 'reference'});
      markers.push({point: p, role: 'connection'});
    }
  }
  return {observations, lines, markers, box: [91, 58, 580, 355]};
}

function cassini(get) {
  const front = get('front');
  const probe = get('probe');
  const half = front.params.halfFocus;
  const level = front.effective.productRadius;
  const target = level ** 2;
  const product = ([x, y]) => Math.hypot(x - (380 - half), y - 235) * Math.hypot(x - (380 + half), y - 235);
  const lines = Array.from({length: 4}, (_, i) => ({id: front.id, points: pointsOn(front, 72, i), role: 'curve'}));
  const residual = Math.max(...lines.flatMap(({points}) => points.map((point) => Math.abs(product(point) - target))));
  const marker = [probe.effective.probeX, probe.effective.probeY];
  const observations = [
    property('距離積の目標 b²', target, undefined, '作品座標単位²'),
    property('描画4枝の距離積の最大残差（各73点）', residual, 0, '作品座標単位²'),
    property('光点と外周の距離積の差', product(marker) - target, 0, '作品座標単位²'),
    property('b − 焦点までの距離 a（負で二葉、正で連結）', level - half),
  ];
  if (Math.abs(front.domain[0])<coordinateTolerance && Math.abs(front.domain[1]-Math.PI)<coordinateTolerance) {
    const difference=level-half;
    if (Math.abs(difference)>observationTolerance) observations.push(statement('連結性',difference<0
      ? 'b<a。焦点を含む二つの連結成分。' : 'b>a。単一の閉じた輪郭。'));
    else observations.push(property('接触閾値までのずれ',Math.abs(difference),0));
    if (difference===0) observations.push(statement('交点特異性','b=a のレムニスケート。中心では四次式の勾配がゼロです。'));
  }
  const foci = [[380 - half, 235], [380 + half, 235]];
  lines.push(...foci.map((point) => ({points: [point, marker], role: 'connection'})));
  return {observations, lines, markers: [...foci.map((point) => ({point, role: 'reference'})), {point: marker, role: 'connection'}], box: [118, 53, 524, 364]};
}

function solar(get) {
  const tip = get('tip'), year = get('yearline'), pole = [380, 409];
  const measured = [tip.effective.shadowX, tip.effective.shadowY];
  const e = tip.effective;
  const predicted = e.season >= year.domain[0] && e.season <= year.domain[1] ? modelPoint(year, e.season) : null;
  const closedForm = [380 - 612 * e.east / e.up, 409 + 153 * e.north / e.up];
  const observations = [
    predicted ? property('現在の影と年周曲線のずれ', equalCoordinates(measured, predicted), 0)
      : missing('現在の影と年周曲線のずれ', '現時刻が編集後の年周曲線の定義域外です'),
    property('太陽方向から投影した座標との差', equalCoordinates(measured, closedForm), 0),
    property('単位太陽方向の長さ', Math.hypot(e.east, e.north, e.up), 1, '無次元'),
    property('太陽の高度', Math.asin(e.up) * 180 / Math.PI, undefined, '°'),
    property('一周期の閉鎖差', equalCoordinates(modelPoint(year, year.domain[0]), modelPoint(year, year.domain[1])), 0),
  ];
  const lines = [{id: year.id, points: pointsOn(year, 128), role: 'curve'}, {id: tip.id, points: [pole, measured], role: 'connection'}];
  return {observations, lines, markers: [{point: pole, role: 'reference'}, {point: measured, role: 'connection'}], box: [140, 35, 490, 405]};
}

function descent(get, work) {
  const curve=get('cycloid'), line=get('chord');
  const gold=get('cycloid-bead'), ice=get('chord-bead');
  const position=(frame)=>[frame.effective.markerX,frame.effective.markerY];
  const velocity=(frame)=>5.8/work.duration*Math.sqrt(116*frame.params.gravityScale/frame.params.scale);
  const goldArrival=Math.PI/velocity(gold), iceArrival=Math.hypot(Math.PI,2)/velocity(ice);
  const observations=[
    property('軌道と直線の終点の差',equalCoordinates(modelPoint(curve,curve.domain[1]),modelPoint(line,line.domain[1])),0),
    property('サイクロイドの到着予測時刻',goldArrival,undefined,'秒'),
    property('直線の到着予測時刻',iceArrival,undefined,'秒'),
    property('直線 − サイクロイドの到着差',iceArrival-goldArrival,undefined,'秒'),
    property('サイクロイド上の粒と軌道の差',equalCoordinates(position(gold),modelPoint(curve,gold.effective.progress)),0),
    property('直線上の粒と軌道の差',equalCoordinates(position(ice),modelPoint(line,ice.effective.progress)),0),
  ];
  return {observations,lines:[{id:curve.id,points:pointsOn(curve,96),role:'curve'},
    {id:line.id,points:pointsOn(line,1),role:'reference'}],markers:[{point:position(gold),role:'connection'},
      {point:position(ice),role:'reference'}],box:work.viewBox};
}

function navigation(get, work) {
  const great=get('great-circle'), parallel=get('parallel'), ship=get('great-marker'), other=get('parallel-marker');
  const position=(frame)=>[frame.effective.markerX,frame.effective.markerY];
  const {latitude,halfLongitude}=great.params;
  const {cartesianX,cartesianY,cartesianZ}=ship.effective;
  const observations=[
    property('大円弧の長さ（単位球）',2*Math.asin(Math.cos(latitude)*Math.sin(halfLongitude)),undefined,'球半径'),
    property('緯線弧の長さ（単位球）',2*parallel.params.halfLongitude*Math.cos(parallel.params.latitude),undefined,'球半径'),
    property('大円観測点の球半径',Math.hypot(cartesianX,cartesianY,cartesianZ),1,'無次元'),
    property('大円の観測点と投影軌道の差',equalCoordinates(position(ship),modelPoint(great,ship.effective.progress)),0),
    property('緯線の観測点と投影軌道の差',equalCoordinates(position(other),modelPoint(parallel,other.effective.progress)),0),
  ];
  return {observations,lines:[{id:great.id,points:pointsOn(great,96),role:'curve'},
    {id:parallel.id,points:pointsOn(parallel,96),role:'reference'}],markers:[{point:position(ship),role:'connection'},
      {point:position(other),role:'reference'}],box:work.viewBox};
}

function ruledGlass(get, work) {
  const blue = get('line-a'), copper = get('line-b'), marker = get('witness');
  const {worldX, worldY, worldZ, markerX, markerY, yaw} = marker.effective;
  const {waist, verticalScale} = marker.params;
  const meet = worldZ / verticalScale;
  const point = [markerX, markerY];
  const inside = [blue, copper].every(({domain}) => domain[0] <= meet && meet <= domain[1]);
  const common = [blue, copper].every((frame) => frame.params.waist === waist
    && frame.params.verticalScale === verticalScale && frame.effective.yaw === yaw);
  return {box: work.viewBox,
    lines: [blue, copper].map((frame)=>({id:frame.id, points:pointsOn(frame,1), role:'curve'})),
    markers: [{point, role:'connection'}],
    observations: [
      property('双曲面の方程式 (X²+Y²)/a²−Z²/c²', (worldX ** 2 + worldY ** 2) / waist ** 2 - meet ** 2, 1, '無次元'),
      property('見る角度', yaw, undefined, 'rad'),
      inside ? property('光点から青・銅の母線への最大座標差',
        Math.max(equalCoordinates(point, modelPoint(blue, meet)), equalCoordinates(point, modelPoint(copper, meet))), 0)
        : missing('光点から青・銅の母線への最大座標差', '交点が編集後の描画区間外です'),
      inside && common ? statement('同じ曲面点を通る二母線', '一次式の母線は v = tan(0.57) で交わります。共通係数と投影が適用された実数モデルの結論です。')
        : missing('同じ曲面点を通る二母線', '母線の定義域または係数・視点の共有条件が外れています'),
    ],
  };
}

function latticeSail(get, work) {
  const frame = get('sail', true);
  const outline = frame.elements[0].points;
  const next = (index) => outline[(index + 1) % outline.length];
  const area = Math.abs(outline.reduce((sum, [x,y], index) => sum + x * next(index)[1] - y * next(index)[0], 0)) / (2 * 22 ** 2);
  const [a, b, c, d] = frame.parent;
  const {shear, areaCells, interiorCount, boundaryCount} = frame.effective;
  return {box: work.viewBox, lines: [{id:frame.id, points:[...outline,outline[0]], role:'curve'}], markers: [],
    observations: [
      property('描画座標から求めた帆の面積', area, areaCells, '格子面積'),
      property('剪断変換の行列式', a*d-b*c, 1, '無次元'),
      property('剪断係数 k', shear, undefined, '無次元'),
      statement('帆の面積保存', '線形部分は剪断行列で、任意の実数 k に対して行列式が1。平行移動を加えても面積は一定です。'),
      Math.abs(Math.round(shear)-shear) < 1e-10
        ? statement('整数剪断への近さと格子点', '丸め表示では整数の近くです。厳密に整数なら整数逆行列があり、境界 '+boundaryCount+' 点・内部 '+interiorCount+' 点を全単射で保ちます。')
        : missing('整数剪断と固定格子点', '現在の係数は非整数です。追跡点は動きますが、固定格子の点数は未判定です。'),
    ]};
}

function witnessUnavailable(work, label) {
  return {box:work.viewBox, lines:[], markers:[], observations:[
    missing(label, '基準の定義域 [0,1] を一部変更したか、対象を非表示にしています。'),
  ]};
}

function inverseWitness(get, work) {
  const meta = get('ray');
  if (!meta.visible || meta.domain[0] !== 0 || meta.domain[1] !== 1) return witnessUnavailable(work,'反転の距離積');
  const ray = get('ray', true);
  const [center, image, original] = ray.elements[0].points;
  const R = ray.params.lens;
  const product = equalCoordinates(center, image) * equalCoordinates(center, original);
  const [px, py] = original.map((value, i) => value - center[i]);
  const scale = R ** 2 / (px ** 2 + py ** 2);
  const predicted = [center[0] + px * scale, center[1] + py * scale];
  return {box:work.viewBox, lines:[{id:ray.id,points:[center,image,original],role:'connection'}],
    markers:[{point:original,role:'reference'},{point:image,role:'connection'}],
    observations:[
      property('描画された二点の中心距離の積', product, R ** 2, '作品座標単位²'),
      property('反転式で予測した点と描画座標のずれ', equalCoordinates(predicted,image), 0),
      statement('表示式の距離積', '原形の入力円は中心を通りません。p≠0 で q=R²p/(p·p) を適用した実数モデルでは |p||q|=R²。描画の個別観測は別欄に表示します。'),
    ]};
}

function focusWitness(get, work) {
  const meta = get('strings');
  if (!meta.visible || meta.domain[0] !== 0 || meta.domain[1] !== 1) return witnessUnavailable(work,'二焦点の距離和');
  const strings = get('strings', true);
  const [[left, travelerL],[right, travelerR]] = strings.elements.map(({points})=>points);
  const sum = equalCoordinates(left, travelerL) + equalCoordinates(right, travelerR);
  return {box:work.viewBox, lines:strings.elements.map(({points})=>({id:strings.id,points,role:'connection'})),
    markers:[{point:left,role:'reference'},{point:right,role:'reference'},{point:travelerL,role:'connection'}],
    observations:[
      property('描画された二本の長さの和', sum, 464),
      property('二本の端点のずれ', equalCoordinates(travelerL,travelerR), 0),
      statement('表示式の二焦点距離', 'c<a、b²=a²−c² とすると角度 u における二本の長さは a±c cos u。表示した楕円式での和は 2a。'),
    ]};
}

export function observeProperties(work, edits, time, selection, direction = Math.PI / 2) {
  const formulas = new Map(work.formulas.map((formula) => [formula.id, formula]));
  const get = (suffix, includePoints=false) => {
    const formula = formulas.get(work.id + '-' + suffix);
    if (!formula) return undefined;
    return evaluateFormula(formula, time, work, edits[formula.id], includePoints);
  };
  if (work.id === 'twilight-catenary') return bridge(get, edits);
  if (work.id === 'constant-width-moon') return lunar(get, edits, direction);
  if (work.id === 'cassini-loom') return cassini(get);
  if (work.id === 'seasonal-shadow') return solar(get);
  if (work.id === 'cycloid-race') return descent(get,work);
  if (work.id === 'polar-crossing') return navigation(get,work);
  if (work.id === 'ruled-glass') return ruledGlass(get,work);
  if (work.id === 'lattice-sail') return latticeSail(get,work);
  if (work.id === 'amber-inversion') return inverseWitness(get,work);
  if (work.id === 'nocturnal-foci') return focusWitness(get,work);
  const formula = work.formulas.find(({id}) => id === selection) ?? work.formulas.find(({motion}) => motion.length);
  if (!formula) return {observations: [missing('数式観測', '動作式または対象の選択がありません')], lines: [], markers: [], box: work.viewBox};
  const frame = evaluateFormula(formula, time, work, edits[formula.id], false);
  const points = pointsOn(frame, 128);
  return {observations: [property('曲線両端間の距離', equalCoordinates(points[0], points.at(-1))),
    property('曲線長（128分割近似）', points.slice(1).reduce((total, p, i) => total + equalCoordinates(points[i], p), 0))],
    lines: [{id: formula.id, points, role: 'curve'}], markers: [], box: work.viewBox};
}
