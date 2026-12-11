export const recordDatabase = 'math-art-lab-ukiyoe-records';
const storeName = 'records';
const channelName = recordDatabase + '/commit';
const idFields = { evaluation: 'id', 'evaluation-fourth': 'id', device: 'recordId' };
const legacyKeys = {
  evaluation: 'math-art-lab/ukiyoe/evaluation/2/',
  device: 'math-art-lab-ukiyoe-device-v2:',
};
const oldEvaluationKey = /^math-art-lab-ukiyoe-reviews-v[12](?::.*)?$/;

function canonical(value) {
  if (value === null || ['boolean', 'number', 'string'].includes(typeof value)) {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new TypeError('Invalid record number.');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (Object.getPrototypeOf(value ?? {}) === Object.prototype && value !== undefined) {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  }
  throw new TypeError('Record must contain JSON values.');
}

function idField(kind) {
  if (!Object.hasOwn(idFields, kind)) throw new TypeError('Unknown record kind.');
  return idFields[kind];
}

function recordEntry(kind, record) {
  const id = record?.[idField(kind)];
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(id)) throw new TypeError('Invalid record ID.');
  return { kind, id, payload: canonical(record) };
}

function collision() {
  return new DOMException('同じIDの原票に別の内容があるため、変更を確定しませんでした。', 'RecordConflict');
}

function boundEntries(kind, records) {
  const entries = new Map();
  for (const record of records) {
    const entry = recordEntry(kind, record);
    if (entries.has(entry.id) && entries.get(entry.id).payload !== entry.payload) throw collision();
    entries.set(entry.id, entry);
  }
  return [...entries.values()];
}

// The legacy stores remain readable by the previous edition. Conflicting
// payloads are visible as conflicts, and their IDs are never reused by import.
export function joinRecords(kind, durable, legacy) {
  const records = new Map();
  const conflicts = new Set(legacy.conflicts ?? []);
  let invalid = legacy.invalid ?? 0;
  for (const record of [...durable, ...legacy.records]) {
    let entry;
    try { entry = recordEntry(kind, record); }
    catch { invalid++; continue; }
    const previous = records.get(entry.id);
    if (previous && previous.payload !== entry.payload) conflicts.add(entry.id);
    if (!previous) records.set(entry.id, { payload: entry.payload, record });
  }
  return {
    records: [...records.entries()].filter(([id]) => !conflicts.has(id)).map(([, value]) => value.record),
    conflicts: [...conflicts],
    invalid,
  };
}

export function legacyRecords(kind, storage = globalThis.localStorage) {
  const records = [];
  const originals = [];
  const prefix = legacyKeys[kind];
  if (kind === 'evaluation-fourth') return { records, originals, invalid: 0 };
  let invalid = 0;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key) continue;
    if (!key.startsWith(prefix)) {
      if (kind === 'evaluation' && oldEvaluationKey.test(key)) originals.push({ key, payload: storage.getItem(key) });
      continue;
    }
    const payload = storage.getItem(key);
    originals.push({ key, payload });
    try {
      const record = JSON.parse(payload);
      const entry = recordEntry(kind, record);
      if (entry.id !== key.slice(prefix.length).split(':')[0]) throw new TypeError('ID does not match key.');
      records.push(record);
    } catch { invalid++; }
  }
  return { records, originals, invalid };
}

function open(factory) {
  return new Promise((resolve, reject) => {
    const connecting = factory.open(recordDatabase, 1);
    function fail(error) {
      clearTimeout(deadline);
      connecting.onsuccess = () => connecting.result.close();
      reject(error);
    }
    const deadline = setTimeout(() => fail(new DOMException('保存領域の応答を待つ時間を超えました。', 'TimeoutError')), 5000);
    connecting.onupgradeneeded = () => {
      const database = connecting.result;
      const records = database.createObjectStore(storeName, { keyPath: ['kind', 'id'] });
      records.createIndex('kind', 'kind');
    };
    connecting.onerror = () => fail(connecting.error);
    connecting.onblocked = () => fail(new DOMException('別の画面が保存領域を使用しています。', 'InvalidStateError'));
    connecting.onsuccess = () => {
      clearTimeout(deadline);
      const database = connecting.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

async function transact(factory, mode, operate) {
  const database = await open(factory);
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      let result;
      let failure;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(failure ?? transaction.error ?? new DOMException('保存処理が中断されました。', 'AbortError'));
      operate(transaction.objectStore(storeName), value => { result = value; }, error => {
        failure = error;
        transaction.abort();
      });
    });
  } finally {
    database.close();
  }
}

export function createRecordStore(factory) {
  const indexed = () => factory ?? globalThis.indexedDB;
  return {
    async read(kind) {
      idField(kind);
      return transact(indexed(), 'readonly', (store, result, abort) => {
        const request = store.index('kind').getAll(kind);
        request.onsuccess = () => {
          try {
            const records = request.result.map(entry => {
              const payload = JSON.parse(entry.payload);
              const expected = recordEntry(kind, payload);
              if (entry.id !== expected.id || entry.payload !== expected.payload) throw new Error('原票IDと保存キーが一致しません。');
              return payload;
            });
            result(records);
          }
          catch (error) { abort(error); }
        };
      });
    },
    async save(kind, records, legacy = { records: [], conflicts: [] }) {
      idField(kind);
      const entries = boundEntries(kind, records);
      const legacyEntries = new Map(legacy.records.filter(Boolean).map(record => {
        const entry = recordEntry(kind, record);
        return [entry.id, entry.payload];
      }));
      for (const entry of entries) {
        const previous = legacyEntries.get(entry.id);
        if (legacy.conflicts?.includes(entry.id) || (previous !== undefined && previous !== entry.payload)) throw collision();
      }

      let added = 0;
      await transact(indexed(), 'readwrite', (store, result, abort) => {
        function next(index) {
          const entry = entries[index];
          if (!entry) { result(); return; }
          const request = store.get([kind, entry.id]);
          request.onsuccess = () => {
            try {
              const previous = request.result?.payload;
              if (previous !== undefined) {
                if (previous !== entry.payload) abort(collision());
                else next(index + 1);
                return;
              }
              if (legacyEntries.has(entry.id)) { next(index + 1); return; }
              const write = store.add(entry);
              write.onsuccess = () => {
                const readback = store.get([kind, entry.id]);
                readback.onsuccess = () => {
                  if (readback.result?.payload !== entry.payload) abort(new Error('保存処理の読戻しが一致しません。'));
                  else { added++; next(index + 1); }
                };
              };
            } catch (error) { abort(error); }
          };
        }
        next(0);
      });
      return { added, existing: entries.length - added };
    },
  };
}

export const recordStore = createRecordStore();

let channel;
try { if (typeof window !== 'undefined') channel = new BroadcastChannel(channelName); }
catch { /* Commit checks do not depend on notification support. */ }

export function recordCommitted(kind) {
  channel?.postMessage(kind);
}

export function followRecordChanges(kind, refresh) {
  channel?.addEventListener('message', event => { if (event.data === kind) refresh(); });
  window.addEventListener('focus', refresh);
  window.addEventListener('storage', refresh);
}
