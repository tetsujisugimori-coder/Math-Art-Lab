import { download } from './records.mjs';

const el = id => document.getElementById(id);

function banner(message) {
  el('device-status').textContent = message;
}

function onFile(id, callback, onError = () => {}, onBegin = () => {}) {
  let request = 0;
  el(id).addEventListener('change', async event => {
    const input = event.currentTarget;
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const selection = ++request;
    onBegin();
    try {
      if (file.size > 400_000) throw new RangeError('ファイルは400 kB以内です。');
      const parsed = JSON.parse(await file.text());
      if (selection === request) callback(parsed);
    } catch (error) {
      if (selection === request) {
        onError();
        banner('JSONを読み込めません。' + error.message);
      }
    }
  });
}

export function initDevice() {
  let manifest = null;
  let candidateManifest = null;
  let zipVerification = null;
  let verificationRun = 0;
  const identity = () => manifest;
  let pin = null;
  try { pin = JSON.parse(el('edition-pin').textContent); } catch { /* development UI remains usable */ }
  import('../ukiyoe-motion/edition.mjs').then(module => {
    const { classifyTicket, deviceChecks, loadTickets, matchManifest, recordId, saveTicket, statuses, ticketSchema,
      validPin, verifyManifestDigest } = module;
    if (!deviceChecks || !verifyManifestDigest) throw new Error('共通試験の項目定義を利用できません。');
    const checkIds = Object.keys(deviceChecks);
    const pinned = validPin(pin);
    el('device-edition').textContent = pinned ? '配布版 ' + pin.editionId + ' · 試験仕様 ' + pin.testSpec +
      ' · HEAD ' + pin.head + ' · tree ' + pin.tree : 'この開発表示の配布版は未固定です。実機試験の状態は NOT_TESTED です。';
    el('device-fields').replaceChildren(...Object.entries(deviceChecks).map(([name, title]) => {
      const input = document.createElement('select');
      input.name = name;
      input.replaceChildren(...statuses.map(status => new Option(status, status)));
      const label = document.createElement('label');
      label.append(title, input);
      return label;
    }));

    function storage() {
      try { return window.localStorage; } catch { return null; }
    }

    function refresh() {
      const history = loadTickets(storage());
      const matching = history.records.filter(record => classifyTicket(record, pin, manifest, checkIds).status === 'MATCH');
      const withProof = matching.filter(record =>
        ['browser-file-sha256', 'operator-provided-sha256'].includes(record.zipVerification?.method) &&
        verifyManifestDigest(manifest, record.zipVerification).status === 'MATCH');
      el('device-history').textContent = history.status === 'AVAILABLE'
        ? '端末の保存済み試験票 ' + history.records.length + '件。この配布版と照合できた試験票 ' + matching.length +
          '件。ZIP照合の来歴付き ' + withProof.length + '件。'
        : 'このブラウザーの保存領域を読み込めません。';
    }
    function clearVerification() {
      verificationRun++;
      manifest = null;
      zipVerification = null;
    }
    function parseManifest(candidate) {
      const result = matchManifest(pin, candidate);
      candidateManifest = result.status === 'MATCH' ? candidate : null;
      banner(result.status === 'MATCH'
        ? '外部目録と展示の固定版が一致しました。続けて配布ZIPのSHA-256とバイト数を照合してください。'
        : '配布版との照合結果 ' + result.status + ' / ' + result.reason + '。');
      refresh();
    }
    function observeZip(observed, method) {
      if (!candidateManifest) {
        banner('先に配布ZIPの外部目録を開いてください。');
        refresh();
        return;
      }
      const result = verifyManifestDigest(candidateManifest, observed);
      if (result.status === 'MATCH') {
        manifest = candidateManifest;
        zipVerification = { method, ...observed, verifiedAt: new Date().toISOString() };
        banner(method === 'browser-file-sha256'
          ? '選択したZIPの全バイトから計算したSHA-256とバイト数が一致しました。'
          : '利用者が入力したPCの計算値と外部目録が一致しました。');
      } else {
        banner('配布ZIPの照合結果 ' + result.status + ' / ' + result.reason + '。');
      }
      refresh();
    }
    onFile('device-manifest', parseManifest, () => refresh(), () => {
      clearVerification();
      candidateManifest = null;
      refresh();
    });
    const subtle = globalThis.crypto?.subtle;
    const zipInput = el('device-zip');
    zipInput.disabled = !subtle;
    el('device-zip-mode').textContent = subtle
      ? 'ZIPを選ぶと、このブラウザーがSHA-256とバイト数を計算します。PCで別途計算した値も記録できます。'
      : 'この接続ではブラウザーでSHA-256を計算できません。PCでZIPを計算し、SHA-256とバイト数を入力してください。';
    zipInput.addEventListener('change', async event => {
      const input = event.currentTarget;
      const file = input.files[0];
      input.value = '';
      if (!file || !subtle) return;
      clearVerification();
      const checkingRun = verificationRun;
      if (!candidateManifest) {
        banner('先に配布ZIPの外部目録を開いてください。');
        refresh();
        return;
      }
      if (file.size !== candidateManifest.zipBytes) {
        banner('選択したZIPと外部目録のバイト数が一致しません。');
        refresh();
        return;
      }
      if (file.size > 128 * 1024 * 1024) {
        banner('この画面の計算上限は128 MiBです。PCで計算した値を入力してください。');
        refresh();
        return;
      }
      banner('選択したZIPのSHA-256を計算中です。');
      refresh();
      try {
        const hashed = await subtle.digest('SHA-256', await file.arrayBuffer());
        const zipSha256 = Array.from(new Uint8Array(hashed), byte => byte.toString(16).padStart(2, '0')).join('');
        if (checkingRun === verificationRun) observeZip({ zipSha256, zipBytes: file.size }, 'browser-file-sha256');
      } catch {
        if (checkingRun === verificationRun) banner('ZIPを読み込めません。PCで計算した値を入力してください。');
      }
    });
    el('device-manual-zip').addEventListener('submit', event => {
      event.preventDefault();
      clearVerification();
      const data = new FormData(event.currentTarget);
      observeZip({ zipSha256: data.get('sha').trim().toLowerCase(), zipBytes: Number(data.get('bytes')) },
        'operator-provided-sha256');
    });
    onFile('device-import', candidate => {
      const result = classifyTicket(candidate, pin, manifest, checkIds);
      const stored = result.status === 'MATCH' ? saveTicket(storage(), candidate) : result.status + ' / ' + result.reason;
      const hasProof = ['browser-file-sha256', 'operator-provided-sha256'].includes(candidate?.zipVerification?.method) &&
        verifyManifestDigest(manifest, candidate.zipVerification).status === 'MATCH';
      banner('試験票の照合結果 ' + stored + '。' +
        (result.status === 'MATCH' && !hasProof ? '読込票にZIP照合の来歴がありません。' : ''));
      refresh();
    });
    el('device-form').addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const device = ['model', 'os', 'browser'].map(key => data.get(key).trim());
      if (device.some(value => !value)) {
        banner('端末・iOS・Safariの情報を入力してください。');
        return;
      }
      const record = {
        schemaVersion: ticketSchema, recordId: recordId(), when: new Date().toISOString(),
        environment: device.join(' / '), observations: data.get('observations'),
        edition: manifest, zipVerification,
        results: Object.fromEntries(checkIds.map(key => [key, data.get(key)])),
      };
      const result = classifyTicket(record, pin, manifest, checkIds);
      const stored = result.status === 'MATCH' ? saveTicket(storage(), record) : 'UNBOUND';
      download(JSON.stringify(record, null, 2), 'ukiyoe-iphone-' + record.recordId + '.json', 'application/json');
      banner(stored === 'SAVED' ? '対象版と照合して端末に保存しました。JSONも出力しました。'
        : 'JSONを出力しました。端末保存の結果 ' + stored + '。');
      refresh();
    });
    window.addEventListener('storage', refresh);
    refresh();
  }).catch(() => {
    el('device-edition').textContent = '共通試験票モジュールを読み込めません。開発表示の状態は NOT_TESTED です。';
    el('device-form').hidden = true;
    el('device-manual-zip').hidden = true;
    for (const id of ['device-manifest', 'device-import', 'device-zip']) el(id).disabled = true;
  });
  return identity;
}
