import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScouter} from '../../research/formula-analysis/phase6-observation.js';
import {connectScouter} from '../formula-analysis-phase6/scouter-bridge.mjs';

function reference() {
  return {version:'math-art-scouter/2',specification:'math-art-properties/1',sequence:2,
    edition:{head:'a'.repeat(40),tree:'b'.repeat(40),distribution:'formula-art-fixture'},
    frame:{artwork:'cat',model:'canonical-model',generation:3,drawingTime:1,equationTime:1},observationTime:1,renderer:'svg',
    scope:{kind:'formula',artworkId:'cat',figureFormulaIds:['eye']},selection:{kind:'formula',formulaId:'eye',partId:'face'},
    presentation:{condition:'art',assembly:'whole',selectedVisible:true,detailed:false,graph:false,dpr:1,viewBox:[0,0,100,100]},
    readings:[
      {name:'height',status:'sampled',scope:'formula',formulaId:'eye',route:'model-coordinates',
        evidence:'closed-source#height',value:1,unit:'作品座標単位'},
      {name:'pending',status:'unobserved',scope:'formula',formulaId:'eye',route:'model-coordinates',evidence:'closed-source#missing',
        reason:'描画要素なし'},
      {name:'identity',status:'proven',scope:'formula',formulaId:'eye',route:'closed-form',evidence:'closed-source#identity',
        explanation:'0+1=1'},
    ]};
}

test('complete observed and explicitly unobserved rows match the expected reference independent of row order',()=>{
  const trusted=reference();
  const wire=JSON.parse(JSON.stringify(reference())); wire.readings.reverse();
  const result=validateScouter(wire,trusted,1);
  assert.equal(result.accepted,true);
  assert.deepEqual(result.readings.map(({name})=>name),['identity','height']);
  assert.deepEqual(result.unobserved,[trusted.readings[1]]);
  assert.equal(result.unknown,1);
  assert.notEqual(result.readings[1],wire.readings[2]);
});

test('finite numeric, unit, allowed route, source citation, and claimed guarantee changes are rejected',()=>{
  const trusted=reference();
  for (const change of [{value:9999},{unit:'m'},{route:'closed-form'},{evidence:'other-evidence'},{status:'tolerance'},
    {value:NaN},{value:Infinity},{evidence:''}]) {
    const received=reference(); Object.assign(received.readings[0],change);
    assert.equal(validateScouter(received,trusted,1).accepted,false,JSON.stringify(change));
  }
  const wrongProof=reference(); wrongProof.readings[2].explanation='0+1=2';
  assert.equal(validateScouter(wrongProof,trusted,1).accepted,false);
});

test('duplicates, missing canonical observations, extra readings, and substituted unobserved results fail closed',()=>{
  const trusted=reference();
  const duplicate=reference(); duplicate.readings.push({...duplicate.readings[0]});
  const missing=reference(); missing.readings.pop();
  const extra=reference(); extra.readings.push({...extra.readings[0],name:'extra'});
  const hidden=reference(); hidden.readings[0].status='unobserved'; delete hidden.readings[0].value;
  const promoted=reference(); Object.assign(promoted.readings[1],{status:'sampled',value:0,unit:'作品座標単位'});
  for(const packet of [duplicate,missing,extra,hidden,promoted]) assert.equal(validateScouter(packet,trusted,1).accepted,false);
});

test('absence of trusted reference, uncertain units, replay and a future sequence cannot authorize a value',()=>{
  const trusted=reference();
  assert.equal(validateScouter(reference(),undefined,1).accepted,false);
  const onlyContext=reference(); delete onlyContext.readings;
  assert.equal(validateScouter(reference(),onlyContext,1).accepted,false);
  const emptyEvidence=reference(); delete emptyEvidence.readings[0].evidence;
  assert.equal(validateScouter(emptyEvidence,structuredClone(emptyEvidence),1).accepted,false);
  const later=reference(); later.sequence=12;
  assert.equal(validateScouter(later,trusted,1).accepted,false);
  assert.equal(validateScouter(reference(),trusted,2).accepted,false);
});

test('receiver leaves the runtime untouched when a referenced observation is unobserved, duplicated or modified',()=>{
  const calls=[];
  const bridge=connectScouter({snapshot:()=>({generation:0}),reset:(arg)=>{calls.push(arg); return {ok:true};},
    apply:(arg)=>{calls.push(arg); return {ok:true};}});
  const trusted=reference();
  const modified=reference(); modified.readings[0].value=9999;
  assert.equal(bridge.receive(modified,trusted,'height').accepted,false);
  assert.equal(bridge.receive(reference(),trusted,'pending').accepted,false);
  assert.deepEqual(calls,[]);
  const valid=bridge.receive(reference(),trusted,'height');
  assert.equal(valid.accepted,true);
  assert.equal(valid.reading.evidence,'closed-source#height');
  assert.equal(calls.at(-1).payload.value,1);
  assert.equal(bridge.receive(reference(),trusted,'height').accepted,false);
  assert.equal(calls.length,3);
});
