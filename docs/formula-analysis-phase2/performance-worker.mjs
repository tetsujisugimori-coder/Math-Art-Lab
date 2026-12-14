import {evaluateFormula} from '/baseline/engine.js';

let work;
self.onmessage = ({data}) => {
  if (data.work) { work = data.work; return; }
  const start = performance.now();
  const positions = new Float64Array(work.formulas.length * 18);
  let offset = 0;
  for (const formula of work.formulas) {
    const {points} = evaluateFormula(formula, data.time, work).elements[0];
    for (const point of points) {
      positions.set(point, offset);
      offset += 2;
    }
  }
  self.postMessage({positions, workerMs: performance.now() - start}, [positions.buffer]);
};
