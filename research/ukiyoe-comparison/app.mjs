import { references } from '../ukiyoe/catalog.mjs';
import { cameraModes, comparisons, defaultProject, easings, fits, formats, motions, pacing, papers, phaseAt,
  subjects, trackFields, validateProject, valueAt, works } from './project.mjs';
import { paintFrame } from './render.mjs';
import { download, initEvaluation } from './records.mjs';
import { initDevice } from './device.mjs';

const el = id => document.getElementById(id);
const sides = ['left', 'right'];
const labels = { left: '左', right: '右' };
const panels = {};
let project = defaultProject();
let time = 0;
let animation = null;
let previousFrame = 0;
let origin = 0;
const history = [];
let activeVideo = null;

function options(select, choices, value, label = item => item) {
  select.replaceChildren(...Object.entries(choices).map(([id, name]) => new Option(label(name), id)));
  select.value = value;
}

function readField(input) {
  return input.valueAsNumber;
}

function numberField(value, min, max, step) {
  const input = document.createElement('input');
  input.type = 'number';
  input.value = value;
  input.min = min;
  input.max = max;
  input.step = step;
  return input;
}

function labelFor(name, field) {
  const label = document.createElement('label');
  label.append(name, field);
  return label;
}

function settingsStatus(message) {
  el('settings-status').textContent = message;
}

function apply(candidate, { rebuild = false } = {}) {
  const next = validateProject(candidate);
  pause();
  history.push({ project, time });
  if (history.length > 40) history.shift();
  project = next;
  time = Math.min(time, project.duration);
  if (rebuild) updateControls();
  else refreshControls();
  draw(true);
}

function change(edit, options) {
  const candidate = structuredClone(project);
  try {
    edit(candidate);
    apply(candidate, options);
    settingsStatus('');
  } catch (error) {
    refreshControls();
    settingsStatus(error.message);
  }
}

for (const side of sides) {
  const frame = el('panel-template').content.firstElementChild.cloneNode(true);
  const heading = frame.querySelector('h2');
  heading.id = side + '-heading';
  heading.textContent = labels[side] + 'の枠';
  frame.setAttribute('aria-labelledby', heading.id);
  const controls = {};
  for (const control of frame.querySelectorAll('[data-control]')) {
    const key = control.dataset.control;
    controls[key] = control;
    control.addEventListener('change', () => {
      const next = key === 'paper' ? Number(control.value) : control.value;
      change(candidate => { candidate[side][key] = next; });
    });
  }
  panels[side] = { controls, art: frame.querySelector('canvas'), caption: frame.querySelector('figcaption') };
  document.querySelector('.frames').append(frame);
}

function updateSources() {
  const reference = references[project.work];
  el('source-title').textContent = reference.title;
  el('source-link').href = reference.url;
  el('source-note').textContent = reference.note + ' ' + reference.rights + '。';
  el('source-figure').hidden = !reference.image;
  if (reference.image) {
    el('source-image').src = reference.image;
    el('source-image').alt = reference.title + 'の原典図版';
    el('credit').textContent = reference.institution + ' · ' + reference.date + ' · ' + reference.rights;
  } else {
    el('source-image').removeAttribute('src');
  }
  el('source-math').textContent = {
    fuji: '数式画：左右で異なる指数の稜線、正弦窓で区切った雲、周期の異なる樹冠。',
    frog: '数式画：基準軌道 y = 318 − 552a·u(1−u)。描画重心はしゃがみと着地の補正を加え、四肢を曲線で連動。',
    wave: '数式画：三次ベジェ曲線の波体、正弦位相で変わる飛沫、局所ベジェに分かれる波頭。',
  }[project.work];
}

function updateControls() {
  for (const side of sides) {
    const panel = project[side];
    const { controls } = panels[side];
    options(controls.motion, motions, panel.motion);
    options(controls.subject, subjects[project.work], panel.subject);
    options(controls.pacing, pacing, panel.pacing);
    options(controls.camera, cameraModes, panel.camera);
    options(controls.format, formats, panel.format, item => item.label);
    options(controls.fit, fits, panel.fit);
    options(controls.paper, papers, panel.paper);
  }
  const oldChannel = el('key-channel').value;
  const trackTypes = Object.fromEntries(trackFields(project.work).map(field => [field.key, field.label]));
  options(el('key-channel'), trackTypes, Object.hasOwn(trackTypes, oldChannel) ? oldChannel : 'motion');
  el('coefficients').replaceChildren(...works[project.work].controls.map(({ key, min, max, step, label }) => {
    const input = numberField(project.values[key], min, max, step);
    input.dataset.coefficient = key;
    input.addEventListener('change', () => change(candidate => { candidate.values[key] = readField(input); }));
    return labelFor(label, input);
  }));
  updateSources();
  refreshControls();
}

function refreshControls() {
  document.querySelector('input[name="work"][value="' + project.work + '"]').checked = true;
  for (const side of sides) {
    const panel = project[side];
    for (const [key, control] of Object.entries(panels[side].controls)) control.value = panel[key];
    const specific = subjects[project.work][panel.subject];
    panels[side].caption.textContent = comparisons[project.work][panel.motion] +
      (panel.subject === 'auto' ? '' : ' 対象指定：' + specific + '。');
    panels[side].art.setAttribute('aria-label', works[project.work].title + '、' + labels[side] + 'の枠、' + motions[panel.motion]);
  }
  el('duration').value = project.duration;
  el('seek').max = project.duration;
  el('detail').value = project.detail;
  el('detail').disabled = !works[project.work].levels;
  const rate = el('rate');
  rate.querySelector('[data-imported]')?.remove();
  if (![...rate.options].some(option => Number(option.value) === project.rate)) {
    const imported = new Option(project.rate + ' ×', project.rate);
    imported.dataset.imported = '';
    rate.append(imported);
  }
  rate.value = project.rate;
  el('loop').checked = project.loop;
  el('undo').disabled = history.length === 0;
  for (const input of el('coefficients').querySelectorAll('input')) input.value = project.values[input.dataset.coefficient];
  el('conditions').textContent = sides.map(side => {
    const { camera, format, fit, paper } = project[side];
    return labels[side] + '：' + [cameraModes[camera], formats[format].label, fits[fit], papers[paper]].join('／');
  }).join('　');
  updateGraph();
  updateKeys();
}

function chartX(value) { return 31 + value * 314; }
function chartY(value) { return 88 - value * 76; }

function updateGraph() {
  for (const side of sides) {
    const panel = project[side];
    const marks = Array.from({ length: 121 }, (_, i) => chartX(i / 120).toFixed(2) + ' ' + chartY(phaseAt(panel.pacing, i / 120)).toFixed(2));
    el('graph-' + side).setAttribute('d', 'M' + marks.join('L'));
  }
  el('right-tick').textContent = project.duration + ' 秒';
}

function draw(refreshAll = false) {
  el('seek').value = time;
  el('clock').value = time.toFixed(2) + ' / ' + project.duration.toFixed(2) + ' 秒';
  el('seek').setAttribute('aria-valuetext', time.toFixed(2) + ' 秒');
  const fraction = time / project.duration;
  for (const side of sides) {
    const panel = project[side];
    const staticPanel = panel.motion === 'still' && panel.camera === 'fixed' && panel.paper !== 2 && Object.keys(panel.tracks).length === 0;
    if (refreshAll || !staticPanel) paintFrame(panels[side].art, project, side, time);
    const phase = phaseAt(panel.pacing, fraction);
    el(side + '-phase').textContent = labels[side] + ' ' + pacing[panel.pacing] + ' · 位相 ' + phase.toFixed(3);
  }
  const x = chartX(fraction).toFixed(2);
  el('graph-now').setAttribute('d', 'M' + x + ' 12V88');
}

function pause() {
  if (animation !== null) cancelAnimationFrame(animation);
  animation = null;
  el('play').textContent = '再生';
}

function tick(now) {
  animation = requestAnimationFrame(tick);
  const elapsed = (now - origin) / 1000 * project.rate;
  if (elapsed >= project.duration && !project.loop) {
    time = project.duration;
    draw();
    pause();
  } else if (now - previousFrame >= 1000 / 29) {
    time = elapsed % project.duration;
    previousFrame = now;
    draw();
  }
}

function play() {
  if (animation !== null) {
    pause();
    return;
  }
  if (time >= project.duration) time = 0;
  origin = performance.now() - time * 1000 / project.rate;
  previousFrame = 0;
  animation = requestAnimationFrame(tick);
  el('play').textContent = '一時停止';
}

function keySelection() {
  const side = el('key-side').value;
  const channel = el('key-channel').value;
  const field = trackFields(project.work).find(({ key }) => key === channel);
  return { side, channel, field, frames: project[side].tracks[channel] ?? [] };
}

function updateKeys() {
  const { side, channel, field, frames } = keySelection();
  const points = frames.map(frame => {
    const dot = document.createElement('span');
    dot.style.left = 100 * frame.time / project.duration + '%';
    dot.setAttribute('aria-hidden', 'true');
    return dot;
  });
  el('key-strip').replaceChildren(...points);
  const rows = frames.map((frame, index) => {
    const row = document.createElement('li');
    row.className = 'controls';
    const when = numberField(frame.time, 0, project.duration, .001);
    const value = numberField(frame.value, field.min, field.max, field.step);
    const easing = document.createElement('select');
    options(easing, easings, frame.easing);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '削除';
    remove.setAttribute('aria-label', 'キーフレーム ' + (index + 1) + ' を削除');
    const mutate = (key, next) => change(candidate => { candidate[side].tracks[channel][index][key] = next; });
    when.addEventListener('change', () => mutate('time', readField(when)));
    value.addEventListener('change', () => mutate('value', readField(value)));
    easing.addEventListener('change', () => mutate('easing', easing.value));
    remove.addEventListener('click', () => change(candidate => {
      const selected = candidate[side].tracks[channel];
      selected.splice(index, 1);
      if (!selected.length) delete candidate[side].tracks[channel];
    }));
    row.append(labelFor('時刻 ' + (index + 1), when), labelFor('値', value), labelFor('次の点まで', easing), remove);
    return row;
  });
  el('keys').replaceChildren(...rows);
}

el('play').addEventListener('click', play);
el('reset').addEventListener('click', () => { pause(); time = 0; draw(); });
el('seek').addEventListener('input', event => { pause(); time = Number(event.target.value); draw(); });
el('rate').addEventListener('change', event => change(candidate => { candidate.rate = Number(event.target.value); }));
el('loop').addEventListener('change', event => change(candidate => { candidate.loop = event.target.checked; }));
el('duration').addEventListener('change', event => change(candidate => { candidate.duration = readField(event.target); }));
el('detail').addEventListener('change', event => change(candidate => { candidate.detail = Number(event.target.value); }));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
reducedMotion.addEventListener?.('change', event => { if (event.matches) pause(); });
for (const radio of document.querySelectorAll('input[name="work"]')) {
  radio.addEventListener('change', () => { if (radio.checked) apply(defaultProject(radio.value), { rebuild: true }); });
}
for (const button of document.querySelectorAll('[data-study]')) {
  button.addEventListener('click', () => change(candidate => {
    const preset = defaultProject(project.work);
    candidate.left = preset.left;
    candidate.right = preset.right;
    switch (button.dataset.study) {
      case 'pacing':
        candidate.left.motion = candidate.right.motion = 'natural';
        candidate.right.pacing = 'pause';
        break;
      case 'camera':
        candidate.right.motion = 'still';
        candidate.right.camera = 'pan';
        break;
      case 'paper':
        candidate.right.motion = 'still';
        candidate.right.paper = 1;
        break;
      case 'format':
        candidate.right.motion = 'still';
        candidate.right.format = '9:16';
        candidate.right.fit = 'cover';
        break;
    }
  }));
}
el('swap').addEventListener('click', () => change(candidate => { [candidate.left, candidate.right] = [candidate.right, candidate.left]; }));
el('key-side').addEventListener('change', updateKeys);
el('key-channel').addEventListener('change', updateKeys);
el('add-key').addEventListener('click', () => change(candidate => {
  const { side, channel, field, frames } = keySelection();
  const when = Math.min(project.duration, Math.round(time * 1000) / 1000);
  candidate[side].tracks[channel] = [...frames, { time: when, value: valueAt(frames, when, field.defaultValue), easing: 'smooth' }];
}));
el('undo').addEventListener('click', () => {
  const previous = history.pop();
  if (!previous) return;
  pause();
  ({ project, time } = previous);
  updateControls();
  draw(true);
  settingsStatus('前の設定に戻しました。');
});
el('save-settings').addEventListener('click', () => {
  download(JSON.stringify(project, null, 2), 'ukiyoe-' + project.work + '-comparison.json', 'application/json');
  settingsStatus('設定JSONを書き出しました。');
});
el('load-settings').addEventListener('change', async event => {
  const input = event.target;
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 300_000) throw new RangeError('設定JSONのサイズ上限を超えています。');
    apply(JSON.parse(await file.text()), { rebuild: true });
    settingsStatus('設定JSONを読み込みました。');
  } catch (error) {
    settingsStatus('読み込み失敗。' + error.message);
  } finally {
    input.value = '';
  }
});
for (const side of sides) {
  el('save-' + side).addEventListener('click', () => {
    panels[side].art.toBlob(blob => {
      if (blob) download(blob, 'ukiyoe-' + project.work + '-' + side + '.png', 'image/png');
      else settingsStatus('静止画の保存に失敗しました。');
    }, 'image/png');
  });
}

async function initVideoGallery() {
  const response = await fetch('./media/showcase.json').catch(() => null);
  if (!response?.ok) return;
  const manifest = await response.json().catch(() => null);
  const items = Array.isArray(manifest?.videos) && manifest.videos.filter(item =>
    typeof item?.title === 'string' && typeof item.file === 'string' && /^[a-zA-Z0-9_-]+\.(mp4|webm)$/.test(item.file));
  if (!items?.length) return;
  const select = el('video-choice');
  const video = el('video');
  const notice = el('video-status');
  let timer;
  let restoreTime = null;
  const ready = message => { clearTimeout(timer); notice.textContent = message; };
  const wait = message => {
    ready(message);
    timer = setTimeout(() => ready('観測期限超過（10秒）。再試行するか、別形式または数式再生を選択できます。'), 10_000);
  };
  function load() {
    const selected = items[Number(select.value)];
    restoreTime = activeVideo?.comparisonId && activeVideo.comparisonId === selected.comparisonId ? video.currentTime : null;
    activeVideo = { ...selected, project: null };
    const evaluationTarget = el('rating-target');
    evaluationTarget.querySelector('[value="video"]')?.remove();
    try {
      const project = validateProject(selected.project);
      if (Number.isInteger(selected.width) && Number.isInteger(selected.height) &&
          [selected.width, selected.height].every(value => value >= 2 && value <= 4096)) {
        activeVideo.project = project;
        evaluationTarget.add(new Option('選択した固定動画', 'video'));
      }
    } catch { /* a video without production settings stays viewable */ }
    video.poster = typeof selected.poster === 'string' && /^[a-zA-Z0-9_-]+\.png$/.test(selected.poster)
      ? './media/' + selected.poster : '';
    wait('読込み中');
    video.src = './media/' + selected.file;
    video.load();
  }
  select.replaceChildren(...items.map((item, i) => new Option(item.title, i)));
  el('video-gallery').hidden = false;
  video.addEventListener('loadedmetadata', () => {
    if (restoreTime !== null && video.duration > 0) video.currentTime = Math.min(restoreTime, video.duration);
    restoreTime = null;
  });
  video.addEventListener('loadeddata', () => ready('読込み成功。再生できます。'));
  video.addEventListener('canplay', () => { if (video.paused) ready('読込み成功。再生できます。'); });
  video.addEventListener('playing', () => ready('再生中'));
  video.addEventListener('waiting', () => wait('再生データを待機中'));
  video.addEventListener('ended', () => ready('終端まで再生しました。'));
  video.addEventListener('error', () => {
    if (video.error?.code === 4) ready('この環境では動画ソースを開けません。形式または配布ファイルを確認できます。');
    else ready('動画の読込みに失敗しました。');
  });
  select.addEventListener('change', load);
  el('retry-video').addEventListener('click', load);
  load();
}

updateControls();
draw(true);
const edition = initDevice();
initEvaluation(target => {
  if (target === 'video' && activeVideo?.project) {
    const { file, project, width, height } = activeVideo;
    return { project, videoId: file, time: Math.min(project.duration, el('video').currentTime),
      width: { left: width, right: width }, height: { left: height, right: height } };
  }
  return { project: structuredClone(project), time, width: { left: panels.left.art.width, right: panels.right.art.width },
    height: { left: panels.left.art.height, right: panels.right.art.height } };
}, edition);
void initVideoGallery();
