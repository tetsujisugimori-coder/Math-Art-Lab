import {compare, compareCoordinates, compareSampling, evaluateFormula, expressionLatex, geometryValues, kinds, labels, latex, validateEdit, validateSettings} from './engine.js';
import {createStage, pathData, svg} from './stage.js';
import {makeSynthetic, syntheticCounts} from './synthetic.js';
import {works as animalWorks} from './works.js';
import {ukiyoeWorks} from './ukiyoe-works.js';
import {originalWorks} from './original-works.js';
import {phase4Works} from './phase4-works.js';
import {phase5Works} from './phase5-works.js';
import {phase6Works} from './phase6-works.js';
import {phase7Artworks} from './phase7-artworks.js';
import {phase8Artworks} from './phase8-artworks.js';
import {phase9Artworks} from './phase9-artworks.js';
import {installProofLab} from './phase7-proof-lab.js';
import {replayWorker} from './phase7-replay-client.js';
import {Journal, historyBytes} from './history.js';
import {assemblyFrame, assemblySteps, dependencies} from './presentation.js';
import {effectSpec} from './model-identity.js';
import {FrameStreams, streamRates} from './streams.js';
import {analysisStatus, comparePrediction, predictImpact, probeFormula} from './phase4-analysis.js';
import {moveStep, naturalTimeline, openTimeline, timelineSteps} from './phase4-timeline.js';
import {createWorkerDiagnostics} from './worker-diagnostics.js';
import {observeProperties} from './phase5-properties.js';
import {measureDisplacement, observeTime, syntaxVisits, timeDependent} from './phase5-metrics.js';
import {matchForecast, numericForecast} from './phase5-forecast.js';
import {coordinateResearch} from './phase5-worker-client.js';
import {certifyDisplacement,stationarySearch} from './phase6-proof.js';
import {readRendering} from './phase6-observation.js';
import {measureStart,measureEnd} from './phase6-timing.js';
import {paintPreview,rasterDifference,previewWidth,previewHeight} from './phase6-raster.js';
import {changedEdits} from './phase5-cache.js';

const works = [...animalWorks, ...ukiyoeWorks, ...originalWorks, ...phase4Works, ...phase5Works, ...phase6Works, ...phase7Artworks, ...phase8Artworks, ...phase9Artworks];

const $ = (id) => document.getElementById(id);
const frameSize = 1 / 30;
const pageSize = 36;
const lookup = new Map(works.map((work) => [work.id, work]));
const workEdits = new Map();
const modelIndexes=new WeakMap();
const panel = document.querySelector('.workspace');
const mobile = document.querySelector('.mobile-panels');
const fuji = lookup.get('fuji');
const cloudFormulas = new Map((fuji?.formulas ?? []).filter((formula) => formula.partId.startsWith('cloud'))
  .map((formula) => [formula.id, {...formula, motion: ['time', 'local'],
    parameterExpressions: {...formula.parameterExpressions, cloudOffset: ['*', effectSpec.cloud, ['sin', ['*', 2 * Math.PI, 'phase']]]},
    localExpressions: [1, 0, 0, 1, 'cloudOffset', 0]}]));
const cloudWork = fuji && {...fuji, formulas: fuji.formulas.map((formula) => cloudFormulas.get(formula.id) ?? formula)};
const ui = {work: works[0], mode: 'analysis', graph: false, time: 0, previous: 0, selection: '', pins: new Set(),
  group: '', page: 0, view: null, category: 'art', edits: {}, undo: [], redo: [], journal: new Journal(works[0]), replay: null, trackClock: 0, playing: false,
  lastFrame: 0, pendingFrame: null, compareRecords: new Map(), panel: 'stage'};
const streams = new FrameStreams();
const workerDiagnostics = createWorkerDiagnostics();
const workerCoordinates = coordinateResearch();
const parallelReplay = replayWorker();
const timelines = new Map();
let lastAnalysisWall = -Infinity;
let comparisonStamp;
let heatMarks = new Map();
let effectEnabled = false;
let formulas = new Map();
let parts = new Map();
let statusTimer;
let buildTimer;
let buildSteps = [];
let baseBuildSteps = [];
let buildTimeline;
let forecast;
let applyingCoefficient = false;
let observation;
let sequence = 0;
let editGeneration = 0;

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
const timeOfWork = (t = ui.time) => ['camera', 'light'].includes(ui.category) ? 0 : t;
const emptyEdit = Object.freeze({});
const getEdit = (id) => ui.edits[id] ?? emptyEdit;
const inCondition = (formula, condition = ui.category) => condition === 'cloud' && formula ? cloudFormulas.get(formula.id) ?? formula : formula;
const currentMeta = (id) => evaluateFormula(inCondition(formulas.get(id)), timeOfWork(), ui.work, getEdit(id), false);
const hidden = (id) => Boolean(getEdit(id).hidden);
const visible = (formula) => formula.visibleExpression !== undefined || formula.frame
  ? currentMeta(formula.id).visible : !hidden(formula.id);
const workDimensions = () => ui.work.viewBox;
const selected = () => formulas.get(ui.selection);

const observationLabels = {proven: '数学的に保証済み', sampled: '数値観測', tolerance: '許容誤差内', broken: '不成立', unobserved: '未観測・未証明'};
const propertyStyles = {curve: '#314f51', connection: '#a33a21', reference: '#62418a', tangent: '#005d32'};
const focusFormulas = {'twilight-catenary': 'main-cable', 'constant-width-moon': 'outline', 'cassini-loom': 'front', 'seasonal-shadow': 'yearline',
  'cycloid-race':'cycloid','polar-crossing':'great-circle','ruled-glass':'witness','lattice-sail':'sail',
  'amber-inversion':'ray','nocturnal-foci':'strings'};
const phase8WorkIds = new Set(phase8Artworks.map(({id})=>id));
const phase9WorkIds = new Set(phase9Artworks.map(({id})=>id));

const frameStamp = (generation=editGeneration) => ({artwork:ui.work.id,model:ui.journal.model,generation,
  drawingTime:ui.time,equationTime:timeOfWork()});

function modelIndex(work) {
  if (modelIndexes.has(work)) return modelIndexes.get(work);
  const moving=[],byCoefficient=new Map(),coordinateClock=new Set();
  const formulaMap=new Map();
  for (const formula of work.formulas) {
    formulaMap.set(formula.id,formula);
    if (timeDependent(formula)) moving.push(formula.id);
    if (syntaxVisits(formula.elements.map(({geometry})=>geometry),(node)=>node==='t'||node==='phase')) {
      coordinateClock.add(formula.id);
    }
    for (const key of Object.keys(formula.params??{})) {
      if (!byCoefficient.has(key)) byCoefficient.set(key,[]);
      byCoefficient.get(key).push(formula);
    }
  }
  const index={moving,byCoefficient,coordinateClock,formulaMap};
  modelIndexes.set(work,index);
  return index;
}

function describeNumber(value) {
  if (!Number.isFinite(value)) return '—';
  return Math.abs(value) < 1e-4 && value !== 0 ? value.toExponential(2) : compact(value);
}

function renderProperties(force = false) {
  const section = $('property-panel');
  if (section.hidden || !section.open) return;
  if (ui.playing && !force && performance.now() - (observation?.wall ?? -Infinity) < 150) return;
  const target = $('property-results');
  const diagram = $('property-diagram');
  const time = timeOfWork();
  const direction = Number($('property-direction').value) * Math.PI / 180;
  const hasEdits = Object.keys(ui.edits).length > 0;
  $('property-restore').disabled = !hasEdits;
  $('property-direction-label').hidden = ui.work.id !== 'constant-width-moon';
  try {
    const current = observeProperties(ui.work, ui.edits, time, ui.selection, direction);
    const baseline = hasEdits ? observeProperties(ui.work, {}, time, ui.selection, direction) : current;
    observation = {current, baseline, direction, time, wall: performance.now(), observedAt:new Date().toISOString()};
    const position = Number($('build-position').value);
    const partial = ui.mode === 'build' && position < buildSteps.length;
    const shown = partial ? assemblyFrame(buildSteps, position, false).shown : null;
    const lines = partial ? current.lines.filter(({id}) => formulas.get(id)?.elements.some((item) => shown.has(item.id))) : current.lines;
    $('property-context').textContent = (hasEdits ? '編集後・同時刻の基準値と比較' : '基準状態')
      + ' ／ 式時刻 ' + second(time) + ' ／ ' + (ui.editScope ?? '編集未実施')
      + (partial ? ' ／ 制作 ' + position + ' / ' + buildSteps.length + '、数値は完成モデル' : '');
    const focused=selected() ?? formulas.get(ui.work.id+'-'+focusFormulas[ui.work.id]);
    const detail=focused && currentMeta(focused.id);
    $('property-formula').textContent=detail ? focused.name+' / '+focused.id+'\n'
      + mathText(detail.elements[0].geometry)+'\n定義域 ['+detail.domain.map(compact).join(', ')+']'
      +'\n'+Object.entries({...detail.params,...detail.effective}).map(([key,value])=>key+' = '+describeNumber(value)).join(' / ') : '式を選択してください。';
    diagram.setAttribute('viewBox', current.box.join(' '));
    diagram.replaceChildren(
      ...lines.map(({id, points, role}) => svg('path', {d: pathData(points, false),
        fill: 'none', stroke: propertyStyles[role], 'stroke-width': role === 'curve' ? 2 : 1.25,
        'vector-effect': 'non-scaling-stroke', ...(id ? {'data-property-formula': id} : {})})),
      ...(partial ? [] : current.markers).map(({point, role}) => svg('circle', {cx: point[0], cy: point[1], r: 3.2, fill: propertyStyles[role]})));
    const rows = current.observations.map((item) => {
      const previous = baseline.observations.find(({name}) => name === item.name);
      const row = element('div', '', {'data-property-status': item.status, class: 'property-row'});
      row.append(element('strong', item.name), element('span', observationLabels[item.status], {class: 'property-status'}));
      const value = Number.isFinite(item.value) ? describeNumber(item.value) + ' ' + item.unit : '';
      const reference = hasEdits && Number.isFinite(previous?.value) ? ' ／ 基準 ' + describeNumber(previous.value) : '';
      const test = Number.isFinite(item.target) ? ' ／ ずれ ' + describeNumber(item.error) + ' ／ 許容 ' + describeNumber(item.tolerance) : '';
      row.append(element('p', value + reference + test || item.explanation || item.reason || '計算範囲外'));
      return row;
    });
    target.replaceChildren(...rows);
  } catch (error) {
    observation = undefined;
    diagram.replaceChildren();
    target.textContent = '未観測・未証明。' + error.message;
  }
}
const lightLevel = (time) => 1 + effectSpec.light * Math.sin(2 * Math.PI * time / ui.work.duration);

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
  if (geometry.kind === 'area') return formatExpression(geometry.top, 'x') + ' ≤ y ≤ ' + formatExpression(geometry.bottom, 'x');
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
    && (filter !== 'motion' || inCondition(formula).motion.length > 0)
    && (filter !== 'fixed' || inCondition(formula).motion.length === 0)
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
  if (!ui.playing) updateAnimalGuide();
}

function updateAnimalGuide() {
  const guide = $('animal-guide');
  const stageNote = $('animal-observation-stage');
  stageNote.hidden = guide.hidden || !guide.open;
  if (guide.hidden || !guide.open) return;
  const target = $('animal-guide-observation');
  const show = (text) => { target.textContent = text; stageNote.textContent = text; };
  if (ui.playing) { show('再生中。一時停止すると、選んだ式と0秒の違いを表示します。'); return; }
  const formula = selected() && inCondition(selected());
  if (!formula) { show('式か線を選ぶと、部位と停止時の変化をここに表示します。'); return; }
  try {
    const time = timeOfWork();
    const before = evaluateFormula(formula, 0, ui.work, getEdit(formula.id), false);
    const after = evaluateFormula(formula, time, ui.work, getEdit(formula.id), false);
    const changes = compare(before, after).filter(({key}) => key !== 'time');
    const coordinate = compareCoordinates(before, after);
    const values = changes.find(({key}) => key === 'effective');
    const current = values ? Object.entries(after.effective).map(([key,value]) => key + '=' + describeNumber(value)).join('、') : '';
    const lines = stage.rendered(formula.id);
    const drawn = after.visible && lines.some(({displayed,path}) => displayed && path);
    const highlighted = drawn && $('stage').getClientRects().length > 0 && !['view', 'build'].includes(ui.mode);
    const visibleText = highlighted ? '選択線を図で強調しています。' : '現在の画面では選択線の強調を見られません。';
    let observation = time === 0 ? '式の時刻は0秒です。' + (time !== ui.time ? '作品の動作を選ぶと式の時刻も変わります。' : '時刻を動かすと0秒と比較できます。')
      : coordinate?.key === 'coordinates' ? '対応する33点の比較で、配置後の座標が最大 ' + describeNumber(coordinate.after.maxDisplacement) + ' 作品座標単位変わりました。'
      : coordinate?.key === 'shape' ? '対応する33点の比較で、局所形状が変わりました。'
      : coordinate?.key === 'incomparable' ? '対応する座標を比較できません。'
      : '対応する33点の比較では座標の変化は検出されませんでした。';
    if (changes.length) observation += ' 式の状態：' + changes.map(({key}) => labels[key] ?? key).join('、') + 'が変化。';
    if (current) observation += ' 現在の実効値：' + current + '。';
    const clock = time === ui.time ? second(time) : '表示 ' + second(ui.time) + ' ／ 作品の式 ' + second(time);
    const rawNote = $('assembly-space').value === 'raw' ? ' 図は基本曲線、座標の比較は配置後です。' : '';
    show(formula.part + ' ／ ' + formula.name + ' · ' + clock + '。' + observation + visibleText + rawNote);
  } catch (error) { show('選択式の変化を確認できません：' + error.message); }
}

function selectFormula(id, fromStage = false) {
  if (ui.selection !== id) $('worker-replay-caption').hidden = $('worker-replay-preview').hidden = true;
  if (!formulas.has(id)) return;
  if (id !== ui.selection && $('coordinate-worker-status').textContent) invalidateWorker();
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
  renderCause();
  renderWindow();
  renderProperties(true);
  updateAnimalGuide();
}

const stage = createStage($('stage'), (ids) => {
  if (ui.mode === 'view') return;
  if (ids.length === 1) selectFormula(ids[0], true);
  if (ids.length > 1) {
    $('hits').replaceChildren(...ids.map((id) => action(formulas.get(id).name + ' · ' + id, 'hit', {'data-id': id})));
    $('hit-choices').hidden = false;
    $('hits').firstElementChild.focus({preventScroll: true});
  }
}, {hybrid: true});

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
  const partLabel = element('label', ui.work.sharedParameterScope === 'artwork' ? ' 作品全体の同名係数にも適用' : ' 部位内の同名係数にも適用');
  samePart.checked = ui.work.sharedParameterScope === 'artwork';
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
  editActions.append(action('選択式を原版へ', 'reset'), action('一つ戻す', 'undo', ui.undo.length ? {} : {disabled: ''}),
    action('やり直す', 'redo', ui.redo.length ? {} : {disabled: ''}));
  paramEditor.append(editActions, element('div', '', {id: 'forecast-result', class: 'hint', 'aria-live': 'polite'}));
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
    action('履歴を保存', 'save-history'), action('履歴を読込', 'open-history'),
    element('input', '', {type: 'file', id: 'settings-file', accept: '.json,application/json', hidden: ''}),
    element('input', '', {type: 'file', id: 'history-file', accept: '.json,application/json', hidden: ''}));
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
  renderForecast();
}

function updateInspector() {
  const formula = selected() && inCondition(selected());
  if (!formula || !$('live-inspector')) return;
  const frame = currentMeta(formula.id);
  const status = displayedAnalysis();
  const comparison = status.state === 'settled' ? ui.compareRecords.get(formula.id) ?? [] : [];
  const values = Object.entries(frame.effective).map(([key, value]) => key + ' = ' + compact(value));
  const coefficients = Object.entries(frame.params).map(([key, value]) => key + ' = ' + compact(value));
  $('live-inspector').textContent = '';
  const line = (text) => element('p', text, {class: 'inspector-meta'});
  $('live-inspector').append(line('表示値の式時刻 ' + second(frame.t)),
    line('定義域 [' + frame.domain.map(compact).join(', ') + '] · ' + (frame.visible ? '表示中' : '非表示')),
    line(formula.motion.length ? '動作対象　' + formula.motion.map((key) => labels[key]).join('、') : '固定'),
    element('p', freshnessLabel(status) + (status.state === 'settled'
      ? comparison.length ? ' ／ 変化　' + comparison.map(({key}) => labels[key]).join('、') : ' ／ 変化なし' : ''),
    {class: 'inspector-meta', 'data-inspector-comparison': ''}));
  if (coefficients.length) $('live-inspector').append(line('入力　' + coefficients.join(' / ')));
  if (values.length) $('live-inspector').append(line('実効　' + values.join(' / ')));
  if (formula.parentExpressions) $('live-inspector').append(line('親行列　[' + frame.parent.map(compact).join(', ') + ']'));
  const graph = dependencies(formula, frame);
  if (comparison.length && graph.length) {
    const details = element('details');
    details.append(element('summary', '計算上の依存関係'), element('p',
      graph.map(([source, target]) => source + ' → ' + target).join(' ／ '), {class: 'hint'}));
    $('live-inspector').append(details);
  }
}

function camera(t, condition = ui.category) {
  const phase = t / ui.work.duration;
  return condition === 'camera' ? [Math.sin(phase * Math.PI * 2) * effectSpec.camera, 0] : [0, 0];
}

const secondary = createStage($('comparison-stage'), () => {});
let secondaryWork = '';

function renderSecondary(edition) {
  const comparing = ui.mode === 'compare';
  const original = $('timeline-original').checked;
  const assembling = ui.mode === 'build' && ($('build-dual').checked || original);
  $('comparison-panel').hidden = !(comparing || assembling);
  panel.dataset.secondary = comparing || assembling ? 'true' : 'false';
  if (!comparing && !assembling) return;
  $('comparison-picker').hidden = !comparing;
  const other = comparing ? lookup.get($('comparison-work').value) ?? works[1] : edition;
  if (secondaryWork !== other.id) { secondary.reset(other); secondaryWork = other.id; }
  const pos = Math.max(0, Number($('build-position').value) - (original ? 0 : 1));
  $('comparison-title').textContent = comparing ? '作品比較' : original ? '基準順の同じ位置' : '一手前の作品';
  $('comparison-label').textContent = comparing ? other.title + ' ／ ' + second(Math.min(ui.time, other.duration))
    : '組立位置 ' + pos + ' ／ 現在位置 ' + Math.max(0, Number($('build-position').value));
  secondary.render(other, {t: Math.min(ui.time, other.duration), edits: assembling ? ui.edits : {}, graph: ui.graph, raw: false,
    selection: '', pins: new Set(), solo: false, overlay: false, count: Infinity, unit: 'formula', view: other.viewBox,
    dim: false, cull: true, assembly: assembling ? assemblyFrame(original ? baseBuildSteps : buildSteps, pos, false) : null});
}

function renderStage(frames) {
  const raw = $('assembly-space').value === 'raw';
  const pan = camera(ui.time);
  const view = ui.view ?? (raw ? ui.work.rawViewBox ?? [-180, -140, 940, 610] : workDimensions());
  const edition = ui.category === 'cloud' && ui.work.id === 'fuji' ? cloudWork : ui.work;
  const pos = Number($('build-position').value);
  const used = stage.render(edition, {t: timeOfWork(), edits: ui.edits, graph: ui.graph || raw, raw, selection: ui.selection,
    pins: ui.pins, solo: ui.mode !== 'view' && $('solo').checked, overlay: ui.mode !== 'view' && $('overlay').checked,
    count: ['view', 'compare', 'build'].includes(ui.mode) ? Infinity : Number($('assembly-count').value), unit: $('assembly-unit').value,
    view: [view[0] + pan[0], view[1] + pan[1], view[2], view[3]], dim: !['view', 'build'].includes(ui.mode), cull: true,
    assembly: ui.mode === 'build' ? assemblyFrame(buildSteps, pos) : null,
    renderer: $('renderer').value, heat: ui.mode === 'motion' ? heatMarks : null,stamp:frameStamp(),
    detail:$('display-detail').checked, frames: frames instanceof Map ? frames : undefined, trace: $('display-work').checked,
    forceAll:$('research-force-all').checked});
  $('display-work-status').hidden = !used;
  if (used) {
    const paintOnly = used.painted.length - used.evaluated.length;
    const edited = used.edited.slice(0, 6).join('、');
    $('display-work-status').textContent = '再計算 ' + used.evaluated.length + ' 式（Worker ' + used.workerValues
      + '） · 描画判定のみ ' + paintOnly + ' · 据え置き ' + (used.model - used.painted.length)
      + (edited ? ' · 変更対象 ' + edited : '');
    $('display-work-status').title = '再計算 ' + used.evaluated.slice(0, 50).join('、') + ' · 描画判定 ' + used.painted.slice(0, 50).join('、');
  }
  const filter = ui.category === 'light' || effectEnabled ? 'brightness(' + (effectEnabled ? 1.10 : lightLevel(ui.time)) + ') saturate(1.12)' : '';
  $('stage').style.filter = filter;
  $('stage').parentElement.style.setProperty('--stage-filter', filter || 'none');
  const renderer = $('stage').dataset.renderer;
  $('renderer-status').textContent = renderer === 'webgl-svg' ? 'Canvasラスタ → WebGL合成、選択はSVG'
    : renderer === 'canvas-svg' ? ($('renderer').value === 'webgl' ? 'WebGL未使用／Canvas＋SVG' : 'Canvas＋SVG')
    : 'SVG';
  if ($('display-detail').checked) $('renderer-status').textContent+=' ／ 開いた非選択線の折線誤差0.35 CSS px以内';
  streams.drawTime = ui.time;
  renderStreamStamp();
  if ($('window-mode').value !== 'off') updateWindowStamp();
  const formula = selected();
  $('selection-label').hidden = !formula || ui.mode === 'view';
  if (formula) $('selection-label').textContent = '選択中　' + formula.part + ' ／ ' + formula.name + ' · ' + formula.id;
  renderSecondary(edition);
  if (!ui.playing) updateAnimalGuide();
}

function compareFrames(a, b, before = ui.edits, after = ui.edits, condition = ui.category, includeCoordinates = true) {
  const at = condition === 'camera' || condition === 'light' ? 0 : a;
  const bt = condition === 'camera' || condition === 'light' ? 0 : b;
  const changes = new Map();
  const index=modelIndex(condition==='cloud'&&ui.work.id==='fuji'?cloudWork:ui.work);
  const edited=changedEdits(before,after);
  const candidates=at===bt ? edited : (edited.length ? new Set([...index.moving,...edited]) : index.moving);
  for (const id of candidates) {
    const formula=index.formulaMap.get(id);
    if (!formula) continue;
    const prior = before[formula.id];
    const next = after[formula.id];
    const first = evaluateFormula(formula, at, ui.work, prior, false);
    const last = evaluateFormula(formula, bt, ui.work, next, false);
    const result = compare(first, last);
    if ((includeCoordinates === true || includeCoordinates === formula.id)
      && (result.some(({key}) => ['expression', 'coefficients', 'domain', 'effective', 'local', 'parent'].includes(key))
        || (at!==bt && index.coordinateClock.has(id)))) {
      const difference = compareCoordinates(first, last);
      if (difference) {
        if (!result.length && at!==bt) result.push({key:'time',before:at,after:bt});
        result.push(difference);
        if (difference.after.shapeDisplacement > 1e-8) result.push({key: 'shape', before: '局所形状A', after: {maxDisplacement: difference.after.shapeDisplacement}});
      }
      const sampling = compareSampling(first, last);
      if (sampling) result.push(sampling);
    }
    if (result.length) changes.set(formula.id, result);
  }
  return changes;
}

const freshnessText = {pending: '解析中', unobserved: '解析未観測', settled: '比較確定', older: '前回の比較'};
function displayedAnalysis() {
  return analysisStatus(streams, comparisonStamp, streams.drawTime, ui.journal.model, ui.playing);
}

function freshnessLabel(status) {
  return freshnessText[status.state] + (status.analysisTime === null ? ''
    : '　A ' + second(status.a) + ' → B ' + second(status.b) + ' ／ 計算時の描画 ' + second(status.analysisTime));
}

function updateWindowStamp() {
  const metadata = $('window-body').querySelector('[data-freshness]');
  if (!metadata) return;
  const status = displayedAnalysis();
  metadata.dataset.freshness = status.state;
  metadata.textContent = '描画 ' + second(streams.drawTime) + ' ／ ' + freshnessLabel(status);
  for (const line of $('window-body').querySelectorAll('[data-delta]')) line.hidden = status.state !== 'settled';
}

function renderWindow() {
  const window = $('formula-window');
  const mode = $('window-mode').value;
  if (mode === 'off') { window.hidden = true; return; }
  const building = ui.mode === 'build' && buildSteps[Number($('build-position').value) - 1];
  const formula = inCondition(selected() ?? (building ? formulas.get(building.formula) : undefined) ??
    formulas.get(ui.compareRecords.keys().next().value) ?? ui.work.formulas.find((item) => item.motion.length));
  window.hidden = mode === 'off' || !formula;
  if (window.hidden) return;
  const frame = currentMeta(formula.id);
  const status = displayedAnalysis();
  const flags = status.state === 'settled' ? ui.compareRecords.get(formula.id) ?? [] : [];
  window.dataset.window = mode;
  window.dataset.corner = $('window-corner').value;
  window.dataset.follows = String((mode === 'follow' || (mode === 'lens' && $('lens-anchor').value === 'follow'))
    && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  window.style.setProperty('--window-width', $('window-width').value + 'px');
  window.style.setProperty('--window-size', $('window-size').value + 'px');
  window.style.setProperty('--window-opacity', $('window-opacity').value);
  const body = $('window-body');
  const lines = [element('strong', formula.name), element('p', '', {'data-freshness': status.state}),
    element('p', '表示値の式時刻 ' + second(frame.t) + ' · ' + formula.part)];
  if ($('window-content').value === 'formula' || mode === 'scouter') lines.push(element('p', mathText(frame.elements[0].geometry)));
  else lines.push(element('p', flags.length ? flags.map(({key}) => labels[key]).join(' ／ ')
    : status.state === 'settled' ? '比較で変化なし' : '現在の描画に対する比較は未確定', {'data-delta': ''}));
  if (mode === 'timeline') {
    for (const record of ui.journal.entries.slice(0, 3)) lines.push(element('p', second(record.a) + ' → ' + second(record.b) + '　' + record.summary.join('、')));
  }
  const density = $('window-density').value;
  if (density !== 'short' || mode === 'scouter') {
    lines.push(element('p', formula.id + ' · 定義域 [' + frame.domain.map(compact).join(', ') + ']'));
    const input = Object.entries(frame.params).map(([key, value]) => key + '=' + compact(value));
    if (input.length) lines.push(element('p', '入力 ' + input.join(' ／ ')));
    for (const [name, value] of Object.entries(frame.effective)) {
      const difference = flags.find(({key}) => key === 'effective');
      const before = difference?.before[name];
      const valueLine = element('p', name + ' = ' + compact(value));
      if (before !== undefined) valueLine.append(element('span', '　Δ ' + compact(difference.after[name] - before), {'data-delta': ''}));
      lines.push(valueLine);
    }
    const cause = dependencies(formula, frame).slice(0, 4).map(([a, b]) => a + ' → ' + b).join(' ／ ');
    if (cause) lines.push(element('p', cause));
    lines.push(element('small', formula.provenance));
  }
  if (density === 'research') {
    const points = evaluateFormula(formula, timeOfWork(), ui.work, getEdit(formula.id)).elements[0].points;
    if (points.length) lines.push(element('p', '最初の描画座標 (' + points[0].map(compact).join(', ') + ')'));
    lines.push(element('p', 'A/Bの差分 ' + (flags.map(({key}) => labels[key]).join('、')
      || (status.state === 'settled' ? 'なし' : '未確定'))));
    lines.push(element('small', '出典 ' + (formula.source ?? '工房のオリジナルモデル')));
  }
  body.replaceChildren(...lines);
  updateWindowStamp();
  if (mode === 'lens' || mode === 'follow') {
    const paths = [...$('stage').querySelectorAll('[data-formula="' + CSS.escape(formula.id) + '"]')].filter((path) => path.style.display !== 'none');
    if (!paths.length) return;
    const bounds = paths[0].getBBox();
    if (mode === 'lens') {
      const lens = $('window-lens');
      const magnify = Number($('lens-magnify').value);
      const distortion = Number($('lens-distortion').value);
      const w = (bounds.width + 16) / magnify, h = (bounds.height + 16) / magnify;
      lens.setAttribute('viewBox', [bounds.x + (bounds.width - w) / 2, bounds.y + (bounds.height - h) / 2, w, h].join(' '));
      lens.setAttribute('preserveAspectRatio', 'none');
      lens.style.transform = 'scaleX(' + distortion + ')';
      lens.replaceChildren(...paths.map((path) => svg('path', {d: path.getAttribute('d'), stroke: '#9f412b', fill: 'none', 'stroke-width': 2})));
    }
    if (window.dataset.follows === 'true') {
      const [left, top, width, height] = $('stage').getAttribute('viewBox').split(' ').map(Number);
      const x = 100 * (bounds.x + bounds.width - left) / width;
      const y = 100 * (bounds.y + bounds.height - top) / height;
      window.style.setProperty('--window-x', Math.max(2, Math.min(52, x)) + '%');
      window.style.setProperty('--window-y', Math.max(2, Math.min(70, y)) + '%');
    }
  }
}

function differences() {
  if (ui.replay) return [ui.replay.a, ui.replay.b, ui.replay.before, ui.replay.after, ui.replay.condition];
  switch ($('compare-mode').value) {
    case 'ab': return [clampTime($('time-a').valueAsNumber), clampTime($('time-b').valueAsNumber), ui.edits, ui.edits];
    case 'previous': return [ui.previous, ui.time, ui.edits, ui.edits];
    case 'edit': return [ui.time, ui.time, emptyEdit, ui.edits];
    default: return [0, ui.time, ui.edits, ui.edits];
  }
}

function renderStreamStamp() {
  const status = displayedAnalysis();
  $('stream-status').textContent = '描画 ' + second(streams.drawTime) + ' ／ ' + freshnessLabel(status)
    + ' ／ 作業世代 ' + streams.epoch;
  $('stream-status').dataset.draw = streams.drawTime;
  $('stream-status').dataset.analysis = streams.analysisTime ?? '';
  $('stream-status').dataset.model = ui.journal.model;
  $('stream-status').dataset.serial = comparisonStamp?.serial ?? '';
  $('stream-status').dataset.state = status.state;
  $('stream-status').dataset.a = status.a ?? '';
  $('stream-status').dataset.b = status.b ?? '';
  $('cause-graph').dataset.freshness = status.state;
  const inspector = $('live-inspector')?.querySelector('[data-inspector-comparison]');
  if (inspector && status.state !== 'settled') inspector.textContent = freshnessLabel(status);
}

function renderCause() {
  const target = $('cause-graph');
  if (!$('cause-panel').open) return;
  if (!selected()) { target.textContent = '作品か式一覧で数式を選んでください。'; return; }
  const state = $('cause-state').value;
  const [a, b, before, after, condition = ui.category] = differences();
  let t = ui.time, edit = getEdit(ui.selection), formula = inCondition(selected()), source = '現在';
  if (state === 'original') { edit = emptyEdit; formula = selected(); source = '原版'; }
  if (state === 'before' || state === 'after') {
    t = state === 'before' ? a : b;
    edit = (state === 'before' ? before : after)[ui.selection];
    formula = inCondition(selected(), condition);
    source = (state === 'before' ? 'A' : 'B') + (ui.replay ? '・履歴 ' + (state === 'before' ? ui.replay.generationA : ui.replay.generationB) : '');
  }
  if (['camera', 'light'].includes(['before', 'after'].includes(state) ? condition : ui.category) && state !== 'original') t = 0;
  const frame = evaluateFormula(formula, t, ui.work, edit, false);
  const edges = dependencies(formula, frame);
  const altered = new Set();
  const status = displayedAnalysis();
  const sameComparison = status.state === 'settled' && status.a === a && status.b === b && status.condition === condition;
  for (const {key, before, after} of (sameComparison ? ui.compareRecords.get(formula.id) ?? [] : [])) {
    if (key === 'coefficients' || key === 'effective') {
      for (const variable of Object.keys(after)) {
        if (Math.abs(after[variable] - before[variable]) > 1e-8) altered.add(variable);
      }
    }
    if (key === 'time') { altered.add('t'); altered.add('phase'); }
    if (key === 'local') altered.add('局所変換');
    if (key === 'parent') altered.add('親変換');
    if (key === 'shape') altered.add('局所形状');
    if (key === 'coordinates') altered.add('描画座標');
    if (key === 'visibility') altered.add('表示状態');
  }
  const graph = element('div', '', {class: 'cause-grid'});
  for (const [from, to] of edges) {
    const edge = element('div', '', {class: 'cause-edge', 'data-from': from, 'data-to': to,
      'data-changed': String(state !== 'original' && altered.has(from) && altered.has(to))});
    edge.append(element('span', from), element('span', '→'), element('span', to));
    graph.append(edge);
  }
  target.replaceChildren(element('p', formula.name + ' · ' + source + ' · ' + second(frame.t), {class: 'hint'}),
    element('p', '矢印は参照関係。着色は ' + (sameComparison ? '表示中のA/B比較で両端に観測された差です。' : '比較の確定を待っています。'), {class: 'hint'}), graph);
}

const heatColors = {expression: '#a73748', effective: '#a45911', coordinates: '#043cca', impact: '#6840a0', visibility: '#00796c'};
function updateHeat(sceneChanged = false) {
  const kind = $('heat-mode').value;
  heatMarks = new Map();
  const parts = new Set();
  if (kind === 'impact') for (const [id, fields] of ui.compareRecords) {
    if (fields.some((field) => field.key === 'coordinates')) parts.add(formulas.get(id)?.partId);
  }
  for (const formula of kind === 'impact' ? ui.work.formulas : []) {
    if (parts.has(formula.partId)) heatMarks.set(formula.id, {category: kind, color: heatColors[kind], opacity: .72});
  }
  if (Object.hasOwn(heatColors, kind) && kind !== 'impact') {
    for (const [id, fields] of ui.compareRecords) {
      const match = fields.find(({key}) => kind === key);
      if (match) heatMarks.set(id, {category: kind, color: heatColors[kind], opacity: kind === 'coordinates'
        ? .30 + .70 * Math.min(1, match.after.maxDisplacement / 100) : .82});
    }
  }
  $('stage').parentElement.dataset.sceneHeat = kind === 'scene' && sceneChanged ? 'active' : '';
  $('heat-legend').textContent = kind === 'off' ? '' : kind === 'scene'
    ? (sceneChanged ? '紫枠　カメラ・色彩・照明の変化' : '選択区間の画面側の変化なし')
    : kind === 'coordinates' ? '青　共通パラメーターの描画座標差。100作品座標単位で濃さが上限。'
    : (heatMarks.size + ' 式　同じ分類色で表示。量の大小を表す色ではありません。');
  if (kind !== 'off' || ui.wasHeat) renderStage();
  ui.wasHeat = kind !== 'off';
}

function probeInterval() {
  const [a, b, before, after, condition = ui.category] = differences();
  const info = $('interval-result');
  if (before !== after || a === b) { info.textContent = '同じ編集世代の異なる時刻を選択してください。'; return; }
  if (['camera', 'light'].includes(condition)) { info.textContent = 'この対照では図形の式時刻を固定しています。'; return; }
  const ordered = ui.work.formulas.filter((formula) => formula.id !== ui.selection);
  if (selected()) ordered.unshift(selected());
  const interior = [];
  const counts = {fixed: 0, endpoint: 0, returned: 0, unobserved: Math.max(0, ordered.length - 160)};
  for (const item of ordered.slice(0, 160)) {
    const formula = inCondition(item, condition);
    let result;
    try { result = probeFormula(ui.work, formula, before[item.id], after[item.id], a, b); }
    catch { result = {status: 'unobserved'}; }
    counts[result.status]++;
    if (result.status === 'returned') interior.push([item, result.at]);
  }
  info.replaceChildren(element('p', '単純な時刻条件の境界と有限標本を観測。途中で変化して復帰 ' + counts.returned
    + ' 式・端点差 ' + counts.endpoint + ' 式・時刻非依存 ' + counts.fixed + ' 式・未証明または対象外 ' + counts.unobserved + ' 式。'));
  for (const [item, t] of interior.slice(0, 18)) info.append(action(item.name + ' ' + second(t), 'select', {'data-id': item.id}));
  if (!selected()) {
    info.append(element('p', '座標式の区間変化を調べるには、作品または一覧で対象の式を選択します。'));
    return;
  }
  try {
    const formula = inCondition(selected(), condition);
    const inspected = observeTime(ui.work, formula, before[formula.id], after[formula.id], a, b);
    info.append(element('p', formula.name + ' ／ 座標とメタデータ ' + inspected.samples + ' 時刻・境界 ' + inspected.cuts.length
      + ' 件 ／ 観測最大変位 ' + describeNumber(inspected.maximum) + ' 作品座標単位', {'data-coordinate-observation': inspected.status}));
    info.append(element('p', inspected.reason));
    for (const {from, to} of inspected.changes ?? []) info.append(element('p', '変化を観測 ' + second(from) + ' – ' + second(to)));
  } catch (error) { info.append(element('p', '未観測。' + error.message)); }
}

function inspectDisplacement() {
  const result = $('displacement-result');
  const [a, b, before, after, condition = ui.category] = differences();
  const formula = inCondition(selected(), condition);
  if (!formula) { result.textContent = '作品または一覧で数式を選択してください。'; return; }
  const equationTime = (time) => condition === 'camera' || condition === 'light' ? 0 : time;
  try {
    const first = evaluateFormula(formula, equationTime(a), ui.work, before[formula.id], false);
    const last = evaluateFormula(formula, equationTime(b), ui.work, after[formula.id], false);
    const legacy = compareCoordinates(first, last);
    const dense = measureDisplacement(first, last, 256);
    const proof = certifyDisplacement(first,last);
    const stationary=stationarySearch(first,last);
    const outwardDisplay=(n,direction)=>String(Math.max(0,n+direction*Math.max(Number.MIN_VALUE,Math.abs(n)*Number.EPSILON*4)));
    result.textContent = dense.reason ? '未観測。' + dense.reason : '33点方式 ' + describeNumber(legacy?.after?.maxDisplacement ?? 0)
      + ' ／ 高密度と適応追加の観測最大 ' + describeNumber(dense.maximum) + ' ' + dense.unit
      + ' ／ 観測点 ' + dense.count + '（要素・枝の合計） ／ 未観測点間隔の最大 Δu ' + describeNumber(dense.largestGap)
      + ' ／ 許容誤差 ' + describeNumber(dense.tolerance) + '。標本上の最大値。';
    result.append(element('p', proof.state==='exact' ? '数学的に保証した区間最大値 '+proof.maximum+' '+proof.unit+'。'+proof.reason
      : proof.state==='enclosure' ? '数学的に保証した最大値の包含区間 ['+outwardDisplay(proof.minimum,-1)+', '+outwardDisplay(proof.maximum,1)+'] '+proof.unit+'。'+proof.reason
        : '区間全体は未証明。'+proof.reason, {'data-proof':proof.state}));
    if (proof.assumption) result.append(element('p',proof.assumption));
    if (stationary) result.append(element('p','差分微分による数値極値 '+describeNumber(stationary.maximum)+' ／ 候補 '
      +stationary.candidates+' 点・探索 '+stationary.brackets+' 分割。停留点の網羅は未証明。'));
    result.dataset.method = dense.reason ? 'unobserved' : 'dense-adaptive';
  } catch (error) { result.textContent = '未観測。' + error.message; }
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
  const analysisStart=measureStart();
  const stamp = streams.issue(ui.time, ui.journal.model);
  const [a, b, before, after, condition = ui.category] = differences();
  const selectedOnly = ui.playing && formulas.size >= 1000 && !['coordinates', 'impact'].includes($('heat-mode').value);
  let records;
  try {
    records = compareFrames(a, b, before, after, condition, selectedOnly ? ui.selection : true);
  } catch (error) {
    ui.compareRecords = new Map();
    comparisonStamp = undefined;
    streams.analysisTime = null;
    renderStreamStamp();
    $('diff-summary').textContent = '比較を停止しました。' + error.message;
    $('diff-list').replaceChildren();
    updateInspector();
    return;
  }
  if (!streams.accept(stamp, ui.journal.model)) return;
  ui.compareRecords = records;
  comparisonStamp = {...stamp, a, b, condition};
  const camA = camera(a, condition);
  const camB = camera(b, condition);
  const camChanged = Math.abs(camA[0] - camB[0]) > 1e-8;
  const affected = [...ui.compareRecords.values()].filter((items) => items.some(({key}) => key === 'coordinates')).length;
  const inputs = [...ui.compareRecords.values()].filter((items) => items.some(({key}) => ['expression', 'coefficients', 'domain'].includes(key))).length;
  $('diff-summary').textContent = second(a) + ' → ' + second(b) + '　変化 ' + ui.compareRecords.size
    + ' 件 / 変化なし ' + (formulas.size - ui.compareRecords.size) + ' 件'
    + '　式・入力・定義域 ' + inputs + ' 件 / 描画座標に波及 ' + affected + ' 件'
    + (selectedOnly ? '（再生中は選択式の座標を比較、停止時に全件）' : '')
    + (camChanged ? '　カメラ Δx = ' + compact(camB[0] - camA[0]) : '')
    + (condition === 'light' && Math.abs(lightLevel(a) - lightLevel(b)) > 1e-8 ? '　照明演出 Δ = ' + compact(lightLevel(b) - lightLevel(a)) : '')
    + (ui.replay ? '　履歴 ' + ui.journal.model.split(':').at(-1).slice(0, 12) + ' ／ ' + ui.replay.generationA + ' → ' + ui.replay.generationB : '');
  updateInspector();
  renderWindow();
  renderStreamStamp();
  renderProperties(force);
  measureEnd('analysis',analysisStart);
  if (ui.mode === 'motion') {
    renderCause();
    updateHeat(camChanged || (condition === 'light' && Math.abs(lightLevel(a) - lightLevel(b)) > 1e-8)
      || [...ui.compareRecords.values()].some((changes) => changes.some(({key}) => key === 'style')));
  }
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
  const changed = compareFrames(previous, now, ui.edits, ui.edits, ui.category, false);
  const movedCamera = Math.abs(camera(previous)[0] - camera(now)[0]) > 1e-8;
  const relit = ui.category === 'light' && Math.abs(lightLevel(previous) - lightLevel(now)) > 1e-8;
  if (!changed.size && !movedCamera && !relit) return;
  const summary = [...new Set([...changed.values()].flatMap((items) => items.map((item) => labels[item.key])))];
  if (movedCamera) summary.push(labels.camera);
  if (relit) summary.push(labels.style);
  ui.journal.append({kind: 'motion', before: ui.edits, after: ui.edits, a: previous, b: now, condition: ui.category,
    name: '動作', count: changed.size, summary});
  if (ui.mode === 'motion') renderHistory();
}

function renderHistory() {
  $('history').replaceChildren(...(ui.journal.entries.length ? ui.journal.entries.map(({id, a, b, name, count, summary, generationB}) => {
    const item = element('li', name + '　' + second(a) + ' → ' + second(b) + '　' + generationB + ' · ' + count + ' 件　' + summary.join('、') + ' ');
    item.append(action('当時の状態で比較', 'history-compare', {'data-id': id}));
    item.append(action('Bを作業状態へ', 'history-restore', {'data-id': id}));
    return item;
  }) : [element('li', '再生・シークした変化がここに表示されます。')]));
}

function renderTracks() {
  if (ui.mode !== 'motion') return;
  $('track-keyframes').textContent = '作品の節目　' + (ui.work.keyframes ?? []).map(({time, label}) => second(time) + ' ' + label).join(' ／ ');
  const entries = [...parts].map(([id, list]) => [id, list.map((formula) => inCondition(formula)).filter((formula) => formula.motion.length)]).filter(([, list]) => list.length);
  const tracks = entries.slice(0, 16).map(([id, list]) => ({title: list[0].part, formulas: list, id, action: 'track-part'}));
  if (selected()) tracks.unshift({title: selected().name, formulas: [inCondition(selected())], id: ui.selection, action: 'select'});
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

function setTime(t, record = false, frames) {
  const previous = ui.time;
  ui.previous = previous;
  ui.time = clampTime(t);
  try {
    renderStage(frames);
  } catch (error) {
    ui.time = previous;
    $('time').value = previous;
    pause(false);
    notify('安全停止。直前の時刻と編集状態を保持しました。' + error.message);
    return false;
  }
  $('time').value = ui.time;
  $('clock').textContent = second(ui.time) + ' / ' + second(ui.work.duration);
  for (const marker of document.querySelectorAll('.playhead')) marker.style.left = ui.time * 100 / ui.work.duration + '%';
  if (record) addHistory(ui.previous, ui.time);
  const rate = streamRates[$('stream-mode').value];
  const now = performance.now();
  if (!ui.playing || now - lastAnalysisWall + 1 >= 1000 / rate.analyze) {
    refreshComparison();
    lastAnalysisWall = now;
  } else if (rate.focus && selected()) {
    updateInspector();
    renderWindow();
  }
  return true;
}

function playFrame(ms) {
  if (!ui.playing) return;
  if (!ui.lastFrame) {
    ui.lastFrame = ms;
    ui.sampleIndex = 0;
    ui.trackClock = ui.time;
  }
  const step = 1 / streamRates[$('stream-mode').value].draw;
  const index = Math.floor(((ms - ui.lastFrame + 1) / 1000) / step);
  if (index === ui.sampleIndex || parallelReplay.busy()) {
    ui.pendingFrame = requestAnimationFrame(playFrame);
    return;
  }
  const elapsed = (index - ui.sampleIndex) * step * Number($('speed').value);
  ui.sampleIndex = index;
  const end = ui.work.duration;
  const next = ui.time + elapsed;
  const target = next >= end ? (ui.work.loop ? next % end : end) : next;
  const finish = (frames) => {
    if (!ui.playing) return;
    if (next >= end && !ui.work.loop) {
      addHistory(ui.trackClock, end);
      if (setTime(end, false, frames)) pause();
      return;
    }
    if (next >= end) {
      addHistory(ui.trackClock, end);
      ui.trackClock = 0;
    }
    if (!setTime(target, false, frames)) return;
    if (ui.time - ui.trackClock >= .15) {
      addHistory(ui.trackClock, ui.time);
      ui.trackClock = ui.time;
    }
    ui.pendingFrame = requestAnimationFrame(playFrame);
  };
  if ($('worker-replay').checked && !ui.workerFailed && ui.category === 'art' && !ui.work.id.startsWith('synthetic-')) {
    const generation = editGeneration;
    const work = ui.work;
    const edits = ui.edits;
    const preview = $('worker-replay-preview');
    const id = ui.selection;
    const raster = id && $('worker-replay-pixels').checked && ms - ui.previewAt >= 100
      ? {id,view:ui.view ?? work.viewBox} : undefined;
    if (raster) ui.previewAt = ms;
    parallelReplay.request(work, edits, target, raster, ({frames, elapsed: evaluationMs, reason, pixels}) => {
      if (generation !== editGeneration || work !== ui.work || edits !== ui.edits || !ui.playing) return;
      $('worker-replay-status').dataset.result = reason ? 'fallback' : 'worker';
      $('worker-replay-status').textContent = reason ? '同期へ復帰 · ' + reason
        : 'Worker座標 ' + frames.size + ' 式 · ' + evaluationMs.toFixed(2) + ' ms';
      if (raster && id === ui.selection && $('worker-replay-pixels').checked) {
        const context = pixels && preview.getContext('2d');
        preview.hidden = !context;
        preview.dataset.observation = context ? 'observed' : 'unobserved';
        const caption = $('worker-replay-caption');
        caption.hidden = false;
        caption.textContent = context ? '選択式 ' + id + ' · 採取 ' + second(target) + ' · Workerの別描画'
          : '選択式のOffscreenCanvas画素は未観測';
        if (context) context.putImageData(new ImageData(pixels,previewWidth,previewHeight),0,0);
      }
      if (reason) ui.workerFailed = true;
      finish(frames);
    });
    return;
  }
  finish();
}

function pause(record = true) {
  const active = ui.playing;
  parallelReplay.cancel();
  $('worker-replay-caption').hidden = $('worker-replay-preview').hidden = true;
  if (active && record) addHistory(ui.trackClock, ui.time);
  ui.playing = false;
  if (ui.pendingFrame !== null) cancelAnimationFrame(ui.pendingFrame);
  ui.pendingFrame = null;
  ui.lastFrame = 0;
  $('play').disabled = false;
  $('pause').disabled = true;
  if (active && record) refreshComparison(true);
  updateAnimalGuide();
}

function start() {
  if (ui.playing) return;
  if (ui.time >= ui.work.duration) setTime(0);
  ui.playing = true;
  updateAnimalGuide();
  ui.workerFailed = false;
  ui.previewAt = -Infinity;
  $('worker-replay-status').textContent = '';
  delete $('worker-replay-status').dataset.result;
  $('play').disabled = true;
  $('pause').disabled = false;
  ui.pendingFrame = requestAnimationFrame(playFrame);
}

function setMode(mode) {
  stopBuild();
  ui.mode = mode;
  panel.dataset.mode = mode;
  const stageOnly = ['view', 'build', 'compare', 'guide'].includes(mode);
  mobile.hidden = stageOnly;
  if (stageOnly) setPanel('stage');
  if (mode === 'view') { ui.graph = false; $('assembly-space').value = 'scene'; setPanel('stage'); }
  if (mode === 'graph') ui.graph = true;
  if (mode === 'build') { pause(); ui.graph = false; $('assembly-space').value = 'scene'; updateBuild(); }
  $('build-panel').hidden = mode !== 'build';
  $('guide-panel').hidden = mode !== 'guide';
  $('property-panel').hidden = !['analysis', 'graph', 'motion', 'build', 'experiment'].includes(mode);
  for (const button of $('modes').querySelectorAll('button')) button.setAttribute('aria-pressed', button.dataset.mode === mode);
  renderModeButtons();
  renderStage();
  refreshComparison(true);
  renderTracks();
  renderHistory();
}

function stopBuild() {
  clearTimeout(buildTimer);
  buildTimer = undefined;
  $('build-play').disabled = false;
}

function timelineKey() { return [ui.work.id, $('build-unit').value, $('build-order').value].join(':'); }

function renderTimelineEditor(keep = '') {
  $('timeline-edit').hidden = buildSteps.length > 500;
  if (buildSteps.length > 500) return;
  const picker = $('timeline-step');
  picker.replaceChildren(...buildSteps.map((step, index) => element('option',
    (index + 1) + '　' + (kinds[step.name] ?? step.name), {value: step.id})));
  if (keep && buildSteps.some(({id}) => id === keep)) picker.value = keep;
  $('timeline-hold').value = buildSteps[picker.selectedIndex]?.hold ?? 1;
  $('timeline-caption').value = buildSteps[picker.selectedIndex]?.caption ?? '';
}

function setBuildTimeline(timeline, keep = '') {
  stopBuild();
  buildTimeline = timeline;
  timelines.set(timelineKey(), timeline);
  buildSteps = timelineSteps(baseBuildSteps, timeline);
  renderTimelineEditor(keep);
  renderBuild();
}

function updateBuild(reset = false) {
  baseBuildSteps = assemblySteps(ui.work, $('build-unit').value, $('build-order').value);
  buildTimeline = timelines.get(timelineKey()) ?? naturalTimeline(ui.work, baseBuildSteps);
  buildSteps = timelineSteps(baseBuildSteps, buildTimeline);
  const input = $('build-position');
  input.max = buildSteps.length;
  if (reset) input.value = 0;
  renderTimelineEditor();
  renderBuild();
}

function renderBuild() {
  const position = Number($('build-position').value);
  const step = buildSteps[position - 1];
  $('build-counter').value = position + ' / ' + buildSteps.length;
  const labels = {learn: '学習順・数式形式', curated: '演出順・地色と動作式を優先',
    paint: ['formula', 'element'].includes($('build-unit').value) ? '元の描画順に沿う追加' : 'グループの描画初出順'};
  const ranks = step?.paintRanks;
  $('build-note').textContent = (step ? '追加　' + (kinds[step.name] ?? step.name) : '描画前') + ' ／ '
    + (timelines.has(timelineKey()) ? '編集した追加順 ／ 基準 ' : '') + labels[$('build-order').value]
    + (ranks ? ' ／ この単位の元描画番号 ' + ranks.slice(0, 8).join('・')
      + (ranks.length > 8 ? '…（' + ranks.length + '要素）' : '') : '') + ' ／ 重なりは元の描画順'
    + (step?.caption ? ' ／ キーフレーム ' + step.caption : '');
  if (ui.mode === 'build') { renderStage(); renderWindow(); renderProperties(true); }
}

function runBuild() {
  const input = $('build-position');
  const forward = $('build-direction').value === '1';
  if (forward ? Number(input.value) >= buildSteps.length : Number(input.value) <= 0) { stopBuild(); return; }
  if (forward) input.stepUp();
  else input.stepDown();
  renderBuild();
  const index = Number(input.value) - (forward ? 1 : 0);
  buildTimer = setTimeout(runBuild, 570 * (buildSteps[index]?.hold ?? 1) / Number($('build-speed').value));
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
  editGeneration++;
  workerDiagnostics.cancel();
  workerCoordinates.cancel();
  $('coordinate-worker-status').textContent = '';
  delete $('coordinate-worker-status').dataset.status;
  delete $('coordinate-worker-status').dataset.offscreen;
  $('offscreen-result').hidden=true;
  $('worker-status').textContent = '';
  stopBuild();
  if (!lookup.has(id)) lookup.set(id, makeSynthetic(Number(id.replace('synthetic-', ''))));
  workEdits.set(ui.work.id, {edits: ui.edits, undo: ui.undo, redo: ui.redo, journal: ui.journal});
  ui.work = lookup.get(id);
  $('animal-guide').hidden = !['cat', 'frog'].includes(id);
  const synthetic = id.startsWith('synthetic-');
  $('exit-synthetic').hidden = !synthetic;
  if (!synthetic) ui.lastArtwork = id;
  else $('research-panel').open = true;
  ui.selection = '';
  ui.pins.clear();
  ui.time = 0;
  ui.previous = 0;
  ui.group = '';
  ui.page = 0;
  ui.view = null;
  ui.edits = workEdits.get(id)?.edits ?? {};
  ui.undo = workEdits.get(id)?.undo ?? [];
  ui.redo = workEdits.get(id)?.redo ?? [];
  ui.journal = workEdits.get(id)?.journal ?? new Journal(ui.work);
  ui.replay = null;
  forecast = undefined;
  ui.editScope = Object.keys(ui.edits).length ? '作業中の編集' : undefined;
  observation = undefined;
  streams.reset();
  lastAnalysisWall = -Infinity;
  comparisonStamp = undefined;
  heatMarks = new Map();
  $('interval-result').replaceChildren();
  $('displacement-result').replaceChildren();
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
  $('motion-case').querySelector('[value="cloud"]').disabled = ui.work.id !== 'fuji';
  $('time').max = $('time-a').max = $('time-b').max = ui.work.duration;
  $('time-a').value = 0;
  $('time-b').value = ui.work.duration / 2;
  $('hit-choices').hidden = true;
  $('solo').checked = false;
  $('overlay').checked = false;
  $('assembly-space').value = 'scene';
  stage.reset(ui.work);
  updateAssembly(true);
  updateBuild(true);
  setTime(0);
  renderTree();
  renderList();
  renderInspector();
  renderTracks();
  renderHistory();
  renderWindow();
}

function replaceEdits(edits, label, undo = true, record = true) {
  if (new TextEncoder().encode(JSON.stringify(edits)).length > 300_000) throw new RangeError('編集状態は300 kBまで保存できます。');
  const before = ui.edits;
  const focus = document.activeElement?.id;
  pause();
  for (const [id, edit] of Object.entries(edits)) {
    if (before[id] !== edit) evaluateFormula(formulas.get(id), timeOfWork(), ui.work, edit);
  }
  ui.edits = edits;
  editGeneration++;
  try { renderStage(); } catch (error) { ui.edits = before; editGeneration--; throw error; }
  if (undo) {
    ui.undo.push({before, after: edits, label});
    ui.redo.length = 0;
    if (ui.undo.length > 30) ui.undo.shift();
  }
  ui.replay = null;
  forecast = undefined;
  workerDiagnostics.cancel();
  ui.editScope = Object.keys(edits).length ? '作業中の編集' : undefined;
  workerCoordinates.cancel();
  $('coordinate-worker-status').textContent = '';
  delete $('coordinate-worker-status').dataset.status;
  delete $('coordinate-worker-status').dataset.offscreen;
  $('offscreen-result').hidden=true;
  $('worker-status').textContent = '';
  streams.reset();
  streams.drawTime = ui.time;
  comparisonStamp = undefined;
  if (record) {
    const changes = compareFrames(ui.time, ui.time, before, edits, ui.category, false);
    ui.journal.append({kind: 'edit', before, after: edits, a: ui.time, b: ui.time, condition: ui.category, name: label,
      count: changes.size, summary: [...new Set([...changes.values()].flatMap((items) => items.map(({key}) => labels[key])))]});
  }
  refreshComparison(true);
  renderInspector();
  renderList();
  renderTree();
  renderTracks();
  renderHistory();
  if (focus && $('inspector').contains($(focus))) $(focus)?.focus({preventScroll: true});
}

function editOne(id, patch, label) {
  const current = formulas.get(id);
  const edit = validateEdit(current, {...getEdit(id), ...patch}, ui.work);
  replaceEdits({...ui.edits, [id]: edit}, label);
}

function coefficientScope(key, number) {
  const formula = selected();
  const dependents=modelIndex(ui.work).byCoefficient.get(key)??[];
  const matching = $('edit-part').checked
    ? ui.work.sharedParameterScope==='artwork' ? dependents : dependents.filter(({partId})=>partId===formula.partId)
    : [formula];
  const affected = matching.filter((item) => (getEdit(item.id).params?.[key] ?? item.params[key]) !== number);
  return {formula, matching, affected};
}

function coefficientPrediction(key, number, affected) {
  const time = timeOfWork();
  const ordered = [...affected].sort((a, b) => Number(b.id === ui.selection) - Number(a.id === ui.selection));
  const provisional = {...ui.edits};
  for (const {id} of ordered) provisional[id] = {...getEdit(id), params: {...getEdit(id).params, [key]: number}};
  const rows = ordered.slice(0, 160).map((item, index) => {
    const formula = inCondition(item);
    const structural = predictImpact(ui.work, formula, getEdit(formula.id), time, key);
    if (index >= 12) return {...structural, numericReason: '定量観測は先頭12式まで'};
    try { return {...structural, numeric: numericForecast(ui.work, formula, getEdit(formula.id), provisional[formula.id], time)}; }
    catch (error) { return {...structural, numericReason: error.message}; }
  });
  const preserved = [];
  if (focusFormulas[ui.work.id] && ordered.length) {
    try {
      const next = observeProperties(ui.work, provisional, time, ui.selection);
      const base = observeProperties(ui.work, ui.edits, time, ui.selection);
      for (const item of next.observations) {
        const previous = base.observations.find(({name}) => name === item.name);
        if (item.status === 'proven' || (item.status === 'tolerance' && previous?.status === 'tolerance' && item.target === previous.target)) {
          preserved.push(item.name);
        }
      }
    } catch { /* The measures stay unobserved if the provisional input cannot be evaluated. */ }
  }
  return {selected: ui.selection, key, number, time, drawTime: ui.time, total: affected.length, rows, preserved,
    scope: $('edit-part').checked ? '連動編集' : '個別編集'};
}

function renderForecast() {
  const result = $('forecast-result');
  if (!result) return;
  if (!forecast || forecast.selected !== ui.selection) {
    result.replaceChildren(element('p', '係数の入力中に影響を予測し、適用後に同じ式時刻の座標と実効値を比較します。'));
    return;
  }
  const {key, number, time, drawTime, rows, total, applied, preserved, scope} = forecast;
  const verdicts = {match: '予測と実測一致', unchanged: '予測のみ', unexpected: '予測外の変化', unobserved: '比較不能・未観測'};
  const first = element('p', (applied ? '適用後の比較' : '適用前の予測') + '　' + scope + ' ' + key + ' → ' + compact(number)
    + ' ／ 描画 ' + second(drawTime) + '・式 ' + second(time) + ' ／ ' + total + ' 式');
  const list = rows.slice(0, 12).map((row) => {
    const prediction = row.predicted ? row.paths.map(([source, dest]) => source + ' → ' + dest).join(' ／ ')
      + '・描画要素 ' + row.elements.length + ' 件' : '波及経路なし';
    const measured = row.verdict ? ' ／ ' + verdicts[row.verdict] + (row.categories.length
      ? '（' + row.categories.map((category) => labels[category] ?? category).join('、') + '）' : '') : '';
    const block = element('details', '', {'data-verdict': row.verdict ?? 'pending'});
    block.open = row.id === ui.selection;
    block.append(element('summary', row.part + ' · ' + row.id + measured), element('p', '依存経路　' + prediction),
      action('作品上で強調', 'select', {'data-id': row.id}));
    if (row.numeric) {
      const measure = row.numeric.geometry;
      block.append(element('p', measure.reason ? '座標予測は未観測。' + measure.reason
        : '予測最大変位 ' + describeNumber(measure.maximum) + ' ' + measure.unit + ' ／ ' + measure.count + ' 点の有限観測'));
      for (const item of row.numericResult ?? row.numeric.rows) {
        const actual = Number.isFinite(item.actual) ? ' ／ 実測 ' + describeNumber(item.actual) + ' ／ 差 ' + describeNumber(item.error)
          + ' ／ 相対誤差 ' + (item.relative === null ? '基準ゼロのため未定義' : describeNumber(item.relative))
          + ' ／ ' + (item.correct ? '許容誤差内' : '不一致') + ' ／ ' + item.source
          : item.reason ? ' ／ 未観測 ' + item.reason : '';
        block.append(element('p', item.name + '　基準 ' + describeNumber(item.baseline) + ' ／ 予測 ' + describeNumber(item.predicted)
          + ' ' + item.unit + actual, {'data-numeric-observation': item.name}));
      }
    } else block.append(element('p', '数値未観測。' + (row.numericReason ?? '比較する座標がありません。')));
    return block;
  });
  const counts = Object.entries(verdicts).map(([key, label]) => label + ' ' + rows.filter((row) => row.verdict === key).length);
  if (total > rows.length) counts.push('上限による未観測 ' + (total - rows.length));
  const stable = preserved.length ? '予測上維持する性質　' + preserved.join(' ／ ') : '不変条件の維持は未観測。';
  const receipt=forecast.rendering;
  const renderReadings=[];
  if (receipt) {
    const text=receipt.valid ? '描画方式 '+receipt.renderer+' ／ '+receipt.source : '描画未観測。';
    renderReadings.push(element('p',text+' '+(receipt.reason??''),{'data-render-observation':receipt.renderer??'unobserved'}));
    if (receipt.raster) {
      const {xy,rgba,webgl}=receipt.raster;
      if (receipt.sampleCount>1) renderReadings.push(element('p','3×3の観測格子。中央の値を以下に表示します。'));
      renderReadings.push(element('p','採取画素 ('+xy.join(', ')+') ／ Canvas RGBA ['+rgba.join(', ')+']'
        +(webgl ? ' ／ WebGL RGBA ['+webgl.join(', ')+']' : '')
        +(typeof receipt.pixelMatch==='boolean' ? ' ／ 最大チャンネル差 '+receipt.pixelError
          +' ／ '+(receipt.pixelMatch?'許容誤差内':'不一致') : '')));
    }
  }
  result.replaceChildren(first, element('p', stable), ...(applied ? [element('p', counts.join(' ／ ')),...renderReadings] : []), ...list);
}

function setCoefficient(key, number) {
  const {formula, matching, affected} = coefficientScope(key, number);
  if (!affected.length) return;
  const prediction = coefficientPrediction(key, number, affected);
  const expected=frameStamp(editGeneration+1);
  const previous = ui.edits;
  const changes = {...ui.edits};
  for (const item of affected) {
    changes[item.id] = validateEdit(item, {...getEdit(item.id), params: {...getEdit(item.id).params, [key]: number}}, ui.work);
  }
  replaceEdits(changes, formula.part + '・' + key + ' = ' + number);
  const rendering=readRendering(stage.readReceipt(),expected);
  ui.editScope = prediction.scope + '（' + prediction.total + ' 式）';
  const rows = prediction.rows.map((item) => {
    try {
      const current = inCondition(formulas.get(item.id));
      const measured = comparePrediction(ui.work, current, previous[item.id], getEdit(item.id), prediction.time, item);
      const numericResult = item.numeric && matchForecast(ui.work, current, getEdit(item.id), prediction.time, item.numeric,
        !rendering.valid || $('assembly-space').value === 'raw' ? null : stage.rendered(item.id))
        .map((row)=>row.source?.startsWith('描画SVG') ? {...row,source:rendering.source} : row);
      return {...measured, numericResult};
    } catch { return {...item, verdict: 'unobserved', categories: []}; }
  });
  forecast = {...prediction, rows, applied: true,rendering};
  renderForecast();
  renderProperties(true);
  if (matching.length > 1) $('edit-part').checked = true;
}

function applyAction(button) {
  const id = button.dataset.id;
  const formula = selected();
  switch (button.dataset.action) {
    case 'open-feature': {
      $('artwork').value = id;
      changeWork(id);
      selectWorkshop('art');
      break;
    }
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
      const last = ui.undo.at(-1);
      if (last) {
        replaceEdits(last.before, '取り消し', false);
        ui.undo.pop(); ui.redo.push(last); renderInspector();
      }
      break;
    }
    case 'redo': {
      const last = ui.redo.at(-1);
      if (last) {
        replaceEdits(last.after, 'やり直し', false);
        ui.redo.pop(); ui.undo.push(last); renderInspector();
      }
      break;
    }
    case 'save-settings':
      download(ui.work.id + '-formula-settings.json', JSON.stringify({schemaVersion: 1, artworkId: ui.work.id, edits: ui.edits}, null, 2));
      break;
    case 'open-settings': $('settings-file').click(); break;
    case 'save-history': download(ui.work.id + '-formula-history-v3.json', JSON.stringify(ui.journal.data())); break;
    case 'open-history': $('history-file').click(); break;
    case 'history-compare': {
      ui.replay = ui.journal.resolve(id);
      $('compare-mode').value = 'ab'; $('time-a').value = ui.replay.a; $('time-b').value = ui.replay.b;
      refreshComparison(true);
      break;
    }
    case 'history-restore': {
      const entry = ui.journal.resolve(id);
      replaceEdits(structuredClone(entry.after), '履歴Bを復元');
      $('motion-case').value = ui.category = entry.condition;
      setTime(entry.b, false);
      renderTracks();
      break;
    }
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
  if (input.matches('[data-param]') && input.isConnected && !applyingCoefficient) {
    applyingCoefficient = true;
    try { setCoefficient(input.dataset.param, input.valueAsNumber); } catch (error) {
      notify(error.message);
      input.value = currentMeta(ui.selection).params[input.dataset.param];
    } finally {
      applyingCoefficient = false;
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
  if (input.id === 'history-file' && input.files[0]) {
    const file = input.files[0];
    const work = ui.work;
    input.value = '';
    try {
      if (file.size > historyBytes) throw new RangeError('履歴の容量を確認してください。');
      const history = Journal.open(JSON.parse(await file.text()), work);
      if (ui.work !== work) return;
      replaceEdits(structuredClone(history.generations.get(history.editCursor)), '履歴JSONを読込', false, false);
      ui.journal = history;
      ui.undo = [];
      ui.redo = [];
      renderInspector(); renderHistory(); refreshComparison(true);
      notify('履歴のモデル世代と状態を読み込みました。');
    } catch (error) { notify(error.message); }
  }
});

const picker = $('artwork');
document.addEventListener('input', ({target}) => {
  const key = target?.dataset?.param;
  const number = target.valueAsNumber;
  if (!key || !selected() || !Number.isFinite(number)) return;
  try {
    forecast = coefficientPrediction(key, number, coefficientScope(key, number).affected);
    renderForecast();
  } catch (error) { notify(error.message); }
});
picker.append(...works.map((work) => element('option', work.title, {value: work.id})));
$('comparison-work').append(...works.map((work) => element('option', work.title, {value: work.id})));
$('comparison-work').value = 'fuji';
$('comparison-work').addEventListener('change', renderStage);
const controls = element('optgroup', '', {label: '合成対照・性能研究', hidden: ''});
const researchOptions = syntheticCounts.map((count) => element('option', count.toLocaleString('ja-JP') + ' 数式', {value: 'synthetic-' + count}));
controls.append(...researchOptions.map((option) => option.cloneNode(true)));
$('research-count').append(...researchOptions);
picker.append(controls);
picker.addEventListener('change', () => changeWork(picker.value));
$('featured-works').append(...phase9Artworks.map((work) => action(work.title, 'open-feature', {'data-id': work.id})));
installProofLab();
$('proof-entrance').addEventListener('click', (event) => {
  event.preventDefault();
  selectWorkshop('analysis');
  setPanel('stage');
  const proof = $('proof-lab');
  proof.open = true;
  proof.scrollIntoView({block: 'nearest'});
  $('proof-case').focus({preventScroll: true});
});
$('open-synthetic').addEventListener('click', () => {
  controls.hidden = false;
  picker.value = $('research-count').value;
  changeWork(picker.value);
  selectWorkshop('effects');
});
$('exit-synthetic').addEventListener('click', () => {
  picker.value = ui.lastArtwork ?? works[0].id;
  changeWork(picker.value);
  controls.hidden = true;
  selectWorkshop('art');
});
$('worker-probe').addEventListener('click', () => workerDiagnostics.run(ui.time, ui.journal.model,
  (status) => { $('worker-status').textContent = status; }));
$('coordinate-worker-probe').addEventListener('click', () => {
  pause();
  const formula = inCondition(selected() ?? ui.work.formulas.find(({motion}) => motion.length));
  const result = $('coordinate-worker-status');
  delete result.dataset.offscreen;
  if (!formula) { result.textContent = '照合する数式を選択してください。'; return; }
  const frame = evaluateFormula(formula, timeOfWork(), ui.work, getEdit(formula.id));
  const generation = ui.journal.model + '/' + streams.epoch;
  const offscreen=$('offscreen-probe').checked;
  const display=$('offscreen-result');
  display.hidden=true;
  let reference;
  if (offscreen) {
    const main=document.createElement('canvas');
    main.width=previewWidth;main.height=previewHeight;
    const context=main.getContext('2d',{willReadFrequently:true});
    if (context) reference=paintPreview(context,frame,ui.work.viewBox);
  }
  workerCoordinates.run({formula, duration: ui.work.duration, edit: getEdit(formula.id), generation,
    evaluationTime: frame.t, drawingTime: streams.drawTime, presentationTime: ui.time,offscreen,view:ui.work.viewBox},
  frame.elements.flatMap(({points}) => points.flat()), (record) => {
    result.dataset.status = record.status;
    result.textContent = record.status === 'pending' ? '選択式の座標を照合中'
      : record.note ?? ((record.status === 'match' ? '座標照合PASS' : '座標差あり') + ' ／ 出力 ' + record.coordinateCount
      + ' 点・' + record.bytes + ' B ／ 描画 ' + second(record.drawingTime) + '・演出 ' + second(record.presentationTime)
      + '・評価 ' + second(record.evaluationTime) + ' ／ 計算 ' + describeNumber(record.computationMs) + ' ms'
      + '・往復 ' + describeNumber(record.roundTripMs) + ' ms ／ 世代 ' + record.generation.split('/').at(-1));
    if (offscreen && record.status!=='pending') {
      const score=rasterDifference(reference,record.pixels);
      result.dataset.offscreen=score ? (score.maximum===0 && score.ink ? 'match' : 'observed') : 'unobserved';
      result.textContent+=score ? ' ／ Offscreen・メイン差 最大 '+score.maximum+'、差のある成分 '+score.channels
        +' ／ 不透明画素 '+score.ink : ' ／ OffscreenCanvas画素は未観測';
      if (score) {
        display.getContext('2d').putImageData(new ImageData(record.pixels,previewWidth,previewHeight),0,0);
        display.hidden=false;
      }
    }
  });
});
$('property-panel').addEventListener('toggle', () => renderProperties(true));
$('build-properties').addEventListener('click', () => {
  $('property-panel').open = true;
  renderProperties(true);
  $('property-panel').querySelector('summary').focus();
  $('property-panel').scrollIntoView({block: 'start'});
});
$('property-direction').addEventListener('input', () => renderProperties(true));
$('property-diagram').addEventListener('click', (event) => {
  if (event.target.dataset.propertyFormula) selectFormula(event.target.dataset.propertyFormula);
});
$('property-restore').addEventListener('click', () => {
  replaceEdits({}, '数学的性質の観測を基準へ復帰');
  ui.editScope = '基準へ復帰';
  renderProperties(true);
});
$('property-export').addEventListener('click', () => {
  renderProperties(true);
  if (!observation) return;
  const formula = selected() ?? formulas.get(ui.work.id + '-' + (focusFormulas[ui.work.id] ?? ''));
  const status = displayedAnalysis();
  const payload = {version: 'math-art-scouter/1', artworkId: ui.work.id, modelGeneration: ui.journal.model,
    partId: formula?.partId ?? null, formulaId: formula?.id ?? null, drawingTime: streams.drawTime, equationTime: observation.time,
    comparison: {state: status.state, a: status.a ?? null, b: status.b ?? null}, provenance: formula?.provenance ?? null,
    effective: formula ? currentMeta(formula.id).effective : {}, coordinates: observation.current.lines,
    observations: observation.current.observations};
  const head=document.documentElement.dataset.revision??'',tree=document.documentElement.dataset.tree??'';
  const scope=focusFormulas[ui.work.id] ? 'artwork' : 'formula';
  const ids=[...new Set(observation.current.lines.flatMap(({id})=>id ? [id] : []))];
  const packet=$('property-legacy').checked ? payload : {version:'math-art-scouter/2',specification:'math-art-properties/1',
    edition:{head,tree,distribution:'formula-analysis-phase9-'+head.slice(0,12)},
    sequence:++sequence,frame:frameStamp(),observationTime:observation.time,observedAt:observation.observedAt,renderer:$('stage').dataset.renderer,
    presentation:{condition:ui.category,viewBox:$('stage').getAttribute('viewBox')?.split(' ').map(Number),
      graph:ui.graph,dpr:devicePixelRatio,detailed:$('display-detail').checked,
      assembly:ui.mode==='build' ? Number($('build-position').value)+'/'+buildSteps.length : 'whole',
      selectedVisible:formula ? stage.rendered(formula.id).some(({displayed,opacity})=>displayed&&opacity>0) : false},
    scope:{kind:scope,artworkId:ui.work.id,figureFormulaIds:ids},
    selection:{kind:'formula',formulaId:formula?.id??null,partId:formula?.partId??null,provenance:payload.provenance,
      effective:payload.effective},comparison:payload.comparison,coordinates:observation.current.lines,
    readings:observation.current.observations.map((row)=>({...row,scope,formulaId:scope==='formula'?formula?.id??null:null,
      route:row.status==='proven'?'closed-form':'model-coordinates',
      evidence:phase9WorkIds.has(ui.work.id) ? 'docs/formula-analysis-phase9/preparation.md' : phase8WorkIds.has(ui.work.id) ? 'docs/formula-analysis-phase8/implementation.md' : 'docs/formula-analysis-phase7/implementation.md'}))};
  $('property-panel').dispatchEvent(new CustomEvent('math-art-observation', {detail: packet, bubbles: true}));
  download(ui.work.id + '-scouter.json', JSON.stringify(packet, null, 2));
});
function selectWorkshop(name) {
  for (const button of document.querySelectorAll('[data-workshop]')) button.setAttribute('aria-pressed', button.dataset.workshop === name);
  setMode(name === 'art' ? 'view' : name === 'analysis' ? 'analysis' : 'motion');
  if (name === 'effects') {
    $('render-controls').open = true;
    $('window-controls').open = true;
    if ($('window-mode').value === 'off') $('window-mode').value = 'scouter';
    renderWindow();
  }
}
document.querySelector('.workshops').addEventListener('click', (event) => {
  const control = event.target.closest('[data-workshop]');
  if (control) selectWorkshop(control.dataset.workshop);
});
document.querySelector('.portal-utilities').addEventListener('click', (event) => {
  const entrance = event.target.dataset.entrance;
  if (entrance === 'lab') { $('research-panel').open = true; $('research-count').focus(); }
  else if (entrance === 'properties') {
    selectWorkshop('analysis');
    setPanel('stage');
    $('property-panel').open = true;
    renderProperties(true);
    $('property-panel').querySelector('summary').focus();
    $('property-panel').scrollIntoView({block: 'start'});
  }
  else if (entrance) setMode(entrance);
});
$('modes').addEventListener('click', (event) => { if (event.target.dataset.mode) setMode(event.target.dataset.mode); });
mobile.addEventListener('click', (event) => { if (event.target.dataset.panel) setPanel(event.target.dataset.panel); });
$('help-toggle').addEventListener('click', () => {
  $('help').hidden = !$('help').hidden;
  $('help-toggle').setAttribute('aria-expanded', !$('help').hidden);
});
$('animal-guide').addEventListener('toggle', updateAnimalGuide);
window.addEventListener('resize', () => { if (!ui.playing) updateAnimalGuide(); });
$('guide-play').addEventListener('click', () => { $('play').scrollIntoView({block:'center'}); $('play').focus({preventScroll:true}); });
$('guide-list').addEventListener('click', () => { setMode('analysis'); setPanel('library'); $('search').scrollIntoView({block:'center'}); $('search').focus({preventScroll:true}); });
$('guide-stage').addEventListener('click', () => { setMode('analysis'); setPanel('stage'); $('stage').scrollIntoView({block:'center'}); $('stage').focus({preventScroll:true}); });
$('guide-example').addEventListener('click', () => {
  setMode('analysis'); setPanel('stage'); selectFormula(ui.work.id === 'cat' ? 'cat-eyes-01' : 'frog-body-01');
  $('stage').scrollIntoView({block:'center'}); $('stage').focus({preventScroll:true});
});
$('close-hits').addEventListener('click', () => { $('hit-choices').hidden = true; $('stage').focus(); });
$('stage').addEventListener('keydown', (event) => { if (event.key === 'Escape') $('hit-choices').hidden = true; });
$('hit-choices').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') { $('hit-choices').hidden = true; $('stage').focus(); }
});
$('clear-selection').addEventListener('click', () => {
  ui.selection = ''; $('solo').checked = false; renderInspector(); renderList(); renderTree(); renderStage(); renderTracks();
  renderProperties(true);
  updateAnimalGuide();
});
for (const id of ['search', 'filter', 'sort']) $(id).addEventListener(id === 'search' ? 'input' : 'change', () => { ui.page = 0; renderList(); });
$('list-prev').addEventListener('click', () => { ui.page--; renderList(); });
$('list-next').addEventListener('click', () => { ui.page++; renderList(); });
$('painting-view').addEventListener('click', () => { ui.graph = false; $('assembly-space').value = 'scene'; renderModeButtons(); renderStage(); });
$('graph-view').addEventListener('click', () => { ui.graph = true; renderModeButtons(); renderStage(); });
for (const id of ['solo', 'overlay']) $(id).addEventListener('change', renderStage);
$('research-force-all').addEventListener('change', () => { pause(); renderStage(); });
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
for (const id of ['build-unit', 'build-order']) $(id).addEventListener('change', () => { stopBuild(); updateBuild(true); });
$('build-position').addEventListener('input', () => { stopBuild(); renderBuild(); });
$('build-next').addEventListener('click', () => { stopBuild(); $('build-position').stepUp(); renderBuild(); });
$('build-back').addEventListener('click', () => { stopBuild(); $('build-position').stepDown(); renderBuild(); });
$('build-dual').addEventListener('change', renderBuild);
$('timeline-original').addEventListener('change', renderBuild);
$('timeline-step').addEventListener('change', () => {
  const step = buildSteps[$('timeline-step').selectedIndex];
  $('timeline-hold').value = step?.hold ?? 1;
  $('timeline-caption').value = step?.caption ?? '';
});
for (const [id, offset] of [['timeline-up', -1], ['timeline-down', 1]]) {
  $(id).addEventListener('click', () => setBuildTimeline(moveStep(buildTimeline, $('timeline-step').selectedIndex, offset), $('timeline-step').value));
}
for (const control of ['timeline-hold', 'timeline-caption']) $(control).addEventListener('change', () => {
  const id = $('timeline-step').value;
  const hold = $('timeline-hold').valueAsNumber;
  const caption = $('timeline-caption').value.trim();
  try {
    const candidate = {...buildTimeline, steps: buildTimeline.steps.map((step) => step.id === id ? {...step, hold, caption} : step)};
    setBuildTimeline(openTimeline(candidate, ui.work, baseBuildSteps), id);
  } catch (error) { notify(error.message); renderTimelineEditor(id); }
});
$('timeline-reset').addEventListener('click', () => {
  setBuildTimeline(naturalTimeline(ui.work, baseBuildSteps));
  timelines.delete(timelineKey());
  renderBuild();
});
$('timeline-save').addEventListener('click', () => download(ui.work.id + '-assembly.json', JSON.stringify(buildTimeline, null, 2)));
$('timeline-open').addEventListener('click', () => $('timeline-file').click());
$('timeline-file').addEventListener('change', async () => {
  const file = $('timeline-file').files[0];
  if (!file) return;
  $('timeline-file').value = '';
  const work = ui.work, key = timelineKey(), generation = ui.journal.model;
  try {
    if (file.size > 250_000) throw new RangeError('制作順は250 kBまで読み込めます。');
    const payload = JSON.parse(await file.text());
    if (ui.work === work && timelineKey() === key && ui.journal.model === generation) {
      setBuildTimeline(openTimeline(payload, work, baseBuildSteps));
      notify('制作順を読み込みました。');
    }
  } catch (error) { notify(error.message); }
});
$('build-play').addEventListener('click', () => {
  const input = $('build-position');
  if ($('build-direction').value === '1' && Number(input.value) >= buildSteps.length) input.value = 0;
  if ($('build-direction').value === '-1' && Number(input.value) <= 0) input.value = buildSteps.length;
  $('build-play').disabled = true;
  runBuild();
});
$('build-stop').addEventListener('click', stopBuild);
for (const id of ['window-mode', 'window-corner', 'window-content', 'window-density', 'window-width', 'window-size', 'window-opacity',
  'lens-anchor', 'lens-magnify', 'lens-distortion']) {
  $(id).addEventListener('input', renderWindow);
}
$('play').addEventListener('click', () => { invalidateWorker(); start(); });
function invalidateWorker() {
  workerDiagnostics.cancel();
  workerCoordinates.cancel();
  $('offscreen-result').hidden=true;
  delete $('coordinate-worker-status').dataset.offscreen;
  if ($('coordinate-worker-status').textContent) {
    $('coordinate-worker-status').dataset.status = 'canceled';
    $('coordinate-worker-status').textContent = '時刻の変更で座標照合を終了しました。';
  }
  if ($('worker-status').textContent) $('worker-status').textContent = '停止または時刻変更により、旧応答の受け付けを終了しました。';
}
$('pause').addEventListener('click', () => { invalidateWorker(); pause(); });
$('stop').addEventListener('click', () => { invalidateWorker(); pause(); setTime(0, true); });
$('frame-back').addEventListener('click', () => { invalidateWorker(); pause(); setTime(ui.time - frameSize, true); });
$('frame-next').addEventListener('click', () => { invalidateWorker(); pause(); setTime(ui.time + frameSize, true); });
$('time').addEventListener('input', () => { invalidateWorker(); pause(); setTime($('time').valueAsNumber, true); });
$('motion-case').addEventListener('change', () => {
  invalidateWorker();
  pause();
  ui.category = $('motion-case').value;
  ui.replay = null;
  streams.reset(); comparisonStamp = undefined;
  renderStage(); refreshComparison(true); renderList(); renderTree(); renderTracks(); renderHistory();
});
$('renderer').addEventListener('change', () => renderStage());
$('display-detail').addEventListener('change', () => renderStage());
$('display-work').addEventListener('change', () => renderStage());
$('worker-replay').addEventListener('change', () => pause());
$('worker-replay-pixels').addEventListener('change', () => pause());
$('stream-mode').addEventListener('change', () => { pause(); refreshComparison(true); });
$('toggle-effect').addEventListener('click', () => {
  effectEnabled = !effectEnabled;
  $('toggle-effect').setAttribute('aria-pressed', effectEnabled);
  renderStage();
});
$('cause-state').addEventListener('change', renderCause);
$('cause-panel').addEventListener('toggle', renderCause);
$('heat-mode').addEventListener('change', () => refreshComparison(true));
$('interval-probe').addEventListener('click', probeInterval);
$('measure-displacement').addEventListener('click', inspectDisplacement);
for (const id of ['compare-mode', 'time-a', 'time-b', 'include-fixed']) $(id).addEventListener('change', () => {
  if (id !== 'include-fixed') ui.replay = null;
  refreshComparison(true);
});
for (const [button, input] of [['set-a', 'time-a'], ['set-b', 'time-b']]) $(button).addEventListener('click', () => {
  $(input).value = ui.time;
  ui.replay = null;
  $('compare-mode').value = 'ab';
  refreshComparison(true);
});
if (document.documentElement.dataset.revision) $('edition').textContent = '第9次 操作案内候補 ' + document.documentElement.dataset.revision.slice(0, 12) + ' · 観測 v2／履歴 v3／制作順 v1';
changeWork(works[0].id);
