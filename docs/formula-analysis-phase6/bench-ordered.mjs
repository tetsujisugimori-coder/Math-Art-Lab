import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const [planPath,out] = process.argv.slice(2);
if (!planPath || !out) throw new Error('Pass a predeclared trial plan and a new evidence directory.');
const bytes = await readFile(planPath);
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const plan = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
assert.ok(plan.editions && Array.isArray(plan.runs) && plan.runs.length);
const integrated = fileURLToPath(new URL('../formula-analysis-phase5/bench-integrated.mjs',import.meta.url));
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('FORMULA_')));
const statuses = [];
const summary = {at:new Date().toISOString(),node:process.version,planSha256:sha256(bytes),
  harnessSha256:sha256(await readFile(integrated)),plan,statuses};
for (const [key,item] of Object.entries(plan.editions)) {
  assert.match(key,/^[a-zA-Z0-9-]{1,20}$/);
  assert.match(item.sha256,/^[0-9a-f]{64}$/);
  for (const field of ['head','tree']) if (item[field]) assert.match(item[field],/^[0-9a-f]{40}$/);
  assert.equal(sha256(await readFile(item.path)),item.sha256,key);
}
await mkdir(out);
await writeFile(join(out,'PLAN.json'),bytes,{flag:'wx'});

for (const [index,run] of plan.runs.entries()) {
  const {edition,counts,durationMs,renderer='svg',mode='focus',profile=false,dpr=1,select=true} = run;
  assert.ok(Object.hasOwn(plan.editions,edition));
  assert.ok(counts.every((value) => [100,500,1000,5000,10000].includes(value)) && counts.length);
  assert.ok(Number.isInteger(durationMs) && durationMs>=1000 && durationMs<=120000);
  assert.ok(['svg','canvas','webgl'].includes(renderer) && ['coupled','split30','split10','focus'].includes(mode));
  const {path,head,tree,sha256:expected} = plan.editions[edition];
  const name = `${String(index+1).padStart(2,'0')}-${edition}`;
  const state = {name,...run,at:new Date().toISOString(),log:name+'.log',status:'FAIL'};
  statuses.push(state);
  const output = join(out,name);
  const childEnvironment = {...env,FORMULA_COUNTS:counts.join(','),FORMULA_DURATION_MS:String(durationMs),
    FORMULA_RENDERER:renderer,FORMULA_MODES:mode,FORMULA_PROFILE:profile?'1':'0',FORMULA_DPR:String(dpr),
    FORMULA_SELECT:select?'1':'0',FORMULA_EXPECT_HEAD:head??'',FORMULA_EXPECT_TREE:tree??'',FORMULA_EXPECT_HTML:expected};
  const child = spawn(process.execPath,[integrated,pathToFileURL(resolve(path)).href,output],{env:childEnvironment,windowsHide:true});
  const collected = [];
  child.stdout.on('data',(data) => { collected.push(data); process.stdout.write(data); });
  child.stderr.on('data',(data) => { collected.push(data); process.stderr.write(data); });
  const exit = await new Promise((done) => {
    child.once('error',(error) => done({error:error.message}));
    child.once('close',(code,signal) => done({code,signal}));
  });
  await writeFile(join(out,state.log),Buffer.concat(collected),{flag:'wx'});
  state.exit = exit;
  state.completedAt = new Date().toISOString();
  try {
    const results = JSON.parse(await readFile(join(output,'bench-integrated.json'),'utf8'));
    state.cases = results.cases.map(({count,status,summary,hostFreeBefore,reusedPage}) =>
      ({count,status,summary,hostFreeBefore,reusedPage}));
    if (exit.code===0 && state.cases.length===counts.length && state.cases.every(({status}) => status==='PASS')) state.status='PASS';
  } catch (error) { state.error = error.message; }
  if (state.status !== 'PASS') process.exitCode = 1;
  await writeFile(join(out,'ordered.json'),JSON.stringify(summary,null,2));
}
summary.completedAt = new Date().toISOString();
await writeFile(join(out,'ordered.json'),JSON.stringify(summary,null,2));
