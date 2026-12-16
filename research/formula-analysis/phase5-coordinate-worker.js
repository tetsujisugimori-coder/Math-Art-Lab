import {evaluateFormula} from './engine.js';

self.onmessage = ({data}) => {
  const {stamp, formula, duration, edit, buffer} = data;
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
    self.postMessage({stamp, coordinates, modelTime: frame.t, computationMs: performance.now() - started}, [output]);
  } catch (error) {
    self.postMessage({stamp, error: error.message});
  }
};
