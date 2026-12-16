import {WIDTH,HEIGHT,VERTICES} from './render-kernel.mjs';
import {capabilities,trial,verifyCoordinates} from './render-browser.mjs';

export {capabilities,verifyCoordinates};

export async function run({method,count,frames}) {
  if (!['worker-offscreen-webgl','worker-offscreen-vertex'].includes(method)) return trial({method,count,frames,seconds:0});
  const canvas = document.querySelector('canvas');
  const device = canvas.transferControlToOffscreen();
  const worker = new Worker('./bench-gpu-worker.mjs',{type:'module'});
  let sequence = 0;
  const ask = (message, transfer = []) => new Promise((resolve,reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => reject(new Error('Worker response timeout for '+message.operation)),10000);
    worker.onmessage = ({data}) => {
      if (data.id !== id) return;
      clearTimeout(timer);
      if (data.error) reject(new Error(data.error)); else resolve(data);
    };
    worker.onerror = (error) => { clearTimeout(timer); reject(new Error(error.message)); };
    worker.postMessage({...message,id},transfer);
  });
  const direct = method === 'worker-offscreen-vertex';
  const records = [];
  try {
    const state = await ask({operation:'initialize',count,canvas:device,direct},[device]);
    for (let index = 0; index < 6; index++) {
      await new Promise(requestAnimationFrame);
      await ask({operation:'draw',phase:index/12});
    }
    let before;
    for (let index = 0; index < frames; index++) {
      const timestamp = await new Promise(requestAnimationFrame);
      const start = performance.now();
      const {workerMs} = await ask({operation:'draw',phase:index/60%1});
      records.push({rafMs:before === undefined ? null : timestamp-before,workerMs,routeReturnMs:performance.now()-start});
      before = timestamp;
    }
    const {ink} = await ask({operation:'ink'});
    if (!ink) throw new Error('Offscreen WebGL readback returned no ink');
    return {method,count,records,ink,workerDriver:state.driver,workerCanvas:[WIDTH,HEIGHT],
      hostToGpuBytesPerDraw:direct ? 4 : count*VERTICES*2*4, setupBytes:direct ? count*VERTICES*3*4 : 0,
      mainWorkerRoundTripBytesPerDraw:0, note:'Logical typed-array bytes exclude small command/ack messages and browser internals.'};
  } finally { worker.terminate(); }
}
