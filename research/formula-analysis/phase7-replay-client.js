export function replayWorker() {
  let worker, pending, identity;
  let token = 0;
  function cancel() {
    if (pending) clearTimeout(pending.timer);
    pending = identity = undefined;
    worker?.terminate();
    worker = undefined;
  }
  function request(work, edits, time, raster, complete) {
    if (pending) return false;
    try {
      if (typeof Worker !== 'function' || !globalThis.formulaReplayWorker) throw new Error('Worker利用不可');
      if (!worker) {
        const url = URL.createObjectURL(new Blob([globalThis.formulaReplayWorker], {type: 'text/javascript'}));
        try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
      }
      const active = worker;
      if (identity?.work !== work || identity?.edits !== edits) {
        worker.postMessage({setup: true, work: {duration: work.duration, formulas: work.formulas.filter((formula) => !formula.frame)}, edits});
        identity = {work, edits};
      }
      const id = ++token;
      function fail(reason) {
        if (worker !== active || pending?.id !== id) return;
        cancel();
        complete({reason});
      }
      pending = {id, timer: setTimeout(() => fail('Workerの応答が500msを超過'), 500)};
      worker.onmessage = ({data}) => {
        if (worker !== active || pending?.id !== id || data.token !== id || data.time !== time) return;
        if (data.error) { fail(data.error); return; }
        clearTimeout(pending.timer);
        pending = undefined;
        complete({frames: new Map(data.frames.map((frame) => [frame.id, frame])), elapsed: data.elapsed,pixels:data.pixels});
      };
      worker.onerror = () => fail('Workerで数式を評価できませんでした');
      worker.postMessage({token: id, time, raster});
    } catch (error) {
      cancel();
      complete({reason: error.message});
    }
    return true;
  }
  return {request, cancel, busy: () => Boolean(pending)};
}
