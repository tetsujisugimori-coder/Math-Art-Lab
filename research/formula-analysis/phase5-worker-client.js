import {LatestJobGate} from './streams.js';

export function coordinateResearch() {
  const gate = new LatestJobGate();
  let worker, spare, timer;
  function cancel() {
    gate.reset();
    clearTimeout(timer);
    worker?.terminate();
    worker = spare = undefined;
  }
  function run(request, reference, report) {
    if (typeof Worker !== 'function' || !globalThis.formulaCoordinateWorker || request.formula.frame) {
      cancel();
      report({status: 'fallback', note: request.formula.frame ? '関数型フレームは同期評価のみ' : 'この起動環境はWorker研究に非対応'});
      return;
    }
    try {
      if (!worker) {
        const url = URL.createObjectURL(new Blob([globalThis.formulaCoordinateWorker], {type: 'text/javascript'}));
        try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
      }
      clearTimeout(timer);
      const stamp = gate.issue(request.evaluationTime, request.generation);
      const start = performance.now();
      const active = worker;
      worker.onmessage = ({data}) => {
        if (worker !== active || !gate.accept(data.stamp)) return;
        clearTimeout(timer);
        if (data.error) { report({status: 'fallback', note: data.error}); return; }
        const actual = data.coordinates;
        let maxError = actual.length === reference.length ? 0 : Infinity;
        for (let i = 0; i < actual.length && Number.isFinite(maxError); i++) {
          maxError = Math.max(maxError, Math.abs(actual[i] - reference[i]));
        }
        spare = actual.buffer;
        report({status: maxError <= 1e-8 ? 'match' : 'mismatch', generation: stamp.model, evaluationTime: data.modelTime,
          drawingTime: request.drawingTime, presentationTime: request.presentationTime, coordinateCount: actual.length / 2,
          computationMs: data.computationMs, roundTripMs: performance.now() - start, maxError, bytes: actual.byteLength,pixels:data.pixels});
      };
      worker.onerror = () => {
        if (worker === active) { cancel(); report({status: 'fallback', note: 'Workerを起動できません'}); }
      };
      report({status: 'pending'});
      worker.postMessage({stamp, formula: request.formula, edit: request.edit, duration: request.duration, buffer: spare,
        offscreen:request.offscreen,view:request.view}, spare ? [spare] : []);
      spare = undefined;
      timer = setTimeout(() => { cancel(); report({status: 'fallback', note: '応答の待ち時間を超過しました'}); }, 5000);
    } catch (error) {
      cancel();
      report({status: 'fallback', note: error.message});
    }
  }
  return {run, cancel};
}
