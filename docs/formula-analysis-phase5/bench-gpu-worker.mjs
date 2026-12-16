import {coordinates,parameters,HEIGHT,WIDTH} from './render-kernel.mjs';
import {captureInk,vertexRenderer,glIdentity} from './render-browser.mjs';

let renderer;
let input;
let direct;
let buffer;

globalThis.onmessage = ({data}) => {
  const {id,operation} = data;
  try {
    if (operation === 'initialize') {
      direct = data.direct;
      input = parameters(data.count);
      if (!direct) buffer = new Float32Array(input.length/3*2);
      renderer = vertexRenderer(data.canvas,direct ? input:null);
      postMessage({id,driver:glIdentity(renderer.gl),width:WIDTH,height:HEIGHT});
    } else if (operation === 'draw') {
      const start = performance.now();
      const points = direct ? undefined : coordinates(input,data.phase,buffer);
      renderer.paint(points,data.phase);
      postMessage({id,workerMs:performance.now()-start});
    } else if (operation === 'ink') postMessage({id,ink:captureInk(renderer.gl)});
    else postMessage({id,error:'Unknown operation'});
  } catch (error) { postMessage({id,error:error.message}); }
};
