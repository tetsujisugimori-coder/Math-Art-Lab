import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const allMethods = ['main-canvas','cpu-vertices','worker-coordinates','worker-offscreen','vertex-direct','cpu-raster',
  'worker-offscreen-webgl','worker-offscreen-vertex'];
const required = ['vertex-direct','worker-offscreen-webgl','worker-offscreen-vertex'];
const exactDevice = /\bNVIDIA GeForce RTX 5060\b(?!\s+(?:Ti|Laptop)\b)/i;
const testStates = new Set(['PASS','FAIL','SKIP','NOT_TESTED']);
const list = (raw,defaults) => raw ? raw.split(',') : defaults;
const unique = (items) => Array.isArray(items) && items.length>0 && new Set(items).size===items.length;
const sameList = (actual,expected) => unique(actual) && actual.length===expected.length && actual.every((item)=>expected.includes(item));

export function requestedPlan(environment=process.env) {
  return {counts:list(environment.FORMULA_COUNTS,['100','500','1000','5000','10000']).map(Number),
    ratios:list(environment.FORMULA_DPRS,['1','2']).map(Number),methods:list(environment.FORMULA_METHODS,allMethods),
    frames:Number(environment.FORMULA_FRAMES??32)};
}

export function verdictForGpu(report,plan,runnerExitCode=0) {
  const failures=[];
  const unmeasured=[];
  const status=(name) => ({status:name,planned:(plan?.counts?.length??0)*(plan?.ratios?.length??0)*(plan?.methods?.length??0),qualified,
    failures,unmeasured,runnerExitCode});
  let qualified=0;
  if (!unique(plan?.counts) || !unique(plan.ratios) || !unique(plan.methods) || !Number.isInteger(plan.frames)
      || !plan.counts.every((count)=>[100,500,1000,5000,10000].includes(count))
      || !plan.ratios.every((dpr)=>[1,2,3].includes(dpr)) || !plan.methods.every((method)=>allMethods.includes(method))
      || plan.frames<8 || plan.frames>480) {
    failures.push('Requested GPU plan is invalid.');
    return status('FAIL');
  }
  const omitted=required.filter((method)=>!plan.methods.includes(method));
  for (const method of omitted) unmeasured.push(`Required route ${method} was absent from the plan.`);
  if (runnerExitCode!==0) failures.push(`Benchmark runner exit ${runnerExitCode}.`);

  const settings=report?.settings;
  if (!settings || !sameList(settings.counts,plan.counts) || !sameList(settings.ratios,plan.ratios)
      || !sameList(settings.methods,plan.methods) || settings.frames!==plan.frames) {
    failures.push('The recorded settings do not match the requested plan.');
    return status('FAIL');
  }
  if (!Array.isArray(report.capabilities) || !Array.isArray(report.cases)) {
    failures.push('Capability and result lists are required.');
    return status('FAIL');
  }
  const browser=new Map();
  for (const probe of report.capabilities) {
    if (!plan.ratios.includes(probe.dpr) || browser.has(probe.dpr)) {
      failures.push(`Unexpected or duplicate browser capability record for DPR ${probe.dpr}.`);
      continue;
    }
    const device=probe.capabilities;
    const hardware=probe.status==='PASS' && device?.webGL2===true && exactDevice.test(device.renderer??'');
    const worker=hardware && device.transferableCanvas===true && device.inWorker?.offscreenWebGL2===true;
    browser.set(probe.dpr,{hardware,worker});
    if (!hardware) unmeasured.push(`DPR ${probe.dpr} did not identify browser WebGL2 on RTX 5060.`);
    if (!worker) unmeasured.push(`DPR ${probe.dpr} did not confirm Worker Offscreen WebGL2 capability.`);
  }
  for (const dpr of plan.ratios) if (!browser.has(dpr)) unmeasured.push(`DPR ${dpr} capability record is missing.`);

  const expected=new Set(plan.ratios.flatMap((dpr)=>plan.counts.flatMap((count)=>plan.methods.map((method)=>`${dpr}/${count}/${method}`))));
  for (const trial of report.cases) {
    const key=`${trial.dpr}/${trial.count}/${trial.method}`;
    if (!expected.delete(key)) {
      failures.push(`Unexpected or duplicate result ${key}.`);
      continue;
    }
    if (!testStates.has(trial.status) || trial.status==='FAIL') {
      failures.push(`${key} has result ${trial.status??'missing'}.`);
      continue;
    }
    if (trial.status!=='PASS' || !browser.get(trial.dpr)?.hardware) {
      unmeasured.push(`${key} has no passing physical result (${trial.status}).`);
      continue;
    }
    if (trial.method.startsWith('worker-offscreen-') && (!browser.get(trial.dpr).worker
        || !exactDevice.test(trial.workerDriver?.renderer??''))) {
      unmeasured.push(`${key} has no verified RTX 5060 Worker renderer.`);
      continue;
    }
    if (!Number.isFinite(trial.rAF?.p95) || trial.rAF.p95<=0 || trial.rAF.n!==plan.frames-1) {
      failures.push(`${key} has no complete frame series.`);
      continue;
    }
    qualified++;
  }
  for (const key of expected) unmeasured.push(`${key} result is missing.`);
  if (failures.length) return status('FAIL');
  if (unmeasured.length) return status(qualified?'PARTIAL':'NOT_TESTED');
  return status('PASS');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const [raw,json,statusFile,exit='0']=process.argv.slice(2);
  if (!raw || !json || !statusFile) throw new Error('Pass benchmark JSON, new verdict path, new status path, and runner exit code.');
  const plan=requestedPlan();
  let verdict;
  try { verdict=verdictForGpu(JSON.parse(await readFile(raw,'utf8')),plan,Number(exit)); }
  catch (error) { verdict={status:'FAIL',qualified:0,failures:[error.message]}; }
  await writeFile(json,JSON.stringify({at:new Date().toISOString(),plan,...verdict},null,2)+'\n',{flag:'wx'});
  const summary=`${verdict.status}: verified ${verdict.qualified}/${verdict.planned??'unknown'} planned results. See gpu-verdict.json.\n`;
  await writeFile(statusFile,summary,{flag:'wx'});
  process.stdout.write(summary);
  process.exitCode=verdict.status==='PASS'?0:verdict.status==='FAIL'?1:3;
}
