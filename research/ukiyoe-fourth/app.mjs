import { frameData, newProject, materials, printPresets, rigModes, moods, skies, cameras, timings,
  worksOfStudy, readProject, characterWorks } from './scene.mjs';
import { paintStudy, renderSvg } from './paint.mjs';
import { mountCharts, download } from './charts.mjs';

const el = id => document.getElementById(id);
const modes = {
  print: ['無加工の数式画', '色版と紙の処理', '数式形状・画面サイズ・時刻を揃え、右の摺り方だけを変更します。'],
  cinema: ['静止・固定カメラ', '時刻・光・カメラ', '形状変形を選ばない限り同じ点列を使い、右の光・空気・視点を変更します。'],
  character: ['基準の静止姿勢', '構成部品を動かした姿勢', '右は数式の軌道、角度指定・補間・簡易逆運動学を比較します。'],
  engine: ['Canvas 2D', 'SVG・部品の組立', '同じ数式の標本点をCanvasとSVGに渡します。右は少ない層から順に組み立てられます。'],
};
let project = newProject();
let seconds = 0;
let mode = 'print';
let layerCount = Number.POSITIVE_INFINITY;
let playFrame = 0;
let started = 0;
let previousDraw = 0;
let currentFilm;
let filmTimer;
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

function selectItems(select, options, selected) {
  select.replaceChildren(...Object.entries(options).map(([key,label]) => new Option(label, key)));
  select.value = selected;
}

function field(label, input, detail) {
  const wrap = document.createElement('label');
  wrap.append(label, input);
  if (detail) {
    const help = document.createElement('small');
    help.textContent = detail;
    wrap.append(help);
  }
  return wrap;
}

function slider(group, id, label, value, setter, detail) {
  const input = document.createElement('input');
  Object.assign(input, { id, type:'range', min:'0', max:'100', value:Math.round(value * 100) });
  const actual = document.createElement('output');
  actual.value = input.value + '%';
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => {
    setter(Number(input.value) / 100);
    actual.value = input.value + '%';
    render();
  });
  const wrap = field(label, input, detail);
  wrap.append(actual);
  group.append(wrap);
}

function selectControl(group, id, label, choices, value, setter) {
  const input = document.createElement('select');
  input.id = id;
  selectItems(input, choices, String(value));
  input.addEventListener('change', () => { setter(input.value); render(); });
  group.append(field(label, input));
}

function checkbox(group, key, label) {
  const input = document.createElement('input');
  Object.assign(input, { id:key, type:'checkbox', checked:project[key] });
  input.addEventListener('change', () => { project[key] = input.checked; render(); });
  const wrap = field(label, input);
  wrap.className = 'check';
  group.append(wrap);
}

function controls() {
  const group = el('controls');
  group.replaceChildren();
  if (mode !== 'engine') {
    selectControl(group, 'duration', '尺', {3:'3秒',7:'7秒',15:'15秒'}, project.duration, next => {
      pause();
      project.duration = Number(next);
      seconds = Math.min(seconds, project.duration);
    });
    selectControl(group, 'timing', '時間の使い方', timings, project.timing, next => project.timing = next);
  }
  selectControl(group, 'detail', '精細度', {1:'低',2:'中',3:'高'}, project.level, next => {
    project.level = Number(next);
    layerCount = Number.POSITIVE_INFINITY;
    if (mode === 'engine') controls();
  });
  if (mode === 'print') {
    const key = document.createElement('input');
    Object.assign(key, { id:'seed', type:'number', min:'0', max:'4294967295', step:'1', value:String(project.seed) });
    key.addEventListener('change', () => {
      const number = key.valueAsNumber;
      if (Number.isInteger(number) && number >= 0 && number <= 4294967295) project.seed = number;
      else key.value = String(project.seed);
      render();
    });
    group.append(field('seed', key));
    const presets = { custom: '調整中', plain:'無加工', quiet:'余白と紙', impression:'版の刷り跡' };
    selectControl(group, 'preset', '摺りの組合せ', presets, 'custom', next => {
      if (next === 'custom') return;
      project.print = { ...printPresets[next] };
      controls();
      el('preset').value = next;
      el('preset').focus();
    });
    for (const [id, [label, detail]] of Object.entries(materials)) {
      slider(group, id, label, project.print[id] ?? 0, value => { project.print[id] = value; el('preset').value = 'custom'; }, detail);
    }
  }
  if (mode === 'character') {
    selectControl(group, 'rig', '関節方式', rigModes, project.rig, next => project.rig = next);
    slider(group, 'motion', '誇張量', project.motion, value => project.motion = value);
    checkbox(group, 'overlay', '蛙の放物線、重心、接地点を重ねる');
  }
  if (mode === 'cinema') {
    selectControl(group, 'mood', '空の時間帯', moods, project.mood, next => project.mood = next);
    selectControl(group, 'sky', '空気の描写', skies, project.sky, next => project.sky = next);
    selectControl(group, 'camera', 'カメラ', cameras, project.camera, next => project.camera = next);
    slider(group, 'light', '光の強度', project.light, value => project.light = value);
    checkbox(group, 'shapeMotion', '右の元の数式形状も動かす');
  }
  if (mode === 'engine') {
    const frame = frameData(project, mode, seconds);
    const input = document.createElement('input');
    Object.assign(input, { id:'layers', type:'range', min:'1', max:frame.layers.length, step:'1', value:Math.min(frame.layers.length,layerCount) });
    input.addEventListener('input', () => { layerCount = Number(input.value); render(); });
    group.append(field('右に表示する層数', input));
  }
}

function render() {
  el('work-title').textContent = worksOfStudy[project.work];
  const [leftLabel, rightLabel, note] = modes[mode];
  el('left-label').textContent = leftLabel;
  el('right-label').textContent = rightLabel;
  el('seek').max = project.duration;
  el('seek').value = seconds;
  el('clock').value = seconds.toFixed(2) + ' / ' + project.duration.toFixed(2) + '秒';
  const frame = paintStudy(el('left'), project, mode, seconds, false);
  const svg = mode === 'engine';
  el('right').hidden = svg;
  el('svg-frame').hidden = !svg;
  if (svg) el('svg-frame').replaceChildren(renderSvg({ ...frame, layers:frame.layers.slice(0,layerCount) }));
  else paintStudy(el('right'), project, mode, seconds, true);
  el('annotation').textContent = svg ? note + ' ' + frame.layers.slice(0,layerCount).map(layer => layer.label).join('、') :
    mode === 'character' && project.work !== 'frog' ? note + ' 猫と妖怪は輪郭の変形対照です。' : note;
}

function pause() {
  cancelAnimationFrame(playFrame);
  playFrame = 0;
  el('play').textContent = '再生';
}

function tick(now) {
  const passed = (now - started) / 1000;
  if (passed >= project.duration && !el('loop').checked) {
    seconds = project.duration;
    render();
    pause();
    return;
  }
  if (now - previousDraw >= 1000 / 24) {
    seconds = passed % project.duration;
    previousDraw = now;
    render();
  }
  playFrame = requestAnimationFrame(tick);
}

function modeForWork() {
  if (mode === 'character' && !characterWorks.has(project.work)) {
    project.work = 'frog';
    el('work').value = 'frog';
  }
}

selectItems(el('work'), worksOfStudy, project.work);
el('work').addEventListener('change', () => {
  pause();
  project.work = el('work').value;
  if (!characterWorks.has(project.work) && mode === 'character') { mode = 'print'; el('mode').value = mode; }
  seconds = 0;
  layerCount = Number.POSITIVE_INFINITY;
  controls(); render();
});
el('mode').addEventListener('change', () => { pause(); mode = el('mode').value; modeForWork(); controls(); render(); });
el('seek').addEventListener('input', () => { pause(); seconds = Number(el('seek').value); render(); });
el('restart').addEventListener('click', () => { pause(); seconds = 0; render(); });
el('play').addEventListener('click', () => {
  if (playFrame) { pause(); return; }
  if (seconds >= project.duration) seconds = 0;
  started = performance.now() - 1000 * seconds;
  playFrame = requestAnimationFrame(tick);
  el('play').textContent = '一時停止';
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
motionPreference.addEventListener('change', event => { if (event.matches) pause(); });

el('save-config').addEventListener('click', () => download(JSON.stringify(project, null, 2), project.work + '-studio.json'));
el('save-scene').addEventListener('click', () => download(JSON.stringify(frameData(project, mode, seconds), null, 2), project.work + '-shape.json'));
el('save-png').addEventListener('click', () => {
  const combo = document.createElement('canvas');
  const left = el('left'), right = el('right');
  combo.width = left.width * 2; combo.height = left.height;
  const context = combo.getContext('2d');
  context.drawImage(left, 0, 0);
  if (mode === 'engine') {
    const canvas = document.createElement('canvas');
    paintStudy(canvas, project, mode, seconds, true);
    context.drawImage(canvas, left.width, 0);
    el('notice').textContent = '画像保存は同じ点列をCanvasで描画します。SVGの組立状態は画面で確認できます。';
  } else context.drawImage(right, left.width, 0);
  combo.toBlob(blob => { if (blob) download(blob, project.work + '-comparison.png'); });
});
el('open-config').addEventListener('change', async () => {
  const input=el('open-config'), file=input.files[0];
  input.value='';
  if (!file) return;
  try {
    if (file.size > 500_000) throw new Error('500 kB以下の設定を開いてください。');
    const result = readProject(JSON.parse(await file.text()));
    pause();
    project = result.project; seconds = 0;
    el('work').value = project.work;
    modeForWork(); controls(); render();
    el('notice').textContent = result.legacy ? '旧設定から作品・対応する尺・精細度を読み込みました。元のJSONには変更を加えていません。' : '設定を開きました。';
  } catch (error) { el('notice').textContent = error.message; }
});

function choosePaper() {
  const work = el('paper-work').value, variant = el('paper-mode').value;
  const paper = './paper/release/' + work + '/';
  el('paper-left').src = paper + 'front.png';
  el('paper-left').alt = worksOfStudy[work] + 'の正面';
  el('paper-right').src = paper + variant + '.png';
  el('paper-right').alt = worksOfStudy[work] + 'の' + el('paper-mode').selectedOptions[0].textContent;
  el('paper-right').nextElementSibling.textContent = el('paper-right').alt;
  el('paper-glb').href = paper + 'paper.glb';
  el('paper-geometry').href = paper + 'geometry.json';
}
el('paper-work').addEventListener('change', choosePaper);
el('paper-mode').addEventListener('change', choosePaper);
choosePaper();

const film = el('film');
let mediaSequence = 0;
let stopFilmState;
function playFilm() {
  clearTimeout(filmTimer);
  stopFilmState?.abort();
  stopFilmState = new AbortController();
  const { signal } = stopFilmState;
  const sequence = ++mediaSequence;
  function message(value) { if (sequence === mediaSequence) el('film-info').textContent = value; }
  film.pause();
  film.preload = 'auto';
  film.poster = currentFilm.poster;
  film.src = currentFilm.src;
  el('film-save').href = currentFilm.src;
  message('読込み中…');
  film.addEventListener('loadeddata', () => { clearTimeout(filmTimer); message(currentFilm.description); }, { signal });
  film.addEventListener('error', () => {
    clearTimeout(filmTimer);
    message((film.error?.code === 4 ? 'この形式を開けません。' : '読込み失敗。') + ' 数式表示へ戻るか再試行できます。');
  }, { signal });
  filmTimer = setTimeout(() => message('観測期限を超過しました。数式表示または再試行を選べます。'), 7000);
}
fetch('./media/catalog.json').then(response => {
  if (!response.ok) throw new Error('映像目録がありません。');
  return response.json();
}).then(entries => {
  selectItems(el('film-choice'), Object.fromEntries(entries.map((entry, index) => [String(index),entry.title])), '0');
  currentFilm = entries[0];
  film.poster = currentFilm.poster;
  film.src = currentFilm.src;
  el('film-save').href = currentFilm.src;
  el('film-info').textContent = currentFilm.description;
  el('film-choice').addEventListener('change', () => { currentFilm = entries[el('film-choice').value]; playFilm(); });
  el('film-retry').addEventListener('click', playFilm);
}).catch(error => { el('film-info').textContent = error.message; });

controls(); render();
mountCharts(() => ({ project:structuredClone(project), mode, seconds,
  edition:JSON.parse(el('edition-pin').textContent),
  environment:{ width:innerWidth,height:innerHeight,pixelRatio:devicePixelRatio, browser:navigator.userAgent } }));
