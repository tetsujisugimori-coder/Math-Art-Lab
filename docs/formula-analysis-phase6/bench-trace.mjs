import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const [url,output] = process.argv.slice(2);
if (!url || !output) throw new Error('Pass a fixed studio URL and a new output directory.');
const count = Number(process.env.FORMULA_TRACE_COUNT ?? 5000);
const duration = Number(process.env.FORMULA_TRACE_MS ?? 3800);
const renderer = process.env.FORMULA_TRACE_RENDERER ?? 'svg';
const mode = process.env.FORMULA_TRACE_MODE ?? 'focus';
const internal = process.env.FORMULA_TRACE_INTERNAL === '1';
assert.ok([100,500,1000,5000,10000].includes(count) && duration>=1000 && duration<=15000);
assert.ok(['svg','canvas','webgl'].includes(renderer));
await mkdir(output);
const report = {at:new Date().toISOString(),url,count,duration,renderer,mode,internal,errors:[]};
const browser = await chromium.launch({args:['--enable-precise-memory-info']});
report.chromium = browser.version();
const page = await browser.newPage({viewport:{width:1440,height:950},deviceScaleFactor:1});
const cdp = await page.context().newCDPSession(page);
page.on('pageerror',(error) => report.errors.push(error.message));
const startMarker = 'MathArtPlaybackStageBegin';
const endMarker = 'MathArtPlaybackStageEnd';

function describe(values) {
  const sorted = [...values].sort((a,b) => a-b);
  const percentile = (fraction) => sorted[Math.ceil(sorted.length*fraction)-1];
  return {n:sorted.length,p50:percentile(.5)??null,p95:percentile(.95)??null,max:sorted.at(-1)??null,
    totalMs:sorted.reduce((a,b) => a+b,0)};
}

function intervalLength(intervals) {
  const ordered = [...intervals].sort((a,b) => a[0]-b[0]);
  let start = 0, end = 0, total = 0;
  for (const [a,b] of ordered) {
    if (a > end) { total += end-start; start = a; end = b; }
    else end = Math.max(end,b);
  }
  return total+end-start;
}

function collectNative(events) {
  const start = events.find(({name}) => name===startMarker);
  const end = events.find(({name}) => name===endMarker);
  if (!start || !end || end.ts<=start.ts) return {status:'UNOBSERVED',reason:'Could not localize the renderer interval'};
  const threadNames = new Map(events.filter(({ph,name}) => ph==='M' && name==='thread_name')
    .map(({pid,tid,args}) => [`${pid}/${tid}`,args.name]));
  const patterns = {
    recalc:/^UpdateLayoutTree$|^RecalculateStyles?$/,
    layout:/^Layout$/,
    paint:/^Paint$|^PrePaint$|^PaintImage$/,
    compositor:/^CompositeLayers$|^Layerize$|^DrawFrame$|^Commit$/,
    gc:/^MinorGC$|^MajorGC$|GCScaveng|GCCompactor|GCIncremental/,
    gpu:/^GPUTask$|^GpuTask$|^SkiaOutputSurface|^RasterTask$/,
  };
  const groups = new Map();
  for (const event of events) {
    if (event.ph!=='X' || !Number.isFinite(event.dur) || event.ts>=end.ts || event.ts+event.dur<=start.ts) continue;
    const category = Object.keys(patterns).find((key) => patterns[key].test(event.name));
    if (!category) continue;
    const main = event.pid===start.pid && event.tid===start.tid;
    const thread = `${event.pid}/${event.tid}`;
    const label = main ? 'target renderer main' : threadNames.get(thread)??thread;
    const id = `${category}/${thread}`;
    if (!groups.has(id)) groups.set(id,{category,thread,label,intervals:[],eventNames:new Set()});
    const row = groups.get(id);
    row.intervals.push([Math.max(event.ts,start.ts),Math.min(event.ts+event.dur,end.ts)]);
    row.eventNames.add(event.name);
  }
  const rows = [...groups.values()].map(({intervals,eventNames,...metadata}) => ({...metadata,n:intervals.length,
    unionMs:intervalLength(intervals)/1000,eventNames:[...eventNames]}));
  return {status:'PASS',windowMs:(end.ts-start.ts)/1000,mainThread:{pid:start.pid,tid:start.tid},rows,
    note:'Time is de-duplicated within each category/thread. Different rows may overlap.'};
}

try {
  if (internal) await page.addInitScript(() => {
    const durations = Object.create(null);
    globalThis.mathArtProfile = (stage,ms) => {
      if (globalThis.mathArtRecord && Number.isFinite(ms) && ms>=0) (durations[stage]??=[]).push(ms);
    };
    globalThis.mathArtDurations = durations;
  });
  const response = await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(response?.status(),200);
  const bytes = url.startsWith('file:') ? await readFile(new URL(url)) : await response.body();
  report.htmlSha256 = createHash('sha256').update(bytes).digest('hex');
  if (process.env.FORMULA_EXPECT_HTML) assert.equal(report.htmlSha256,process.env.FORMULA_EXPECT_HTML);
  report.identity = await page.locator('html').evaluate(({dataset}) => ({head:dataset.revision,tree:dataset.tree}));
  await page.locator('#artwork').evaluate((node,total) => {
    node.value = 'synthetic-'+total;
    if (!node.value) throw new Error('Missing synthetic dataset');
    node.dispatchEvent(new Event('change',{bubbles:true}));
  },count);
  await page.locator('#formula-list button[data-id]').first().click();
  await page.locator('#modes [data-mode="motion"]').click();
  const render = page.locator('#render-controls');
  if (!await render.evaluate((node) => node.open)) await render.locator('summary').click();
  await page.locator('#renderer').selectOption(renderer);
  await page.locator('#stream-mode').selectOption(mode);
  report.activeRenderer = await page.locator('#stage').getAttribute('data-renderer');
  await cdp.send('Performance.enable');
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval',{interval:1000});
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value}) => [name,value]));
  const completed = new Promise((resolve) => cdp.once('Tracing.tracingComplete',resolve));
  await cdp.send('Tracing.start',{transferMode:'ReturnAsStream',traceConfig:{recordMode:'recordAsMuchAsPossible',
    includedCategories:['devtools.timeline','v8','blink.user_timing','cc','gpu']}});
  report.before = await metrics();
  await cdp.send('Profiler.start');
  const samples = await page.evaluate(async ({duration,startMarker,endMarker}) => {
    const timestamps = [];
    let start;
    performance.mark(startMarker);
    globalThis.mathArtRecord = true;
    document.querySelector('#play').click();
    await new Promise((done) => {
      const frame = (time) => {
        start ??= time;
        timestamps.push(time-start);
        if (time-start<duration) requestAnimationFrame(frame); else done();
      };
      requestAnimationFrame(frame);
    });
    globalThis.mathArtRecord = false;
    performance.mark(endMarker);
    const playing = document.querySelector('#play').disabled;
    document.querySelector('#pause').click();
    return {timestamps,playing,internal:globalThis.mathArtDurations??{}};
  },{duration,startMarker,endMarker});
  const {profile} = await cdp.send('Profiler.stop');
  report.after = await metrics();
  await cdp.send('Tracing.end');
  const {stream} = await completed;
  assert.ok(stream);
  const chunks = [];
  while (true) {
    const piece = await cdp.send('IO.read',{handle:stream});
    chunks.push(Buffer.from(piece.data,piece.base64Encoded?'base64':'utf8'));
    if (piece.eof) break;
  }
  await cdp.send('IO.close',{handle:stream});
  const trace = Buffer.concat(chunks);
  await writeFile(join(output,'chrome-trace.json'),trace,{flag:'wx'});
  await writeFile(join(output,'renderer.cpuprofile'),JSON.stringify(profile),{flag:'wx'});
  await writeFile(join(output,'stage-samples.json'),JSON.stringify(samples),{flag:'wx'});
  report.frameInterval = describe(samples.timestamps.slice(1).map((time,i) => time-samples.timestamps[i]));
  report.observedNative = collectNative(JSON.parse(trace.toString('utf8')).traceEvents);
  report.stages = Object.fromEntries(Object.entries(samples.internal).map(([key,values]) => [key,describe(values)]));
  report.playing = samples.playing;
  assert.ok(report.playing && report.frameInterval.n>2 && !report.errors.length);
  if (internal) assert.ok(Object.keys(report.stages).length,'Fixed studio supplied no internal measurements');
  report.status = 'PASS';
} catch (error) { report.status='FAIL'; report.errors.push(error.stack); process.exitCode=1; }
finally {
  report.completedAt = new Date().toISOString();
  await browser.close();
  await writeFile(join(output,'trace-report.json'),JSON.stringify(report,null,2),{flag:'wx'});
  console.log(JSON.stringify({status:report.status,active:report.activeRenderer,native:report.observedNative?.status,
    stages:report.stages,errors:report.errors}));
}
