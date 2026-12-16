import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [edition, output] = process.argv.slice(2);
if (!edition || !output) throw new Error('Pass the separately extracted fourth-phase Studio and an evidence path.');
const head = 'f3a2dc1d84fc689c7de06c2ffa700d8bfdd0c7ce';
const tree = '9c1b0e65c50a65d596a68d54d57e3e7fb4a195a2';
const expectedHtml = '7a86a77daf0fa5ca8a3aedb6107511dbc6a78b2366ef5ee0d30fb5ec1e07b995';
const html = await readFile(join(edition, 'Formula-Analysis-Studio.html'));
assert.equal(createHash('sha256').update(html).digest('hex'), expectedHtml);
assert.ok(html.includes(head) && html.includes(tree));
const fixedBlobs = {'engine.js':'44623fa899d8c625e507ed6851fb22fe69c407db',
  'phase4-works.js':'c185a7642fb67722598663202a963124af0216bc','phase4-analysis.js':'e28ea883a0ec9ba3b13d4ccb0d29a0bfdc912500'};
const load = async (name) => {
  const location = resolve(edition,'Source','research','formula-analysis',name);
  const bytes = await readFile(location);
  assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'), fixedBlobs[name]);
  return import(pathToFileURL(location));
};
const {compareCoordinates, evaluateFormula, validateEdit} = await load('engine.js');
const {phase4Works} = await load('phase4-works.js');
const {comparePrediction, predictImpact, probeFormula} = await load('phase4-analysis.js');
const [bridge, moon] = phase4Works;
const find = (work, key) => work.formulas.find(({id}) => id === `${work.id}-${key}`);
const frame = (work, key, t, params) => evaluateFormula(find(work,key),t,work,{params});
const near = (received,expected) => assert.ok(Math.abs(received-expected) < 1e-8, `${received} vs ${expected}`);
const rows = [];
const test = (id, check) => {
  try { rows.push({id,status:'PASS',observed:check()}); }
  catch (error) { rows.push({id,status:'FAIL',error:error.stack}); process.exitCode = 1; }
};

test('BP1 bridge shared and independent edit', () => {
  const y = (a) => 94 + a * (Math.cosh(254/a)-1);
  const states = [{label:'original',cable:330,hanger:330},{label:'isolated edit',cable:390,hanger:330},
    {label:'shared edit',cable:390,hanger:390},{label:'restored',cable:330,hanger:330}];
  const values = states.map(({label,cable,hanger}) => {
    const cablePoint = frame(bridge,'main-cable',0,{chainA:cable}).elements[0].points[64];
    const hangerPoint = frame(bridge,'hanger-20',0,{chainA:hanger}).elements[1].points[0];
    near(cablePoint[0],380); near(hangerPoint[0],380);
    near(cablePoint[1],y(cable+59)); near(hangerPoint[1],y(hanger+59));
    return {label,cableY:cablePoint[1],hangerY:hangerPoint[1],gap:Math.abs(cablePoint[1]-hangerPoint[1])};
  });
  assert.ok(values[1].gap > 10);
  for (const index of [0,2,3]) near(values[index].gap,0);
  return values;
});

test('BP1 moon contacts and opposed rails after independent width edit', () => {
  const center = (contact) => (contact.points[0][1]+contact.points[16][1])/2;
  const states = [[143,143],[151,143],[151,151],[143,143]];
  const result = states.map(([rContact,rRail]) => {
    const contact = ['upper-contact','lower-contact'].map((key) => center(frame(moon,key,2.35,{radius:rContact}).elements[0]));
    const rail = ['upper-rail','lower-rail'].map((key) => frame(moon,key,2.35,{radius:rRail}).elements[0].points[0][1]);
    const independentContact = [235-rContact,235+rContact];
    const independentRail = [235-rRail,235+rRail];
    contact.forEach((value,index) => near(value,independentContact[index]));
    rail.forEach((value,index) => near(value,independentRail[index]));
    return {rContact,rRail,contact,rail,gaps:contact.map((value,index) => Math.abs(value-rail[index]))};
  });
  result[1].gaps.forEach((gap) => near(gap,8));
  for (const index of [0,2,3]) result[index].gaps.forEach((gap) => near(gap,0));
  return result;
});

test('BP2 qualitative match does not compare a predicted magnitude', () => {
  const cable = find(bridge,'main-cable');
  const estimate = predictImpact(bridge,cable,{},0,'chainA');
  assert.equal(estimate.predicted,true);
  assert.equal(Object.hasOwn(estimate,'predictedDisplacement'),false);
  const small = comparePrediction(bridge,cable,{}, {params:{chainA:331}},0,estimate);
  const large = comparePrediction(bridge,cable,{}, {params:{chainA:390}},0,estimate);
  const middle = (a) => a*(Math.cosh(254/a)-1);
  near(small.maxDisplacement,Math.abs(middle(390)-middle(389)));
  near(large.maxDisplacement,Math.abs(middle(449)-middle(389)));
  assert.equal(small.verdict,'match'); assert.equal(large.verdict,'match');
  assert.ok(large.maxDisplacement>45*small.maxDisplacement);
  return {estimate,small,large};
});

const formula = {id:'contrast',kind:'explicit',partId:'test',part:'test',motion:['time'],domain:[0,1],params:{},
  elements:[{id:'contrast-path',geometry:{kind:'explicit',y:0,samples:128},style:{fill:'none',stroke:'#000',width:1,opacity:1},closed:false}]};

test('BP3 temporal coordinate-only pulse and positive branch driver control', () => {
  const pulse = ['case',['<','t',.149],0,['case',['<','t',.151],1,0]];
  const work = {duration:1};
  const changed = {...formula,elements:[{...formula.elements[0],geometry:{kind:'explicit',y:pulse,samples:128}}]};
  const driver = {...formula,parameterExpressions:{height:pulse},localExpressions:[1,0,0,1,0,'height']};
  const directState = probeFormula(work,changed,{},{},0,1);
  const driverState = probeFormula(work,driver,{},{},0,1);
  assert.equal(directState.status,'unobserved'); assert.equal(driverState.status,'returned');
  const poses = [0,.149,.15,.151,1].map((t) => evaluateFormula(changed,t,work).elements[0].points[0][1]);
  assert.deepEqual(poses,[0,1,1,0,0]);
  return {fromDrawing:poses,directState,driverState};
});

test('BP4 thirty-three coordinate probes alias a valid editable sinusoid', () => {
  const work = {duration:1};
  const staticFormula = {...formula,motion:[]};
  const old = evaluateFormula(staticFormula,0,work,{},false);
  const broad = validateEdit(staticFormula,{expression:['sin',['*',Math.PI,'x']]},work);
  const aliased = validateEdit(staticFormula,{expression:['sin',['*',32*Math.PI,'x']]},work);
  const broadObservation = compareCoordinates(old,evaluateFormula(staticFormula,0,work,broad,false));
  near(broadObservation.after.maxDisplacement,1);
  const found = compareCoordinates(old,evaluateFormula(staticFormula,0,work,aliased,false));
  assert.equal(found,undefined);
  const dense = evaluateFormula(staticFormula,0,work,aliased).elements[0].points;
  const observedMaximum = Math.max(...dense.map((point) => Math.abs(point[1])));
  near(observedMaximum,1);
  const analyticGridMaximum = Math.max(...Array.from({length:33},(_,index) => Math.abs(Math.sin(index*Math.PI))));
  return {probes:33,sampledMaximum:analyticGridMaximum,independentConformingMaximum:1,sampledDenseMaximum:observedMaximum,
    drawnSamples:dense.length,broadObservation,aliasReport:found??null};
});

const evidence = {at:new Date().toISOString(),node:process.version,head,tree,htmlSha256:expectedHtml,fixedBlobs,
  review:'https://github.com/tetsujisugimori-coder/Math-Art-Lab/pull/88#pullrequestreview-6359453839',rows};
await writeFile(output,JSON.stringify(evidence,null,2),{flag:'wx'});
console.log(JSON.stringify(rows.map(({id,status,error}) => ({id,status,error})),null,2));
