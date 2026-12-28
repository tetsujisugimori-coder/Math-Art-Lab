import {createArtwork} from './phase7-artworks.js';

const sourceReference = 'research/formula-analysis/phase8-artworks.js';
const turn = 2 * Math.PI;
const viewBox = [0, 0, 760, 470];
const origin = [380, 235];
const add = (...args) => ['+', ...args];
const mul = (...args) => ['*', ...args];
const square = (value) => ['^', value, 2];
const cos = (value) => ['cos', value];
const sin = (value) => ['sin', value];
const orbit = mul(turn, 'phase');
const translate = ([x, y]) => [add(origin[0], x), add(origin[1], y)];
const ink = (stroke, width = 1, opacity = 1, fill = 'none') => ({stroke, width, opacity, fill});
const shape = (geometry, style, closed = false) => ({geometry, style, closed});
const oval = (center, radii, style, samples = 120) => shape({kind:'ellipse', center, radii, samples}, style, true);
const dot = (center, fill) => oval(center, [4, 4], ink('#e9e6d7', .7, 1, fill), 24);
const line = (points, style) => shape({kind:'polyline', points}, style);
const trace = ([x, y], style) => shape({kind:'parametric', x, y, samples:192}, style, true);
const record = (id, name, provenance, elements, params = {}) => ({id, name, provenance, elements, ...params});
const group = (id, name, records) => ({id, name, parts:[{id, name, records}]});
const plate = (fill, rule) => group('plate','版面', [
  record('paper','地色','手で指定した版面の四隅。', [
    shape({kind:'manual',points:[[0,0],[760,0],[760,470],[0,470]]}, ink('none', 1, 1, fill), true),
    shape({kind:'polyline',points:[[30,28],[730,28],[730,442],[30,442]]}, ink(rule, 1), true),
  ]),
]);

const radius = 54;
const inversionParams = {lens:{initial:128,range:[104,150,1],label:'反転円の半径 R'}};
const input = (center, t) => [add(center, mul(radius, cos(t))), mul(radius, sin(t))];
function inverse([x, y]) {
  const scale = ['/', square('lens'), add(square(x), square(y))];
  return [mul(scale, x), mul(scale, y)];
}
const inputPoint = input(184, orbit);
const inversePoint = inverse(inputPoint);
const inverseMotion = {
  keys:['lens'], motion:['time'],
  parameterExpressions:{
    px:inputPoint[0], py:inputPoint[1], qx:inversePoint[0], qy:inversePoint[1],
  },
};
const inversion = createArtwork({
  id:'amber-inversion', title:'琥珀の反転鏡', subtitle:'円反転で結ばれる二点', sourceReference,
  duration:12, controls:inversionParams,
  description:'中心に向かう光線に沿って、銅色の点と青い点が動きます。反転円の半径を変え、二点の中心からの距離の積を観察できます。',
  keyframes:[{time:0,label:'遠い入力点'},{time:3,label:'斜めの光線'},{time:6,label:'近い入力点'}],
  groups:[
    plate('#172522','#5b7160'),
    group('lens','反転の基準',[
      record('unit','反転円','中心 O、半径 R の基準円。',[
        oval(origin,['lens','lens'],ink('#8fa790',.85,.8)),
        dot(origin,'#bed2bc'),
      ], {keys:['lens'],domain:[0,turn]}),
    ]),
    group('orbits','元の円と反転像',[156,184,212].flatMap((center, i) => {
      const from = input(center, 'u');
      const opacity = i === 1 ? 1 : .38;
      return [
        record('input-'+i,'元の円 '+(i+1),'中心は O から '+center+'、半径は54。',[
          trace(translate(from),ink('#e7a973',i === 1 ? 2 : 1,opacity)),
        ],{domain:[0,turn]}),
        record('image-'+i,'反転像 '+(i+1),'q = R²p / (p·p)。元の円が O を通らないので像も円。',[
          trace(translate(inverse(from)),ink('#91dfd6',i === 1 ? 2 : 1,opacity)),
        ],{keys:['lens'],domain:[0,turn]}),
      ];
    })),
    group('witness','同じ半直線上の点',[
      record('ray','中心と二点','O、Q、P は同じ半直線上にあり、P が反転円の内側に入ると Q の方が遠くなる。',[
        line([origin,translate(['qx','qy']),translate(['px','py'])],ink('#c1c4a0',1.2,.85)),
      ],inverseMotion),
      record('input-point','入力点 P','元の円の角度を時間に同期。',[
        dot(translate(['px','py']),'#ecae76'),
      ],{...inverseMotion,domain:[0,turn]}),
      record('image-point','反転像 Q','同じ動点から円反転式で座標を計算。',[
        dot(translate(['qx','qy']),'#94e8d6'),
      ],{...inverseMotion,domain:[0,turn]}),
    ]),
  ],
});

const a = 232;
const ellipseParams = {focus:{initial:174,range:[160,198,1],label:'中心から焦点までの距離 c'}};
const minor = (major) => ['^', ['-', major ** 2, square('focus')], .5];
const ellipseMotion = {
  keys:['focus'], motion:['time'], parameterExpressions:{px:mul(a,cos(orbit)),py:mul(minor(a),sin(orbit))},
};
const ellipse = createArtwork({
  id:'nocturnal-foci', title:'二つの灯を結ぶ夜', subtitle:'共焦点楕円と二焦点距離の和', sourceReference,
  duration:14, controls:ellipseParams,
  description:'二つの灯から伸びる線が、夜空の楕円上で出会います。焦点を離すと楕円は細くなり、二本の長さの和はそのままです。',
  keyframes:[{time:0,label:'長軸の端'},{time:3.5,label:'短軸の端'},{time:7,label:'反対の長軸端'}],
  groups:[
    plate('#172338','#50617e'),
    group('ellipses','同じ二つの焦点を持つ輪', [206,219,a,246,261].map((major) =>
      record('orbit-'+major,'長半径 '+major,'x=a cos u, y=√(a²−c²) sin u。焦点距離の和は 2a。',[
        oval(origin,[major,minor(major)],ink(major === a ? '#c2cce9' : '#8395b9',major === a ? 2 : 1,major === a ? 1 : .55)),
      ],{keys:['focus'],domain:[0,turn]}))),
    group('witness','二焦点の灯と移動点',[
      record('left','左の焦点','中心から距離 c の左側。',[
        dot(translate([mul(-1,'focus'),0]),'#efad83'),
      ],{keys:['focus'],domain:[0,turn]}),
      record('right','右の焦点','中心から距離 c の右側。',[
        dot(translate(['focus',0]),'#f1d895'),
      ],{keys:['focus'],domain:[0,turn]}),
      record('strings','二本の距離','長半径232の楕円上では、二本の長さの和が464。',[
        line([translate([mul(-1,'focus'),0]),translate(['px','py'])],ink('#efad83',1.8)),
        line([translate(['focus',0]),translate(['px','py'])],ink('#f1d895',1.8)),
      ],ellipseMotion),
      record('traveler','楕円上の光点','長半径232の輪郭と同じ式で、角度を時間に同期。',[
        dot(translate(['px','py']),'#dce8fb'),
      ],{...ellipseMotion,domain:[0,turn]}),
    ]),
  ],
});

export const phase8Artworks = [inversion, ellipse];
