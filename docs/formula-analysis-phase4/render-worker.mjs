import {coordinates, HEIGHT, inkPixels, paintCanvas, parameters, VERTICES, WIDTH} from './render-kernel.mjs';

let input, canvasContext, pixels;
globalThis.onmessage = ({data}) => {
  const {id, operation} = data;
  try {
    if (operation === 'support') {
      let offscreen2d = false, offscreenWebGL2 = false;
      if (typeof OffscreenCanvas !== 'undefined') {
        offscreen2d = Boolean(new OffscreenCanvas(4, 4).getContext('2d'));
        offscreenWebGL2 = Boolean(new OffscreenCanvas(4, 4).getContext('webgl2'));
      }
      postMessage({id, offscreen2d, offscreenWebGL2});
      return;
    }
    if (operation === 'initialize') {
      input = parameters(data.count);
      if (data.canvas) {
        canvasContext = data.canvas.getContext('2d');
        if (!canvasContext) throw new Error('OffscreenCanvas 2D context unavailable');
        pixels = new Float32Array(data.count * VERTICES * 2);
      }
      postMessage({id});
      return;
    }
    if (operation === 'ink') {
      postMessage({id, ink:inkPixels(canvasContext.getImageData(0, 0, WIDTH, HEIGHT).data)});
      return;
    }
    if (operation !== 'draw' || !input) throw new Error('Unexpected worker operation: ' + operation);
    const start = performance.now();
    const buffer = data.buffer ? new Float32Array(data.buffer) : pixels;
    const result = coordinates(input, data.phase, buffer);
    if (canvasContext) {
      paintCanvas(canvasContext, result);
      postMessage({id, workerMs:performance.now() - start});
    } else {
      postMessage({id, workerMs:performance.now() - start, buffer:result.buffer}, [result.buffer]);
    }
  } catch (error) { postMessage({id, error:error.message}); }
};
