import { validateProject, works } from './project.mjs';

export const rubric = {
  mathematics: ['数学', '正確性・簡潔さ・独創性・面白さ'],
  painting: ['絵画', '構図・色彩・輪郭・余白・認識しやすさ'],
  movingImage: ['映像', '動き・間・緩急・時間構成・転換'],
  direction: ['演出', '質感・照明・カメラ・奥行き・雰囲気'],
  technology: ['技術', '性能・互換性・再現性・操作性'],
  taste: ['個人的嗜好', '好きか・印象に残るか・再鑑賞したいか'],
};
const version = 'ukiyoe-evaluation/2';
const prefix = 'math-art-lab/ukiyoe/evaluation/2/';
const el = id => document.getElementById(id);
const sha = /^[a-f0-9]{40}$/;
const identifier = /^[a-f0-9]{32}$/;

export function download(data, filename, mime) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function choose(value, items) {
  if (!items.includes(value)) throw new RangeError('評価票の区分を確認してください。');
  return value;
}

function metadata(candidate) {
  if (candidate === null) return null;
  if (!sha.test(candidate?.sourceHead) || !sha.test(candidate?.sourceTree) ||
      typeof candidate?.distributionId !== 'string' || !/^[A-Za-z0-9._-]{1,100}$/.test(candidate.distributionId)) {
    throw new RangeError('評価票の版識別情報を確認してください。');
  }
  return { sourceHead: candidate.sourceHead, sourceTree: candidate.sourceTree, distributionId: candidate.distributionId };
}

function measurements(input) {
  const output = {};
  for (const side of ['left', 'right']) {
    const value = input?.[side];
    if (!Number.isInteger(value) || value < 2 || value > 4096) throw new RangeError('評価時の描画サイズを確認してください。');
    output[side] = value;
  }
  return output;
}

export function checkEvaluation(record) {
  if (record?.version !== version || typeof record.id !== 'string' || !identifier.test(record.id)) {
    throw new RangeError('評価仕様版か評価票IDを確認してください。旧15軸の票は元ファイルに残してください。');
  }
  if (typeof record.evaluatedAt !== 'string' || !Number.isFinite(Date.parse(record.evaluatedAt))) throw new RangeError('評価日時を確認してください。');
  const project = validateProject(record.project);
  if (!Number.isFinite(record.time) || record.time < 0 || record.time > project.duration) throw new RangeError('評価時刻を確認してください。');
  const scores = {};
  for (const key of Object.keys(rubric)) {
    const score = record.scores?.[key];
    if (score !== null && (!Number.isInteger(score) || score < 1 || score > 5)) throw new RangeError('評価の範囲を確認してください。');
    scores[key] = score;
  }
  if (typeof record.notes !== 'string' || record.notes.length > 4000) throw new RangeError('鑑賞メモの長さを確認してください。');
  if (record.videoId !== null && (typeof record.videoId !== 'string' || !/^[A-Za-z0-9._-]{1,160}$/.test(record.videoId))) {
    throw new RangeError('映像IDを確認してください。');
  }
  return {
    id: record.id, version, evaluatedAt: record.evaluatedAt,
    workId: works[project.work].code, videoId: record.videoId,
    target: choose(record.target, ['left', 'right', 'both', 'video']),
    purpose: choose(record.purpose, ['A', 'B', 'C', 'D']), reviewer: choose(record.reviewer, ['human', 'ai']),
    distribution: metadata(record.distribution), renderer: 'Canvas 2D', project, time: record.time,
    width: measurements(record.width), height: measurements(record.height), scores,
    unrated: Object.keys(scores).filter(key => scores[key] === null), notes: record.notes,
  };
}

function list() {
  const records = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key?.startsWith(prefix)) continue;
    records.push(checkEvaluation(JSON.parse(localStorage.getItem(key))));
  }
  return records.sort((a, b) => b.evaluatedAt.localeCompare(a.evaluatedAt));
}

function persist(record) {
  const key = prefix + record.id;
  const previous = localStorage.getItem(key);
  const payload = JSON.stringify(record);
  if (previous !== null) {
    if (previous !== payload) throw new RangeError('既存の評価票と同じIDに別内容があります。');
    return false;
  }
  localStorage.setItem(key, payload);
  if (localStorage.getItem(key) !== payload) throw new Error('保存後の読戻しに失敗しました。');
  return true;
}

function markInputs() {
  el('rating-grid').replaceChildren(...Object.entries(rubric).map(([key, [name, prompts]]) => {
    const input = document.createElement('select');
    input.name = key;
    input.append(new Option('未評価', ''), ...Array.from({ length: 5 }, (_, i) => new Option(String(i + 1), i + 1)));
    const detail = document.createElement('small');
    detail.id = 'rating-' + key;
    detail.textContent = prompts;
    input.setAttribute('aria-describedby', detail.id);
    const label = document.createElement('label');
    label.append(name, input, detail);
    return label;
  }));
}

function report(message) {
  el('rating-status').textContent = message;
}

function refresh() {
  try {
    const records = list();
    el('ratings').replaceChildren(...records.map(record => {
      const li = document.createElement('li');
      const detail = document.createElement('details');
      const name = document.createElement('summary');
      const note = document.createElement('p');
      const grades = document.createElement('p');
      const revision = document.createElement('p');
      name.textContent = works[record.project.work].title + ' · ' +
        (record.reviewer === 'ai' ? 'AI' : '人間') + ' · ' + new Date(record.evaluatedAt).toLocaleString('ja-JP');
      grades.textContent = Object.entries(record.scores).map(([key, value]) => rubric[key][0] + ' ' + (value ?? '未評価')).join(' ／ ');
      note.textContent = record.notes;
      revision.textContent = record.distribution?.distributionId ?? '配布版の来歴は未確認';
      detail.append(name, grades, note, revision);
      li.append(detail);
      return li;
    }));
  } catch (error) {
    report('評価の読込みに失敗しました。' + error.message);
  }
}

function csv(records) {
  const axes = Object.keys(rubric);
  const columns = ['id', 'version', 'workId', 'videoId', 'target', 'purpose', 'reviewer', 'evaluatedAt', 'distributionId',
    'sourceHead', 'sourceTree', 'time', 'detail', 'renderer', ...axes, 'unrated', 'notes', 'project'];
  const quote = value => {
    let safe = String(value ?? '');
    if (typeof value === 'string' && /^[\s]*[=+@-]/.test(value)) safe = "'" + safe;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const rows = records.map(record => ({
    ...record, ...record.distribution, ...record.scores, detail: record.project.detail,
    project: JSON.stringify(record.project), unrated: record.unrated.join(','),
  }));
  return '\ufeff' + [columns, ...rows.map(row => columns.map(column => row[column]))].map(row => row.map(quote).join(',')).join('\r\n');
}

export function initEvaluation(snapshot, edition) {
  markInputs();
  refresh();
  window.addEventListener('storage', event => { if (event.key === null || event.key.startsWith(prefix)) refresh(); });
  el('evaluation-form').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const id = [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
    try {
      const target = data.get('target');
      const current = snapshot(target);
      const selected = edition();
      const distribution = selected ? { sourceHead: selected.head, sourceTree: selected.tree, distributionId: selected.editionId } : null;
      const scores = Object.fromEntries(Object.keys(rubric).map(key => [key, data.get(key) ? Number(data.get(key)) : null]));
      const record = checkEvaluation({
        ...current, id, version, evaluatedAt: new Date().toISOString(), scores, distribution, target,
        videoId: target === 'video' ? current.videoId : null,
        purpose: data.get('purpose'), reviewer: data.get('reviewer'), notes: data.get('notes'),
      });
      persist(record);
      report('評価を保存し、読戻しを確認しました。');
      refresh();
    } catch (error) {
      report('評価の保存に失敗しました。' + error.message);
    }
  });
  el('rating-json').addEventListener('click', () => {
    try { download(JSON.stringify(list(), null, 2), 'ukiyoe-evaluation.json', 'application/json'); }
    catch (error) { report('評価を書き出せません。' + error.message); }
  });
  el('rating-csv').addEventListener('click', () => {
    try { download(csv(list()), 'ukiyoe-evaluation.csv', 'text/csv;charset=utf-8'); }
    catch (error) { report('評価を書き出せません。' + error.message); }
  });
  el('rating-import').addEventListener('change', async event => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    let added = 0;
    try {
      if (file.size > 2_000_000) throw new RangeError('評価JSONのサイズ上限を超えています。');
      const source = JSON.parse(await file.text());
      if (!Array.isArray(source) || source.length > 500) throw new RangeError('評価JSONは最大500票まで読み込めます。');
      const records = source.map(checkEvaluation);
      for (const record of records) if (persist(record)) added++;
      report(added + ' 票を保存しました。同一内容の票は追記しません。');
    } catch (error) {
      report(added + ' 票を保存した時点で読込みを停止しました。' + error.message);
    } finally {
      refresh();
      input.value = '';
    }
  });
}
