import { classifyTicket, deviceChecks as checks, loadTickets, matchManifest, recordId, saveTicket, statuses,
  ticketSchema, verifyManifestDigest } from './edition.mjs';

const axes = [
  ['数学', '正確性・簡潔さ・独創性・数式の面白さ'],
  ['絵画', '構図・色彩・輪郭・余白・識別しやすさ'],
  ['映像', '動き・間・緩急・時間構成・場面転換'],
  ['演出', '質感・照明・カメラ・奥行き・雰囲気'],
  ['技術', '性能・互換性・再現性・操作性'],
  ['個人的嗜好', '好み・印象・再鑑賞意向'],
];
const checkIds = Object.keys(checks);
const reviewPrefix = 'math-art-lab-ukiyoe-reviews-v2:';
const legacyReviewKey = 'math-art-lab-ukiyoe-reviews-v1';
const reviewSpec = 'ukiyoe-art-review/2';
const $ = id => document.getElementById(id);

function choice(label, name, values) {
  const wrapper = document.createElement('label');
  const select = document.createElement('select');
  select.name = name;
  select.replaceChildren(...values.map(([label, value]) => new Option(label, value)));
  wrapper.append(label, select);
  return wrapper;
}
export function download(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvCell(value) {
  let literal = String(value ?? '');
  if (/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(literal)) literal = "'" + literal;
  return '"' + literal.replaceAll('"', '""') + '"';
}
function readSelection(event, accept, failure) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  if (file.size > 4_000_000) { failure('ファイルは4 MB以内です。'); return; }
  file.text().then(text => accept(JSON.parse(text))).catch(() => failure('JSONの形式を確認してください。'));
}
const message = (id, content) => { $(id).textContent = content; };
function getStorage() {
  try { return localStorage; } catch { return null; }
}

function bindReviews(snapshot, edition) {
  const records = new Map();
  let legacy = null;
  const storage = getStorage();
  function load() {
    try {
      legacy = JSON.parse(storage.getItem(legacyReviewKey) ?? 'null');
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (!key?.startsWith(reviewPrefix)) continue;
        try {
          const record = JSON.parse(storage.getItem(key));
          if (record?.recordId === key.slice(reviewPrefix.length)) records.set(record.recordId, record);
        } catch { /* Invalid records remain in storage for recovery. */ }
      }
    } catch { /* The current records remain available for JSON export. */ }
  }
  load();
  const scores = [['未評価',''], ['1 弱い',1], ['2 控えめ',2], ['3 十分',3], ['4 強い',4], ['5 とても強い',5]];
  $('rubric').replaceChildren(...axes.map(([name, description], index) => choice(name + '　' + description, 'axis-' + index, scores)));
  function store(entry) {
    if (records.has(entry.recordId) && JSON.stringify(records.get(entry.recordId)) !== JSON.stringify(entry)) return false;
    records.set(entry.recordId, entry);
    try {
      const key = reviewPrefix + entry.recordId;
      const value = JSON.stringify(entry);
      const previous = storage.getItem(key);
      if (previous !== null && previous !== value) return false;
      storage.setItem(key, value);
      return true;
    } catch { return false; }
  }
  $('evaluation-form').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const ratings = Object.fromEntries(axes.map(([name], index) => {
      const raw = data.get('axis-' + index);
      return [name, raw === '' ? null : Number(raw)];
    }));
    const comment = String(data.get('comment')).trim();
    const unevaluated = Object.keys(ratings).filter(name => ratings[name] === null);
    if (!comment && unevaluated.length === axes.length) {
      message('evaluation-status', '評価点または感想を入力してください。');
      return;
    }
    try {
      const settings = snapshot(String(data.get('work')), data.get('mode'));
      const entry = { recordId: recordId(), reviewSpec, date: new Date().toISOString(), edition: edition(),
        settings, purpose: data.get('purpose'), evaluator: data.get('evaluator'), comparisonMode: data.get('comparisonMode'),
        comparison: data.get('comparison'), comment, ratings, unevaluated };
      message('evaluation-status', store(entry) ? records.size + '件を端末に記録しました。' :
        '端末への保存を確認できません。評価 JSONを保存してください。');
    } catch (error) {
      message('evaluation-status', error.message);
    }
  });
  $('eval-import').addEventListener('change', event => readSelection(event, file => {
    const items = file?.format === reviewSpec ? file.records : null;
    if (!Array.isArray(items) || !items.every(item => item?.reviewSpec === reviewSpec &&
      /^[a-f\d]{32}$/.test(item.recordId ?? '') && item.settings && typeof item.comment === 'string' &&
      axes.every(([name]) => item.ratings?.[name] === null || [1, 2, 3, 4, 5].includes(item.ratings?.[name])))) {
      message('evaluation-status', '現在の評価仕様に合うJSONを指定してください。旧15軸の記録は元の形式で保管します。');
      return;
    }
    let saved = 0;
    for (const entry of items) if (store(entry)) saved += 1;
    message('evaluation-status', saved + '件を復元しました。差分や保存できない記録は元のJSONを保持してください。');
  }, text => message('evaluation-status', text)));
  $('eval-json').addEventListener('click', () => {
    load();
    download(JSON.stringify({ format: reviewSpec, records: [...records.values()], legacyV1: legacy }, null, 2),
      'ukiyoe-reviews-v2.json', 'application/json');
  });
  $('eval-csv').addEventListener('click', () => {
    load();
    const rows = [['評価票ID', '評価仕様', '日時', '作品', '短編', '制作目的', '評価者', 'HEAD', 'tree', '配布版',
      '比較方式', '比較対象', ...axes.map(([name]) => name), '未評価', '感想', '対象設定JSON'], ...[...records.values()].map(entry =>
      [entry.recordId, entry.reviewSpec, entry.date, entry.settings.work, entry.settings.film, entry.purpose, entry.evaluator,
        entry.edition?.head, entry.edition?.tree, entry.edition?.editionId, entry.comparisonMode, entry.comparison,
        ...axes.map(([name]) => entry.ratings[name]), entry.unevaluated?.join(' / '), entry.comment, JSON.stringify(entry.settings)])];
    download('\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n'), 'ukiyoe-reviews-v2.csv', 'text/csv;charset=utf-8');
  });
}

export function initRecords(snapshot) {
  const pin = JSON.parse($('edition-pin').textContent);
  let manifest = null;
  let candidateManifest = null;
  let checkGeneration = 0;
  let verificationMethod = null;
  const storage = getStorage();
  const mediaIdentity = () => matchManifest(pin, manifest).status === 'MATCH' ? manifest : null;
  bindReviews(snapshot, () => mediaIdentity() ?? pin);
  function refreshHistory() {
    const history = loadTickets(storage);
    const matched = history.records.filter(record => !history.conflicts?.includes(record?.recordId) &&
      classifyTicket(record, pin, manifest, checkIds).status === 'MATCH');
    message('device-history', history.status === 'FAILED' ? '端末の保存領域を読み込めません。' :
      '端末にある試験票 ' + history.records.length + '件、表示中の配布版と一致 ' + matched.length + '件。');
  }
  message('edition-identity', pin ? '配布版 ' + pin.editionId + ' / ' + pin.testSpec :
    '配布版情報を持たない開発ページです。観測メモを出力できます。');
  function invalidateIdentity() {
    checkGeneration += 1;
    manifest = null;
    verificationMethod = null;
    refreshHistory();
  }
  $('edition-manifest').addEventListener('change', event => {
    invalidateIdentity();
    const generation = checkGeneration;
    candidateManifest = null;
    readSelection(event, candidate => {
      if (generation !== checkGeneration) return;
      const result = matchManifest(pin, candidate);
      candidateManifest = result.status === 'MATCH' ? candidate : null;
      message('device-status', result.status === 'MATCH' ? '工房の固定版と目録が一致しました。続いてZIPの同一性を照合してください。' :
        '外部目録を関連付けられません。 ' + result.status + ' / ' + result.reason);
    }, text => { if (generation === checkGeneration) message('device-status', text); });
  });
  for (const id of ['edition-zip', 'edition-digest', 'edition-bytes']) $(id).addEventListener('input', invalidateIdentity);
  $('edition-verify').addEventListener('click', async () => {
    invalidateIdentity();
    const generation = checkGeneration;
    if (!candidateManifest) { message('device-status', '先に対象版の外部目録を選んでください。'); return; }
    const original = $('edition-zip').files[0];
    let observed, method;
    try {
      if (original && crypto.subtle) {
        if (original.size !== candidateManifest.zipBytes) throw new Error('ZIPのバイト数が目録と一致しません。');
        if (original.size > 150_000_000) throw new Error('大容量ZIPはPCで照合した値を入力してください。');
        const hash = await crypto.subtle.digest('SHA-256', await original.arrayBuffer());
        observed = { zipBytes: original.size, zipSha256: [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, '0')).join('') };
        method = 'browser-sha256';
      } else {
        observed = { zipBytes: Number($('edition-bytes').value.trim()), zipSha256: $('edition-digest').value.trim().toLowerCase() };
        method = 'operator-measured';
      }
      if (generation !== checkGeneration) return;
      const result = verifyManifestDigest(candidateManifest, observed);
      if (result.status === 'MATCH') {
        manifest = candidateManifest;
        verificationMethod = method;
      }
      message('device-status', result.status === 'MATCH' ? 'ZIPの同一性を照合しました。 ' + method :
        'ZIPの同一性を確認できません。 ' + result.status + ' / ' + result.reason);
      refreshHistory();
    } catch (error) { if (generation === checkGeneration) message('device-status', error.message); }
  });
  $('device-fields').replaceChildren(...Object.entries(checks).map(([id, label]) =>
    choice(label, id, statuses.map(value => [value, value]))));
  $('device-check').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const edition = mediaIdentity();
    const environment = String(data.get('environment')).trim();
    if (!environment) { message('device-status', '端末・OS・ブラウザーを記入してください。'); return; }
    const ticket = { schemaVersion: ticketSchema, recordId: recordId(), when: new Date().toISOString(),
      environment, observations: String(data.get('observations')), edition, verificationMethod,
      results: Object.fromEntries(checkIds.map(id => [id, data.get(id)])) };
    const result = classifyTicket(ticket, pin, manifest, checkIds);
    const stored = result.status === 'MATCH' ? saveTicket(storage, ticket) : 'UNBOUND';
    message('device-status', stored === 'SAVED' ? '対象版と照合して端末に記録しました。' :
      '端末への保存は未成立です。JSONの観測記録を保持してください。 ' + stored);
    download(JSON.stringify(ticket, null, 2), 'ukiyoe-iphone-' + ticket.recordId + '.json', 'application/json');
    refreshHistory();
  });
  $('device-import').addEventListener('change', event => readSelection(event, ticket => {
    const result = classifyTicket(ticket, pin, manifest, checkIds);
    const outcome = result.status === 'MATCH' ? saveTicket(storage, ticket) : result.status + ' / ' + result.reason;
    message('device-status', '読み込んだ試験票の照合結果 ' + outcome + '。画面上の判定欄は現在の観測を記入できます。');
    refreshHistory();
  }, text => message('device-status', text)));
  window.addEventListener('storage', refreshHistory);
  refreshHistory();
}
