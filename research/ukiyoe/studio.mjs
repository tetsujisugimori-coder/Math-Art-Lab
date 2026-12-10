import { references, works } from './catalog.mjs';
import { frogPose } from './animals.mjs';
import { buildScene, clamp, mix, neutralEdit, quadratic, smooth, validateEdit } from './geometry.mjs';
import { paintCanvas, sceneStats, svgScene } from './render.mjs';

const byId = (id) => document.getElementById(id);
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const picture = byId('picture');
const canvas = byId('canvas');
const vector = byId('vector');
const layerSelect = byId('layer');
const coordinateDetails = byId('coordinate-details');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const baseQuadratic = { a: .002, b: 0, c: 220, lo: 180, hi: 580, minY: 0, maxY: 470, color: '#8f332a' };
const format = (n, precision = 3) => Number(n.toFixed(precision)).toString();
const workStates = new Map();
let work = works.find(({ id }) => id === location.hash.slice(1)) ?? works.find(({ id }) => id === 'wave');
let state;
let mode = 'art';
let room = 'すべて';
let backend = 'canvas';
let frame = 0;
let motion = false;
let assemblyTimer = 0;
let transition = 0;
let addedCount = 0;
let inspectionRows;

const modeNames = { art: '完成作品', graph: '関数グラフ', build: '組立', edit: '編集' };
const roomNames = ['すべて', '風景画', '動物画', '人物・キャラクター', '妖怪画', '動く浮世絵'];
const detailNames = ['簡略画', '中精細画', '高精細画'];
const editorFields = [
  ['x', '移動 x', -760, 760, 1], ['y', '移動 y', -470, 470, 1], ['scale', '拡大率', .15, 3, .01],
  ['angle', '回転（度）', -180, 180, 1], ['width', '線幅倍率', .1, 5, .05], ['opacity', '透明度', 0, 1, .01],
  ['trimStart', '開曲線の開始率', 0, 1, .01], ['trimEnd', '開曲線の終了率', 0, 1, .01], ['color', '塗り・線の色'],
];
const quadraticFields = [
  ['a', '係数 a', -1, 1, .001], ['b', '係数 b', -10, 10, .1], ['c', '係数 c', -1000, 1000, 1],
  ['lo', '定義域 x 最小', 0, 760, 1], ['hi', '定義域 x 最大', 0, 760, 1],
  ['minY', '値域 y 最小', 0, 470, 1], ['maxY', '値域 y 最大', 0, 470, 1], ['color', '線の色'],
];

function dom(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function numberFields(container, fields) {
  const result = {};
  for (const [key, label, min, max, step] of fields) {
    const row = dom('label', '', label);
    const input = dom('input');
    input.name = key;
    if (key === 'color') {
      input.type = 'text';
      input.placeholder = '#RRGGBB';
      input.maxLength = 7;
      input.autocomplete = 'off';
    } else {
      input.type = 'number';
      input.min = min;
      input.max = max;
      input.step = step;
      input.required = true;
    }
    result[key] = input;
    row.append(input);
    container.append(row);
  }
  return result;
}

const transformInputs = numberFields(byId('transform-fields'), editorFields);
const quadraticInputs = numberFields(byId('quadratic-fields'), quadraticFields);
const writeInputs = (inputs, values) => {
  for (const key of Object.keys(inputs)) inputs[key].value = values[key];
};
const readInputs = (inputs) => Object.fromEntries(Object.entries(inputs).map(([key, input]) =>
  [key, input.type === 'number' ? input.valueAsNumber : input.value.trim()]));
const status = (message = '') => { byId('input-status').textContent = message; };

function getLayers() {
  return [...work.parts, ...state.added].filter(({ level }) => level <= state.level);
}

function originalScene(level = state.level) {
  return buildScene(work, { level });
}

function currentScene(inspect) {
  return buildScene(work, {
    time: state.time, level: state.level, values: state.values, edits: state.edits, hidden: state.hidden,
    muted: state.muted, added: state.added, count: mode === 'build' ? state.step : Infinity, inspect,
  });
}

function usesWaveFrameLimit() {
  return work.id === 'wave' && state.level === 3 && (mode === 'graph' || mode === 'edit');
}

function render() {
  const inspect = ['graph', 'edit'].includes(mode) && (!inspectionRows || coordinateDetails.open)
    ? { id: state.layer, shapes: [] }
    : undefined;
  const scene = currentScene(inspect);
  const graphical = mode === 'graph';
  const showSVG = graphical || mode === 'edit' || backend === 'svg';
  canvas.hidden = showSVG;
  vector.hidden = !showSVG;
  const highlight = graphical ? state.layer : null;
  picture.classList.toggle('finished', state.finish && mode === 'art');
  if (showSVG) vector.replaceChildren(svgScene(scene, { grid: graphical, selected: highlight, selectedShape: state.shape }));
  else paintCanvas(canvas, scene);
  const renderedTime = (state.time * (work.motion ?? 0)).toFixed(2) + ' 秒';
  setText(byId('time-value'), renderedTime + (usesWaveFrameLimit() ? ' ／ 描画・座標は最大24 fpsで同時更新' : ''));
  byId('time').value = state.time;
  const track = byId('frog-track');
  const showTrack = work.id === 'frog' && state.values.trail && !state.hidden.has('trajectory');
  track.hidden = !showTrack;
  if (showTrack) {
    const { x, baseY, crouchOffset, landingOffset, y } = frogPose(state.time, state.values.jump);
    setText(track, '茶＝基準放物線、青緑＝姿勢補正後の軌道。以下は部位別の編集変換前の重心座標。' +
      ' 現在の x ' + format(x, 2) + '、y ' + format(baseY, 2) + ' ＋ しゃがみ ' + format(crouchOffset, 2)
      + ' ＋ 着地 ' + format(landingOffset, 2) + ' ＝ ' + format(y, 2));
  }
  const stats = sceneStats(scene);
  byId('print-caption').textContent = mode === 'art'
    ? work.sub + '　/　関数グラフ絵画'
    : modeNames[mode] + '　/　描画要素 ' + stats.elements + '・座標 ' + stats.vertices.toLocaleString('ja-JP');
  picture.dataset.elements = stats.elements;
  if (inspect) {
    syncInspection(inspect.shapes);
    setText(byId('coordinate-time'), work.motion
      ? '描画と同じ標本時刻 ' + renderedTime
      : '描画と同じ静止時刻の標本');
  }
}

function makeInspectionRows(count) {
  const layerId = state.layer;
  const sampleList = dom('ol');
  const rows = [];
  for (let index = 0; index < count; index++) {
    const item = dom('li');
    const row = dom('div', 'shape-row');
    const label = dom('label');
    const visible = dom('input');
    visible.type = 'checkbox';
    visible.addEventListener('change', () => {
      const mute = state.muted[layerId] ??= new Set();
      if (visible.checked) mute.delete(index);
      else mute.add(index);
      render();
    });
    label.append(visible, '要素 ' + (index + 1) + ' を描く');
    row.append(label);
    let focus;
    if (mode === 'graph') {
      focus = dom('button', '', '輪郭を強調');
      focus.type = 'button';
      focus.addEventListener('click', () => {
        state.shape = state.shape === index ? null : index;
        render();
      });
      row.append(focus);
    }
    const description = dom('span');
    const samples = dom('span', 'sample-coordinates');
    const parameters = dom('ul');
    item.append(row, description, samples, parameters);
    rows.push({ visible, focus, description, samples, parameters, lastParameters: '' });
    sampleList.append(item);
  }
  if (!count) sampleList.append(dom('li', '', '現在のパラメーターで表示する座標はありません。'));
  byId('formula-points').replaceChildren(sampleList);
  return { layerId, mode, rows };
}

function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function syncInspection(shapes) {
  if (inspectionRows?.layerId !== state.layer || inspectionRows.mode !== mode || inspectionRows.rows.length !== shapes.length) {
    inspectionRows = makeInspectionRows(shapes.length);
  }
  for (const [index, path] of shapes.entries()) {
    const row = inspectionRows.rows[index];
    const shown = !state.muted[state.layer]?.has(index);
    if (row.visible.checked !== shown) row.visible.checked = shown;
    const pressed = String(state.shape === index);
    if (row.focus && row.focus.getAttribute('aria-pressed') !== pressed) row.focus.setAttribute('aria-pressed', pressed);
    let min = Infinity;
    let max = -Infinity;
    for (const [, y] of path.points) {
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
    const domain = path.domain ? ' ／変数 ' + path.domain.map((n) => format(n)).join('〜') : '';
    const samples = [0, Math.floor((path.points.length - 1) / 2), path.points.length - 1]
      .map((i) => '(' + path.points[i].map((n) => format(n)).join(', ') + ')');
    setText(row.description, path.source + domain + ' ／標本 y ' + format(min) + '〜' + format(max));
    setText(row.samples, '描画座標の例 ' + samples.join(' → '));
    const parameters = path.parameters ?? [];
    const key = parameters.join('\n');
    // The controls and list elements remain mounted during playback.
    if (key !== row.lastParameters) {
      while (row.parameters.children.length < parameters.length) row.parameters.append(dom('li'));
      while (row.parameters.children.length > parameters.length) row.parameters.lastElementChild.remove();
      for (const [i, value] of parameters.entries()) setText(row.parameters.children[i], value);
      row.lastParameters = key;
    }
    row.parameters.hidden = !parameters.length;
  }
}

function updateLayer() {
  const layer = getLayers().find(({ id }) => id === state.layer);
  if (!layer) return;
  if (inspectionRows?.layerId !== layer.id || inspectionRows.mode !== mode) inspectionRows = undefined;
  byId('show-layer').checked = !state.hidden.has(layer.id);
  byId('formula').textContent = layer.method;
  writeInputs(transformInputs, state.edits[layer.id] ?? neutralEdit);
  const added = Boolean(layer.userInput);
  writeInputs(quadraticInputs, layer.userInput ?? baseQuadratic);
  byId('delete-graph').hidden = !added;
  byId('new-graph').hidden = !added;
}

function updateLayers() {
  const layers = getLayers();
  if (!layers.some(({ id }) => id === state.layer)) state.layer = layers[1]?.id ?? layers[0].id;
  layerSelect.replaceChildren(...layers.map(({ id, label }) => new Option(label, id, false, id === state.layer)));
  updateLayer();
}

function updateParameters() {
  const container = byId('parameters');
  container.replaceChildren(...work.controls.map(({ key, label, min, max, step }) => {
    const row = dom('label', 'param-row', label);
    const input = dom('input');
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.step = step;
    input.name = key;
    input.id = 'param-' + key;
    input.value = state.values[key];
    const output = dom('output', '', format(state.values[key], 2));
    output.htmlFor = input.id;
    input.addEventListener('input', () => {
      cancelAnimationFrame(transition);
      state.values[key] = input.valueAsNumber;
      output.value = format(state.values[key], 2);
      render();
    });
    input.addEventListener('change', updateLayer);
    row.append(output, input);
    return row;
  }));
}

function animatePreset(key) {
  cancelAnimationFrame(transition);
  const from = { ...state.values };
  const to = work.presets[key];
  const duration = reducedMotion.matches ? 0 : 570;
  const start = performance.now();
  const step = (now) => {
    const fraction = duration ? clamp((now - start) / duration, 0, 1) : 1;
    state.values = Object.fromEntries(Object.keys(to).map((parameter) => [parameter, mix(from[parameter], to[parameter], smooth(fraction))]));
    render();
    if (fraction < 1) transition = requestAnimationFrame(step);
    else { updateParameters(); updateLayer(); }
  };
  transition = requestAnimationFrame(step);
}

function updatePresets() {
  const keys = Object.keys(work.presets ?? {});
  byId('presets').hidden = !keys.length;
  byId('presets').replaceChildren(...keys.map((key) => {
    const button = dom('button', '', key);
    button.type = 'button';
    button.addEventListener('click', () => animatePreset(key));
    return button;
  }));
}

function updateComparison() {
  const reference = references[work.id];
  byId('reference-title').textContent = reference.title;
  byId('reference-meta').textContent = '葛飾北斎 / ' + [reference.institution, reference.date, reference.rights].join(' / ');
  byId('reference-note').textContent = reference.note;
  byId('reference-link').href = reference.url;
  byId('original-comparison').hidden = !reference.image;
  if (reference.image) {
    const image = byId('reference-image');
    image.src = reference.image;
    image.alt = '葛飾北斎 ' + reference.title;
    byId('reference-math').replaceChildren(svgScene(originalScene()));
  } else byId('reference-image').removeAttribute('src');
  const levels = work.levels ? [1, 2, 3] : [1];
  const rows = levels.map((level) => {
    const stats = sceneStats(originalScene(level));
    const row = dom('tr');
    const heading = dom('th', '', work.levels ? detailNames[level - 1] : '標準');
    heading.scope = 'row';
    row.append(heading, ...[stats.groups, stats.formulas, stats.components, stats.elements].map((n) => dom('td', '', n)));
    return row;
  });
  byId('counts').tBodies[0].replaceChildren(...rows);
  byId('show-effects').hidden = !work.levels;
  byId('show-levels').hidden = !work.levels;
  updateLevelComparison();
  updateEffects();
}

function updateLevelComparison() {
  const visible = work.levels && state.compareLevels;
  byId('levels-view').hidden = !visible;
  byId('show-levels').setAttribute('aria-expanded', String(Boolean(visible)));
  byId('show-levels').textContent = visible ? '精細度比較を閉じる' : '精細度を並べる';
  if (!visible) return;
  const figures = detailNames.map((label, index) => {
    const figure = dom('figure');
    const art = dom('div', 'art');
    const scene = originalScene(index + 1);
    art.setAttribute('role', 'img');
    art.setAttribute('aria-label', work.title + ' ' + label);
    art.append(svgScene(scene));
    figure.append(art, dom('figcaption', '', label + ' / ' + sceneStats(scene).elements + '要素'));
    return figure;
  });
  byId('levels-view').replaceChildren(...figures);
}

function updateEffects() {
  const visible = work.levels && state.compareEffects;
  byId('effects-view').hidden = !visible;
  byId('show-effects').setAttribute('aria-expanded', String(Boolean(visible)));
  byId('show-effects').textContent = visible ? '演出比較を閉じる' : '純粋画と演出版を並べる';
  if (visible) {
    const scene = originalScene();
    byId('pure-picture').replaceChildren(svgScene(scene));
    byId('effect-picture').replaceChildren(svgScene(scene));
  }
}

function updateBefore() {
  const show = mode === 'edit' && state.before;
  byId('before-view').hidden = !show;
  if (show) byId('before-picture').replaceChildren(svgScene(originalScene()));
}

function updateAssembly() {
  const layers = getLayers();
  const last = layers[state.step - 1];
  byId('step-summary').textContent = state.step + ' / ' + layers.length + (last ? '　' + last.label : '　描画前');
  byId('step-prev').disabled = state.step === 0;
  byId('step-next').disabled = state.step >= layers.length;
  byId('step-play').textContent = assemblyTimer ? '一時停止' : '再生';
}

function stopAssembly() {
  clearInterval(assemblyTimer);
  assemblyTimer = 0;
}

function stopMotion() {
  cancelAnimationFrame(frame);
  motion = false;
  byId('play-motion').textContent = '動きを再生';
}

function setMode(next) {
  if (mode === 'build' && next !== 'build') stopAssembly();
  if (mode !== 'build' && next === 'build') stopMotion();
  mode = next;
  for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === next));
  for (const name of ['art', 'build', 'edit']) byId(name + '-mode').hidden = name !== next;
  byId('graph-info').hidden = next !== 'graph';
  byId('layer-panel').hidden = !['edit', 'graph'].includes(next);
  byId('layer-editor').hidden = next !== 'edit';
  byId('extra-graph').hidden = next !== 'edit';
  byId('motion-controls').hidden = !work.motion || next === 'build';
  updateAssembly();
  if (next === 'graph' || next === 'edit') updateLayer();
  updateBefore();
  render();
}

function initialState(work) {
  return { time: 0, level: work.levels ? 3 : 1, values: { ...work.defaults }, edits: {}, hidden: new Set(), muted: {}, added: [],
    layer: work.parts[1].id, shape: null, step: 0, finish: false, before: false, compareEffects: false, compareLevels: false };
}

function selectWork(next, { historyEntry = false, scroll = false } = {}) {
  if (!next) return;
  stopMotion();
  stopAssembly();
  cancelAnimationFrame(transition);
  work = next;
  if (!workStates.has(work.id)) workStates.set(work.id, initialState(work));
  state = workStates.get(work.id);
  document.title = work.title + ' | 数式浮世絵工房';
  if (historyEntry) history.pushState(null, '', '#' + work.id);
  if (scroll) byId('workbench').scrollIntoView({ block: 'start' });
  picture.setAttribute('aria-label', work.alt);
  byId('work-label').textContent = work.room + ' / ' + work.code;
  byId('work-title').textContent = work.title;
  byId('work-subtitle').textContent = work.sub;
  byId('work-description').textContent = work.description;
  byId('level-label').hidden = !work.levels;
  byId('level').value = state.level;
  byId('before').checked = state.before;
  byId('finish-label').hidden = !work.levels;
  byId('finish').checked = state.finish;
  for (const button of byId('gallery-items').children) button.setAttribute('aria-pressed', String(button.dataset.work === work.id));
  status();
  updateParameters();
  updatePresets();
  updateLayers();
  updateComparison();
  setMode('art');
}

function galleryFilter(key) {
  room = key;
  for (const button of byId('rooms').children) button.setAttribute('aria-pressed', String(button.dataset.room === key));
  for (const button of byId('gallery-items').children) {
    const item = works.find(({ id }) => id === button.dataset.work);
    button.hidden = !(room === 'すべて' || room === item.room || (room === '動く浮世絵' && item.motion));
  }
}

for (const key of roomNames) {
  const button = dom('button', '', key);
  button.type = 'button';
  button.dataset.room = key;
  button.addEventListener('click', () => galleryFilter(key));
  byId('rooms').append(button);
}
for (const item of works) {
  const button = dom('button');
  const image = dom('span', 'art');
  image.style.display = 'block';
  image.setAttribute('aria-hidden', 'true');
  image.append(svgScene(buildScene(item, { level: item.levels ? 2 : 1 })));
  button.type = 'button';
  button.dataset.work = item.id;
  button.addEventListener('click', () => selectWork(item, { historyEntry: true, scroll: true }));
  button.append(image, dom('strong', '', item.title), dom('span', 'work-meta', item.room + ' / ' + item.code));
  byId('gallery-items').append(button);
}

for (const button of modeButtons) button.addEventListener('click', () => setMode(button.dataset.mode));
byId('level').addEventListener('change', ({ target }) => {
  state.level = Number(target.value);
  state.shape = null;
  state.step = Math.min(state.step, getLayers().length);
  updateLayers();
  updateComparison();
  updateBefore();
  updateAssembly();
  render();
});
byId('backend').addEventListener('change', ({ target }) => { backend = target.value; render(); });
byId('finish').addEventListener('change', ({ target }) => { state.finish = target.checked; render(); });
coordinateDetails.addEventListener('toggle', () => { if (coordinateDetails.open) render(); });
byId('show-effects').addEventListener('click', () => { state.compareEffects = !state.compareEffects; updateEffects(); });
byId('show-levels').addEventListener('click', () => { state.compareLevels = !state.compareLevels; updateLevelComparison(); });
byId('time').addEventListener('input', ({ target }) => {
  stopMotion();
  state.time = Number(target.value);
  render();
});
byId('play-motion').addEventListener('click', () => {
  if (motion) { stopMotion(); return; }
  if (state.time >= 1) state.time = 0;
  motion = true;
  byId('play-motion').textContent = '動きを一時停止';
  const start = performance.now() - state.time * work.motion * 1000;
  let paintedAt = -Infinity;
  const step = (now) => {
    if (usesWaveFrameLimit() && now - paintedAt < 1000 / 24) {
      frame = requestAnimationFrame(step);
      return;
    }
    const fraction = (now - start) / (work.motion * 1000);
    state.time = work.id === 'frog' ? Math.min(1, fraction) : fraction % 1;
    render();
    paintedAt = now;
    if (state.time >= 1) { stopMotion(); return; }
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopMotion(); stopAssembly(); updateAssembly(); }
});
reducedMotion.addEventListener('change', ({ matches }) => { if (matches) stopMotion(); });

function changeStep(next) {
  state.step = clamp(next, 0, getLayers().length);
  if (state.step >= getLayers().length) stopAssembly();
  updateAssembly();
  render();
}
byId('step-start').addEventListener('click', () => { stopAssembly(); changeStep(0); });
byId('step-prev').addEventListener('click', () => { stopAssembly(); changeStep(state.step - 1); });
byId('step-next').addEventListener('click', () => { stopAssembly(); changeStep(state.step + 1); });
function runAssembly() {
  assemblyTimer = setInterval(() => changeStep(state.step + 1), Number(byId('assemble-speed').value));
  updateAssembly();
}
byId('step-play').addEventListener('click', () => {
  if (assemblyTimer) { stopAssembly(); updateAssembly(); return; }
  if (state.step >= getLayers().length) changeStep(0);
  runAssembly();
});
byId('assemble-speed').addEventListener('change', () => {
  if (assemblyTimer) { stopAssembly(); runAssembly(); }
});

layerSelect.addEventListener('change', () => { state.layer = layerSelect.value; state.shape = null; status(); updateLayer(); render(); });
byId('show-layer').addEventListener('change', ({ target }) => {
  if (target.checked) state.hidden.delete(state.layer);
  else state.hidden.add(state.layer);
  render();
});
byId('before').addEventListener('change', ({ target }) => { state.before = target.checked; updateBefore(); });
byId('reset').addEventListener('click', () => {
  stopMotion();
  cancelAnimationFrame(transition);
  state = { ...initialState(work), level: state.level, before: state.before, finish: state.finish,
    compareLevels: state.compareLevels, compareEffects: state.compareEffects };
  workStates.set(work.id, state);
  updateParameters();
  updateLayers();
  updateBefore();
  render();
  status('作品の係数と追加曲線を初期状態に戻しました。');
});
byId('layer-editor').addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    state.edits[state.layer] = validateEdit(readInputs(transformInputs));
    updateLayer();
    render();
    status('部位に反映しました。');
  } catch (error) {
    status(error.message);
  }
});
byId('add-graph').addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    const index = state.added.findIndex(({ id }) => id === state.layer);
    const id = index < 0 ? 'added-' + (addedCount + 1) : state.layer;
    const layer = quadratic(id, readInputs(quadraticInputs));
    if (index === -1) { state.added.push(layer); addedCount++; }
    else state.added[index] = layer;
    state.layer = id;
    updateLayers();
    render();
    status(index < 0 ? '放物線を追加しました。' : '放物線を更新しました。');
  } catch (error) {
    status(error.message);
  }
});
byId('delete-graph').addEventListener('click', () => {
  state.added = state.added.filter(({ id }) => id !== state.layer);
  state.hidden.delete(state.layer);
  delete state.edits[state.layer];
  delete state.muted[state.layer];
  state.layer = work.parts[1].id;
  updateLayers();
  render();
  status('放物線を削除しました。');
});
byId('new-graph').addEventListener('click', () => {
  state.layer = work.parts[1].id;
  updateLayers();
  render();
  quadraticInputs.a.focus();
});
window.addEventListener('popstate', () => {
  const next = works.find(({ id }) => id === (location.hash.slice(1) || 'wave'));
  if (next && next !== work) selectWork(next);
});
new ResizeObserver(() => {
  if (!canvas.hidden && !motion && state) render();
}).observe(picture);
galleryFilter('すべて');
selectWork(work);
