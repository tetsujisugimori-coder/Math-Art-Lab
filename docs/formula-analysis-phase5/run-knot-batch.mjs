import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { cpus, totalmem, freemem } from 'node:os';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve(process.argv[2]);
const work = resolve(root, 'isolated-main');
const sourcePath = resolve(work, 'src/knot.test.ts');
const source = await readFile(sourcePath, 'utf8');
const normalize = (body) => body.replace(/\r\n/g, '\n');
const sha = (body) => createHash('sha256').update(body).digest('hex');
const prefix = " it('is deterministic, finite and stays on its defining torus at all supported integer pairs',()=>{";
const suffix = " it('has bounded chord error and identical samples at shared parameter positions',()=>{";
const clean = normalize(source);
const start = clean.indexOf(prefix);
const end = clean.indexOf(suffix, start);
assert.ok(start > 0 && end > start);
assert.match(clean.slice(start,end), /sampleKnot\(s\).*toEqual\(sampleKnot\(s\)\.positions\)/);
assert.match(clean.slice(start,end), /toBeCloseTo\(s\.r\*s\.r,5\)/);
const candidate = clean.slice(0,start) + prefix + `
  for(let p=1;p<=9;p++)for(let q=1;q<=9;q++)if(gcd(p,q)===1){
   const s={...knotDefaults,p,q};
   const issue=inspectKnotSamples(sampleKnot(s),sampleKnot(s),s);
   if(issue) throw new Error('p='+p+' q='+q+' '+JSON.stringify(issue));
  }
 });
` + clean.slice(end);
await writeFile(resolve(work,'src/knot-batched.test.ts'),"import { inspectKnotSamples } from '../knot-batch.mjs';\n"+candidate,{flag:'wx'});

function hostCPU() {
  return cpus().reduce(({sum,idle}, core) => ({sum:sum+Object.values(core.times).reduce((a,b)=>a+b,0),idle:idle+core.times.idle}),{sum:0,idle:0});
}
const trials = [];
const sequence = [ ['original-first','knot.test.ts'], ['batch-first','knot-batched.test.ts'],
  ['batch-repeat','knot-batched.test.ts'], ['original-repeat','knot.test.ts'], ['equivalence','knot-batch-equivalence.test.mjs'] ];
for(const [label,file] of sequence){
  const args = ['node_modules/vitest/vitest.mjs','run','src/'+file,'--configLoader','runner','--maxWorkers','1','--testTimeout','5000'];
  const started = new Date().toISOString();
  const mark = Date.now();
  let counters = hostCPU();
  const resources=[];
  const samples=setInterval(()=>{
    const next=hostCPU();
    const total=next.sum-counters.sum;
    resources.push({ms:Date.now()-mark,cpu:total>0?(1-(next.idle-counters.idle)/total)*100:null,memory:totalmem()-freemem()});
    counters=next;
  },1000);
  const child=spawn(process.execPath,args,{cwd:work,windowsHide:true,timeout:35000});
  const output=[];
  child.stdout.on('data',value=>output.push(value));
  child.stderr.on('data',value=>output.push(value));
  const status=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',(exit,signal)=>done({exit,signal}));}).finally(()=>clearInterval(samples));
  const log=Buffer.concat(output).toString('utf8');
  const logFile=`${label}.log`;
  await writeFile(resolve(root,logFile),log,{flag:'wx'});
  const num=(pattern)=>Number(log.match(pattern)?.[1]) || null;
  const trial={label,file,started,ended:new Date().toISOString(),wallMs:Date.now()-mark, ...status, args, logFile,resources,
    passed:num(/Tests[^\r\n]*?(\d+) passed/),failed:num(/Tests[^\r\n]*?(\d+) failed/),
    caseMs:num(/stays on its defining torus at all supported integer pairs\s+(\d+)ms/),seenTimeout:log.includes('Test timed out in 5000ms')};
  trials.push(trial);
  await writeFile(resolve(root,'knot-batch-results.ndjson'),JSON.stringify(trial)+'\n',{flag:'a'});
  console.log(JSON.stringify({label,exit:trial.exit,caseMs:trial.caseMs,passed:trial.passed,failed:trial.failed}));
}
const version=JSON.parse(await readFile(resolve(work,'node_modules/vitest/package.json'),'utf8')).version;
await writeFile(resolve(root,'knot-batch-results.json'),JSON.stringify({head:'5e5825e4ed5750812de3a210cd9ce3307b4b457c',
  baselineSha256:sha(source),candidateSha256:sha(candidate),node:process.version,vitest:version,totalmem:totalmem(),
  trialOrder:sequence,timeout:5000,workers:1,outerMs:35000,trials},null,2)+'\n',{flag:'wx'});
