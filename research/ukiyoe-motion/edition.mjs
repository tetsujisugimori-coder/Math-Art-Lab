const revision = /^[0-9a-f]{40}$/;
const digest = /^[0-9a-f]{64}$/;
const id = /^[a-z0-9][a-z0-9._-]{0,127}$/i;
const keys = ['editionId', 'researchId', 'head', 'tree', 'testSpec', 'editionSpec', 'pullRequest'];
export const ticketSpec = 'ukiyoe-iphone/2';
export const editionSpec = 'ukiyoe-distribution/1';
export const ticketSchema = 'ukiyoe-device-record/2';
export const statuses = ['NOT_TESTED', 'PASS', 'FAIL', 'UNKNOWN', 'TIMEOUT'];
export const deviceChecks = {
  safari: 'Safariでの起動', touch: 'タッチ操作', orientation: '縦横切替', formula: '数式再生',
  webm: 'WebM 再生・停止・シーク', mp4: 'MP4 再生・停止・シーク', canvas: 'Canvas 2D',
  svg: 'SVG', three: 'Three.js', background: 'バックグラウンド復帰', tab: '実タブ切替',
  memory: 'メモリ負荷', longPlayback: '長時間・連続再生', reducedMotion: '動きの軽減設定',
  voiceOver: 'VoiceOverと代替説明', keyboard: 'キーボード操作', keyframes: 'キーフレーム',
  restore: '設定の保存・復元', edition: '配布版とZIPの照合', ticket: '試験票の保存と再取得',
  evaluation: '美術評価の記録',
};

export function validPin(value) {
  return Boolean(value && id.test(value.editionId ?? '') && id.test(value.researchId ?? '') &&
    revision.test(value.head ?? '') && revision.test(value.tree ?? '') && value.testSpec === ticketSpec &&
    value.editionSpec === editionSpec && Number.isSafeInteger(value.pullRequest) && value.pullRequest > 0);
}

export function matchManifest(pin, manifest) {
  if (!validPin(pin)) return { status: 'UNKNOWN', reason: 'unbound-application' };
  if (!validPin(manifest) || !digest.test(manifest.zipSha256 ?? '') || !Number.isSafeInteger(manifest.zipBytes) ||
      manifest.zipBytes <= 0 || !Number.isFinite(Date.parse(manifest.createdAt ?? ''))) {
    return { status: 'UNKNOWN', reason: 'invalid-manifest' };
  }
  const difference = keys.find(key => manifest[key] !== pin[key]);
  return difference ? { status: 'MISMATCH', reason: difference } : { status: 'MATCH' };
}

export function classifyTicket(record, pin, manifest, checks) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return { status: 'UNKNOWN', reason: 'invalid-record' };
  if (!record.schemaVersion && typeof record.when === 'string' && record.results && typeof record.results === 'object') {
    return { status: 'UNKNOWN', reason: 'legacy-record' };
  }
  if (record.schemaVersion !== ticketSchema || !id.test(record.recordId ?? '') ||
      !Number.isFinite(Date.parse(record.when ?? '')) || typeof record.environment !== 'string' || !record.environment.trim() ||
      typeof record.observations !== 'string' ||
      !checks.every(check => statuses.includes(record.results?.[check]))) {
    return { status: 'UNKNOWN', reason: 'invalid-record' };
  }
  const installed = matchManifest(pin, manifest);
  if (installed.status !== 'MATCH') return installed;
  const edition = record.edition;
  if (!edition || !keys.every(key => Object.hasOwn(edition, key)) ||
      !digest.test(edition.zipSha256 ?? '') || !Number.isSafeInteger(edition.zipBytes)) {
    return { status: 'UNKNOWN', reason: 'missing-edition-identity' };
  }
  const mismatch = [...keys, 'zipSha256', 'zipBytes'].find(key => edition[key] !== manifest[key]);
  return mismatch ? { status: 'MISMATCH', reason: mismatch } : { status: 'MATCH' };
}

export function recordId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function saveTicket(storage, record) {
  try {
    if (!id.test(record.recordId ?? '')) return 'UNKNOWN';
    const key = 'math-art-lab-ukiyoe-device-v2:' + record.recordId;
    const value = JSON.stringify(record);
    const previous = storage.getItem(key);
    if (previous !== null && previous !== value) return 'CONFLICT';
    if (previous === null) storage.setItem(key, value);
    return storage.getItem(key) === value ? 'SAVED' : 'CONFLICT';
  } catch {
    return 'FAILED';
  }
}

export function loadTickets(storage) {
  try {
    const records = [];
    const prefix = 'math-art-lab-ukiyoe-device-v2:';
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key?.startsWith(prefix)) continue;
      try {
        const value = JSON.parse(storage.getItem(key));
        records.push(value?.recordId === key.slice(prefix.length) ? value : null);
      } catch { records.push(null); }
    }
    return { status: 'AVAILABLE', records };
  } catch { return { status: 'FAILED', records: [] }; }
}
