const axes = [
  '認識しやすさ', '構図', '輪郭線', '色彩', '余白', '原典との関係', '浮世絵らしさ', '独自性',
  '数式表現の合理性', '数式の簡潔さ', '数学的な面白さ', '細部の表現', '動きとの相性', '鑑賞体験', '教材としての価値',
];
const deviceChecks = [
  'Safari表示・レイアウト', 'タッチ操作', '縦横切替', '数式アニメーション', '短編動画再生', 'Canvas 2D', 'SVG', 'WebGL',
  'バックグラウンド復帰', 'メモリ負荷', '長時間再生', '動きの軽減設定', '代替説明', 'VoiceOver', 'キーボード操作',
];
const $ = id => document.getElementById(id);
const reviewKey = 'math-art-lab-ukiyoe-reviews-v1';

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
export function initRecords() {
  let records = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(reviewKey) ?? '[]');
    if (Array.isArray(parsed)) records = parsed.filter(item => item && typeof item === 'object');
  } catch { /* File exports are available without storage. */ }
  const values = [['未評価',''], ['1 弱い',1], ['2 控えめ',2], ['3 十分',3], ['4 強い',4], ['5 とても強い',5]];
  $('rubric').replaceChildren(...axes.map((label, i) => choice(label, 'axis-' + i, values)));
  $('evaluation-form').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const ratings = Object.fromEntries(axes.map((label, index) => {
      const raw = data.get('axis-' + index);
      return [label, raw === '' ? null : Number(raw)];
    }));
    const comment = String(data.get('comment')).trim();
    if (!comment && Object.values(ratings).every(value => value === null)) {
      $('evaluation-status').textContent = '評価軸か感想を入力してください。';
      return;
    }
    records.push({ date: new Date().toISOString(), work: String(data.get('work')), purpose: String(data.get('purpose')),
      evaluator: String(data.get('evaluator')), comment, ratings });
    try {
      localStorage.setItem(reviewKey, JSON.stringify(records));
      $('evaluation-status').textContent = records.length + '件をこのブラウザーに記録しました。';
    } catch { $('evaluation-status').textContent = records.length + '件をこの画面の作業中に記録しました。評価をファイルに保存してください。'; }
  });
  $('eval-json').addEventListener('click', () => download(JSON.stringify(records, null, 2), 'ukiyoe-reviews.json', 'application/json'));
  $('eval-csv').addEventListener('click', () => {
    const rows = [['記録日時', '作品', '制作目的', '評価者', ...axes, '感想'], ...records.map(entry =>
      [entry.date, entry.work, entry.purpose, entry.evaluator, ...axes.map(axis => entry.ratings?.[axis]), entry.comment])];
    download('\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n'), 'ukiyoe-reviews.csv', 'text/csv;charset=utf-8');
  });
  const statuses = ['NOT_TESTED','PASS','FAIL','UNKNOWN'].map(value => [value, value]);
  $('device-fields').replaceChildren(...deviceChecks.map((label, i) => choice(label, 'device-' + i, statuses)));
  $('device-check').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const results = Object.fromEntries(deviceChecks.map((label, index) => [label, data.get('device-' + index)]));
    const payload = { when: new Date().toISOString(), environment: data.get('environment'), results };
    download(JSON.stringify(payload, null, 2), 'ukiyoe-iphone-review.json', 'application/json');
  });
}
