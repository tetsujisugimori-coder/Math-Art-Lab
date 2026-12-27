import {compare, evaluateFormula, expressionLatex, geometryValues, kinds, labels, latex, validateEdit, validateSettings} from './engine.js';
import {createStage} from './stage.js';
import {makeSynthetic, syntheticCounts} from './synthetic.js';
import {works} from './works.js';

const $ = (id) => document.getElementById(id);
const frameSize = 1 / 30;
const pageSize = 36;
const lookup = new Map(works.map((work) => [work.id, work]));
const workEdits = new Map();
const panel = document.querySelector('.workspace');
const mobile = document.querySelector('.mobile-panels');
const ui = {work: works[0], mode: 'analysis', graph: false, time: 0, previous: 0, selection: '', pins: new Set(),
  group: '', page: 0, view: null, category: 'art', edits: {}, undo: [], history: [], trackClock: 0, playing: false,
  lastFrame: 0, pendingFrame: null, compareRecords: new Map(), panel: 'stage'};
let formulas = new Map();
let parts = new Map();
let statusTimer;

function element(tag, text = '', attributes = {}) {
  const node = document.createElement(tag);
  if (text !== '') node.textContent = text;
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function action(text, id, attrs = {}) {
  return element('button', text, {type: 'button', 'data-action': id, ...attrs});
}

function notify(text) {
  $('status').textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('status').textContent = ''; }, 5200);
}

const compact = (n) => String(+n.toFixed(5));
const second = (n) => n.toFixed(3) + ' s';
const clampTime = (n) => Number.isFinite(n) ? Math.max(0, Math.min(n, ui.work.duration)) : 0;
const timeOfWork = (t = ui.time) => ui.category === 'camera' ? 0 : t;
const emptyEdit = Object.freeze({});
const getEdit = (id) => ui.edits[id] ?? emptyEdit;
const currentMeta = (id) => evaluateFormula(formulas.get(id), timeOfWork(), ui.work, getEdit(id), false);
const hidden = (id) => Boolean(getEdit(id).hidden);
const visible = (formula) => formula.visibleExpression !== undefined || formula.frame
  ? currentMeta(formula.id).visible : !hidden(formula.id);
const workDimensions = () => ui.work.viewBox;
const selected = () => formulas.get(ui.selection);

function formatExpression(expression, variable = 'u') {
  if (typeof expression === 'number') return compact(expression);
  if (typeof expression === 'string') return expression === 'u' ? variable : expression;
  const [operator, ...operands] = expression;
  const terms = operands.map((item) => formatExpression(item, variable));
  if (['+', '-', '*', '/', '^'].includes(operator)) {
    const symbol = {'-': '−', '*': '·', '/': ' / ', '+': ' + ', '^': '^'}[operator];
    return '(' + (terms.length === 1 && operator === '-' ? symbol : '') + terms.join(symbol) + ')';
  }
  return operator + '(' + terms.join(', ') + ')';
}

function mathText(geometry) {
  if (geometry.kind === 'bezier') return 'Bⱼ(u) = (1−u)³ Pⱼ,₀ + 3(1−u)²u Pⱼ,₁ + 3(1−u)u² Pⱼ,₂ + u³ Pⱼ,₃';
  if (geometry.kind === 'polyline') return 'Pⱼ(u) = (1−u) Pⱼ + u Pⱼ₊₁';
  if (geometry.kind === 'ellipse') return 'P(u) = C + Rθ (rₓ cos u, rᵧ sin u)';
  if (geometry.kind === 'explicit') return 'y = ' + formatExpression(geometry.y, 'x');
  if (geometry.kind === 'parametric') return 'x(u) = ' + formatExpression(geometry.x) + '\ny(u) = ' + formatExpression(geometry.y);
  return '手動座標';
}

function latexOf(formula, frame) {
  const structures = [...new Set(frame.elements.map(({geometry}) => expressionLatex(geometry)))];
  const expressions = Object.entries(formula.parameterExpressions ?? {}).map(([key, expr]) => latex(key) + '=' + latex(expr));
  if (formula.parentExpressions) expressions.push('M_{parent}=' + formula.parentExpressions.map((expr) => latex(expr)).join(','));
  return [...structures, ...expressions, '[' + frame.domain.map(compact).join(', ') + ']'].filter(Boolean).join('\n');
}

function download(filename, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const link = element('a', '', {href: url, download: filename});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function copyFormula(formula) {
  const text = latexOf(formula, currentMeta(formula.id));
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => notify('LaTeXをコピーしました。'), () => copyFromField(text));
  } else copyFromField(text);
}

function copyFromField(text) {
  const box = element('textarea', text, {'aria-label': 'コピーするLaTeX', readonly: ''});
  $('latex-fallback')?.remove();
  box.id = 'latex-fallback';
  $('inspector').prepend(box);
  box.select();
  if (document.execCommand('copy')) {
    box.remove();
    notify('LaTeXをコピーしました。');
  } else notify('選択したLaTeXをコピーできます。');
}

function scopeForFilter() {
  const term = $('search').value.trim().toLocaleLowerCase('ja-JP');
  const filter = $('filter').value;
  const order = $('sort').value;
  const list = ui.work.formulas.filter((formula) => (!ui.group || formula.partId === ui.group)
    && (!term || [formula.id, formula.name, formula.part, kinds[formula.kind]].some((item) => item.toLocaleLowerCase('ja-JP').includes(term)))
    && (filter !== 'motion' || formula.motion.length > 0)
    && (filter !== 'fixed' || formula.motion.length === 0)
    && (filter !== 'manual' || formula.kind === 'manual')
    && (filter !== 'hidden' || !visible(formula))
    && (filter !== 'changed' || ui.compareRecords.has(formula.id)));
  if (order !== 'paint') list.sort((a, b) => a[order].localeCompare(b[order], 'ja'));
  return list;
}

function renderList(focusId) {
  const list = scopeForFilter();
  if (focusId) {
    const i = list.findIndex((formula) => formula.id === focusId);
    if (i >= 0) ui.page = Math.floor(i / pageSize);
  }
  const total = Math.max(1, Math.ceil(list.length / pageSize));
  ui.page = Math.min(ui.page, total - 1);
  $('result-count').textContent = list.length.toLocaleString('ja-JP') + ' 件';
  $('list-page').textContent = (ui.page + 1) + ' / ' + total;
  $('list-prev').disabled = ui.page === 0;
  $('list-next').disabled = ui.page + 1 === total;
  const rows = list.slice(ui.page * pageSize, (ui.page + 1) * pageSize).map((formula) => {
    const row = element('div', '', {class: 'formula-row', 'data-row': formula.id});
    const button = action('', 'select', {'data-id': formula.id, 'aria-current': formula.id === ui.selection});
    button.append(element('b', formula.name), element('small', formula.id + ' · ' + (formula.motion.length ? '動作対象' : kinds[formula.kind])));
    const toggle = element('input', '', {type: 'checkbox', 'data-action': 'visibility', 'data-id': formula.id,
      'aria-label': formula.name + ' の表示切替'});
    toggle.checked = visible(formula);
    const frame = currentMeta(formula.id);
    button.append(element('small', mathText(frame.elements[0].geometry) + '　[' + frame.domain.map(compact).join(', ') + ']', {class: 'list-equation'}));
    row.append(button, toggle);
    return row;
  });
  $('formula-list').replaceChildren(...(rows.length ? rows : [element('p', '条件に合う数式がありません。', {class: 'control-text'})]));
  if (focusId) $('formula-list').querySelector('[aria-current="true"]')?.parentElement.scrollIntoView({block: 'nearest'});
}

function renderTree() {
  const open = new Set([...$('part-tree').querySelectorAll('details[open]')].map((item) => item.dataset.key));
  const chosen = selected();
  const groups = ui.work.groups.map((group) => {
    const details = element('details', '', {class: 'part', 'data-key': group.id});
    details.open = open.has(group.id) || group.id === chosen?.groupId || ui.work.groups.length === 1;
    const groupParts = [...parts].filter(([, entries]) => entries[0].groupId === group.id);
    const entries = groupParts.flatMap(([, items]) => items);
    const heading = element('summary', group.name);
    heading.append(element('span', entries.filter((item) => item.kind !== 'manual').length + ' 式', {'data-tree-count': group.id}));
    details.append(heading);
    for (const [id, items] of groupParts) {
      const part = element('details', '', {class: 'part', 'data-key': group.id + '/' + id});
      part.open = open.has(group.id + '/' + id) || id === chosen?.partId;
      const title = element('summary', items[0].part);
      const count = items.filter((item) => item.kind !== 'manual').length;
      const text = count ? count + ' 式' : items.length + ' 描画要素';
      title.append(element('span', text, {'data-part-count': id, 'data-base-count': text}));
      const controls = element('div', '', {class: 'part-actions'});
      controls.append(action('一覧を絞る', 'part-filter', {'data-id': id}),
        action(items.some(visible) ? '部位を隠す' : '部位を表示', 'part-visibility', {'data-id': id}));
      const children = element('div', '', {class: 'part-children'});
      const ordered = chosen?.partId === id && items.indexOf(chosen) > 17 ? [chosen, ...items.slice(0, 17)] : items.slice(0, 18);
      for (const child of ordered) {
        children.append(action(child.name, 'select', {'data-id': child.id, 'aria-current': child.id === ui.selection}));
      }
      if (items.length > ordered.length) children.append(action('一覧ですべてを見る', 'part-filter', {'data-id': id}));
      part.append(title, controls, children);
      details.append(part);
    }
    return details;
  });
  $('part-tree').replaceChildren(action('すべての部位', 'part-filter', {'data-id': ''}), ...groups);
  updateTreeCounts();
}

function updateTreeCounts() {
  for (const item of $('part-tree').querySelectorAll('[data-part-count]')) {
    const entries = parts.get(item.dataset.partCount);
    const count = entries.filter((formula) => formula.motion.length).length;
    const changed = entries.filter((formula) => ui.compareRecords.has(formula.id)).length;
    const shown = entries.filter(visible).length;
    item.textContent = item.dataset.baseCount + ' · 表示 ' + shown + ' · 動作 ' + count + ' · 変化 ' + changed;
  }
  for (const item of $('part-tree').querySelectorAll('[data-tree-count]')) {
    const entries = ui.work.formulas.filter((formula) => formula.groupId === item.dataset.treeCount);
    item.textContent = entries.filter((formula) => formula.kind !== 'manual').length + ' 式 · 表示 ' + entries.filter(visible).length + ' · 動作 '
      + entries.filter((formula) => formula.motion.length).length + ' · 変化 ' + entries.filter((formula) => ui.compareRecords.has(formula.id)).length;
  }
}

function setPanel(name) {
  ui.panel = name;
  panel.dataset.panel = name;
  for (const button of mobile.querySelectorAll('button')) button.setAttribute('aria-pressed', button.dataset.panel === name);
}

function selectFormula(id, fromStage = false) {
  if (!formulas.has(id)) return;
  ui.selection = id;
  if (fromStage || !scopeForFilter().some((formula) => formula.id === id)) {
    ui.group = '';
    $('search').value = '';
    $('filter').value = 'all';
  }
  $('hit-choices').hidden = true;
  renderTree();
  renderList(id);
  renderInspector();
  renderStage();
  renderTracks();
}

const stage = createStage($('stage'), (ids) => {
  if (ui.mode === 'view') return;
  if (ids.length === 1) selectFormula(ids[0], true);
  if (ids.length > 1) {
    $('hits').replaceChildren(...ids.map((id) => action(formulas.get(id).name + ' · ' + id, 'hit', {'data-id': id})));
    $('hit-choices').hidden = false;
    $('hits').firstElementChild.focus({preventScroll: true});
  }
});

function renderInspector() {
  const holder = $('inspector');
  const formula = selected();
  $('clear-selection').disabled = !formula;
  if (!formula) {
    holder.replaceChildren(element('p', '作品の曲線や構成ツリーから、観察したい数式を選んでください。', {class: 'hint'}));
    return;
  }
  const frame = currentMeta(formula.id);
  const geometry = frame.elements[0].geometry;
  const controls = element('div', '', {class: 'edit-actions'});
  controls.append(action('LaTeXをコピー', 'copy'), action(ui.pins.has(formula.id) ? 'ピン留め解除' : 'ピン留め', 'pin'),
    action('数式データ出力', 'export-formula'));
  const paramEditor = element('details', '', {'data-editor': ''});
  paramEditor.append(element('summary', '係数・定義域を編集'));
  const samePart = element('input', '', {type: 'checkbox', id: 'edit-part'});
  const partLabel = element('label', ' 部位内の同名係数にも適用');
  partLabel.prepend(samePart);
  paramEditor.append(element('p', '編集用の値。チャンネル共通の変更は部位内に適用できます。', {class: 'hint'}), partLabel);
  for (const [key, value] of Object.entries(frame.params)) {
    const row = element('div', '', {class: 'control-line'});
    const [min, max, step] = formula.paramLimits?.[key] ?? [key === 'cx' ? -760 : -470, key === 'cx' ? 1520 : 940, .01];
    row.append(element('label', key, {for: 'param-' + key}),
      element('input', '', {type: 'range', min, max, step: 'any', value, 'aria-label': key + ' スライダー', 'data-param': key}),
      element('input', '', {type: 'number', min, max, step: 'any', value, id: 'param-' + key, 'data-param': key}));
    row.firstElementChild.title = '推奨刻み ' + step;
    paramEditor.append(row);
  }
  if (formula.kind !== 'manual') {
    const line = element('div', '', {class: 'control-line'});
    line.append(element('label', '定義域', {for: 'domain-start'}),
      element('input', '', {type: 'number', id: 'domain-start', value: frame.domain[0], step: 'any', 'aria-label': '定義域の始点'}),
      element('input', '', {type: 'number', id: 'domain-end', value: frame.domain[1], step: 'any', 'aria-label': '定義域の終点'}));
    paramEditor.append(line, action('定義域を適用', 'domain'));
    if (geometry.kind === 'bezier' && geometry.segments?.length > 1) paramEditor.append(element('p',
      '定義域は連結曲線全体の割合です。個別の三次式は各区間で u = 0〜1 を使います。', {class: 'hint'}));
  }
  if (geometry.kind === 'explicit' && !formula.motion.length) {
    const area = element('textarea', JSON.stringify(geometry.y), {id: 'expression-input', rows: 3});
    paramEditor.append(element('label', '明示関数 y の右辺（JSON式）', {for: 'expression-input'}), area,
      element('p', '演算子 +、−、*、sin、cos。例 ["*",0.5,"x"]。元の式から必要な変数名を確認できます。', {class: 'hint'}),
      action('式を適用', 'expression'));
  } else {
    paramEditor.append(element('p', 'この形式は用意された係数と定義域を編集できます。', {class: 'hint'}));
  }
  const editActions = element('div', '', {class: 'edit-actions'});
  editActions.append(action('選択式を原版へ', 'reset'), action('一つ戻す', 'undo', ui.undo.length ? {} : {disabled: ''}));
  paramEditor.append(editActions);
  const sources = element('p', formula.provenance + ' ', {class: 'source'});
  if (formula.source) sources.append(element('a', '固定ソース', {href: formula.source, target: '_blank', rel: 'noopener noreferrer'}));
  const sourceLatex = element('details');
  sourceLatex.append(element('summary', 'LaTeX・制御点・変換の記法'),
    element('pre', [...new Set(frame.elements.flatMap(({geometry}) => geometryValues(geometry)))].join('\n'), {class: 'control-text'}),
    element('pre', latexOf(formula, frame), {class: 'equation'}));
  const settings = element('details', '', {'data-settings': ''});
  settings.append(element('summary', '編集履歴・設定JSON'), element('div', ui.undo.slice(-8).reverse().map((entry) => entry.label).join(' ／ ') || '編集履歴はありません。', {class: 'hint'}));
  const stateControls = element('div', '', {class: 'edit-actions'});
  stateControls.append(action('設定を保存', 'save-settings'), action('設定を読込', 'open-settings'),
    element('input', '', {type: 'file', id: 'settings-file', accept: '.json,application/json', hidden: ''}));
  settings.append(stateControls);
  const keepEditor = holder.querySelector('[data-editor]')?.open;
  const keepSettings = holder.querySelector('[data-settings]')?.open;
  paramEditor.open = Boolean(keepEditor);
  settings.open = Boolean(keepSettings);
  holder.replaceChildren(element('h3', formula.name), element('p', formula.id + ' · ' + kinds[formula.kind]
    + ' · 描画要素 ' + formula.elements.length + ' 件', {class: 'inspector-meta'}),
    element('p', formula.kind === 'manual' ? '手動指定の地色。頂点と描画スタイルを確認できます。' : mathText(geometry), {class: 'equation'}),
    element('div', '', {id: 'live-inspector'}), controls, sourceLatex, paramEditor, settings, sources);
  updateInspector();
}

function updateInspector() {
  const formula = selected();
  if (!formula || !$('live-inspector')) return;
  const frame = currentMeta(formula.id);
  const comparison = ui.compareRecords.get(formula.id) ?? [];
  const values = Object.entries(frame.effective).map(([key, value]) => key + ' = ' + compact(value));
  const coefficients = Object.entries(frame.params).map(([key, value]) => key + ' = ' + compact(value));
  $('live-inspector').textContent = '';
  const line = (text) => element('p', text, {class: 'inspector-meta'});
  $('live-inspector').append(line('定義域 [' + frame.domain.map(compact).join(', ') + '] · ' + (frame.visible ? '表示中' : '非表示')),
    line(formula.motion.length ? '動作対象　' + formula.motion.map((key) => labels[key]).join('、') : '固定'),
    line(comparison.length ? '比較で変化　' + comparison.map(({key}) => labels[key]).join('、') : '比較で変化なし'));
  if (coefficients.length) $('live-inspector').append(line('入力　' + coefficients.join(' / ')));
  if (values.length) $('live-inspector').append(line('実効　' + values.join(' / ')));
  if (formula.parentExpressions) $('live-inspector').append(line('親行列　[' + frame.parent.map(compact).join(', ') + ']'));
}

function camera(t) {
  const phase = t / ui.work.duration;
  return ui.category === 'camera' ? [Math.sin(phase * Math.PI * 2) * 64, 0] : [0, 0];
}

function renderStage() {
  const raw = $('assembly-space').value === 'raw';
  const pan = camera(ui.time);
  const view = ui.view ?? (raw ? [-180, -140, 940, 610] : workDimensions());
  stage.render(ui.work, {t: timeOfWork(), edits: ui.edits, graph: ui.graph || raw, raw, selection: ui.selection,
    pins: ui.pins, solo: ui.mode !== 'view' && $('solo').checked, overlay: ui.mode !== 'view' && $('overlay').checked,
    count: ui.mode === 'view' ? Infinity : Number($('assembly-count').value), unit: $('assembly-unit').value,
    view: [view[0] + pan[0], view[1] + pan[1], view[2], view[3]], dim: ui.mode !== 'view'});
  const formula = selected();
  $('selection-label').hidden = !formula || ui.mode === 'view';
  if (formula) $('selection-label').textContent = '選択中　' + formula.part + ' ／ ' + formula.name + ' · ' + formula.id;
}

function compareFrames(a, b, before = ui.edits, after = ui.edits) {
  const at = timeOfWork(a);
  const bt = timeOfWork(b);
  const changes = new Map();
  for (const formula of ui.work.formulas) {
    const prior = before[formula.id];
    const next = after[formula.id];
    if (prior === next && (!formula.motion.length || at === bt)) continue;
    const result = compare(evaluateFormula(formula, at, ui.work, prior, false), evaluateFormula(formula, bt, ui.work, next, false));
    if (result.length) changes.set(formula.id, result);
  }
  return changes;
}

function differences() {
  switch ($('compare-mode').value) {
    case 'ab': return [clampTime($('time-a').valueAsNumber), clampTime($('time-b').valueAsNumber), ui.edits, ui.edits];
    case 'previous': return [ui.previous, ui.time, ui.edits, ui.edits];
    case 'edit': return [ui.time, ui.time, emptyEdit, ui.edits];
    default: return [0, ui.time, ui.edits, ui.edits];
  }
}

function differenceValue(value) {
  if (typeof value === 'number') return compact(value);
  if (typeof value === 'boolean') return value ? '表示' : '非表示';
  if (Array.isArray(value) && value.every((value) => value && typeof value === 'object' && value.kind)) {
    return [...new Set(value.map(mathText))].join(' / ');
  }
  if (Array.isArray(value)) return '[' + value.map(differenceValue).join(', ') + ']';
  if (value && typeof value === 'object') return Object.entries(value).map(([key, value]) => key + '=' + differenceValue(value)).join(', ');
  return String(value);
}

function numericDelta(before, after) {
  if (typeof before === 'number' && typeof after === 'number') return compact(after - before);
  if (Array.isArray(before) && Array.isArray(after) && before.every((value, index) =>
    typeof value === 'number' && typeof after[index] === 'number')) return '[' + before.map((value, i) => compact(after[i] - value)).join(', ') + ']';
  if (before && after && !Array.isArray(before) && typeof before === 'object' && typeof after === 'object') {
    return Object.keys(before).filter((key) => typeof before[key] === 'number' && typeof after[key] === 'number'
      && Math.abs(after[key] - before[key]) > 1e-8).map((key) => key + '=' + compact(after[key] - before[key])).join(', ');
  }
  return '';
}

function refreshComparison(force = false) {
  const [a, b, before, after] = differences();
  ui.compareRecords = compareFrames(a, b, before, after);
  const camA = camera(a);
  const camB = camera(b);
  const camChanged = Math.abs(camA[0] - camB[0]) > 1e-8;
  $('diff-summary').textContent = second(a) + ' → ' + second(b) + '　変化 ' + ui.compareRecords.size
    + ' 件 / 変化なし ' + (formulas.size - ui.compareRecords.size) + ' 件'
    + (camChanged ? '　カメラ Δx = ' + compact(camB[0] - camA[0]) : '');
  updateInspector();
  if (ui.mode !== 'view') updateTreeCounts();
  if ($('filter').value === 'changed' && (force || !ui.playing)) renderList();
  if (ui.mode !== 'motion') return;
  const target = $('diff-list');
  const expanded = new Set([...target.querySelectorAll('details[open]')].map((item) => item.dataset.diff));
  const ids = $('include-fixed').checked ? [...formulas.keys()] : [...ui.compareRecords.keys()];
  const displayIds = ids.slice(0, 80);
  if (ui.selection && ids.includes(ui.selection) && !displayIds.includes(ui.selection)) displayIds.push(ui.selection);
  const rows = displayIds.map((id) => {
    const formula = formulas.get(id);
    const changes = ui.compareRecords.get(id);
    const row = element('div', '', {class: 'diff-row'});
    row.append(action(formula.name, 'select', {'data-id': id}));
    if (!changes) {
      row.append(element('span', '変化なし', {class: 'hint'}));
      return row;
    }
    const details = element('details', '', {'data-diff': id});
    details.open = expanded.has(id);
    details.append(element('summary', changes.map(({key}) => labels[key]).join('、')));
    const dl = element('dl');
    for (const {key, before, after} of changes) {
      const delta = numericDelta(before, after);
      dl.append(element('dt', labels[key]), element('dd', differenceValue(before) + ' → ' + differenceValue(after)
        + (delta ? '　Δ ' + delta : '')));
    }
    details.append(dl);
    row.append(details);
    return row;
  });
  if (ids.length > 80) rows.push(element('p', '先頭80件と選択中の数式を表示しています。', {class: 'hint'}));
  target.replaceChildren(...rows);
}

function addHistory(previous, now) {
  if (previous === now) return;
  const changed = compareFrames(previous, now);
  const movedCamera = Math.abs(camera(previous)[0] - camera(now)[0]) > 1e-8;
  if (!changed.size && !movedCamera) return;
  const summary = [...new Set([...changed.values()].flatMap((items) => items.map((item) => labels[item.key])))];
  if (movedCamera) summary.push(labels.camera);
  ui.history.unshift({previous, now, count: changed.size, summary});
  ui.history.length = Math.min(48, ui.history.length);
  if (ui.mode === 'motion') renderHistory();
}

function renderHistory() {
  $('history').replaceChildren(...(ui.history.length ? ui.history.map(({previous, now, count, summary}) => {
    const item = element('li', second(previous) + ' → ' + second(now) + '　' + count + ' 件　' + summary.join('、') + ' ');
    item.append(action('A/Bに設定', 'history-compare', {'data-a': previous, 'data-b': now}));
    return item;
  }) : [element('li', '再生・シークした変化がここに表示されます。')]));
}

function renderTracks() {
  if (ui.mode !== 'motion') return;
  $('track-keyframes').textContent = '作品の節目　' + (ui.work.keyframes ?? []).map(({time, label}) => second(time) + ' ' + label).join(' ／ ');
  const entries = [...parts].map(([id, list]) => [id, list.filter((formula) => formula.motion.length)]).filter(([, list]) => list.length);
  const tracks = entries.slice(0, 16).map(([id, list]) => ({title: list[0].part, formulas: list, id, action: 'track-part'}));
  if (selected()) tracks.unshift({title: selected().name, formulas: [selected()], id: ui.selection, action: 'select'});
  if (ui.category === 'camera') tracks.unshift({title: 'カメラ', formulas: [], id: '', action: '', camera: true});
  $('tracks').replaceChildren(...tracks.map(({title, formulas, id, action: name, camera: isCamera}) => {
    const row = element('div', '', {class: 'track'});
    const bar = element('div', '', {class: 'track-path', 'aria-label': title + ' の動作区間と節目'});
    const steps = 64;
    for (let i = 0; i < steps; i++) {
      const lo = i * ui.work.duration / steps;
      const hi = (i + 1) * ui.work.duration / steps;
      const changed = isCamera ? Math.abs(camera(lo)[0] - camera(hi)[0]) > 1e-8 : formulas.some((formula) =>
        compare(evaluateFormula(formula, timeOfWork(lo), ui.work, getEdit(formula.id), false),
          evaluateFormula(formula, timeOfWork(hi), ui.work, getEdit(formula.id), false)).length);
      if (changed) bar.append(element('span', '', {class: 'interval', style: 'left:' + i * 100 / steps + '%;width:' + 100 / steps + '%'}));
    }
    for (const {time, label} of ui.work.keyframes ?? []) {
      bar.append(element('span', '', {class: 'keypoint', style: 'left:' + time * 100 / ui.work.duration + '%', title: label + ' ' + second(time)}));
    }
    bar.append(element('span', '', {class: 'playhead', style: 'left:' + ui.time * 100 / ui.work.duration + '%'}));
    bar.addEventListener('click', (event) => {
      const rect = bar.getBoundingClientRect();
      pause();
      setTime((event.clientX - rect.left) * ui.work.duration / rect.width, true);
    });
    row.append(name ? action(title, name, {'data-id': id}) : element('span', title), bar);
    return row;
  }));
}

function setTime(t, record = false) {
  ui.previous = ui.time;
  ui.time = clampTime(t);
  $('time').value = ui.time;
  $('clock').textContent = second(ui.time) + ' / ' + second(ui.work.duration);
  for (const marker of document.querySelectorAll('.playhead')) marker.style.left = ui.time * 100 / ui.work.duration + '%';
  if (record) addHistory(ui.previous, ui.time);
  renderStage();
  refreshComparison();
}

function playFrame(ms) {
  if (!ui.playing) return;
  if (!ui.lastFrame) {
    ui.lastFrame = ms;
    ui.trackClock = ui.time;
  }
  const elapsed = (ms - ui.lastFrame) / 1000 * Number($('speed').value);
  if (elapsed < frameSize) {
    ui.pendingFrame = requestAnimationFrame(playFrame);
    return;
  }
  ui.lastFrame = ms;
  const end = ui.work.duration;
  const next = ui.time + elapsed;
  if (next >= end) {
    addHistory(ui.trackClock, end);
    if (!ui.work.loop) { setTime(end); pause(); return; }
    ui.trackClock = 0;
  }
  setTime(next >= end ? next % end : next);
  if (ui.time - ui.trackClock >= .15) {
    addHistory(ui.trackClock, ui.time);
    ui.trackClock = ui.time;
  }
  ui.pendingFrame = requestAnimationFrame(playFrame);
}

function pause() {
  if (ui.playing) addHistory(ui.trackClock, ui.time);
  ui.playing = false;
  if (ui.pendingFrame !== null) cancelAnimationFrame(ui.pendingFrame);
  ui.pendingFrame = null;
  ui.lastFrame = 0;
  $('play').disabled = false;
  $('pause').disabled = true;
}

function start() {
  if (ui.playing) return;
  if (ui.time >= ui.work.duration) setTime(0);
  ui.playing = true;
  $('play').disabled = true;
  $('pause').disabled = false;
  ui.pendingFrame = requestAnimationFrame(playFrame);
}

function setMode(mode) {
  ui.mode = mode;
  panel.dataset.mode = mode;
  mobile.hidden = mode === 'view';
  if (mode === 'view') { ui.graph = false; $('assembly-space').value = 'scene'; ui.view = null; setPanel('stage'); }
  for (const button of $('modes').querySelectorAll('button')) button.setAttribute('aria-pressed', button.dataset.mode === mode);
  renderModeButtons();
  renderStage();
  refreshComparison(true);
  renderTracks();
  renderHistory();
}

function renderModeButtons() {
  $('painting-view').setAttribute('aria-pressed', !ui.graph);
  $('graph-view').setAttribute('aria-pressed', ui.graph);
}

function updateAssembly(reset = false) {
  const maximum = $('assembly-unit').value === 'group' ? parts.size : formulas.size;
  const input = $('assembly-count');
  input.max = maximum;
  if (reset) input.value = maximum;
  $('assembly-index').value = input.value + ' / ' + maximum;
  $('assembly-next').disabled = Number(input.value) === maximum;
}

function changeWork(id) {
  pause();
  if (!lookup.has(id)) lookup.set(id, makeSynthetic(Number(id.replace('synthetic-', ''))));
  workEdits.set(ui.work.id, {edits: ui.edits, undo: ui.undo});
  ui.work = lookup.get(id);
  ui.selection = '';
  ui.pins.clear();
  ui.time = 0;
  ui.previous = 0;
  ui.group = '';
  ui.page = 0;
  ui.view = null;
  ui.edits = workEdits.get(id)?.edits ?? {};
  ui.undo = workEdits.get(id)?.undo ?? [];
  ui.history = [];
  ui.compareRecords = new Map();
  formulas = new Map(ui.work.formulas.map((formula) => [formula.id, formula]));
  parts = new Map();
  for (const formula of ui.work.formulas) {
    if (!parts.has(formula.partId)) parts.set(formula.partId, []);
    parts.get(formula.partId).push(formula);
  }
  $('part-tree').replaceChildren();
  $('work-title').textContent = ui.work.title;
  $('work-subtitle').textContent = ui.work.subtitle;
  $('work-description').textContent = ui.work.description;
  const types = new Set(ui.work.formulas.filter((formula) => formula.kind !== 'manual').map((formula) => formula.kind));
  const count = ui.work.formulas.filter((formula) => formula.kind !== 'manual').length;
  const elements = ui.work.formulas.reduce((n, formula) => n + formula.elements.length, 0);
  $('work-count').textContent = types.size + ' 種類 · ' + count.toLocaleString('ja-JP') + ' 式 · ' + elements.toLocaleString('ja-JP') + ' 描画要素';
  $('search').value = '';
  $('filter').value = 'all';
  $('compare-mode').value = 'initial';
  $('motion-case').value = ui.category = 'art';
  $('time').max = $('time-a').max = $('time-b').max = ui.work.duration;
  $('time-a').value = 0;
  $('time-b').value = ui.work.duration / 2;
  $('hit-choices').hidden = true;
  $('solo').checked = false;
  $('overlay').checked = false;
  $('assembly-space').value = 'scene';
  stage.reset(ui.work);
  updateAssembly(true);
  setTime(0);
  renderTree();
  renderList();
  renderInspector();
  renderTracks();
  renderHistory();
}

function replaceEdits(edits, label, undo = true) {
  if (undo) {
    ui.undo.push({before: ui.edits, label});
    if (ui.undo.length > 30) ui.undo.shift();
  }
  ui.edits = edits;
  const focus = document.activeElement?.id;
  renderStage();
  refreshComparison(true);
  renderInspector();
  renderList();
  renderTree();
  renderTracks();
  if (focus && $('inspector').contains($(focus))) $(focus)?.focus({preventScroll: true});
}

function editOne(id, patch, label) {
  const current = formulas.get(id);
  const edit = validateEdit(current, {...getEdit(id), ...patch}, ui.work);
  replaceEdits({...ui.edits, [id]: edit}, label);
}

function setCoefficient(key, number) {
  const formula = selected();
  const matching = $('edit-part').checked ? parts.get(formula.partId).filter((item) => Object.hasOwn(item.params, key)) : [formula];
  const changes = {...ui.edits};
  for (const item of matching) {
    changes[item.id] = validateEdit(item, {...getEdit(item.id), params: {...getEdit(item.id).params, [key]: number}}, ui.work);
  }
  replaceEdits(changes, formula.part + '・' + key + ' = ' + number);
  if (matching.length > 1) $('edit-part').checked = true;
}

function applyAction(button) {
  const id = button.dataset.id;
  const formula = selected();
  switch (button.dataset.action) {
    case 'select': selectFormula(id); break;
    case 'hit': selectFormula(id, true); break;
    case 'part-filter': ui.group = id; ui.page = 0; renderList(); break;
    case 'track-part': selectFormula(parts.get(id).find((item) => item.motion.length)?.id); break;
    case 'visibility': editOne(id, {hidden: !button.checked}, formulas.get(id).name + '・表示切替'); break;
    case 'part-visibility': {
      const entries = parts.get(id);
      const hide = entries.some(visible);
      replaceEdits({...ui.edits, ...Object.fromEntries(entries.map((item) => [item.id, {...getEdit(item.id), hidden: hide}]))},
        entries[0].part + '・表示切替');
      break;
    }
    case 'copy': copyFormula(formula); break;
    case 'pin':
      if (ui.pins.has(formula.id)) ui.pins.delete(formula.id);
      else { ui.pins.add(formula.id); $('overlay').checked = true; }
      renderInspector(); renderStage(); break;
    case 'export-formula': {
      const {elements, ...metadata} = formula;
      download(formula.id + '.json', JSON.stringify({formula: {...metadata, elements}, edit: getEdit(formula.id),
        latex: latexOf(formula, currentMeta(formula.id))}, null, 2));
      break;
    }
    case 'domain': editOne(formula.id, {domain: [$('domain-start').valueAsNumber, $('domain-end').valueAsNumber]}, formula.name + '・定義域'); break;
    case 'expression': editOne(formula.id, {expression: JSON.parse($('expression-input').value)}, formula.name + '・式'); break;
    case 'reset': {
      const edits = {...ui.edits};
      delete edits[formula.id];
      replaceEdits(edits, formula.name + '・原版に戻す');
      break;
    }
    case 'undo': {
      const last = ui.undo.pop();
      if (last) replaceEdits(last.before, '取り消し', false);
      break;
    }
    case 'save-settings':
      download(ui.work.id + '-formula-settings.json', JSON.stringify({schemaVersion: 1, artworkId: ui.work.id, edits: ui.edits}, null, 2));
      break;
    case 'open-settings': $('settings-file').click(); break;
    case 'history-compare':
      $('compare-mode').value = 'ab'; $('time-a').value = button.dataset.a; $('time-b').value = button.dataset.b;
      refreshComparison(true); break;
  }
}

function zoom(factor, x = 0, y = 0) {
  const [vx, vy, w, h] = ui.view ?? ($('assembly-space').value === 'raw' ? [-180, -140, 940, 610] : workDimensions());
  const next = Math.max(38, Math.min(3040, w * factor));
  const height = h / w * next;
  ui.view = [vx + (w - next) / 2 + x * w / 12, vy + (h - height) / 2 + y * h / 12, next, height];
  renderStage();
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  try { applyAction(button); } catch (error) {
    if (button.matches('[type="checkbox"]')) button.checked = !button.checked;
    notify(error.message);
  }
});
document.addEventListener('change', async (event) => {
  const input = event.target;
  if (input.matches('[data-param]')) {
    try { setCoefficient(input.dataset.param, input.valueAsNumber); } catch (error) {
      notify(error.message);
      input.value = currentMeta(ui.selection).params[input.dataset.param];
    }
  }
  if (input.id === 'settings-file' && input.files[0]) {
    const file = input.files[0];
    const work = ui.work;
    input.value = '';
    try {
      if (file.size > 1_000_000) throw new RangeError('設定ファイルは1 MBまでです。');
      const settings = validateSettings(JSON.parse(await file.text()), work);
      if (ui.work !== work) return;
      replaceEdits(settings, '設定JSONを読込');
      notify('設定を読み込みました。');
    } catch (error) { notify(error.message); }
  }
});

const picker = $('artwork');
picker.append(...works.map((work) => element('option', work.title, {value: work.id})));
const controls = element('optgroup', '', {label: '合成対照・性能研究'});
controls.append(...syntheticCounts.map((count) => element('option', count.toLocaleString('ja-JP') + ' 数式', {value: 'synthetic-' + count})));
picker.append(controls);
picker.addEventListener('change', () => changeWork(picker.value));
$('modes').addEventListener('click', (event) => { if (event.target.dataset.mode) setMode(event.target.dataset.mode); });
mobile.addEventListener('click', (event) => { if (event.target.dataset.panel) setPanel(event.target.dataset.panel); });
$('help-toggle').addEventListener('click', () => {
  $('help').hidden = !$('help').hidden;
  $('help-toggle').setAttribute('aria-expanded', !$('help').hidden);
});
$('close-hits').addEventListener('click', () => { $('hit-choices').hidden = true; $('stage').focus(); });
$('stage').addEventListener('keydown', (event) => { if (event.key === 'Escape') $('hit-choices').hidden = true; });
$('hit-choices').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { $('hit-choices').hidden = true; $('stage').focus(); }
});
$('clear-selection').addEventListener('click', () => {
  ui.selection = ''; $('solo').checked = false; renderInspector(); renderList(); renderTree(); renderStage(); renderTracks();
});
for (const id of ['search', 'filter', 'sort']) $(id).addEventListener(id === 'search' ? 'input' : 'change', () => { ui.page = 0; renderList(); });
$('list-prev').addEventListener('click', () => { ui.page--; renderList(); });
$('list-next').addEventListener('click', () => { ui.page++; renderList(); });
$('painting-view').addEventListener('click', () => { ui.graph = false; $('assembly-space').value = 'scene'; renderModeButtons(); renderStage(); });
$('graph-view').addEventListener('click', () => { ui.graph = true; renderModeButtons(); renderStage(); });
for (const id of ['solo', 'overlay']) $(id).addEventListener('change', renderStage);
$('zoom-in').addEventListener('click', () => zoom(.76));
$('zoom-out').addEventListener('click', () => zoom(1 / .76));
$('zoom-reset').addEventListener('click', () => { ui.view = null; renderStage(); });
$('pan-controls').addEventListener('click', (event) => {
  const point = {left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1]}[event.target.dataset.pan];
  if (point) zoom(1, ...point);
});
$('assembly-unit').addEventListener('change', () => { updateAssembly(true); renderStage(); });
$('assembly-space').addEventListener('change', () => { ui.view = null; renderStage(); });
$('assembly-count').addEventListener('input', () => { updateAssembly(); renderStage(); });
$('assembly-next').addEventListener('click', () => { $('assembly-count').stepUp(); updateAssembly(); renderStage(); });
$('show-all').addEventListener('click', () => { updateAssembly(true); renderStage(); });
$('play').addEventListener('click', start);
$('pause').addEventListener('click', pause);
$('stop').addEventListener('click', () => { pause(); setTime(0, true); });
$('frame-back').addEventListener('click', () => { pause(); setTime(ui.time - frameSize, true); });
$('frame-next').addEventListener('click', () => { pause(); setTime(ui.time + frameSize, true); });
$('time').addEventListener('input', () => { pause(); setTime($('time').valueAsNumber, true); });
$('motion-case').addEventListener('change', () => {
  pause();
  ui.category = $('motion-case').value;
  ui.history = [];
  renderStage(); refreshComparison(true); renderTracks(); renderHistory();
});
for (const id of ['compare-mode', 'time-a', 'time-b', 'include-fixed']) $(id).addEventListener('change', () => refreshComparison(true));
for (const [button, input] of [['set-a', 'time-a'], ['set-b', 'time-b']]) $(button).addEventListener('click', () => {
  $(input).value = ui.time;
  $('compare-mode').value = 'ab';
  refreshComparison(true);
});
if (document.documentElement.dataset.revision) $('edition').textContent = '版 ' + document.documentElement.dataset.revision.slice(0, 12) + ' · 設定 v1';
changeWork(works[0].id);
