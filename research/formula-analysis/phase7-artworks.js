// DB-01 and DB-02 use the shared expression and drawing model.
const viewBox = [0, 0, 760, 470];
const turn = 2 * Math.PI;
const sequence = (length) => Array.from({ length }, (_, index) => index);
const add = (...terms) => ['+', ...terms];
const sub = (a, b) => ['-', a, b];
const mul = (...factors) => ['*', ...factors];
const sin = (value) => ['sin', value];
const cos = (value) => ['cos', value];
const cycleAngle = mul(2, 'pi', 'phase');
const color = (fill, stroke = 'none', width = 1, opacity = 1) => ({ fill, stroke, width, opacity });
const ink = (stroke, width, opacity = 1) => color('none', stroke, width, opacity);
const layer = (geometry, style, closed = false) => ({ geometry, style, closed });
const path = (points, style, closed = false) => layer({ kind: 'polyline', points }, style, closed);
const base = (fill) => layer({ kind: 'manual', points: [[0, 0], [760, 0], [760, 470], [0, 470]] }, color(fill), true);
const disk = (center, radius, style, samples = 40) => layer({ kind: 'ellipse', center, radii: [radius, radius], samples }, style, true);
const trace = ([x, y], style, samples, closed = false) => layer({ kind: 'parametric', x, y, samples }, style, closed);
const tint = (top, bottom, fill, samples = 60) => layer({ kind: 'area', top, bottom, samples }, color(fill), true);

export function createArtwork({ controls, groups, sourceReference = 'research/formula-analysis/phase7-artworks.js', ...work }) {
  const paramLabels = Object.fromEntries(Object.entries(controls).map(([name, input]) => [name, input.label]));
  const formulas = groups.flatMap(({ id: groupId, parts }) => parts.flatMap(({ id: partId, name: part, records }) =>
    records.map(({ id: key, domain = [0, 1], keys = [], motion = [], elements, ...definition }) => {
      const id = `${work.id}-${key}`;
      return {
        schemaVersion: 1, id, formulaId: id, artworkId: work.id, groupId, partId, part,
        sourceReference, units: '作品座標・下向きが正',
        kind: elements[0].geometry.kind, domain, motion, paramLabels,
        params: Object.fromEntries(keys.map((name) => [name, controls[name].initial])),
        paramLimits: Object.fromEntries(keys.map((name) => [name, controls[name].range])),
        elements: elements.map((element, index) => ({ ...element, id: `${id}-${index + 1}` })), ...definition,
      };
    })));
  return { schemaVersion: 1, viewBox, loop: true, sharedParameterScope: 'artwork', ...work, paramLabels, formulas,
    groups: groups.map(({ id, name }) => ({ id, name })) };
}

const ground = (fill) => ({ id: 'paper', name: '地色', elements: [base(fill)], provenance: '四隅を手で指定した下地。' });

// DB-01. Two families of straight generators on a circular one-sheet hyperboloid.
const towerControls = {
  waist: { initial: 90, range: [63, 106, 1], label: '中央断面の半径 a' },
  verticalScale: { initial: 92, range: [78, 113, 1], label: '高さの尺度 c' },
  viewSwing: { initial: .52, range: [0, 1.1, .01], label: '見回す角度の最大変化（rad）' },
};
const towerKeys = Object.keys(towerControls);
const yaw = add(-.56, mul('viewSwing', sin(cycleAngle)));
const towerMotion = { keys: towerKeys, motion: ['time'], parameterExpressions: { yaw, eyeCos: cos('yaw'), eyeSin: sin('yaw') } };
const elevation = .28;
const bottomV = -1.34;
const topV = 1.34;
const lineAngleA = .33;
const crossingHalfAngle = .57;
const lineAngleB = lineAngleA + 2 * crossingHalfAngle;
const meetingV = Math.tan(crossingHalfAngle);

function projectTower([worldX, worldY, worldZ]) {
  const horizontal = sub(mul('eyeCos', worldX), mul('eyeSin', worldY));
  const depth = add(mul('eyeSin', worldX), mul('eyeCos', worldY));
  return [add(380, horizontal), add(235, mul(Math.sin(elevation), depth), mul(-Math.cos(elevation), worldZ))];
}

function generator(theta, side, v) {
  const cosine = Math.cos(theta);
  const sine = Math.sin(theta);
  return [mul('waist', sub(cosine, mul(side * sine, v))), mul('waist', add(sine, mul(side * cosine, v))), mul('verticalScale', v)];
}

const towerColors = { A: '#8cd3dc', B: '#e1a17c' };

function rails(side, family) {
  return sequence(26).map((index) => {
    const theta = turn * (index + (side < 0 ? .5 : 0)) / 26;
    const weight = .5 + .44 * (1 + Math.cos(2 * theta)) / 2;
    return {
      id: `family-${family}-${index + 1}`, name: `${family}族の直線 ${index + 1}`, domain: [bottomV, topV],
      ...towerMotion, elements: [trace(projectTower(generator(theta, side, 'u')), ink(towerColors[family], weight, .64), 1)],
      provenance: '固定した角度の母線。空間座標は u の一次式となり、その直交投影も線分になる。',
    };
  });
}

const rings = [bottomV, -.91, -.44, 0, .44, .91, topV].map((height, index) => {
  const radius = mul('waist', Math.hypot(1, height));
  const boundary = index === 0 || index === 6;
  return { id: `ring-${index + 1}`, name: index === 3 ? '中央の断面' : `円の断面 ${index + 1}`, domain: [0, turn], ...towerMotion,
    elements: [trace(projectTower([mul(radius, cos('u')), mul(radius, sin('u')), mul('verticalScale', height)]),
      ink(boundary ? '#e6b998' : '#9cc6c2', boundary ? 1.19 : .65, boundary ? .77 : .44), 120, true)],
    provenance: '固定した高さ v の断面円。半径は a√(1+v²)。回転する視点で楕円へ投影する。' };
});

function chosenLine(id, title, theta, side, hue) {
  const position = projectTower(generator(theta, side, 'u'));
  return { id, name: title, domain: [bottomV, topV], ...towerMotion,
    elements: [trace(position, ink(hue, 6.1, .25), 1), trace(position, ink(hue, 1.8), 1)],
    provenance: '交点を観察する母線。もう一方の直線族から選んだ母線と、曲面上の同じ点で交わる。' };
}

const meetingPoint = generator(lineAngleA, 1, meetingV);
const projectedMeeting = projectTower(['worldX', 'worldY', 'worldZ']);
const tower = createArtwork({
  id: 'ruled-glass', title: '硝子の柱', subtitle: 'DB-01 · 直線が組む単葉双曲面', duration: 10,
  description: '青と銅のまっすぐな線を編み、中央がくびれた曲面を作る。光点を通る二本の線を視点を動かしながら確かめる。',
  controls: towerControls,
  keyframes: [{time:0,label:'基準の視点'},{time:2.5,label:'片側へ見回す'},{time:7.5,label:'反対側へ見回す'}],
  groups: [
    { id: 'plate', name: '青墨の版面', parts: [
      { id: 'paper', name: '地色', records: [ground('#15263b')] },
      { id: 'halo', name: '光輪と台座', records: [
        { id: 'frame', name: '余白を囲う罫線', elements: [path([[35, 29], [725, 29], [725, 442], [35, 442]], ink('#617879', .62, .62), true),
          path([[45, 39], [715, 39], [715, 432], [45, 432]], ink('#344e62', .62), true)], provenance: '造形の余白の枠。' },
        { id: 'halo', name: '中央で淡く光る円', domain: [0, turn], elements: [disk([380, 212], 172, color('#20364a', '#5b797c', .62, .67), 150),
          disk([380, 212], 152, color('#284355', 'none', 1, .22), 150)], provenance: '背景の淡い色面。母線・円断面とは別の固定図案。' },
        { id: 'base', name: '台の水平線', elements: [path([[114, 412], [646, 412]], ink('#88a49e', .82, .49)),
          path([[158, 417], [602, 417]], ink('#517276', .65, .58))], provenance: '柱の下に置いた固定の水平線。' },
      ] },
    ] },
    { id: 'surface', name: '二つの母線族と円断面', parts: [
      { id: 'line-a', name: '青い母線族', records: rails(1, 'A') },
      { id: 'line-b', name: '銅色の母線族', records: rails(-1, 'B') },
      { id: 'section', name: '高さごとの円断面', records: rings },
    ] },
    { id: 'meeting', name: '二本の母線と交点', parts: [
      { id: 'selected', name: '交点を通る二本', records: [chosenLine('line-a','選んだ青い母線',lineAngleA,1,'#b7f1e8'),
        chosenLine('line-b','選んだ銅色の母線',lineAngleB,-1,'#ffbd8f')] },
      { id: 'witness', name: '曲面上の交差点', records: [
        { id: 'witness', name: '同じ曲面点を照らす光', domain: [0, turn], ...towerMotion,
          parameterExpressions: { ...towerMotion.parameterExpressions, worldX: meetingPoint[0], worldY: meetingPoint[1], worldZ: meetingPoint[2],
            markerX: projectedMeeting[0], markerY: projectedMeeting[1] },
          elements: [disk(['markerX','markerY'], 11, color('#fae0a7','none',1,.21), 50),
            disk(['markerX','markerY'], 4.9, color('#ffe7b4','#fff4d6',1.1), 40)],
          provenance: '二母線の交点。世界座標を保ったまま、水平方位角 yaw だけを変えた直交投影で画面位置が動く。' },
      ] },
    ] },
  ],
});

// DB-02. A lattice polygon and its samples share an area-preserving shear.
const latticeOrigin = [351, 260];
const latticePitch = 22;
const boomY = 304;
const sailPolygon = [[0, -7], [2, -6], [6, 0], [4, 2], [1, 1], [-1, 2], [-4, 1], [-2, -3]];
const edges = sailPolygon.map((point, index) => [point, sailPolygon[(index + 1) % sailPolygon.length]]);
const sailArea = Math.abs(edges.reduce((total, [[x, y], [nextX, nextY]]) => total + x * nextY - nextX * y, 0)) / 2;

function siteKind([x, y]) {
  let inside = false;
  for (const [[ax, ay], [bx, by]] of edges) {
    if ((x - ax) * (by - ay) === (y - ay) * (bx - ax) && x >= Math.min(ax, bx) && x <= Math.max(ax, bx)
      && y >= Math.min(ay, by) && y <= Math.max(ay, by)) return 'boundary';
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside ? 'interior' : 'outside';
}

const latticeToView = ([x, y]) => [latticeOrigin[0]+latticePitch*x,latticeOrigin[1]+latticePitch*y];
const sailVertices = sailPolygon.map(latticeToView);
const sailSites = { interior: [], boundary: [] };
const minX = Math.min(...sailPolygon.map(([x])=>x));
const maxX = Math.max(...sailPolygon.map(([x])=>x));
const minY = Math.min(...sailPolygon.map(([,y])=>y));
const maxY = Math.max(...sailPolygon.map(([,y])=>y));
for (let x = minX; x <= maxX; x++) for (let y = minY; y <= maxY; y++) {
  const kind = siteKind([x, y]);
  if (kind !== 'outside') sailSites[kind].push(latticeToView([x, y]));
}

const sailControls = {
  centerShear: { initial: 0, range: [-.3,.3,.01], label: '剪断係数の基準 k₀' },
  wind: { initial: 1, range: [0,1.2,.01], label: '剪断の振れ幅' },
};
const shear = add('centerShear', mul('wind', sin(cycleAngle)));
const sailMotion = { keys: Object.keys(sailControls), motion: ['time','parent'],
  parameterExpressions: { shear, areaCells:sailArea, interiorCount:sailSites.interior.length, boundaryCount:sailSites.boundary.length },
  parentExpressions: [1,0,'shear',1,mul(-boomY,'shear'),0],
};

const deckPoints = [[187,322],[566,322],[527,366],[259,366],[204,343]];
const sail = createArtwork({
  id: 'lattice-sail', title: '格子の帆', subtitle: 'DB-02 · 剪断しても面積が一定', duration: 8.4,
  description: '風で帆の形が変わる。格子の小点を見ながら、傾きと面積の違いを確かめる。',
  controls: sailControls,
  keyframes: [{time:0,label:'基準の帆'},{time:2.1,label:'既定 k=1'},{time:4.2,label:'基準付近'},{time:6.3,label:'既定 k=−1'}],
  groups: [
    {id:'sea',name:'海面と海図の格子',parts:[
      {id:'paper',name:'地色',records:[ground('#d3ded3')]},
      {id:'water',name:'海の色面',records:[
        {id:'far-sea',name:'水平線に近い水面',domain:[0,760],elements:[tint(add(333,mul(5,sin(mul(.02,'x')))),470,'#6d9895')],
          provenance:'長い正弦の曲線を水平線近くの色面に使う。'},
        {id:'near-sea',name:'手前の潮目',domain:[0,760],elements:[tint(add(393,mul(12,sin(add(mul(.017,'x'),.8)))),470,'#4d777e')],
          provenance:'前景の水面の色をもう一層重ねる。'},
        {id:'foam',name:'帆の外に残る細い波',domain:[0,760],elements:[tint(add(422,mul(4,cos(mul(.035,'x')))),add(424,mul(4,cos(mul(.035,'x')))),'#83a3a0')],
          provenance:'同じ余弦境界を2座標単位離した細い色面。'},
      ]},
      {id:'grid',name:'固定した単位格子',records:[
        {id:'grid',name:'22座標単位の格子',elements:[
          ...sequence(25).map((index)=>{const x=87+latticePitch*index;return path([[x,55],[x,326]],ink('#99afa4',.65,.54));}),
          ...sequence(13).map((index)=>{const y=62+latticePitch*index;return path([[76,y],[684,y]],ink('#99afa4',.65,.54));}),
        ],provenance:'格子の原点と間隔を固定した比較の物差し。帆が剪断しても格子は動かない。'},
      ]},
    ]},
    {id:'boat',name:'船体と固定した帆桁',parts:[
      {id:'deck',name:'船体',records:[
        {id:'hull',name:'青い船体の断面',elements:[path(deckPoints,color('#243e50','#335464',2),true),
          path([[218,331],[537,331]],ink('#b0ae84',1.42,.81)),path([[246,349],[517,349]],ink('#5c8890',1.15,.84))],
          provenance:'帆の下に配置した固定座標の船体。'},
        {id:'boom',name:'高さを固定した帆桁',elements:[path([[236,boomY],[525,boomY]],ink('#47636d',3.15)),
          path([[236,boomY-1],[525,boomY-1]],ink('#d9ad76',1.12,.9))],provenance:'剪断の基準として水平に置いた船の帆桁。'},
      ]},
    ]},
    {id:'fabric',name:'帆の輪郭と格子点の追跡',parts:[
      {id:'contours',name:'原形と風を受ける帆',records:[
        {id:'reference',name:'剪断前の輪郭',elements:[path(sailVertices,ink('#3c6e78',1.15,.62),true)],provenance:'比較に使う剪断前の枠。'},
        {id:'sail',name:'面積を保つ帆の輪郭',...sailMotion,
          elements:[path(sailVertices,color('#edc182','#744e50',1.8,.93),true),
            path(sailVertices,color('none','#fff1c7',.78,.85),true)],
          provenance:'親変換 x′=x+k(y−304), y′=y。行列式1だから面積は変化しない。'},
      ]},
      {id:'samples',name:'内部と境界の追跡点',records:[
        {id:'interior',name:'原形の内部格子点の移動',domain:[0,turn],...sailMotion,
          elements:sailSites.interior.map((point)=>disk(point,1.9,color('#935f55','none',1,.82),16)),
          provenance:'剪断前の内部格子点をそのまま同じ変換で追跡する。変換が整数なら固定格子上の点でもある。'},
        {id:'boundary',name:'原形の境界格子点の移動',domain:[0,turn],...sailMotion,
          elements:sailSites.boundary.map((point)=>disk(point,3.2,color('#fff1c0','#946550',.8),20)),
          provenance:'境界格子点の位置を追跡する。非整数の剪断では固定格子からずれる点がある。'},
      ]},
    ]},
  ],
});

export const phase7Artworks = [tower,sail];
