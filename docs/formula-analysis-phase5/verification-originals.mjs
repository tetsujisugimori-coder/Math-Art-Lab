import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [source,output] = process.argv.slice(2);
if (!source || !output) throw new Error('Pass the frozen module directory and a fresh output file.');
const hashes = {};
const load = async (name) => {
  const location = resolve(source,name);
  const bytes = await readFile(location);
  hashes[name] = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  return import(pathToFileURL(location));
};
const {evaluateFormula} = await load('engine.js');
const {phase5Works} = await load('phase5-works.js');
const find = (work,shortId) => work.formulas.find(({id}) => id === `${work.id}-${shortId}`);
const [cassini,seasonal] = phase5Works;
assert.equal(cassini.id,'cassini-loom');
assert.equal(seasonal.id,'seasonal-shadow');
const radians = Math.PI/180;
const controls = [{latitude:35*radians,obliquity:23.44*radians,orbitSkew:.034},
  {latitude:39*radians,obliquity:.43,orbitSkew:.055},{latitude:27*radians,obliquity:0,orbitSkew:0}];
const report = {at:new Date().toISOString(),node:process.version,source,hashes,cases:[]};
const check = (name,run) => {
  try { report.cases.push({name,status:'PASS',result:run()}); }
  catch (error) { report.cases.push({name,status:'FAIL',error:error.stack}); process.exitCode = 1; }
};

check('Cassini quartic residual and topology boundary', () => {
  const formula = find(cassini,'front');
  const rows = [];
  let maxRelativeResidual = 0;
  let samples = 0;
  for (const params of [{halfFocus:113,baseRatio:1,breath:.19},{halfFocus:133,baseRatio:1.12,breath:.24}]) {
    for (const t of [0,1.33,2.5,4.82,5,7.5,9.1,10]) {
      const a = params.halfFocus;
      const b = a*(params.baseRatio+params.breath*Math.cos(2*Math.PI*t/10));
      const frame = evaluateFormula(formula,t,cassini,{params});
      const abs = (point) => [Math.abs(point[0]-380),Math.abs(point[1]-235)];
      const endpoints = [];
      for (const element of frame.elements) {
        for (const [xx,yy] of element.points) {
          const x = xx-380, y = yy-235;
          const lhs = (x*x+y*y+a*a)**2-4*a*a*x*x;
          maxRelativeResidual = Math.max(maxRelativeResidual,Math.abs(lhs-b**4)/b**4);
          samples++;
        }
        const begin = abs(element.points[0]);
        const end = abs(element.points.at(-1));
        const startAxis = Math.sqrt(a*a+b*b);
        const distance = Math.sqrt(Math.abs(a*a-b*b));
        const expectedEnd = a>b ? [distance,0] : [0,distance];
        assert.ok(Math.hypot(begin[0]-startAxis,begin[1]) < 1e-6);
        assert.ok(Math.hypot(end[0]-expectedEnd[0],end[1]-expectedEnd[1]) < 1e-6);
        if (endpoints.length<1) endpoints.push({begin,end,expectedEnd});
      }
      rows.push({t,a,b,topology:b===a?'contact':b>a?'connected':'separated',endpoints});
    }
  }
  assert.ok(maxRelativeResidual<2e-12);
  const designated = rows.filter(({a,t}) => a===113 && [0,2.5,5].includes(t));
  assert.deepEqual(designated.map(({topology}) => topology),['connected','contact','separated']);
  return {samples,maxRelativeResidual,rows};
});

const coordinate = (m,{latitude,obliquity,orbitSkew}) => {
  const longitude = m+orbitSkew*Math.sin(m-.18);
  const declination = Math.asin(Math.sin(obliquity)*Math.sin(longitude));
  const ascension = Math.atan2(Math.cos(obliquity)*Math.sin(longitude),Math.cos(longitude));
  const hour = m-ascension;
  const east = -Math.cos(declination)*Math.sin(hour);
  const north = Math.cos(latitude)*Math.sin(declination)-Math.sin(latitude)*Math.cos(declination)*Math.cos(hour);
  const up = Math.sin(latitude)*Math.sin(declination)+Math.cos(latitude)*Math.cos(declination)*Math.cos(hour);
  return [380-612*east/up,409+153*north/up];
};
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);

check('Annual shadow via right ascension, declination, and hour angle', () => {
  const rail = find(seasonal,'yearline');
  const tip = find(seasonal,'tip');
  let traceMax = 0, tipMax = 0, samples = 0;
  const rows = [];
  for (const params of controls) {
    const {points} = evaluateFormula(rail,0,seasonal,{params}).elements[0];
    for (const [index,point] of points.entries()) {
      const m = -Math.PI/2+2*Math.PI*index/(points.length-1);
      traceMax = Math.max(traceMax,distance(point,coordinate(m,params)));
      samples++;
    }
    for (const t of [0,.1,1.12,3,6,8.49,10.95,11.9,12]) {
      const m = -Math.PI/2+2*Math.PI*t/12;
      const frame = evaluateFormula(tip,t,seasonal,{params});
      const predicted = coordinate(m,params);
      const center = [frame.effective.shadowX,frame.effective.shadowY];
      tipMax = Math.max(tipMax,distance(center,predicted));
      assert.ok(distance([frame.elements[0].points[0][0]-6.7,frame.elements[0].points[0][1]],predicted)<1e-8);
      rows.push({t,params,center,predicted});
    }
  }
  assert.ok(traceMax<1e-8 && tipMax<1e-8);
  const ideal = {...controls[0],orbitSkew:0};
  const noonSolstice = [0,6].map((t) => {
    const {effective} = evaluateFormula(tip,t,seasonal,{params:ideal});
    const expected = [380,409-153*Math.tan(ideal.latitude+(t===0?1:-1)*ideal.obliquity)];
    assert.ok(distance([effective.shadowX,effective.shadowY],expected)<1e-8);
    return {t,expected};
  });
  return {samples,traceMax,tipMax,rows,noonSolstice};
});

await writeFile(output,JSON.stringify(report,null,2),{flag:'wx'});
console.log(JSON.stringify(report.cases.map(({name,status,error}) => ({name,status,error}))));
