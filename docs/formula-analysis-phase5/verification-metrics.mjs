import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [source,output] = process.argv.slice(2);
if (!source || !output) throw new Error('Pass the frozen module directory and a fresh output file.');
const load = (file) => import(pathToFileURL(resolve(source,file)));
const {evaluateFormula,validateEdit} = await load('engine.js');
const {measureDisplacement,observeTime} = await load('phase5-metrics.js');
const report = {at:new Date().toISOString(),source,cases:[]};
const check = (name,run) => {
  try { report.cases.push({name,status:'PASS',details:run()}); }
  catch (error) { report.cases.push({name,status:'FAIL',error:error.stack}); process.exitCode = 1; }
};
const work = {duration:1};
const fixture = {id:'curve',kind:'explicit',motion:[],domain:[0,1],params:{},
  elements:[{id:'path',geometry:{kind:'explicit',y:0,samples:768},style:{fill:'none',stroke:'#000',width:1,opacity:1},closed:false}]};

check('old 33-point sinusoid alias now observed; stronger alias remains explicitly finite',() => {
  const baseline = evaluateFormula(fixture,0,work,{},false);
  const observations = {};
  for (const frequency of [32,192]) {
    const validated = validateEdit(fixture,{expression:['sin',['*',frequency*Math.PI,'x']]},work);
    const frame = evaluateFormula(fixture,0,work,validated,false);
    const result = measureDisplacement(baseline,frame);
    assert.equal(result.proof,'有限観測');
    observations[frequency] = {...result,analyticMaximum:1,analyticMaximumAt:1/(2*frequency)};
  }
  assert.ok(observations[32].maximum > .99);
  assert.ok(observations[192].maximum < .001);
  return observations;
});

check('coordinate-only branch change detected, independent closure and unknown controls',() => {
  const pulse = ['case',['<','t',.149],0,['case',['<','t',.151],1,0]];
  const direct = {...fixture,elements:[{...fixture.elements[0],geometry:{kind:'explicit',y:pulse,samples:16}}]};
  const narrowWithoutCuts = ['max',0,['-',1,['*',1e5,['max',['-','t',.1503],['-',.1503,'t']]]]];
  const unsupportedTiming = {...fixture,elements:[{...fixture.elements[0],geometry:{kind:'explicit',y:narrowWithoutCuts,samples:16}}]};
  const located = observeTime(work,direct,{},{},0,1);
  const absent = observeTime(work,unsupportedTiming,{},{},0,1);
  const fixed = observeTime(work,fixture,{},{},0,1);
  assert.equal(located.status,'returned');
  assert.equal(located.maximum,1);
  assert.deepEqual(located.cuts,[.149,.151]);
  assert.equal(absent.status,'unobserved');
  assert.match(absent.reason,/未証明/);
  assert.equal(fixed.status,'fixed');
  return {located,absent,fixed};
});

await writeFile(output,JSON.stringify(report,null,2),{flag:'wx'});
console.log(JSON.stringify(report.cases.map(({name,status,error}) => ({name,status,error}))));
