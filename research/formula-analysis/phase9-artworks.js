// Phase nine works share the existing expression and drawing model.
import {createArtwork} from './phase7-artworks.js';

const add = (...x) => ['+', ...x];
const mul = (...x) => ['*', ...x];
const sub = (a,b) => ['-',a,b];
const div = (a,b) => ['/',a,b];
const pow = (a,b) => ['^',a,b];
const sin = (a) => ['sin',a];
const cos = (a) => ['cos',a];
const tau = 2 * Math.PI;
const style = (stroke,width=1,opacity=1,fill='none') => ({stroke,width,opacity,fill});
const geometry = (geometry,style,closed=false) => ({geometry,style,closed});
const path = (x,y,ink,samples=192) => geometry({kind:'parametric',x,y,samples},ink);
const line = (points,ink) => geometry({kind:'polyline',points},ink);
const circle = (center,r,ink) => geometry({kind:'ellipse',center,radii:[r,r],samples:32},ink,true);
const polygon = (points,fill) => geometry({kind:'manual',points},style('none',1,1,fill),true);
const rec = (id,name,provenance,elements,extra={}) => ({id,name,provenance,elements,...extra});
const group = (id,name,records) => ({id,name,parts:[{id,name,records}]});
const background = (fill) => group('paper','版面',[
  rec('paper','地色','手で指定した版面。',[
    geometry({kind:'manual',points:[[0,0],[760,0],[760,470],[0,470]]},style('none',1,1,fill),true),
  ])
]);

// Local coordinates X=u, Y=u²/(4p); screen y is downward.
const parabolaX = (u) => add(380,u);
const parabolaY = (u) => sub(314,div(pow(u,2),mul(4,'focus')));
const movingAt = (phase) => mul(-200,cos(mul(tau,phase)));
const movingU = movingAt('phase');
const parabolaMotion = {keys:['focus'],motion:['time'],parameterExpressions:{px:parabolaX(movingU),py:parabolaY(movingU)}};
const parabola = createArtwork({
  id:'directrix-lantern',title:'光を測る岸',subtitle:'放物線と焦点・準線',
  sourceReference:'research/formula-analysis/phase9-artworks.js',duration:12,
  controls:{focus:{initial:68,range:[55,85,1],label:'頂点から焦点まで p'}},
  description:'薄明の水辺を一粒の光が往復します。灯と水面に結ぶ二本の距離を見比べ、焦点と準線が織りなす放物線をたどります。',
  keyframes:[{time:0,label:'左岸の光'},{time:3,label:'水面に最も近いところ'},{time:6,label:'右岸の光'},{time:12,label:'左岸へ戻る'}],
  groups:[background('#122733'),group('landscape','薄明の水辺',[
    rec('horizon','遠景の空','固定した色面と稜線。数理の測定には含めない。',[
      polygon([[0,38],[760,38],[760,206],[0,206]],'#1d3b46'),
      polygon([[0,195],[92,181],[192,201],[292,177],[402,197],[511,178],[626,197],[760,180],[760,282],[0,282]],'#244b50'),
      polygon([[0,401],[760,401],[760,470],[0,470]],'#142e39'),
    ]),
    ...[0,1,2,3].map((i)=>rec('water-'+i,'水面の線 '+(i+1),'一定振幅の正弦波で描く水面の装飾。',[
      path('u',add(365+i*18,mul(3+i,sin(add(mul(.014,'u'),i)))),style('#6b9e9b',.75,.32+i*.1),120),
    ],{domain:[30,730]})),
    rec('focus-halo','灯の光輪','焦点と同じ中心を持つ同心円。',[
      circle([380,sub(314,'focus')],35,style('#d7b47b',.7,.26)),
      circle([380,sub(314,'focus')],20,style('#e9c995',.9,.42)),
      circle([380,sub(314,'focus')],10,style('#f2d7a0',1,.5)),
    ],{keys:['focus'],domain:[0,tau]}),
  ]),group('construction','焦点・準線と軌跡',[
    rec('directrix','準線','作品座標で y=314+p。',[line([[105,add(314,'focus')],[655,add(314,'focus')]],style('#718d9d',1.3))],{keys:['focus']}),
    rec('focus','焦点','頂点より p だけ上。',[circle([380,sub(314,'focus')],5,style('#fff0c1',1,1,'#e8b86c'))],{keys:['focus'],domain:[0,tau]}),
    rec('curve','放物線','X=u, Y=u²/(4p)。p>0。',[
      path(parabolaX('u'),parabolaY('u'),style('#7eaea5',8,.18)),
      path(parabolaX('u'),parabolaY('u'),style('#c5e6d0',2.2)),
    ],{keys:['focus'],domain:[-200,200]}),
    rec('measure','二つの距離','焦点までの線分と準線への垂線。',[line([[380,sub(314,'focus')],['px','py']],style('#e9be80',1.5)),line([['px','py'],['px',add(314,'focus')]],style('#86aebd',1.5))],parabolaMotion),
    ...[3,2,1].map((i) => {
      const u = movingAt(sub('phase', i * .018));
      return rec('afterglow-'+i, '光の余韻 '+i, '少し前の動点の位置を示す装飾。',[circle(['px','py'], 5-i, style('#f3d4a0', .6, .11 + .07 * (4-i), '#f3d4a0'))],
        {keys:['focus'], motion:['time'], domain:[0,tau], parameterExpressions:{px:parabolaX(u),py:parabolaY(u)}});
    }),
    rec('marker','動点','距離の測定位置。',[circle(['px','py'],12,style('#e9cd96',1,.28,'#e9cd96')),circle(['px','py'],4,style('#fff5d6',1,1,'#fff5d6'))],{...parabolaMotion,domain:[0,tau]}),
  ])]
});

// r=a*e^(b*u), u in [0,4π], r<=152 with the allowed controls.
const radial = (u) => mul('scale',pow(Math.E,mul('growth',u)));
const spiralX = (u) => add(380,mul(radial(u),cos(u)));
const spiralY = (u) => add(235,mul(radial(u),sin(u)));
const spiralAt = (phase) => mul(2*Math.PI,sub(1,cos(mul(tau,phase))));
const spiralU = spiralAt('phase');
const spiral = createArtwork({
  id:'spiral-tide',title:'潮の等角線',subtitle:'対数螺旋と回転・拡大',
  sourceReference:'research/formula-analysis/phase9-artworks.js',duration:14,
  controls:{scale:{initial:20,range:[15,24,1],label:'初期半径 a'},growth:{initial:.12,range:[.08,.14,.01],label:'成長率 b'}},
  description:'深い海の中で光が螺旋を往復します。異なる向きの潮の線をたどると、一周ごとに同じ比率で広がることが見えてきます。',
  keyframes:[{time:0,label:'内端から出発'},{time:3.5,label:'一周'},{time:7,label:'二周の外縁'},{time:14,label:'内端へ戻る'}],
  groups:[background('#102d31'),group('depth','潮の深み',[
    rec('deep-band','深い海','手で指定した色面。螺旋とは独立の背景。',[
      polygon([[0,0],[760,0],[760,92],[0,151]],'#173f40'),
      polygon([[0,373],[760,316],[760,470],[0,470]],'#0b252b'),
    ]),
    rec('rings','水の輪','中心を共有する一定半径の補助円。',[
      ...[65,119,175,211].map((r,i)=>circle([380,235],r,style('#8bb2a3',.65,.12+i*.025))),
    ],{domain:[0,tau]}),
    ...[[112,100],[171,326],[625,127],[592,354],[90,258],[679,251],[249,75],[510,401]].map(([x,y],i)=>
      rec('spark-'+i,'遠い光 '+(i+1),'固定位置の小さな光点。',[circle([x,y],1.6+(i%3)*.5,style('#d9c6a2',.4,.6,'#d9c6a2'))],{domain:[0,tau]})),
  ]),group('tide','回転しながら広がる線',[
    ...[1,2,3].map((i)=>rec('spiral-echo-'+i,'潮の線 '+(i+1),'主線と同じ半径式を角度だけ回転した対数螺旋。',[
      path(add(380,mul(radial('u'),cos(add('u',i*Math.PI/2)))),add(235,mul(radial('u'),sin(add('u',i*Math.PI/2)))),style(i===2?'#caaf88':'#78a99c',1.1,.45),256),
    ],{keys:['scale','growth'],domain:[0,4*Math.PI]})),
    rec('spiral','対数螺旋','r=a·exp(bu)。一周後の半径比は exp(2πb)。',[
      path(spiralX('u'),spiralY('u'),style('#a2d7c5',7,.16),256),
      path(spiralX('u'),spiralY('u'),style('#d2e4c6',2.1),256),
    ],{keys:['scale','growth'],domain:[0,4*Math.PI]}),
    rec('center','中心','螺旋の極。',[circle([380,235],3,style('#e4c49a',1,1,'#e4c49a'))],{domain:[0,tau]}),
    rec('traveler','動点までの半径','同じ螺旋上を時刻に同期して進む。',[line([[380,235],['px','py']],style('#d5b894',1.1))],{keys:['scale','growth'],motion:['time'],parameterExpressions:{px:spiralX(spiralU),py:spiralY(spiralU)}}),
    ...[3,2,1].map((i) => {
      const u = spiralAt(sub('phase', i * .018));
      return rec('afterglow-'+i, '潮光の余韻 '+i, '少し前の動点の位置を示す装飾。',[circle(['px','py'], 5-i, style('#e4d5b1', .6, .1 + .07 * (4-i), '#e4d5b1'))],
        {keys:['scale','growth'], motion:['time'], domain:[0,tau], parameterExpressions:{px:spiralX(u),py:spiralY(u)}});
    }),
    rec('marker','動点','螺旋の角度を時刻と同期。',[circle(['px','py'],12,style('#edcfa1',1,.22,'#edcfa1')),circle(['px','py'],4,style('#fff3d9',1,1,'#e4c49a'))],{keys:['scale','growth'],motion:['time'],domain:[0,tau],parameterExpressions:{px:spiralX(spiralU),py:spiralY(spiralU)}}),
  ])]
});

export const phase9Artworks = [parabola,spiral];
