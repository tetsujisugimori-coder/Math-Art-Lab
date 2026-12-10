import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = resolve(process.argv[2] ?? fileURLToPath(new URL('evidence', import.meta.url)));
const evidence = JSON.parse(await readFile(resolve(folder, 'render-comparison.json'), 'utf8'));
const number = (value) => Number.isFinite(value) ? Number(value.toFixed(3)) : 'NOT_MEASURED';
const fields = ['engine', 'viewport', 'level', 'scene', 'backend', 'repetition', 'first_submit_ms', 'first_to_raf_ms', 'submit_p50_ms', 'submit_p95_ms', 'submit_max_ms',
  'raf_p50_ms', 'raf_p95_ms', 'raf_max_ms', 'raf_fps', 'long_raf_gaps', 'host_cpu_busy_percent', 'dom_nodes', 'heap_before_bytes', 'heap_after_bytes',
  'handler_to_raf_ms', 'geometry_sha256'];
const rows = evidence.scenarios.map((row) => [
  row.name, row.size, row.level, row.animated ? 'animated' : 'still', row.backend, row.repetition, number(row.firstSubmit), number(row.firstToRaf),
  number(row.submissionSummaryMs.p50), number(row.submissionSummaryMs.p95), number(row.submissionSummaryMs.max), number(row.intervalSummaryMs.p50),
  number(row.intervalSummaryMs.p95), number(row.intervalSummaryMs.max), number(row.fpsRaf), row.gapCount, number(row.hostCpuBusyPercent), row.domNodes,
  number(row.heapBefore?.heapUsedBytes), number(row.heapAfter?.heapUsedBytes), number(row.input?.handlerToRaf), row.prepared.geometryHash,
]);
await writeFile(resolve(folder, 'render-comparison.csv'), [fields, ...rows].map((row) => row.join(',')).join('\n') + '\n');

function median(values) {
  const items = [...values].sort((left, right) => left - right);
  const middle = Math.floor(items.length / 2);
  return items.length % 2 ? items[middle] : (items[middle - 1] + items[middle]) / 2;
}

const groups = new Map();
for (const row of evidence.scenarios) {
  const key = [row.name, row.size, row.level, row.animated ? '動画' : '静止', row.backend].join(' | ');
  const items = groups.get(key) ?? [];
  items.push(row);
  groups.set(key, items);
}
const table = [];
for (const [key, items] of groups) {
  table.push('| ' + key + ' | ' + [median(items.map((row) => row.firstToRaf)), median(items.map((row) => row.submissionSummaryMs.p50)),
    median(items.map((row) => row.submissionSummaryMs.p95)), Math.max(...items.map((row) => row.submissionSummaryMs.max)),
    median(items.map((row) => row.intervalSummaryMs.p95)), median(items.map((row) => row.fpsRaf)),
    items.reduce((sum, row) => sum + row.gapCount, 0), items[0].domNodes].map(number).join(' | ') + ' |');
}
const soakRows = evidence.soaks.map((row) => {
  const heap = row.checkpoints.map(({ metrics }) => number(metrics?.heapUsedBytes));
  return `| ${row.name} | ${row.backend} | ${number(row.elapsedMs / 1000)} | ${number(row.fpsRaf)} | ${number(row.hostCpuBusyPercent)} | ${heap.join(' | ')} |`;
});
const inputCount = evidence.scenarios.filter((row) => row.input?.isTrusted).length;
const markdown = [
  '# かたちを揃えた描画比較', '',
  `原票 ${evidence.started} 〜 ${evidence.ended}。${evidence.status}。${evidence.scenarios.length} 条件反復。`,
  `Windows ${evidence.host.version} ${evidence.host.arch}、Node.js ${evidence.host.node}、Playwright ${evidence.host.playwright}。開始時ホストCPU使用率 ${number(evidence.host.idleCpuBusyPercent)}%。`,
  '', '中央値とp95は反復ごとの統計量の中央値。最大値は全反復の最大。長間隔は反復合計。', '',
  '| ブラウザー | 幅条件 | 精細度 | 時間 | 方式 | 初回からrAF ms | 命令 p50 ms | p95 ms | 最大 ms | rAF間隔 p95 ms | rAF FPS | 長間隔 | DOM要素 |',
  '| --- | --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...table, '',
  `Enter操作から次のrAFまでの時間は、ブラウザーが入力イベントを信頼済みとした ${inputCount}/${evidence.scenarios.length} 条件反復で取得した。`, '',
  '## 連続描画', '',
  'PC幅・高精細・動画の同じ時刻列を使用。ヒープは各時点のJSヒープ使用量（バイト）。回収時刻は制御していない。', '',
  '| ブラウザー | 方式 | 秒 | rAF FPS | ホストCPU使用率 % | 開始時ヒープ | 中間ヒープ | 終了時ヒープ |',
  '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...soakRows, '',
  '[全測定値とホスト条件](render-comparison.json)・[CSV](render-comparison.csv)', '',
].join('\n');
await writeFile(resolve(folder, 'render-comparison.md'), markdown);
