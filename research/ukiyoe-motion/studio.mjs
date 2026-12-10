import { works, references } from '../ukiyoe/catalog.mjs';
import { buildScene, clamp, WIDTH, HEIGHT } from '../ukiyoe/geometry.mjs';
import { paintCanvas, sceneStats, svgScene } from '../ukiyoe/render.mjs';
import { films } from './films/catalog.mjs';
import { paintFilm } from './films/timeline.mjs';
import { printPresets, printEffects, paintPrint } from './print/effects.mjs';
import { checkedCurve, curveShape, formulaTypes, keyFields, newProject, snapshot, validateProject, viewAt } from './project.mjs';
import { download, initRecords } from './records.mjs';

const $ = id => document.getElementById(id);
function node(tag, content, className) {
  const el = document.createElement(tag);
  if (content !== undefined) el.textContent = content;
  if (className) el.className = className;
  return el;
}
const options = (items, key = 'id', field = 'title') => items.map(item => new Option(item[field], item[key]));
const video = $('video');
const mediaWaitMs = 6000;
let mediaAttempt = 0;
let mediaTimer;
let activeMedia;
const liveFilm = $('film-canvas');
const artwork = node('canvas');
const motionPref = matchMedia('(prefers-reduced-motion: reduce)');
const histories = [];
const projectKey = 'math-art-lab-ukiyoe-motion-v1';
const workById = id => works.find(item => item.id === id);
let work = workById('wave');
let project = newProject(work, printPresets[0].id);
let mode = 'view', time = 0, playing = false, raf = 0, lastFrame = 0, currentFilm;
let assembly = work.parts.length, selectedLayer = '';
let editedCurve = null;
let liveMode = false, livePlaying = false, cinemaTime = 0, cinemaFrame = 0, cinemaClock = 0;

function saveUndo() {
  histories.push(snapshot(project));
  if (histories.length > 20) histories.shift();
}
function notice(message) { $('project-status').textContent = message; }
function numberInput(value, min, max, step) {
  return Object.assign(node('input'), { type: 'number', value: value ?? '', min, max, step });
}
const currentPreset = () => printPresets.find(preset => preset.id === project.print) ?? printPresets[0];
const effectsNow = () => ({ ...currentPreset().effects, ...project.effects });

function calculate() {
  const camera = viewAt(project, time);
  const values = { ...project.values };
  const track = work.controls.find(item => item.key === project.track);
  if (track && camera.coefficient !== null) values[track.key] = clamp(camera.coefficient, track.min, track.max);
  const scene = buildScene(work, { time, values, level: project.level, count: mode === 'assembly' ? assembly : Infinity });
  if (mode !== 'assembly') project.added.forEach((curve, index) => {
    if (!curve.hidden) scene.push({ id: 'generated-' + index, label: formulaTypes[curve.kind].label, method: formulaTypes[curve.kind].description, shapes: [curveShape(curve)] });
  });
  const effects = mode === 'math' ? {} : effectsNow();
  return { camera, scene, canvas: mode !== 'math' && (project.renderer === 'canvas' || Object.values(effects).some(Boolean)), effects };
}

function draw() {
  const {camera, scene, canvas, effects} = calculate();
  const target = $('picture');
  if (canvas) {
    if (artwork.parentElement !== target) target.replaceChildren(artwork);
    const pixelWidth = Math.max(1, Math.round(target.clientWidth * Math.min(2, devicePixelRatio || 1)));
    if (Object.values(effects).some(Boolean)) paintPrint(artwork, scene, { effects, pixelWidth, strength: currentPreset().level || 1 });
    else paintCanvas(artwork, scene, pixelWidth);
  } else {
    target.replaceChildren(svgScene(scene, { grid: mode === 'math', selected: mode === 'math' ? selectedLayer : null }));
  }
  target.style.transform = 'translate(' + camera.x + '%,' + camera.y + '%) scale(' + camera.zoom + ')';
  target.style.filter = 'saturate(' + camera.saturation + '%)';
  $('time').value = time;
  $('time-label').textContent = Math.round(time * 100) + '%';
  const printed = canvas && Object.values(effects).some(Boolean);
  $('view-status').textContent = (canvas ? 'Canvas 2D' : 'SVG') + (printed ? '（版画演出）' : '') + ' · 描画要素 ' + sceneStats(scene).elements;
  if (mode === 'math') {
    const current = scene.find(layer => layer.id === selectedLayer) ?? scene[0];
    if (!current) return;
    const first = current.shapes[0]?.points[0];
    $('formula').textContent = current.method;
    $('point-detail').textContent = '時刻 ' + (time * 100).toFixed(1) + '%。曲線 ' + current.shapes.length + ' 本' +
      (first ? '。先頭座標 (' + first.map(n => n.toFixed(2)).join(', ') + ')' : '');
  }
}
function pause() {
  playing = false;
  cancelAnimationFrame(raf);
  $('play').textContent = '再生';
}
function tick(now) {
  if (!playing) return;
  if (lastFrame) time = Math.min(1, time + Math.min(.12, (now - lastFrame) / 1000) / (work.motion || 8));
  lastFrame = now;
  draw();
  if (time === 1) pause();
  if (playing) raf = requestAnimationFrame(tick);
}
function play() {
  if (playing) { pause(); return; }
  if (time >= 1) time = 0;
  playing = true;
  lastFrame = 0;
  $('play').textContent = '一時停止';
  raf = requestAnimationFrame(tick);
}

function renderOriginal() {
  const ref = references[work.id];
  const link = node('a', '所蔵館・資料ページ ↗');
  link.href = ref.url;
  $('original-details').replaceChildren(node('p', ref.title + ' ｜ ' + ref.date), node('p', ref.institution + ' · ' + ref.rights, 'fine'), node('p', ref.note), link);
  const comparison = node('figure');
  comparison.setAttribute('aria-label', work.alt);
  comparison.append(svgScene(buildScene(work, { level: project.level })), node('figcaption', '数式画 · 時刻 0%・初期係数'));
  $('comparison-formula').replaceChildren(comparison);
  if (!ref.image) {
    $('original-image').replaceChildren(node('p', '原典の掲載図版は所蔵館・資料のページで参照できます。', 'fine'));
    return;
  }
  const image = node('img');
  Object.assign(image, { src: ref.image, alt: '比較用の原画『' + ref.title + '』', loading: 'lazy' });
  const figure = node('figure');
  figure.append(image, node('figcaption', '原画比較用のデジタル図版 · ' + ref.institution + ' · ' + ref.rights));
  $('original-image').replaceChildren(figure);
}
function renderMathList() {
  const layers = calculate().scene;
  if (!layers.some(layer => layer.id === selectedLayer)) selectedLayer = layers.find(l => l.id !== 'paper')?.id ?? '';
  $('math-layer').replaceChildren(...options(layers, 'id', 'label'));
  $('math-layer').value = selectedLayer;
}
function renderPrintControls() {
  $('print').replaceChildren(...options(printPresets, 'id', 'label'));
  $('print').value = project.print;
  const state = effectsNow();
  $('print-effects').replaceChildren(...printEffects.map(({ id, label }) => {
    const wrapper = node('label', undefined, 'checkbox');
    const button = Object.assign(node('input'), { type: 'checkbox', checked: Boolean(state[id]) });
    button.addEventListener('change', () => {
      saveUndo(); project.effects[id] = button.checked;
      project.renderer = $('renderer').value = 'canvas';
      draw();
    });
    wrapper.append(button, label);
    return wrapper;
  }));
}
function renderAdded() {
  if (editedCurve && !project.added.includes(editedCurve)) resetFormula();
  $('added-layers').replaceChildren(...project.added.map((curve, index) => {
    const item = node('li');
    const actions = node('span');
    function action(label, callback) {
      const button = node('button', label);
      button.addEventListener('click', () => { saveUndo(); callback(); renderAdded(); draw(); });
      return button;
    }
    const up = action('一段前へ', () => {
      [project.added[index], project.added[index + 1]] = [project.added[index + 1], project.added[index]];
    });
    up.disabled = index === project.added.length - 1;
    const edit = node('button', '編集');
    edit.addEventListener('click', () => loadFormula(curve));
    actions.append(edit, action(curve.hidden ? '表示' : '非表示', () => { curve.hidden = !curve.hidden; }), up,
      action('削除', () => project.added.splice(index, 1)));
    item.append(node('span', formulaTypes[curve.kind].label + ' ' + (index + 1)), actions);
    return item;
  }));
}
function renderCoefficients() {
  $('coefficients').replaceChildren(...work.controls.map(({key, label, min, max, step}) => {
    const row = node('label', label);
    const input = Object.assign(node('input'), { type: 'range', min, max, step, value: project.values[key] });
    const result = node('output', input.value);
    input.addEventListener('pointerdown', saveUndo);
    input.addEventListener('keydown', event => { if (!event.repeat && /^(Arrow|Home|End|Page)/.test(event.key)) saveUndo(); });
    input.addEventListener('input', () => { project.values[key] = Number(input.value); result.value = input.value; draw(); });
    row.append(result, input);
    return row;
  }));
}
function renderFormulaFields() {
  const type = formulaTypes[$('formula-kind').value];
  $('formula-hint').textContent = type.description;
  $('formula-fields').replaceChildren(...type.fields.map(([key, title, value, min, max, step = 1]) => {
    const label = node('label', title);
    const input = Object.assign(numberInput(value, min, max, step), { name: key, required: true });
    label.append(input);
    return label;
  }));
}

function resetFormula() {
  editedCurve = null;
  $('formula-form').reset();
  $('formula-save').textContent = '曲線を追加';
  $('formula-cancel').hidden = true;
  renderFormulaFields();
}

function loadFormula(curve) {
  editedCurve = curve;
  $('formula-kind').value = curve.kind;
  renderFormulaFields();
  for (const input of $('formula-form').querySelectorAll('input[name]')) input.value = curve[input.name];
  $('formula-save').textContent = '曲線を更新';
  $('formula-cancel').hidden = false;
  $('formula-kind').focus();
}
function renderKeys() {
  const track = work.controls.find(c => c.key === project.track);
  $('keyframes').replaceChildren(...project.keyframes.map((frame, index) => {
    const row = node('tr');
    for (const [key, label, low, high, step] of keyFields) {
      const cell = node('td');
      const coefficient = key === 'coefficient' ? track : null;
      const input = numberInput(frame[key], coefficient?.min ?? low, coefficient?.max ?? high, coefficient?.step ?? step);
      input.setAttribute('aria-label', (index + 1) + '点目の' + label);
      input.disabled = key === 'coefficient' && !track;
      input.addEventListener('change', () => {
        const value = key === 'coefficient' && input.value === '' ? null : input.valueAsNumber;
        const repeated = key === 'time' && project.keyframes.some(test => test !== frame && test.time === value);
        if (repeated || (value !== null && (!input.checkValidity() || !Number.isFinite(value)))) {
          input.value = frame[key] ?? '';
          notice(repeated ? '同じ時刻のキーフレームが既にあります。' : '入力できる範囲を確認してください。');
          return;
        }
        saveUndo(); frame[key] = value; draw();
      });
      cell.append(input);
      row.append(cell);
    }
    const cell = node('td');
    const remove = node('button', '削除');
    remove.disabled = project.keyframes.length <= 2;
    remove.setAttribute('aria-label', (index + 1) + '点目のキーフレームを削除');
    remove.addEventListener('click', () => { saveUndo(); project.keyframes.splice(index, 1); renderKeys(); draw(); });
    cell.append(remove);
    row.append(cell);
    return row;
  }));
}

function renderComparisons() {
  if ($('compare-panel').hidden) return;
  const { scene } = calculate();
  $('print-comparisons').replaceChildren(...printPresets.map(preset => {
    const item = node('figure');
    const canvas = node('canvas');
    canvas.setAttribute('aria-label', work.title + ' · ' + preset.label);
    paintPrint(canvas, scene, { effects: preset.effects, pixelWidth: 480, strength: preset.level || 1 });
    item.append(canvas, node('figcaption', preset.label));
    return item;
  }));
}
function refreshAssembly() {
  const layers = work.parts.filter(part => part.level <= project.level);
  $('assembly').max = layers.length;
  assembly = clamp(assembly, 1, layers.length);
  $('assembly').value = assembly;
  $('assembly-count').value = assembly + ' / ' + layers.length;
  $('assembly-label').textContent = layers[assembly - 1].label;
}
function renderProject() {
  work = workById(project.work);
  $('work-room').textContent = work.room;
  $('work-title').textContent = work.title;
  $('work-about').textContent = work.description;
  $('work-code').textContent = work.code + ' / ' + work.sub;
  $('frame').setAttribute('aria-label', work.alt);
  $('detail').value = project.level;
  $('detail').disabled = !work.levels;
  $('renderer').value = project.renderer;
  $('eval-work').value = project.work;
  $('track').replaceChildren(new Option('係数なし', ''), ...options(work.controls, 'key', 'label'));
  $('track').value = project.track;
  $('easing').value = project.easing;
  $('use-keyframes').checked = project.keyed;
  for (const button of $('gallery-list').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.work === project.work));
  refreshAssembly();
  resetFormula();
  renderCoefficients();
  renderAdded();
  renderPrintControls();
  renderKeys();
  renderOriginal();
  renderMathList();
  draw();
  renderComparisons();
}

function paintCinema() {
  if (!currentFilm) return;
  const { renderer } = paintFilm(liveFilm, currentFilm.id, cinemaTime);
  $('movie-time').value = cinemaTime / currentFilm.seconds;
  const label = (currentFilm.id === '09' && renderer !== 'Three.js WebGL' ? '平面代替 · ' : '') + '数式を再計算 · ' + renderer;
  if ($('film-engine').textContent !== label) $('film-engine').textContent = label;
}
function pauseCinema() {
  livePlaying = false;
  cancelAnimationFrame(cinemaFrame);
  $('film-play').textContent = '再生';
}
function stepCinema(now) {
  if (!livePlaying) return;
  if (now - cinemaClock >= 1000 / 24) {
    cinemaTime += Math.min(.15, (now - cinemaClock) / 1000) * Number($('speed').value);
    cinemaClock = now;
    if (cinemaTime >= currentFilm.seconds) {
      if ($('loop').checked) cinemaTime %= currentFilm.seconds;
      else { cinemaTime = currentFilm.seconds; pauseCinema(); }
    }
    paintCinema();
  }
  if (livePlaying) cinemaFrame = requestAnimationFrame(stepCinema);
}
function showFilm(film) {
  currentFilm = film;
  pauseCinema();
  cinemaTime = 0;
  video.pause();
  $('movie-time').value = 0;
  if (film?.poster) video.poster = film.poster;
  else video.removeAttribute('poster');
  $('film-title').textContent = film?.title ?? '工房の短編映像';
  $('film-note').textContent = film ? [film.description, film.seconds + '秒', film.mode].filter(Boolean).join(' · ') : '映像が収録されていません。';
  loadFilm(film?.source);
  for (const button of $('film-list').querySelectorAll('button')) button.setAttribute('aria-pressed', String(String(film?.id) === button.dataset.film));
  liveFilm.setAttribute('aria-label', film?.title ?? '短編映像');
  if (liveMode) paintCinema();
}
function loadFilm(source) {
  const attempt = ++mediaAttempt;
  clearTimeout(mediaTimer);
  activeMedia?.abort();
  activeMedia = new AbortController();
  const { signal } = activeMedia;
  const retry = $('film-retry');
  const format = $('film-format');
  const downloadFilm = $('film-download');
  function state(value, text) {
    if (attempt !== mediaAttempt) return;
    clearTimeout(mediaTimer);
    $('film-load-state').dataset.state = value;
    $('film-load-state').textContent = text;
    retry.hidden = liveMode || !['FAIL', 'UNSUPPORTED', 'TIMEOUT'].includes(value) || !source;
  }
  video.pause();
  video.removeAttribute('src');
  video.load();
  downloadFilm.hidden = !source;
  format.hidden = liveMode || !currentFilm?.alternate;
  if (!source) {
    state('UNSUPPORTED', '収録動画がありません。数式から再生できます。');
    return;
  }
  const expectedSource = new URL(source, document.baseURI).href;
  const isSelected = () => video.currentSrc === expectedSource;
  downloadFilm.href = source;
  retry.onclick = () => loadFilm(source);
  format.textContent = source === currentFilm?.alternate ? 'WebMへ切替' : 'MP4へ切替';
  format.onclick = () => loadFilm(source === currentFilm?.alternate ? currentFilm.source : currentFilm.alternate);
  video.addEventListener('loadeddata', () => {
    if (isSelected()) state('READY', '動画を読み込みました。');
  }, { signal });
  video.addEventListener('error', () => {
    if (!isSelected()) return;
    if (video.error?.code === 4) state('UNSUPPORTED', 'このブラウザーで動画形式を開けません。別形式または数式から再生できます。');
    else state('FAIL', '動画の読込みに失敗しました。再試行または数式再生を選んでください。');
  }, { signal });
  video.preload = 'auto';
  state('LOADING', '動画を読み込んでいます。');
  video.src = source;
  mediaTimer = setTimeout(() => state('TIMEOUT', '6秒以内に確認できませんでした。再試行、別形式、数式再生を選べます。'), mediaWaitMs);
}
$('film-list').replaceChildren(...films.map(film => {
  const li = node('li');
  const button = node('button', film.title);
  button.dataset.film = film.id;
  button.append(node('small', String(film.seconds) + ' 秒' + (film.mode ? ' · ' + film.mode : '')));
  button.addEventListener('click', () => showFilm(film));
  li.append(button);
  return li;
}));
showFilm(films[0]);
video.addEventListener('timeupdate', () => { if (!liveMode && video.duration) $('movie-time').value = video.currentTime / video.duration; });
$('film-mode').addEventListener('click', () => {
  if (!currentFilm) return;
  liveMode = !liveMode;
  video.pause();
  pauseCinema();
  video.hidden = liveMode;
  $('film-load-state').hidden = liveMode;
  $('film-format').hidden = liveMode || !currentFilm.alternate;
  $('film-retry').hidden = liveMode || !['UNSUPPORTED', 'FAIL', 'TIMEOUT'].includes($('film-load-state').dataset.state);
  liveFilm.hidden = $('film-play').hidden = !liveMode;
  $('film-mode').setAttribute('aria-pressed', String(liveMode));
  $('film-mode').textContent = liveMode ? '数式から再生中の画面' : '数式から再生';
  if (liveMode) {
    cinemaTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    paintCinema();
  } else {
    $('film-engine').textContent = '';
    if (Number.isFinite(video.duration)) video.currentTime = Math.min(video.duration, cinemaTime);
    $('movie-time').value = Number.isFinite(video.duration) ? video.currentTime / video.duration : 0;
  }
});
$('film-play').addEventListener('click', () => {
  if (!liveMode || !currentFilm) return;
  if (livePlaying) { pauseCinema(); return; }
  if (cinemaTime >= currentFilm.seconds) cinemaTime = 0;
  livePlaying = true;
  cinemaClock = performance.now();
  $('film-play').textContent = '一時停止';
  cinemaFrame = requestAnimationFrame(stepCinema);
});
$('movie-time').addEventListener('input', () => {
  const position = Number($('movie-time').value);
  if (liveMode && currentFilm) { pauseCinema(); cinemaTime = position * currentFilm.seconds; paintCinema(); }
  else if (Number.isFinite(video.duration)) video.currentTime = position * video.duration;
});
$('speed').addEventListener('change', () => { video.playbackRate = Number($('speed').value); });
$('loop').addEventListener('change', () => { video.loop = $('loop').checked; });

$('gallery-list').replaceChildren(...works.map(entry => {
  const li = node('li');
  const button = node('button');
  button.dataset.work = entry.id;
  button.append(svgScene(buildScene(entry, { time: 0, level: entry.levels ? 2 : 1 })), node('strong', entry.title), node('small', entry.room));
  button.addEventListener('click', () => {
    if (project.work !== entry.id) {
      saveUndo();
      pause();
      project = newProject(entry, printPresets[0].id);
      time = 0;
      assembly = entry.parts.length;
      renderProject();
    }
    $('workshop').scrollIntoView({ block: 'start' });
  });
  li.append(button);
  return li;
}));
$('eval-work').replaceChildren(...options(works));
initRecords((selectedWork, mode) => {
  if (mode === 'film') return { film: currentFilm?.code, work: currentFilm?.work,
    playback: liveMode ? 'formula' : video.currentSrc.endsWith('.mp4') ? 'mp4' : 'webm',
    detail: 'embedded-film-settings', duration: currentFilm?.seconds };
  if (selectedWork !== project.work) throw new Error('評価する作品を工房に表示してください。');
  const { camera, effects } = calculate();
  return { work: selectedWork, detail: project.level, renderer: project.renderer, camera, effects,
    motion: structuredClone(project), comparison: $('compare-panel').hidden ? 'single' : 'parallel' };
});

$('mode-control').addEventListener('click', event => {
  const button = event.target.closest('button[data-mode]');
  if (!button) return;
  mode = button.dataset.mode;
  for (const item of $('mode-control').querySelectorAll('button')) {
    $('mode-' + item.dataset.mode).hidden = item !== button;
    item.setAttribute('aria-pressed', String(item === button));
  }
  if (mode === 'math') renderMathList();
  draw();
});
$('assembly').addEventListener('input', () => { assembly = Number($('assembly').value); refreshAssembly(); draw(); });
$('math-layer').addEventListener('change', () => { selectedLayer = $('math-layer').value; draw(); });
$('time').addEventListener('input', () => { pause(); time = Number($('time').value); draw(); });
$('play').addEventListener('click', play);
$('reduce').checked = motionPref.matches;
$('reduce').addEventListener('change', () => {
  document.documentElement.classList.toggle('motion-reduced', $('reduce').checked);
  if ($('reduce').checked) { pause(); pauseCinema(); video.pause(); }
});
motionPref.addEventListener('change', event => {
  $('reduce').checked = event.matches;
  $('reduce').dispatchEvent(new Event('change'));
});
$('reduce').dispatchEvent(new Event('change'));
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); pauseCinema(); video.pause(); } });
new ResizeObserver(draw).observe($('frame'));
$('detail').addEventListener('change', () => { saveUndo(); project.level = Number($('detail').value); renderProject(); });
$('renderer').addEventListener('change', () => {
  saveUndo();
  project.renderer = $('renderer').value;
  if (project.renderer === 'svg') {
    project.effects = {};
    project.print = printPresets[0].id;
    renderPrintControls();
  }
  draw();
});
$('print').addEventListener('change', () => {
  saveUndo(); project.print = $('print').value; project.effects = {};
  project.renderer = $('renderer').value = 'canvas';
  renderPrintControls();
  draw();
});
$('compare').addEventListener('click', () => {
  $('compare-panel').hidden = !$('compare-panel').hidden;
  $('compare').setAttribute('aria-expanded', String(!$('compare-panel').hidden));
  $('compare').textContent = $('compare-panel').hidden ? '版画演出を並べる' : '版の比較を閉じる';
  renderComparisons();
});
$('formula-kind').addEventListener('change', renderFormulaFields);
$('formula-cancel').addEventListener('click', resetFormula);
renderFormulaFields();
$('formula-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    if (!editedCurve && project.added.length >= 12) throw new RangeError('追加曲線は12本までです。');
    const inputs = new FormData(event.target);
    const known = Object.fromEntries([...inputs].map(([key, value]) => [key, key === 'color' || key === 'kind' ? value : Number(value)]));
    const curve = checkedCurve(known.kind, known);
    saveUndo();
    const editing = editedCurve !== null;
    if (editing) project.added[project.added.indexOf(editedCurve)] = { ...curve, hidden: editedCurve.hidden };
    else project.added.push(curve);
    resetFormula();
    renderAdded();
    draw();
    notice(editing ? '曲線を更新しました。' : '曲線を追加しました。');
  } catch (error) { notice(error.message); }
});
$('easing').addEventListener('change', () => { saveUndo(); project.easing = $('easing').value; draw(); });
$('track').addEventListener('change', () => {
  saveUndo(); project.track = $('track').value;
  for (const frame of project.keyframes) frame.coefficient = project.track ? project.values[project.track] : null;
  renderKeys(); draw();
});
$('use-keyframes').addEventListener('change', () => { saveUndo(); project.keyed = $('use-keyframes').checked; draw(); });
$('insert-key').addEventListener('click', () => {
  const at = Math.round(time * 1000) / 10;
  if (project.keyframes.length >= 12) { notice('キーフレームは12点までです。'); return; }
  if (project.keyframes.some(frame => frame.time === at)) { notice('同じ時刻のキーフレームがあります。'); return; }
  saveUndo();
  project.keyframes.push({ ...viewAt(project, time), time: at, coefficient: project.track ? project.values[project.track] : null });
  project.keyframes.sort((a, b) => a.time - b.time);
  renderKeys();
  notice(at + '% にキーフレームを追加しました。');
});
$('motion-preview').addEventListener('click', () => {
  $('workshop').scrollIntoView({ block: 'start' });
  $('play').focus({ preventScroll: true });
  if (!$('reduce').checked && !playing) play();
});
$('undo').addEventListener('click', () => {
  if (!histories.length) { notice('戻せる編集がありません。'); return; }
  pause();
  project = histories.pop();
  renderProject();
  notice('編集を一つ戻しました。');
});
function restore(source) {
  const data = validateProject(JSON.parse(source), works, printPresets, printEffects);
  saveUndo(); pause(); project = data; time = 0; renderProject(); notice('設定を復元しました。');
}
$('save-project').addEventListener('click', () => {
  try { localStorage.setItem(projectKey, JSON.stringify(project)); notice('このブラウザーに設定を保存しました。'); }
  catch { notice('ブラウザー内の保存を使用できません。設定 JSON を保存してください。'); }
});
$('restore-project').addEventListener('click', () => {
  try {
    const value = localStorage.getItem(projectKey);
    if (!value) throw new Error('ブラウザーに保存した設定がありません。');
    restore(value);
  } catch (error) { notice(error.message); }
});
$('export-project').addEventListener('click', () => download(JSON.stringify(project, null, 2), 'ukiyoe-motion-settings.json', 'application/json'));
$('import-project').addEventListener('change', async event => {
  const input = event.target;
  try {
    const file = input.files[0];
    if (!file) return;
    if (file.size > 96_000) throw new Error('設定ファイルは96 KB以内です。');
    restore(await file.text());
  } catch (error) { notice(error instanceof SyntaxError ? 'JSON形式を確認してください。' : error.message); }
  finally { input.value = ''; }
});
$('export-still').addEventListener('click', () => {
  const {scene, effects, camera} = calculate();
  const source = node('canvas');
  paintPrint(source, scene, { effects, pixelWidth: WIDTH, strength: currentPreset().level || 1 });
  const output = node('canvas');
  output.width = WIDTH; output.height = HEIGHT;
  const ctx = output.getContext('2d');
  const {zoom, x, y, saturation} = camera;
  ctx.fillStyle = '#e9dec1'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if ('filter' in ctx) ctx.filter = 'saturate(' + saturation + '%)';
  ctx.drawImage(source, WIDTH * ((1 - zoom) / 2 + x / 100), HEIGHT * ((1 - zoom) / 2 + y / 100), WIDTH * zoom, HEIGHT * zoom);
  const link = node('a');
  link.href = output.toDataURL('image/png');
  link.download = work.id + '-motion.png';
  link.click();
});
renderProject();
