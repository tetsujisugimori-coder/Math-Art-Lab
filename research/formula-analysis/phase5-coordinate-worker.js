import {evaluateFormula} from './engine.js';
import {paintPreview,previewWidth,previewHeight} from './phase6-raster.js';

let preview;

self.onmessage = ({data}) => {
  const {stamp, formula, duration, edit, buffer, offscreen, view} = data;
  try {
    const started = performance.now();
    const frame = evaluateFormula(formula, stamp.time, {duration}, edit);
    const required = frame.elements.reduce((size, element) => size + element.points.length * 2, 0);
    const output = buffer && buffer.byteLength >= required * 8 ? buffer : new ArrayBuffer(required * 8);
    const coordinates = new Float64Array(output, 0, required);
    let index = 0;
    for (const element of frame.elements) for (const [x, y] of element.points) {
      coordinates[index++] = x;
      coordinates[index++] = y;
    }
    const computationMs=performance.now()-started;
    let pixels=null;
    if (offscreen && typeof OffscreenCanvas==='function') {
      preview??=new OffscreenCanvas(previewWidth,previewHeight).getContext('2d',{willReadFrequently:true});
      if (preview) pixels=paintPreview(preview,frame,view);
    }
    self.postMessage({stamp, coordinates, modelTime: frame.t, computationMs,pixels}, pixels ? [output,pixels.buffer] : [output]);
  } catch (error) {
    self.postMessage({stamp, error: error.message});
  }
};
