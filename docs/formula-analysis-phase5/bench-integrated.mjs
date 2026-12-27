import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {cpus,freemem,platform,release,totalmem} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [url,output] = process.argv.slice(2);
if (!url || !output) throw new Error('Pass the fixed studio URL and a fresh output directory.');
const counts = (process.env.FORMULA_COUNTS ?? '100,500,1000,5000,10000').split(',').map(Number);
const durationMs = Number(process.env.FORMULA_DURATION_MS ?? 4500);
const repeats = Number(process.env.FORMULA_REPEATS ?? 1);
const modes = (process.env.FORMULA_MODES ?? 'focus').split(',');
const states = (process.env.FORMULA_SESSION_STATES ?? 'fresh-context').split(',');
const selection = process.env.FORMULA_SELECT !== '0';
const profile = process.env.FORMULA_PROFILE === '1';
const dpr = Number(process.env.FORMULA_DPR ?? 1);
const renderer = process.env.FORMULA_RENDERER ?? 'svg';
const expectedHead = process.env.FORMULA_EXPECT_HEAD;
const expectedTree = process.env.FORMULA_EXPECT_TREE;
const expectedSha = process.env.FORMULA_EXPECT_HTML;
assert.ok(counts.every((value) => [100,500,1000,5000,10000].includes(value)));
assert.ok(durationMs >= 1000 && durationMs <= 120000 && Number.isInteger(repeats) && repeats >= 1 && repeats <= 5);
assert.ok(states.every((value) => ['fresh-browser','fresh-context','warm-page'].includes(value)));
assert.ok([1,2,3].includes(dpr));
await mkdir(output,{recursive:true});
const startReport = {startedAt:new Date().toISOString(), url, settings:{counts,durationMs,repeats,modes,states,selection,profile,dpr,renderer},
  node:process.version, host:{platform:platform(),release:release(),cpu:cpus()[0].model,threads:cpus().length,ram:totalmem()}, cases:[]};
const contextOptions = {viewport:{width:1440,height:950},deviceScaleFactor:dpr};
const launch = () => chromium.launch({args:['--enable-precise-memory-info']});
const pct = (values,p) => values.length ? [...values].sort((a,b) => a-b)[Math.ceil(values.length*p)-1] : null;
const describe = (values) => ({n:values.length,p50:pct(values,.5),p95:pct(values,.95),max:pct(values,1)});
const cpuTicks = () => cpus().reduce(({running,total},{times}) => {
  const all = Object.values(times).reduce((sum,value) => sum+value,0);
  return {running:running+all-times.idle,total:total+all};
},{running:0,total:0});
const profileTypes = ({nodes,samples,timeDeltas}) => {
  const table = new Map(nodes.map((item) => [item.id,item.callFrame]));
  const parents = new Map(nodes.flatMap((node) => (node.children ?? []).map((child) => [child,node.id])));
  const buckets = {}, ownFunctions = {};
  const operationTypes = [
    ['coordinate',/geometryPoints|trajectory|applyMatrix|bezierPoint|compareCoordinates|pathData|polylinePoints/],
    ['model',/evaluateFormula|coordinates|\bevaluate\b|modelGeneration|stableModel|prove/],
    ['draw',/renderStage|\brender\b|paint\b|applyAttributes|buildGrid|updateRaster/],
    ['diff',/compareFrames|updateInspector|renderWindow|refreshComparison|renderCause|updateHeat|probeFormula/],
    ['UI',/renderList|renderTree|renderTracks|renderTimeline|\belement\b|makeRow/],
  ];
  for (let index = 0; index < samples.length; index++) {
    const root = samples[index];
    const label = table.get(root)?.functionName || '(anonymous)';
    const value = timeDeltas[index];
    ownFunctions[label] = (ownFunctions[label] ?? 0)+value;
    let ancestor = root;
    let group;
    while (ancestor && !group) {
      const fn = table.get(ancestor)?.functionName;
      if (fn === '(garbage collector)') group = 'gc';
      else if (fn === '(idle)') group = 'idle';
      else if (fn && !fn.startsWith('(')) group = operationTypes.find(([,rule]) => rule.test(fn))?.[0];
      ancestor = parents.get(ancestor);
    }
    group ??= 'unassigned';
    buckets[group] = (buckets[group] ?? 0)+value;
  }
  return {units:'microseconds of renderer JavaScript CPU samples',buckets,
    topLeafFunctions:Object.entries(ownFunctions).sort((a,b) => b[1]-a[1]).slice(0,18)};
};

let sharedBrowser;
const sequence = states.flatMap((state) => counts.flatMap((count) => modes.flatMap((mode) =>
  Array.from({length:repeats},(_,repeat) => ({state,count,mode,repeat:repeat+1})))));
let previousWarmPage;
try {
  sharedBrowser = await launch();
  startReport.chromium = sharedBrowser.version();
  for (const [index,plan] of sequence.entries()) {
    const row = {...plan,status:'FAIL',startedAt:new Date().toISOString(), errors:[]};
    startReport.cases.push(row);
    const ownBrowser = plan.state === 'fresh-browser' ? await launch() : null;
    const browser = ownBrowser ?? sharedBrowser;
    const isWarm = plan.state === 'warm-page';
    const page = (isWarm && previousWarmPage) || await browser.newPage(contextOptions);
    const reusedPage = Boolean(isWarm && previousWarmPage);
    if (isWarm) previousWarmPage = page;
    const catchPageError = (error) => row.errors.push(error.message);
    page.on('pageerror',catchPageError);
    let cdp;
    try {
      cdp = await page.context().newCDPSession(page);
      await cdp.send('Performance.enable');
      const browserMetrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value}) => [name,value]));
      if (!reusedPage) {
        const response = await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
        assert.equal(response?.status(),200);
        const bytes = url.startsWith('file:') ? await readFile(new URL(url)) : await response.body();
        row.htmlSha256 = createHash('sha256').update(bytes).digest('hex');
        if (expectedSha) assert.equal(row.htmlSha256,expectedSha);
      }
      row.identity = await page.locator('html').evaluate(({dataset}) => ({head:dataset.revision,tree:dataset.tree}));
      row.reusedPage = reusedPage;
      if (expectedHead) assert.equal(row.identity.head,expectedHead);
      if (expectedTree) assert.equal(row.identity.tree,expectedTree);
      row.initial = await page.evaluate(async ({count,reusedPage}) => {
        const picker = document.querySelector('#artwork');
        if (reusedPage && picker.value === 'synthetic-'+count) return {reusedDataset:true};
        const start = performance.now();
        picker.value = 'synthetic-'+count;
        if (!picker.value) throw new Error('Synthetic dataset missing');
        picker.dispatchEvent(new Event('change',{bubbles:true}));
        const syncMs = performance.now()-start;
        await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
        return {syncMs,readyMs:performance.now()-start,rows:document.querySelectorAll('#formula-list [data-row]').length};
      },{count:plan.count,reusedPage});
      if (!reusedPage || !row.initial.reusedDataset) {
        if (selection) await page.locator('#formula-list button[data-id]').first().click();
        await page.locator('#modes [data-mode="motion"]').click();
        const controls = page.locator('#render-controls');
        if (!await controls.evaluate((node) => node.open)) await controls.locator('summary').click();
        await page.locator('#renderer').selectOption(renderer);
      } else await page.locator('#stop').click();
      await page.locator('#stream-mode').selectOption(plan.mode);
      row.activeRenderer = await page.locator('#stage').getAttribute('data-renderer');
      row.before = await browserMetrics();
      const hostStart = cpuTicks();
      row.hostFreeBefore = freemem();
      if (profile) {
        await cdp.send('Profiler.enable');
        await cdp.send('Profiler.setSamplingInterval',{interval:1000});
        await cdp.send('Profiler.start');
      }
      row.frames = await page.evaluate(async (duration) => {
        const stream = document.querySelector('#stream-status');
        const play = document.querySelector('#play');
        const button = document.querySelector('#pause');
        const timelineLength = Number(document.querySelector('#time').max);
        const log = [], heap = [];
        let started, nextSample = 0, time;
        play.click();
        await new Promise((done) => {
          function visit(tick) {
            started ??= tick;
            time = tick-started;
            const {draw,analysis,serial,state} = stream.dataset;
            log.push({t:time,draw,analysis,serial,state});
            if (time >= nextSample) {
              heap.push({t:time,bytes:performance.memory?.usedJSHeapSize ?? null});
              nextSample = time+1000;
            }
            if (time < duration) requestAnimationFrame(visit); else done();
          }
          requestAnimationFrame(visit);
        });
        const stillPlaying = play.disabled;
        button.click();
        return {stillPlaying,elapsedMs:time,timelineLength,heap,log};
      },durationMs);
      if (profile) {
        const {profile:result} = await cdp.send('Profiler.stop');
        row.cpuProfileFile = `cpu-${index}.cpuprofile`;
        await writeFile(join(output,row.cpuProfileFile),JSON.stringify(result),{flag:'wx'});
        row.cpuProfile = profileTypes(result);
      }
      row.after = await browserMetrics();
      const hostEnd = cpuTicks();
      const wallMs = (row.after.Timestamp-row.before.Timestamp)*1000;
      const stages = Object.fromEntries(['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','ThreadTime']
        .map((name) => [name,(row.after[name]-row.before[name])*1000]));
      const samples = row.frames.log;
      const diff = (key) => (item,index) => index ? item[key]-samples[index-1][key] : 0;
      const distinct = (field) => samples.filter((item,index) => index>0 && item[field]!==samples[index-1][field]);
      const intervals = (events) => events.slice(1).map((item,index) => item.t-events[index].t);
      const draw = intervals(distinct('draw'));
      const analysis = intervals(distinct('serial'));
      let serialValue, published;
      const analysisAge = [];
      for (const item of samples) {
        if (item.serial !== serialValue) {
          if (serialValue !== undefined) published = item.t;
          serialValue = item.serial;
        }
        if (published !== undefined) analysisAge.push(item.t-published);
      }
      const timelineLength = row.frames.timelineLength;
      const sceneLag = samples.filter(({analysis}) => analysis !== '').map(({draw,analysis}) => {
        const difference = +draw-+analysis;
        return 1000*(difference < 0 ? difference+timelineLength : difference);
      });
      row.summary = {raf:describe(samples.map(diff('t')).slice(1)),draw:describe(draw),analysis:describe(analysis),
        analysisPublicationAgeMs:describe(analysisAge),sceneLagMs:describe(sceneLag),
        goal33_3:draw.length ? (pct(draw,.95)<=33.3 ? 'PASS':'FAIL') : 'NOT_TESTED',wallMs,stages,
        rendererTaskShare:stages.TaskDuration/wallMs,
        systemCpuShare:(hostEnd.running-hostStart.running)/(hostEnd.total-hostStart.total),hostFreeAfter:freemem(),
        heapPeakBytes:Math.max(0,...row.frames.heap.flatMap(({bytes}) => bytes??[]))};
      assert.ok(row.frames.stillPlaying,' Playback stopped before the observation ended.');
      assert.ok(draw.length > 1 && analysis.length > 1,'Insufficient publications');
      assert.deepEqual(row.errors,[]);
      row.status = 'PASS';
    } catch (error) { row.errors.push(error.stack); process.exitCode = 1; }
    finally {
      row.completedAt = new Date().toISOString();
      if (row.frames) {
        row.framesFile = `frames-${index}.json`;
        await writeFile(join(output,row.framesFile),JSON.stringify(row.frames),{flag:'wx'});
        delete row.frames;
      }
      console.log(JSON.stringify({plan,status:row.status,summary:row.summary,errors:row.errors}));
      await writeFile(join(output,'bench-integrated.json'),JSON.stringify(startReport,null,2));
      await cdp?.detach();
      page.off('pageerror',catchPageError);
      if (!isWarm) await page.close();
      await ownBrowser?.close();
    }
  }
} finally {
  startReport.completedAt = new Date().toISOString();
  await sharedBrowser?.close();
  await writeFile(join(output,'bench-integrated.json'),JSON.stringify(startReport,null,2));
}
