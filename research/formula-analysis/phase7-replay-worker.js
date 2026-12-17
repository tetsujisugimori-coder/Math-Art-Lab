import {evaluateFormula} from './engine.js';
import {timeDependent} from './phase5-metrics.js';
import {paintPreview, previewWidth, previewHeight} from './phase6-raster.js';

let work;
let edits;
let preview;

self.onmessage = ({data}) => {
  if (data.setup) {
    work = data.work;
    edits = data.edits;
    return;
  }
  const {token, time} = data;
  try {
    const start = performance.now();
    const frames = work.formulas.filter(timeDependent).map((formula) => evaluateFormula(formula, time, work, edits[formula.id]));
    let pixels;
    const choice = data.raster;
    if (choice && typeof OffscreenCanvas === 'function') {
      const formula = work.formulas.find(({id}) => id === choice.id);
      if (formula) {
        preview ??= new OffscreenCanvas(previewWidth, previewHeight).getContext('2d',{willReadFrequently:true});
        const frame = frames.find(({id}) => id === formula.id) ?? evaluateFormula(formula, time, work, edits[formula.id]);
        if (preview) pixels = paintPreview(preview, frame, choice.view);
      }
    }
    self.postMessage({token, time, frames, elapsed: performance.now() - start, pixels}, pixels ? [pixels.buffer] : []);
  } catch (error) {
    self.postMessage({token, time, error: error.message});
  }
};
