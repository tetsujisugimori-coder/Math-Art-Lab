import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [source,output] = process.argv.slice(2);
if (!source || !output) throw new Error('Pass the frozen module directory and a fresh output file.');
const report = {at:new Date().toISOString(),source,node:process.version,gitBlobs:{},cases:[]};
const load = async (name) => {
  const path = resolve(source,name);
  const data = await readFile(path);
  report.gitBlobs[name] = createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
  return import(pathToFileURL(path));
};
const {evaluateFormula} = await load('engine.js');
const {phase6Works} = await load('phase6-works.js');
const find = (work,id) => work.formulas.find((formula) => formula.id===`${work.id}-${id}`);
const evaluate = (work,id,params,t=0) => evaluateFormula(find(work,id),t,work,{params});
const distance = (p,q) => Math.hypot(...p.map((value,index) => value-q[index]));
const near = (actual,expected,tolerance) => assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} vs ${expected}`);
const check = (title,body) => {
  try { report.cases.push({title,status:'PASS',details:body()}); }
  catch (error) { report.cases.push({title,status:'FAIL',error:error.stack}); process.exitCode=1; }
};

check('Cycloid descent time through integration along the plotted polylines',() => {
  const work = phase6Works.find(({id}) => id==='cycloid-race');
  assert.equal(work.duration,8);
  const conditions = [{scale:116,gravityScale:1},{scale:94,gravityScale:.7},{scale:134,gravityScale:1.5}];
  const timeScale = work.duration/5.8;
  const integral = (points,g) => points.slice(1).reduce((seconds,last,index) => {
    const first = points[index];
    const above = (point) => Math.max(0,point[1]-93);
    // Exact integration of a linear height along each plotted segment, including the launch endpoint.
    return seconds+2*distance(first,last)/(Math.sqrt(2*g)*(Math.sqrt(above(first))+Math.sqrt(above(last))));
  },0);
  return conditions.map((params) => {
    const {scale,gravityScale} = params;
    const expectedStart = [144,93];
    const expectedStop = [144+Math.PI*scale,93+2*scale];
    const gravity = 116*gravityScale;
    const analyticUnit = timeScale*Math.sqrt(scale/gravity);
    const comparisons = [];
    for (const [id,arrival] of [['cycloid',Math.PI*analyticUnit],['chord',Math.hypot(Math.PI,2)*analyticUnit]]) {
      const track = evaluate(work,id,params).elements[0].points;
      assert.ok(distance(track[0],expectedStart) < 1e-10);
      assert.ok(distance(track.at(-1),expectedStop) < 1e-10);
      const numerical = integral(track,gravity)*timeScale;
      near(numerical,arrival,.012);
      const bead = (time) => {
        const {markerX,markerY} = evaluate(work,id+'-bead',params,time).effective;
        return [markerX,markerY];
      };
      const earlier = bead(arrival-.002), later = bead(arrival+.002);
      assert.ok(distance(earlier,expectedStop) > .001);
      assert.ok(distance(later,expectedStop) < 1e-9);
      // A separate finite difference verifies the mechanical energy law away from release and arrival.
      const t = arrival*.64, step=.0001;
      const speed = distance(bead(t-step),bead(t+step))/(2*step/timeScale);
      const energyRatio = speed**2/(2*gravity*(bead(t)[1]-93));
      near(energyRatio,1,1e-6);
      comparisons.push({id,arrival,numerical,secondsDifference:numerical-arrival,drawnPoints:track.length,energyRatio});
    }
    assert.ok(comparisons[0].arrival<comparisons[1].arrival);
    return {params,comparisons};
  });
});

check('Polar latitude maximum, projected midpoint and spherical arc lengths',() => {
  const work = phase6Works.find(({id}) => id==='polar-crossing');
  const conditions = [{latitude:.67,halfLongitude:1.12},{latitude:.24,halfLongitude:.45},{latitude:1,halfLongitude:1.2}];
  const angle = .43;
  const toWorld = ([screenX,screenY]) => {
    const y = (screenX-380)/171;
    const vertical = (screenY-235)/171;
    const depth = Math.sqrt(1-y*y-vertical*vertical);
    return [depth*Math.cos(angle)+vertical*Math.sin(angle),y,depth*Math.sin(angle)-vertical*Math.cos(angle)];
  };
  const arc = (a,b) => Math.atan2(Math.hypot(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]),
    a[0]*b[0]+a[1]*b[1]+a[2]*b[2]);
  return conditions.map((params) => {
    const {latitude,halfLongitude} = params;
    const peakLatitude = Math.atan(Math.tan(latitude)/Math.cos(halfLongitude));
    const expectedGreatLength = 2*Math.asin(Math.cos(latitude)*Math.sin(halfLongitude));
    const expectedParallelLength = 2*halfLongitude*Math.cos(latitude);
    const great = evaluate(work,'great-circle',params).elements[0].points;
    const parallel = evaluate(work,'parallel',params).elements[0].points;
    assert.ok(distance(great[0],parallel[0])<1e-10 && distance(great.at(-1),parallel.at(-1))<1e-10);
    const measured = [];
    for (const [track,marker,peak,analyticLength] of [[great,'great-marker',peakLatitude,expectedGreatLength],
      [parallel,'parallel-marker',latitude,expectedParallelLength]]) {
      const world = track.map(toWorld);
      assert.ok(world.every((p) => p.every(Number.isFinite)));
      const expectedPoint = [380,235+171*Math.sin(angle-peak)];
      const mid = track[(track.length-1)/2];
      assert.ok(distance(mid,expectedPoint)<1e-10);
      const midpointMarker = evaluate(work,marker,params,work.duration/2).effective;
      assert.ok(distance(mid,[midpointMarker.markerX,midpointMarker.markerY])<1e-10);
      const observedPeak = Math.asin(Math.max(...world.map((p) => p[2])));
      near(observedPeak,peak,1e-10);
      const length = world.slice(1).reduce((sum,next,index) => sum+arc(world[index],next),0);
      near(length,analyticLength,marker==='great-marker'?1e-10:1e-4);
      measured.push({marker,width:track.length,analyticLength,length,observedPeak,expectedPeak:peak,mid,expectedPoint});
    }
    assert.ok(measured[0].length<measured[1].length);
    return {params,measured};
  });
});

await writeFile(output,JSON.stringify(report,null,2),{flag:'wx'});
console.log(JSON.stringify(report.cases.map(({title,status,error}) => ({title,status,error}))));
