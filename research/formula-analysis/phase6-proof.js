const bits = new DataView(new ArrayBuffer(8));
function neighbor(value, direction) {
  if (!Number.isFinite(value)) throw new RangeError('区間が有限でありません');
  if (value === 0) return direction * Number.MIN_VALUE;
  bits.setFloat64(0, value);
  bits.setBigUint64(0, bits.getBigUint64(0) + BigInt(value > 0 ? direction : -direction));
  return bits.getFloat64(0);
}
const outward = (a, b) => [neighbor(a, -1), neighbor(b, 1)];
const minus = ([a,b], [c,d]) => outward(a-d, b-c);
const plus = ([a,b], [c,d]) => outward(a+c, b+d);
const multiply = ([a,b], [c,d]) => {
  const values = [a*c, a*d, b*c, b*d];
  return outward(Math.min(...values), Math.max(...values));
};
const subset = new Set(['x','u']);
const valid = (value) => typeof value === 'number' && Number.isFinite(value);

function enclosure(expr, variables, domain, depth = 0) {
  if (depth > 30) throw new RangeError('式の入れ子が対象範囲外です');
  if (valid(expr)) return [expr, expr];
  if (subset.has(expr)) return domain;
  if (typeof expr === 'string' && valid(variables[expr]) && Object.hasOwn(variables,expr)) return [variables[expr], variables[expr]];
  if (!Array.isArray(expr)) throw new RangeError('有限の係数を取得できません');
  const [op,...args] = expr;
  const values = args.map((item) => enclosure(item, variables, domain, depth + 1));
  const [a,b] = values;
  switch (op) {
    case '+': return values.reduce(plus,[0,0]);
    case '-': return b ? minus(a,b) : [-a[1],-a[0]];
    case '*': return values.reduce(multiply,[1,1]);
    case '/':
      if (b[0] <= 0 && b[1] >= 0) throw new RangeError('分母の区間がゼロを含みます');
      return multiply(a,outward(1/b[1],1/b[0]));
    case '^': {
      if (!Number.isInteger(args[1]) || args[1] < 1 || args[1] > 4) throw new RangeError('累乗の保証は1〜4の整数指数に限定します');
      let out = a;
      for (let i=1; i<args[1]; i++) out = multiply(out,a);
      return out;
    }
    case 'sin':
    case 'cos': return [-1,1];
    default: throw new RangeError('区間規則の対象外です（' + op + '）');
  }
}

function translatedIdentity(matrix) {
  return matrix.length === 6 && matrix.every(Number.isFinite) && matrix.slice(0,4).every((n,i)=>n === [1,0,0,1][i]);
}
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const absBounds = ([low,high]) => [low <= 0 && high >= 0 ? 0 : Math.min(Math.abs(low),Math.abs(high)), Math.max(Math.abs(low),Math.abs(high))];

function linear(expr, variables) {
  if (subset.has(expr)) return [1,0];
  if (valid(expr)) return [0,expr];
  if (typeof expr === 'string' && Object.hasOwn(variables,expr) && valid(variables[expr])) return [0,variables[expr]];
  if (!Array.isArray(expr) || expr.length !== 3) return undefined;
  const [op,u,v] = expr;
  const a=linear(u,variables), b=linear(v,variables);
  if (!a || !b) return undefined;
  if (op === '+') return [a[0]+b[0],a[1]+b[1]];
  if (op === '-' ) return [a[0]-b[0],a[1]-b[1]];
  if (op === '*' && (a[0]===0 || b[0]===0)) return [a[0]*b[1]+b[0]*a[1],a[1]*b[1]];
}

function sinusoid(expression, variables, domain) {
  if (!Array.isArray(expression)) return null;
  const weighted = expression[0] === '*' && expression.length === 3 && valid(expression[1]);
  const amplitude = weighted ? Math.abs(expression[1]) : 1;
  const fn = weighted ? expression[2] : expression;
  if (!Array.isArray(fn) || !['sin','cos'].includes(fn[0])) return null;
  const linearPhase = linear(fn[1], variables);
  if (!linearPhase || !linearPhase.every(Number.isFinite) || !linearPhase[0]) return null;
  // Verify the exact affine phase endpoints with outward bounds. Separated endpoints prove a full turn.
  const first=enclosure(fn[1],variables,[domain[0],domain[0]]);
  const last=enclosure(fn[1],variables,[domain[1],domain[1]]);
  const gap = Math.max(minus(last,first)[0],minus(first,last)[0]);
  const fullTurnUpper = neighbor(neighbor(Math.PI,1)*2,1);
  return gap >= fullTurnUpper ? amplitude : null;
}

export function certifyDisplacement(a, b, pieces = 128) {
  const unproven = (reason) => ({state:'unproven', reason, unit:'作品座標単位'});
  if (!Number.isSafeInteger(pieces) || pieces<1 || pieces>2048) return unproven('区間分割数は1〜2048の整数です');
  const domain = [Math.max(a.domain[0],b.domain[0]),Math.min(a.domain[1],b.domain[1])];
  if (!domain.every(Number.isFinite) || domain[0]>domain[1]) return unproven('共通定義域がありません');
  if (a.elements.length!==1 || b.elements.length!==1 || a.elements[0].id!==b.elements[0].id
      || a.elements[0].geometry.kind!=='explicit' || b.elements[0].geometry.kind!=='explicit') {
    return unproven('同一IDの単一明示関数 y=f(x) が対象です');
  }
  const left=a.elements[0], right=b.elements[0];
  const matricesA=[a.local,a.parent,left.local], matricesB=[b.local,b.parent,right.local];
  if (!same(matricesA,matricesB) || !matricesA.every(translatedIdentity)) return unproven('共通の平行移動以外の変換が含まれます');
  const first=left.geometry.y, last=right.geometry.y;
  const basis={domain,unit:'作品座標単位', assumption:'固定時刻・共有平行移動・数値リテラルを実数として扱う明示関数。画素誤差を含まない。'};
  try {
    const amplitude=first===0 ? sinusoid(last,b.variables,domain) : last===0 ? sinusoid(first,a.variables,domain) : null;
    if (amplitude !== null) return {...basis,state:'exact', minimum:amplitude, maximum:amplitude,
      reason:'区間が正弦波の一周期以上。振幅の上限と極値の存在が一致します。'};
    let low=0, high=0;
    const split=[domain[0],...Array.from({length:pieces-1},(_,i)=>domain[0]+(domain[1]-domain[0])*(i+1)/pieces),domain[1]];
    if (!split.every(Number.isFinite)) return unproven('区間の分割が有限でありません');
    for (let i=0; i<pieces; i++) {
      const interval=[split[i],split[i+1]];
      const diff=minus(enclosure(last,b.variables,interval),enclosure(first,a.variables,interval));
      const [minimum,maximum]=absBounds(diff);
      low=Math.max(low,minimum);
      high=Math.max(high,maximum);
    }
    if (!Number.isFinite(high)) return unproven('有限の上界を得られません');
    return {...basis,state:'enclosure',minimum:low,maximum:high,pieces,reason:'四則演算を外側に丸め、区間の全分割を覆います。'};
  } catch (error) { return unproven(error.message); }
}
import {coordinateTracks} from './engine.js';


export function stationarySearch(a,b,steps=97) {
  if (a.elements.length!==1 || b.elements.length!==1 || a.elements[0].id!==b.elements[0].id) return null;
  const begin=Math.max(a.domain[0],b.domain[0]),end=Math.min(a.domain[1],b.domain[1]);
  if (!(end>begin)) return null;
  const from=coordinateTracks(a,a.elements[0]),to=coordinateTracks(b,b.elements[0]);
  if (from.layout!==to.layout || from.at.length!==1) return null;
  const value=(x)=>{
    const p=from.at[0](x),q=to.at[0](x);
    return Math.hypot(q[0]-p[0],q[1]-p[1]);
  };
  const distance=end-begin;
  const step=distance/steps,h=distance*1e-6;
  const slope=(x)=>(value(Math.min(end,x+h))-value(Math.max(begin,x-h)))/(2*h);
  let maximum=Math.max(value(begin),value(end)),found=0;
  for (let i=0;i<steps;i++) {
    let low=begin+i*step, high=begin+(i+1)*step;
    if (!(slope(low)>0 && slope(high)<=0)) continue;
    for (let j=0;j<28;j++) {
      const middle=(low+high)/2;
      if (slope(middle)>0) low=middle;
      else high=middle;
    }
    maximum=Math.max(maximum,value((low+high)/2));
    found++;
  }
  return Number.isFinite(maximum) ? {maximum,candidates:found,brackets:steps} : null;
}
