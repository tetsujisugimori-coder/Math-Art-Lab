import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {requestedPlan,verdictForGpu} from './gpu-verdict.mjs';

const environment={FORMULA_COUNTS:'100,5000',FORMULA_DPRS:'1,2',FORMULA_FRAMES:'8',
  FORMULA_METHODS:'vertex-direct,worker-offscreen-webgl,worker-offscreen-vertex'};
const plan=requestedPlan(environment);
const renderer='ANGLE (NVIDIA GeForce RTX 5060/PCIe/SSE2)';
const fixture=(trialPlan=plan) => ({settings:trialPlan,capabilities:trialPlan.ratios.map((dpr)=>({dpr,status:'PASS',
  capabilities:{renderer,transferableCanvas:true,webGL2:true,inWorker:{offscreenWebGL2:true}}})),
  cases:trialPlan.ratios.flatMap((dpr)=>trialPlan.counts.flatMap((count)=>trialPlan.methods.map((method)=>({dpr,count,method,status:'PASS',
    rAF:{n:trialPlan.frames-1,p95:5},...(method.startsWith('worker-offscreen-')?{workerDriver:{renderer}}:{})}))))});

test('the full browser and both Worker hardware routes pass at each declared resolution and count',()=>{
  const result=verdictForGpu(fixture(),plan);
  assert.deepEqual([result.status,result.qualified,result.planned],['PASS',12,12]);
});

test('missing Worker case, missing Driver and explicit NOT_TESTED cannot pass',()=>{
  const missing=fixture(); missing.cases.pop();
  const notTested=fixture(); Object.assign(notTested.cases.at(-1),{status:'NOT_TESTED'});
  const noDriver=fixture(); delete noDriver.cases.at(-1).workerDriver;
  const allAbsent=fixture(); allAbsent.cases=[];
  assert.deepEqual([missing,notTested,noDriver,allAbsent].map((report)=>verdictForGpu(report,plan).status),
    ['PARTIAL','PARTIAL','PARTIAL','NOT_TESTED']);
});

test('wrong Worker GPU, software browser, Ti and missing Worker capability are incomplete',()=>{
  const wrong=fixture(); wrong.cases.at(-1).workerDriver={renderer:renderer.replace('5060','5050')};
  const software=fixture(); software.capabilities[0].capabilities.renderer='SwiftShader';
  const ti=fixture(); ti.cases.at(-1).workerDriver.renderer=renderer.replace('5060','5060 Ti');
  const unavailable=fixture(); unavailable.capabilities[0].capabilities.inWorker.offscreenWebGL2=false;
  assert.ok([wrong,software,ti,unavailable].every((report)=>verdictForGpu(report,plan).status==='PARTIAL'));
});

test('explicit error, duplicate, invalid plan or insufficient sample evidence fail',()=>{
  const duplicate=fixture(); duplicate.cases.push({...duplicate.cases[0]});
  const fail=fixture(); fail.cases[0].status='FAIL';
  const short=fixture(); short.cases[0].rAF.n=2;
  const invalid=fixture(); invalid.settings={...plan,counts:[100]};
  assert.ok([duplicate,fail,short,invalid].every((report)=>verdictForGpu(report,plan).status==='FAIL'));
  assert.equal(verdictForGpu(fixture(),plan,1).status,'FAIL');
});

test('a research plan without both Worker GPU routes is partial even when all listed cases pass',()=>{
  const subset={...plan,methods:['vertex-direct']};
  assert.equal(verdictForGpu(fixture(subset),subset).status,'PARTIAL');
});

test('CLI gives exit 3 for incomplete Worker raw evidence and exit 0 only for complete fixtures',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'formula-art-gpu-verdict-'));
  const run=async (name,report)=>{
    const input=join(directory,`${name}-in.json`),output=join(directory,`${name}-out.json`),status=join(directory,`${name}.txt`);
    await writeFile(input,JSON.stringify(report));
    const child=spawnSync(process.execPath,[fileURLToPath(new URL('gpu-verdict.mjs',import.meta.url)),input,output,status,'0'],
      {env:{...process.env,...environment},encoding:'utf8'});
    const result=JSON.parse(await readFile(output,'utf8'));
    return {exit:child.status,result,status:await readFile(status,'utf8')};
  };
  const good=await run('good',fixture());
  assert.deepEqual([good.exit,good.result.status],[0,'PASS']);
  const broken=fixture(); broken.cases.at(-1).status='NOT_TESTED'; delete broken.cases.at(-1).workerDriver;
  const incomplete=await run('missing-worker',broken);
  assert.deepEqual([incomplete.exit,incomplete.result.status],[3,'PARTIAL']);
  assert.match(incomplete.status,/^PARTIAL:/);
});
