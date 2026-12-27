import {LatestJobGate} from './streams.js';

const source = `self.onmessage = ({data}) => {
  setTimeout(() => {
    const points = new Float64Array(18);
    for (let i = 0; i < 9; i++) {
      points[2 * i] = i;
      points[2 * i + 1] = Math.sin(i / 8 + data.stamp.time);
    }
    self.postMessage({stamp: data.stamp, points, label: data.label}, [points.buffer]);
    if (data.duplicate) self.postMessage({stamp: data.stamp, label: '重複'});
  }, data.delay);
};`;

export function createWorkerDiagnostics() {
  const gate = new LatestJobGate();
  let active;
  function cancel() {
    gate.reset();
    if (!active) return;
    active.worker.terminate();
    clearTimeout(active.timer);
    active = undefined;
  }
  function run(time, model, show) {
    cancel();
    if (typeof Worker !== 'function') { show('Worker未対応。作品はメインスレッドで継続します。'); return; }
    const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
    let worker;
    try { worker = new Worker(url); }
    catch { show('Workerを起動できません。作品はメインスレッドで継続します。'); return; }
    finally { URL.revokeObjectURL(url); }
    const messages = [];
    const session = {worker};
    active = session;
    show('合成曲線の座標をWorkerで計算中');
    worker.onmessage = ({data}) => {
      if (session !== active) return;
      const accepted = gate.accept(data.stamp);
      const valid = data.points instanceof Float64Array && data.points.length === 18
        && Math.abs(data.points[1] - Math.sin(data.stamp.time)) < 1e-12;
      messages.push(data.label + '：' + (accepted ? (valid ? '採用・座標一致' : '座標不一致') : '破棄'));
      show(messages.join(' ／ '));
    };
    worker.onerror = () => { if (session === active) { show('Workerの実行に失敗しました。'); cancel(); } };
    worker.postMessage({stamp: gate.issue(time, model), delay: 65, label: '遅延した旧応答'});
    worker.postMessage({stamp: gate.issue(time, model), delay: 0, label: '最新応答', duplicate: true});
    session.timer = setTimeout(cancel, 4000);
  }
  return {cancel, run};
}
