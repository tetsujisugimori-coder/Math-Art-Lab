import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const stages = ['gate', 'dependencies', 'unit', 'types', 'build', 'contracts', 'browsers', 'development',
  'production', 'media-controls', 'media', 'package', 'package-smoke'];
const checkpointNames = ['gate', 'software', 'browser', 'distribution'];
const emittedStatuses = ['PASS', 'FAIL', 'UNKNOWN', 'INTERRUPTED', 'TIMEOUT', 'SKIP_BUDGET'];

function metadata(env) {
  return {
    runId: env.GITHUB_RUN_ID ?? null, runAttempt: env.GITHUB_RUN_ATTEMPT ?? null,
    jobKey: env.GITHUB_JOB ?? null, workflowHead: env.GITHUB_SHA ?? null,
    sourceHead: env.EXPECTED_HEAD ?? null, sourceTree: env.EXPECTED_TREE ?? null,
  };
}

async function identifyLog(path) {
  const info = await lstat(path);
  if (!info.isFile()) throw Error('Stage log is not a regular file');
  const hash = createHash('sha256');
  let size = 0;
  for await (const bytes of createReadStream(path)) {
    hash.update(bytes);
    size += bytes.length;
  }
  if (info.size !== size) throw Error('Stage log changed during readback');
  return { size, sha256: hash.digest('hex') };
}

async function identifyLogs(directory) {
  const [stdout, stderr] = await Promise.all(['stdout.log', 'stderr.log']
    .map(name => identifyLog(resolve(directory, name))));
  return { stdout, stderr };
}

export async function runStage({ root, stage, command, args, deadlineMs, env = process.env }) {
  if (!stages.includes(stage) || !command || !Number.isSafeInteger(deadlineMs) || deadlineMs <= 0 || deadlineMs > 720000) {
    throw Error('Invalid stage command or finite deadline');
  }
  await mkdir(root, { recursive: true });
  const directory = resolve(root, stage);
  // One directory per stage and job attempt. Preserve prior partial attempts.
  await mkdir(directory);
  const startedAt = new Date().toISOString();
  const started = performance.now();
  let effectiveDeadlineMs = deadlineMs;
  if (stage !== 'gate' && env.UKIYOE_TEST_BUDGET_MS !== undefined) {
    const budget = Number(env.UKIYOE_TEST_BUDGET_MS);
    const gate = JSON.parse(await readFile(resolve(root, 'gate/status.json'), 'utf8'));
    const budgetEnds = Date.parse(gate.startedAt) + budget;
    if (!Number.isSafeInteger(budget) || budget <= 0 || !Number.isFinite(budgetEnds)) throw Error('Invalid evidence budget');
    effectiveDeadlineMs = Math.min(deadlineMs, Math.max(0, budgetEnds - Date.now()));
  }
  const stdout = await open(resolve(directory, 'stdout.log'), 'wx');
  let stderr;
  let details;
  try {
    stderr = await open(resolve(directory, 'stderr.log'), 'wx');
    details = effectiveDeadlineMs === 0 ? { status: 'SKIP_BUDGET', code: null, signal: null } : await new Promise(done => {
      let timedOut = false;
      let terminationSignal;
      let killTimer;
      let finished = false;
      const child = spawn(command, args, {
        env, stdio: ['ignore', stdout.fd, stderr.fd], detached: process.platform !== 'win32', windowsHide: true,
      });
      function stop(signal) {
        try {
          if (process.platform === 'win32') child.kill(signal);
          else if (child.pid) process.kill(-child.pid, signal);
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
        }
      }
      function terminate() {
        stop('SIGTERM');
        killTimer ??= setTimeout(() => stop('SIGKILL'), 2000);
      }
      const timer = setTimeout(() => { timedOut = true; terminate(); }, effectiveDeadlineMs);
      const onInterrupt = () => { terminationSignal = 'SIGINT'; terminate(); };
      const onTerminate = () => { terminationSignal = 'SIGTERM'; terminate(); };
      function finish(result) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        clearTimeout(killTimer);
        if (process.platform !== 'win32' && (timedOut || terminationSignal)) stop('SIGKILL');
        process.off('SIGINT', onInterrupt);
        process.off('SIGTERM', onTerminate);
        done(result);
      }
      process.on('SIGINT', onInterrupt);
      process.on('SIGTERM', onTerminate);
      child.once('error', error => finish({ status: 'UNKNOWN', code: null, signal: null, error: error.code ?? error.message }));
      child.once('close', (code, signal) => {
        const status = timedOut ? 'TIMEOUT' : terminationSignal ? 'INTERRUPTED' :
          signal || code === null ? 'UNKNOWN' : code === 0 ? 'PASS' : 'FAIL';
        finish({ status, code, signal, terminationSignal: terminationSignal ?? null });
      });
    });
  } finally {
    await Promise.all([stdout.close(), stderr?.close()]);
  }
  const result = { stage, ...metadata(env), command: [command, ...args], deadlineMs, effectiveDeadlineMs, startedAt,
    endedAt: new Date().toISOString(), elapsedMs: Math.round(performance.now() - started), ...details,
    logs: await identifyLogs(directory) };
  await writeFile(resolve(directory, 'status.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  return result;
}

function validTiming(record) {
  const from = Date.parse(record.startedAt), to = Date.parse(record.endedAt);
  return Number.isFinite(from) && Number.isFinite(to) && to >= from &&
    new Date(from).toISOString() === record.startedAt && new Date(to).toISOString() === record.endedAt &&
    Number.isSafeInteger(record.elapsedMs) && record.elapsedMs >= 0 &&
    Number.isSafeInteger(record.deadlineMs) && record.deadlineMs > 0 &&
    Number.isSafeInteger(record.effectiveDeadlineMs) && record.effectiveDeadlineMs >= 0 &&
    record.effectiveDeadlineMs <= record.deadlineMs;
}

async function auditStage(root, stage, source) {
  const directory = resolve(root, stage);
  let evidence;
  try {
    evidence = JSON.parse(await readFile(resolve(directory, 'status.json'), 'utf8'));
  } catch (error) {
    return error.code === 'ENOENT' ? { stage, status: 'UNRECOVERED' } :
      { stage, status: 'INVALID_EVIDENCE', reason: 'status receipt unreadable' };
  }
  if (!evidence || evidence.stage !== stage || !Object.entries(source).every(([key, value]) => evidence[key] === value)) {
    return { stage, status: 'INVALID_EVIDENCE', reason: 'stage or execution identity mismatch' };
  }
  if (!validTiming(evidence) || !emittedStatuses.includes(evidence.status) ||
      !Array.isArray(evidence.command) || evidence.command.length === 0 ||
      !evidence.command.every(part => typeof part === 'string')) {
    return { stage, status: 'INVALID_EVIDENCE', reason: 'missing or malformed timing, command, or status' };
  }
  if (evidence.status === 'PASS' && (evidence.code !== 0 || evidence.signal !== null ||
      evidence.terminationSignal !== null || evidence.effectiveDeadlineMs === 0)) {
    return { stage, status: 'INVALID_EVIDENCE', reason: 'PASS disagrees with process outcome' };
  }
  let logs;
  try {
    logs = await identifyLogs(directory);
  } catch {
    return { stage, status: 'INVALID_EVIDENCE', reason: 'stdout or stderr unreadable' };
  }
  for (const [name, actual] of Object.entries(logs)) {
    const declared = evidence.logs?.[name];
    if (actual.size !== declared?.size || actual.sha256 !== declared?.sha256) {
      return { stage, status: 'INVALID_EVIDENCE', reason: name + ' size or digest mismatch' };
    }
  }
  return { stage, status: evidence.status };
}

export async function summarize({ root, expected = stages, env = process.env, checkpoints = {} }) {
  const source = metadata(env);
  const results = [];
  for (const stage of expected) {
    results.push(await auditStage(root, stage, source));
  }
  const recordedCheckpoints = Object.fromEntries(checkpointNames.map(name => [name,
    checkpoints && Object.hasOwn(checkpoints, name) ? checkpoints[name] : 'UNRECOVERED']));
  const pass = results.length > 0 && results.every(row => row.status === 'PASS') &&
    Object.values(recordedCheckpoints).every(outcome => outcome === 'success');
  const result = { ...source, results, checkpoints: recordedCheckpoints, verdict: pass ? 'PASS' : 'FAIL' };
  await mkdir(root, { recursive: true });
  await writeFile(resolve(root, 'aggregate.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [action, stage, deadline, command, ...args] = process.argv.slice(2);
  const root = process.env.UKIYOE_EVIDENCE_ROOT ?? 'test-results/ukiyoe-ci';
  const result = action === 'run'
    ? await runStage({ root, stage, deadlineMs: Number(deadline), command, args })
    : action === 'summary'
      ? await summarize({ root, checkpoints: JSON.parse(process.env.UKIYOE_CHECKPOINTS ?? '{}') })
      : null;
  if (!result) throw Error('Expected run or summary');
  console.log(JSON.stringify(result));
  process.exitCode = (result.status ?? result.verdict) === 'PASS' ? 0 : 1;
}
