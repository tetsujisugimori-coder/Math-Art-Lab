// Isolated preparation: these works are not yet registered in the studio.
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
const movingU = sub(mul(400,'phase'),200);
const parabolaMotion = {keys:['focus'],motion:['time'],parameterExpressions:{px:parabolaX(movingU),py:parabolaY(movingU)}};
const parabola = createArtwork({
  id:'directrix-lantern',title:'光を測る岸',subtitle:'放物線と焦点・準線',
  sourceReference:'research/formula-analysis/phase9-artworks.js',duration:12,
  controls:{focus:{initial:68,range:[55,85,1],label:'頂点から焦点まで p'}},
  description:'動点から灯と水面へ伸びる二つの距離を見比べます。',
  keyframes:[{time:0,label:'左岸'},{time:6,label:'頂点'},{time:12,label:'右岸'}],
  groups:[background('#172835'),group('construction','焦点・準線と軌跡',[
    rec('directrix','準線','作品座標で y=314+p。',[line([[105,add(314,'focus')],[655,add(314,'focus')]],style('#718d9d',1.3))],{keys:['focus']}),
    rec('focus','焦点','頂点より p だけ上。',[circle([380,sub(314,'focus')],5,style('#fff0c1',1,1,'#e8b86c'))],{keys:['focus'],domain:[0,tau]}),
    rec('curve','放物線','X=u, Y=u²/(4p)。p>0。',[path(parabolaX('u'),parabolaY('u'),style('#a8d5cf',2.4))],{keys:['focus'],domain:[-200,200]}),
    rec('measure','二つの距離','焦点までの線分と準線への垂線。',[line([[380,sub(314,'focus')],['px','py']],style('#e9be80',1.5)),line([['px','py'],['px',add(314,'focus')]],style('#86aebd',1.5))],parabolaMotion),
    rec('marker','動点','距離の測定位置。',[circle(['px','py'],4,style('#fff5d6',1,1,'#fff5d6'))],{...parabolaMotion,domain:[0,tau]}),
  ])]
});

// r=a*e^(b*u), u in [0,4π], r<=152 with the allowed controls.
const radial = (u) => mul('scale',pow(Math.E,mul('growth',u)));
const spiralX = (u) => add(380,mul(radial(u),cos(u)));
const spiralY = (u) => add(235,mul(radial(u),sin(u)));
const spiralU = mul(4*Math.PI,'phase');
const spiral = createArtwork({
  id:'spiral-tide',title:'潮の等角線',subtitle:'対数螺旋と回転・拡大',
  sourceReference:'research/formula-analysis/phase9-artworks.js',duration:14,
  controls:{scale:{initial:20,range:[15,24,1],label:'初期半径 a'},growth:{initial:.12,range:[.08,.14,.01],label:'成長率 b'}},
  description:'一周するたび、潮の線は同じ比率で広がります。',
  keyframes:[{time:0,label:'中心側'},{time:7,label:'一周'},{time:14,label:'二周'}],
  groups:[background('#182526'),group('tide','回転しながら広がる線',[
    rec('spiral','対数螺旋','r=a·exp(bu)。一周後の半径比は exp(2πb)。',[path(spiralX('u'),spiralY('u'),style('#b1cfbb',2.1),256)],{keys:['scale','growth'],domain:[0,4*Math.PI]}),
    rec('center','中心','螺旋の極。',[circle([380,235],3,style('#e4c49a',1,1,'#e4c49a'))],{domain:[0,tau]}),
    rec('traveler','動点までの半径','同じ螺旋上を時刻に同期して進む。',[line([[380,235],['px','py']],style('#d5b894',1.1))],{keys:['scale','growth'],motion:['time'],parameterExpressions:{px:spiralX(spiralU),py:spiralY(spiralU)}}),
    rec('marker','動点','螺旋の角度を時刻と同期。',[circle(['px','py'],4,style('#fff3d9',1,1,'#e4c49a'))],{keys:['scale','growth'],motion:['time'],domain:[0,tau],parameterExpressions:{px:spiralX(spiralU),py:spiralY(spiralU)}}),
  ])]
});

export const phase9Artworks = [parabola,spiral];
