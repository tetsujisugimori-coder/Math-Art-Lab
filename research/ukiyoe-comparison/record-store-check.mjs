import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright';
import { startPreview } from './server.mjs';

const destination = process.argv[2];
if (!destination) throw new Error('Provide a new directory for the browser report and isolated profiles.');
await mkdir(destination, { recursive: false });
const server = await startPreview();
const report = { generatedAt: new Date().toISOString(), node: process.version, platform: process.platform, engines: {} };

async function pageAt(context) {
  const page = await context.newPage();
  await page.goto(server.galleryUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    const { createRecordStore, recordStore, joinRecords, legacyRecords, recordDatabase } = await import('./record-store.mjs');
    globalThis.lab = { createRecordStore, recordStore, joinRecords, legacyRecords, recordDatabase };
    await recordStore.read('evaluation');
  });
  return page;
}

async function trySave(page, kind, ...records) {
  return page.evaluate(async ({ kind, records }) => {
    try {
      const legacy = lab.joinRecords(kind, [], lab.legacyRecords(kind));
      return await lab.recordStore.save(kind, records, legacy);
    } catch (error) { return error.name; }
  }, { kind, records });
}

async function begin(page, kind, record) {
  await page.evaluate(({ kind, record }) => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    globalThis.releaseWrite = release;
    globalThis.finishedWrite = gate.then(async () => {
      try { return await lab.recordStore.save(kind, [record]); }
      catch (error) { return error.name; }
    });
  }, { kind, record });
}

async function barrierRace(a, b, kind, left, right) {
  await Promise.all([begin(a, kind, left), begin(b, kind, right)]);
  await Promise.all([a.evaluate(() => releaseWrite()), b.evaluate(() => releaseWrite())]);
  return Promise.all([a.evaluate(() => finishedWrite), b.evaluate(() => finishedWrite)]);
}

async function observeRead(page, kind) {
  return page.evaluate(kind => lab.recordStore.read(kind), kind);
}

async function check(profile, engine, name, result) {
  const first = await engine.launchPersistentContext(profile);
  const same = { id: 'same', message: 'duplicate' };
  const device = { recordId: 'same', observations: 'device separate' };
  try {
    const a = await pageAt(first);
    const b = await pageAt(first);
    const oldKey = 'math-art-lab/ukiyoe/evaluation/2/old-case';
    const oldSnapshot = await Promise.all([a, b].map(page => page.evaluate(key => {
      globalThis.oldRead = localStorage.getItem(key);
      return oldRead;
    }, oldKey)));
    assert.deepEqual(oldSnapshot, [null, null]);
    const oldReports = [];
    // Pause both former getItem -> setItem paths after the read, then let
    // each finish and report its immediate readback before observing again.
    for (const [page, notes] of [[a, 'first value'], [b, 'second value']]) {
      oldReports.push(await page.evaluate(({ key, notes }) => {
        if (oldRead !== null) throw new Error('Expected empty read before the barrier.');
        const payload = JSON.stringify({ id: 'old-case', notes });
        localStorage.setItem(key, payload);
        return localStorage.getItem(key) === payload;
      }, { key: oldKey, notes }));
    }
    assert.deepEqual(oldReports, [true, true]);
    const oldObserver = await pageAt(first);
    const observedAfter = await Promise.all([a, b, oldObserver].map(page => page.evaluate(key =>
      JSON.parse(localStorage.getItem(key))?.notes ?? null, oldKey)));
    result.oldLocalStorage = { bothReadEmpty: true, bothReportedSaved: true, observedAfter,
      differentReadersDisagree: new Set(observedAfter).size > 1, instrumentedBarrier: true };
    await oldObserver.close();

    const sameWrites = await barrierRace(a, b, 'evaluation', same, { message: same.message, id: same.id });
    assert.deepEqual(sameWrites.map(value => value.added).sort(), [0, 1]);
    const conflicting = await barrierRace(a, b, 'evaluation', { id: 'conflict', notes: 'first' }, { id: 'conflict', notes: 'second' });
    assert.equal(conflicting.filter(value => value === 'RecordConflict').length, 1);
    const persisted = (await observeRead(a, 'evaluation')).find(record => record.id === 'conflict');
    assert.equal(await trySave(b, 'evaluation', { id: 'conflict', notes: 'stale retry' }), 'RecordConflict');
    assert.equal((await observeRead(a, 'evaluation')).find(record => record.id === 'conflict').notes, persisted.notes);
    const different = await barrierRace(a, b, 'evaluation', { id: 'one' }, { id: 'two' });
    assert.deepEqual(different.map(value => value.added), [1, 1]);
    result.evaluation = { sameWrites, conflicting, different, staleRetry: 'RecordConflict' };

    const deviceSame = await barrierRace(a, b, 'device', device, { ...device });
    assert.deepEqual(deviceSame.map(value => value.added).sort(), [0, 1]);
    const deviceDifferent = await barrierRace(a, b, 'device', { ...device, observations: 'new version' }, { recordId: 'distinct' });
    assert.equal(deviceDifferent[0], 'RecordConflict');
    assert.equal(deviceDifferent[1].added, 1);
    result.device = { deviceSame, deviceDifferent, retained: (await observeRead(a, 'device')).length };
    const newRubric = { id: same.id, rubric: 'fourth-version', scores: { mathematics: null } };
    assert.equal((await trySave(b, 'evaluation-fourth', newRubric)).added, 1);
    assert.deepEqual(await observeRead(a, 'evaluation-fourth'), [newRubric]);
    assert.deepEqual((await observeRead(a, 'evaluation')).find(record => record.id === same.id), same);
    result.fourthRubricIsolated = true;

    assert.equal(await trySave(b, 'evaluation', { id: 'earlier-in-batch' }, { ...same, message: 'different' }), 'RecordConflict');
    assert.equal((await observeRead(a, 'evaluation')).some(record => record.id === 'earlier-in-batch'), false);
    const quota = await b.evaluate(async () => {
      const originalAdd = IDBObjectStore.prototype.add;
      let calls = 0;
      IDBObjectStore.prototype.add = function add(...args) {
        if (++calls === 2) throw new DOMException('injected after the first write', 'QuotaExceededError');
        return originalAdd.apply(this, args);
      };
      try { await lab.recordStore.save('evaluation', [{ id: 'before-quota' }, { id: 'quota' }]); }
      catch (error) { return error.name; }
      finally { IDBObjectStore.prototype.add = originalAdd; }
    });
    assert.equal(quota, 'QuotaExceededError');
    assert.equal((await observeRead(a, 'evaluation')).some(record => record.id === 'before-quota'), false);
    const denied = await b.evaluate(async () => {
      try { await lab.createRecordStore({ open() { throw new DOMException('injected', 'SecurityError'); } }).save('device', [{ recordId: 'denied' }]); }
      catch (error) { return error.name; }
    });
    assert.equal(denied, 'SecurityError');
    result.faults = { entireBatchRolledBackOnCollision: true, quota, entireBatchRolledBackOnQuota: true, denied };

    // Keep a native transaction uncommitted after its first write. Closing
    // its tab must not turn a successful request into a committed record.
    const uncommitted = await first.newPage();
    await uncommitted.goto(server.galleryUrl, { waitUntil: 'domcontentloaded' });
    await uncommitted.evaluate(async () => {
      const { recordDatabase } = await import('./record-store.mjs');
      await new Promise((resolve, reject) => {
        const opened = indexedDB.open(recordDatabase, 1);
        opened.onerror = () => reject(opened.error);
        opened.onsuccess = () => {
          const transaction = opened.result.transaction('records', 'readwrite');
          const store = transaction.objectStore('records');
          const write = store.add({ kind: 'device', id: 'uncommitted', payload: '{"recordId":"uncommitted"}' });
          write.onerror = () => reject(write.error);
          write.onsuccess = () => {
            const hold = () => { store.get(['device', 'uncommitted']).onsuccess = hold; };
            hold();
            resolve();
          };
        };
      });
    });
    const blockedRead = observeRead(a, 'device');
    await uncommitted.close();
    assert.equal((await blockedRead).some(record => record.recordId === 'uncommitted'), false);
    result.faults.closedTabAbortedUncommittedRequest = true;

    const legacy = await a.evaluate(async () => {
      const key = 'math-art-lab-ukiyoe-reviews-v1';
      const source = '[{"axis1":2, "axis15":4}]';
      localStorage.setItem(key, source);
      const imported = lab.legacyRecords('evaluation');
      const initial = await lab.recordStore.read('evaluation');
      const legacyView = lab.joinRecords('evaluation', initial, imported);
      const text = JSON.stringify(initial);
      const replay = await lab.recordStore.save('evaluation', JSON.parse(text));
      return { keptByteText: imported.originals.find(entry => entry.key === key).payload === source &&
        localStorage.getItem(key) === source, currentRows: legacyView.records.length, replay };
    });
    assert.equal(legacy.keptByteText, true);
    assert.equal(legacy.replay.added, 0);
    result.legacyAndJson = legacy;
    result.beforeClose = { evaluation: await observeRead(a, 'evaluation'), device: await observeRead(a, 'device') };
  } finally { await first.close(); }

  const reopened = await engine.launchPersistentContext(profile);
  try {
    const page = await pageAt(reopened);
    assert.deepEqual(await observeRead(page, 'evaluation'), result.beforeClose.evaluation);
    assert.deepEqual(await observeRead(page, 'device'), result.beforeClose.device);
    result.cleanBrowserRestart = true;
  } finally { await reopened.close(); }
  const clean = await engine.launch();
  try {
    const page = await pageAt(await clean.newContext());
    for (const kind of ['evaluation', 'device']) {
      assert.equal((await observeRead(page, kind)).length, 0);
      const fixture = JSON.parse(JSON.stringify(result.beforeClose[kind]));
      assert.equal((await trySave(page, kind, ...fixture)).added, fixture.length);
      assert.deepEqual(await observeRead(page, kind), result.beforeClose[kind]);
    }
    result.clearProfileJsonRestore = true;
    result.status = 'PASS';
    console.log(name + ': controlled comparisons passed');
  } finally { await clean.close(); }
}

try {
  for (const [name, engine] of Object.entries({ chromium, webkit })) {
    const result = {};
    report.engines[name] = result;
    try { await check(join(destination, name + '-profile'), engine, name, result); }
    catch (error) { result.status = 'FAIL'; result.failure = error.stack; process.exitCode = 1; }
  }
} finally {
  await server.close();
  await writeFile(join(destination, 'record-store-report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
}
