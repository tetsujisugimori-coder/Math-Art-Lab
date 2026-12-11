import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { startStudio } from './server.mjs';
import { frameData, newProject, validateProject } from './scene.mjs';

const here=fileURLToPath(new URL('.',import.meta.url));
const root=resolve(here,'../..');
const require=createRequire(join(root,'package.json'));
const {chromium}=require('playwright');
const {values}=parseArgs({options:{out:{type:'string'},ffmpeg:{type:'string'},ffprobe:{type:'string'},fixed:{type:'boolean'},
  project:{type:'string'},mode:{type:'string'},name:{type:'string'}}});
if (!values.out || !values.ffmpeg || !values.ffprobe) throw new Error('Provide --out, --ffmpeg, --ffprobe.');
const [out,ff,probe]=[values.out,values.ffmpeg,values.ffprobe].map(value=>resolve(value));
const digest=data=>createHash('sha256').update(data).digest('hex');
const bytes=encoded=>Buffer.from(encoded.split(',')[1],'base64');
const dependencies=new Map();
const staticInputs=['capture.html','paint.mjs','scene.mjs','make-media.mjs'];
const git = args => execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
const [head,tree]=git(['log','-1','--format=%H %T']).split(' ');
const sourceBefore = git(['status','--porcelain=v1','--untracked-files=all']);
if (values.fixed && sourceBefore) throw new Error('The declared fixed checkout is dirty.');
const catalog=[];
const examples = [
  ['frog-ik','蛙｜静止と関節・接地点', 'frog','character',{duration:7,overlay:true,rig:'ik',timing:'ease'}],
  ['cat-stretch','猫｜静止と伸び', 'cat','character',{duration:7,timing:'ease'}],
  ['ghost-rise','妖怪｜静止と異形の伸び', 'ghost','character',{duration:7,timing:'ease'}],
  ['fuji-dawn','赤富士｜3秒の光', 'fuji','cinema',{duration:3,mood:'morning',camera:'fixed',sky:'clouds'}],
  ['wave-pan','浪裏｜7秒の視点と霧', 'wave','cinema',{duration:7,mood:'evening',camera:'pan',sky:'mist'}],
  ['fuji-evening','赤富士｜15秒の朝夕・月光', 'fuji','cinema',{duration:15,mood:'cycle',camera:'fixed',sky:'clouds'}],
];
let inputProof=null;
let expected=examples;
if (values.project) {
  const actual=await readFile(resolve(values.project));
  if (actual.length>500_000) throw new RangeError('Input project exceeds 500 kB.');
  const object=JSON.parse(actual.toString('utf8'));
  const settings=validateProject(object.settings ?? object);
  const mode=values.mode ?? object.mode;
  const name=values.name ?? settings.work+'-edited';
  if (!['print','character','cinema','engine'].includes(mode) || !/^[a-z0-9-]{1,60}$/.test(name)) throw new RangeError('Choose a valid mode and output name.');
  inputProof={bytes:actual.length,sha256:digest(actual)};
  expected=[[name,'編集設定からの再生成',settings.work,mode,settings]];
}
await mkdir(out);
const preview=await startStudio();
let browser;
try {
  browser=await chromium.launch();
  const page=await browser.newPage({ viewport:{width:1000,height:620} });
  const observations=[];
  page.on('response',response=>{
    const url=new URL(response.url());
    if (response.ok() && url.hostname==='127.0.0.1') observations.push(response.body().then(body=>{
      dependencies.set(url.pathname,{sha256:digest(body),bytes:body.length});
    }));
  });
  await page.goto(preview.url+'capture.html',{waitUntil:'load'});
  await page.waitForFunction(()=>!!window.renderPair);
  await Promise.all(observations);
  for (const name of staticInputs) {
    const checked = await readFile(join(here,name));
    const entry=dependencies.get('/research/ukiyoe-fourth/'+name);
    if (entry) assert.equal(entry.sha256,digest(checked));
    else dependencies.set('/research/ukiyoe-fourth/'+name,{sha256:digest(checked),bytes:checked.length,role:'runner'});
  }
  if (values.fixed) {
    for (const [asset,entry] of dependencies) {
      const source=execFileSync('git',['-C',root,'show',head+':'+asset.slice(1)]);
      assert.equal(entry.sha256,digest(source),asset);
    }
    assert.equal(digest(await readFile(join(root,'package-lock.json'))),
      digest(execFileSync('git',['-C',root,'show',head+':package-lock.json'])));
  }
  for (const work of values.project ? [] : ['fuji','wave']) {
    const image=await page.evaluate(id=>window.makePrintBoard(id),work);
    await writeFile(join(out,'print-'+work+'.png'),bytes(image),{flag:'wx'});
  }
  for (const [id,title,work,mode,overrides] of expected) {
    const settings={...newProject(work),...overrides};
    const input=Buffer.from(JSON.stringify({settings,mode},null,2)+'\n');
    await writeFile(join(out,id+'-project.json'),input,{flag:'wx'});
    const sampled=frameData(settings,mode,settings.duration/2);
    await writeFile(join(out,id+'-shape.json'),JSON.stringify(sampled),{flag:'wx'});
    const frames=join(out,'frames-'+id);
    await mkdir(frames);
    const stamps=[];
    const fps=24;
    for (let index=0; index<settings.duration*fps;index+=1) {
      const seconds=index/fps;
      const image=await page.evaluate(args=>window.renderPair(...args),[settings,mode,seconds,480]);
      const file=String(index).padStart(5,'0')+'.png';
      const png=bytes(image.png);
      await writeFile(join(frames,file),png,{flag:'wx'});
      stamps.push({index,seconds,sha256:digest(png),formulaGeometry:image.shapes});
      if (index===Math.floor(settings.duration*fps/2)) await writeFile(join(out,id+'.png'),png,{flag:'wx'});
    }
    const encoderArgs=['-hide_banner','-loglevel','error','-n','-framerate',String(fps),'-i',join(frames,'%05d.png'),
      '-an','-threads','2','-c:v','libx264','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart'];
    const movie=join(out,id+'.mp4');
    const started=performance.now();
    execFileSync(ff,[...encoderArgs,movie],{timeout:120000,windowsHide:true});
    const encodeMs=Math.round(performance.now()-started);
    const report=JSON.parse(execFileSync(probe,['-v','error','-select_streams','v:0','-show_format','-show_frames',
      '-show_entries','frame=best_effort_timestamp_time,width,height:format=duration','-of','json',movie],{encoding:'utf8',timeout:30000}));
    assert.equal(report.frames.length,stamps.length);
    assert.equal(Number(report.format.duration),settings.duration);
    assert.ok(report.frames.every((frame,index)=>Math.abs(Number(frame.best_effort_timestamp_time)-index/fps)<.0011));
    const film=await readFile(movie);
    const manifest={schema:'ukiyoe-fourth-frame-manifest/1',time:new Date().toISOString(),source:{head,tree,
      mode:values.fixed?'fixed-verified-responses':'prototype',dependencies:Object.fromEntries(dependencies),
      lockfileSha256:digest(await readFile(join(root,'package-lock.json')))},projectSha256:digest(input),inputProof,
    renderer:{node:process.version,chromium:browser.version(),playwright:require('playwright/package.json').version,
      ffmpeg:execFileSync(ff,['-version'],{encoding:'utf8'}).split('\n')[0]},
    frames:stamps,settings,mode,presentation:{codec:'libx264',pixelFormat:'yuv420p',fps,quality:19,container:'mp4',
      width:report.frames[0].width,height:report.frames[0].height},
    movie:{size:film.length,sha256:digest(film),seconds:settings.duration,frames:report.frames.length,encodeMs}};
    await writeFile(join(out,id+'-manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
    catalog.push({title,src:'./media/'+id+'.mp4',poster:'./media/'+id+'.png',
      description:settings.duration+'秒、24fps、左は基準、右は変更した演出。',project:id+'-project.json'});
    console.log(title+' '+JSON.stringify(manifest.movie));
  }
} finally {
  await browser?.close();
  await preview.close();
}
if (values.fixed) {
  assert.equal(git(['rev-parse','HEAD']),head);
  assert.equal(git(['status','--porcelain=v1','--untracked-files=all']),'');
}
await writeFile(join(out,'catalog.json'),JSON.stringify(catalog,null,2)+'\n',{flag:'wx'});
