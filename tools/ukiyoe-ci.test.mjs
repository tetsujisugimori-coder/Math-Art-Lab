import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { runStage, summarize } from './ukiyoe-ci.mjs';

const testRoot = resolve('test-results/ukiyoe-ci-faults');
const env = { ...process.env, GITHUB_RUN_ID: '841', GITHUB_RUN_ATTEMPT: '2', GITHUB_JOB: 'verify',
  GITHUB_SHA: 'x'.repeat(40), EXPECTED_HEAD: 'x'.repeat(40), EXPECTED_TREE: 'a'.repeat(40) };
const completedCheckpoints = { gate: 'success', software: 'success', browser: 'success', distribution: 'success' };

async function fresh(label) {
  await mkdir(testRoot, { recursive: true });
  return mkdtemp(resolve(testRoot, label + '-'));
}

function stage(root, name, code, deadlineMs = 5000) {
  return runStage({ root, stage: name, command: process.execPath, args: ['-e', code], deadlineMs, env });
}

test('media failure preserves logs, allows distribution, and fails mandatory aggregate', async () => {
  const root = await fresh('failure');
  const media = await stage(root, 'media', 'console.error("synthetic decode failure"); process.exitCode = 1;');
  assert.equal(media.status, 'FAIL');
  assert.equal(media.runAttempt, '2');
  assert.match(await readFile(resolve(root, 'media/stderr.log'), 'utf8'), /decode failure/);
  assert.equal((await stage(root, 'package', 'console.log("synthetic independent stage");')).status, 'PASS');
  const summary = await summarize({ root, expected: ['media', 'package'], env, checkpoints: completedCheckpoints });
  assert.equal(summary.verdict, 'FAIL');
  assert.deepEqual(summary.results, [{ stage: 'media', status: 'FAIL' }, { stage: 'package', status: 'PASS' }]);
});

test('deadline keeps early log and returns TIMEOUT', async () => {
  const root = await fresh('deadline');
  const result = await stage(root, 'media', 'console.log("captured before deadline"); setInterval(() => {}, 100);', 1000);
  assert.equal(result.status, 'TIMEOUT');
  assert.ok(result.elapsedMs >= 900 && result.elapsedMs < 5000);
  assert.match(await readFile(resolve(root, 'media/stdout.log'), 'utf8'), /before deadline/);
});

test('hard interruption receipt missing and output from another attempt never pass', async () => {
  const root = await fresh('interrupted');
  await stage(root, 'package', 'console.log("synthetic evidence");');
  await mkdir(resolve(root, 'media'));
  await writeFile(resolve(root, 'media/stdout.log'), 'partial bytes from interrupted child');
  const result = await summarize({ root, expected: ['media', 'package'], env: { ...env, GITHUB_RUN_ATTEMPT: '3' } });
  assert.deepEqual(result.results, [{ stage: 'media', status: 'UNRECOVERED' },
    { stage: 'package', status: 'INVALID_EVIDENCE', reason: 'stage or execution identity mismatch' }]);
  assert.equal(result.verdict, 'FAIL');
});

test('upload failure blocks PASS even when all stage processes succeed', async () => {
  const root = await fresh('archive-failure');
  await stage(root, 'media', '');
  const result = await summarize({ root, expected: ['media'], env, checkpoints: { ...completedCheckpoints, browser: 'failure' } });
  assert.equal(result.verdict, 'FAIL');
});

test('empty and partial checkpoint maps never pass after an otherwise valid stage', async () => {
  for (const checkpoints of [{}, { gate: 'success', software: 'success', browser: 'success' }]) {
    const root = await fresh('incomplete-checkpoints');
    await stage(root, 'media', '');
    const result = await summarize({ root, expected: ['media'], env, checkpoints });
    assert.equal(result.verdict, 'FAIL');
    assert.equal(result.checkpoints.distribution, 'UNRECOVERED');
  }
});

test('a PASS label with a nonzero exit code is rejected', async () => {
  const root = await fresh('result-tampering');
  const failed = await stage(root, 'media', 'process.exitCode = 19');
  await writeFile(resolve(root, 'media/status.json'), JSON.stringify({ ...failed, status: 'PASS' }));
  const result = await summarize({ root, expected: ['media'], env, checkpoints: completedCheckpoints });
  assert.equal(result.verdict, 'FAIL');
  assert.equal(result.results[0].status, 'INVALID_EVIDENCE');
});

test('PASS requires ordinary exit without interruption and a consistent finite timing window', async () => {
  const mutations = [
    { signal: 'SIGTERM' }, { terminationSignal: 'SIGINT' }, { elapsedMs: -1 },
    { endedAt: '2025-01-01T00:00:00.000Z' }, { deadlineMs: 10, effectiveDeadlineMs: 11 },
  ];
  for (const modification of mutations) {
    const root = await fresh('bad-pass-fields');
    const result = await stage(root, 'media', '');
    await writeFile(resolve(root, 'media/status.json'), JSON.stringify({ ...result, ...modification }));
    const aggregate = await summarize({ root, expected: ['media'], env, checkpoints: completedCheckpoints });
    assert.equal(aggregate.verdict, 'FAIL', JSON.stringify(modification));
    assert.equal(aggregate.results[0].status, 'INVALID_EVIDENCE');
  }
});

test('a PASS-shaped receipt without timing or with missing or changed raw logs is rejected', async () => {
  const controls = [
    ['no-timing', async (directory, result) => {
      const { startedAt, endedAt, elapsedMs, ...withoutTiming } = result;
      await writeFile(resolve(directory, 'status.json'), JSON.stringify(withoutTiming));
    }, /timing/],
    ['no-stdout', async directory => rename(resolve(directory, 'stdout.log'), resolve(directory, 'stdout-original.log')), /unreadable/],
    ['changed-stderr', async directory => writeFile(resolve(directory, 'stderr.log'), 'substituted'), /digest mismatch/],
    ['no-log-binding', async (directory, result) => {
      const { logs, ...withoutLogs } = result;
      await writeFile(resolve(directory, 'status.json'), JSON.stringify(withoutLogs));
    }, /digest mismatch/],
  ];
  for (const [label, alter, reason] of controls) {
    const root = await fresh(label);
    const result = await stage(root, 'media', 'console.log("captured"); console.error("original log");');
    await alter(resolve(root, 'media'), result);
    const aggregate = await summarize({ root, expected: ['media'], env, checkpoints: completedCheckpoints });
    assert.equal(aggregate.verdict, 'FAIL');
    assert.equal(aggregate.results[0].status, 'INVALID_EVIDENCE');
    assert.match(aggregate.results[0].reason, reason);
  }
});

test('test budget exhaustion leaves a nonpassing receipt and does not run a late stage', async () => {
  const root = await fresh('spent-budget');
  await stage(root, 'gate', '');
  const spent = { ...env, UKIYOE_TEST_BUDGET_MS: '1' };
  const result = await runStage({ root, stage: 'media', command: process.execPath,
    args: ['-e', 'console.log("must not run");'], deadlineMs: 5000, env: spent });
  assert.equal(result.status, 'SKIP_BUDGET');
  assert.equal(await readFile(resolve(root, 'media/stdout.log'), 'utf8'), '');
  assert.equal((await summarize({ root, expected: ['gate', 'media'], env: spent, checkpoints: completedCheckpoints })).verdict, 'FAIL');
});

test('positive control passes and stage retry cannot overwrite prior evidence', async () => {
  const root = await fresh('positive');
  await stage(root, 'media', 'console.log("original bytes");');
  await assert.rejects(stage(root, 'media', 'console.log("different bytes");'), { code: 'EEXIST' });
  assert.match(await readFile(resolve(root, 'media/stdout.log'), 'utf8'), /original bytes/);
  const result = await summarize({ root, expected: ['media'], env, checkpoints: completedCheckpoints });
  assert.equal(result.verdict, 'PASS');
});

test('workflow has a non-preempting manual queue, independent distribution and four recorded upload outcomes', async () => {
  const workflow = await readFile(new URL('../.github/workflows/ukiyoe-motion.yml', import.meta.url), 'utf8');
  assert.match(workflow, /on:\s+workflow_dispatch:/);
  assert.doesNotMatch(workflow, /(?:^|\n)\s+(?:push|pull_request):/);
  assert.match(workflow, /concurrency:\s+group: ukiyoe-motion-evidence\s+cancel-in-progress: false/);
  assert.match(workflow, /id: package\s+if: \$\{\{ !cancelled\(\) && steps\.dependencies\.outcome == 'success' \}\}/);
  for (const id of ['gate', 'software', 'browser', 'package']) {
    assert.ok(workflow.includes('steps.' + id + '_snapshot.outcome'), id);
  }
});

test('duplicate filter excludes only current run and requires a completed matching candidate', async () => {
  const gate = await readFile(new URL('./ukiyoe-ci-gate.sh', import.meta.url), 'utf8');
  assert.doesNotMatch(gate, /\.id\s*</);
  assert.match(gate, /\.id != \$GITHUB_RUN_ID/);
  assert.match(gate, /\.status == \\"completed\\"/);
  assert.match(gate, /validation \$EXPECTED_HEAD \$EXPECTED_TREE/);
});
