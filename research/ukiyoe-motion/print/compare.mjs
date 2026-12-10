import { fuji, wave } from '../../ukiyoe/landscapes.mjs';
import { buildScene } from '../../ukiyoe/geometry.mjs';
import { paintPrint, printEffects, printPresets } from './effects.mjs';

const works = { fuji, wave };
const select = document.querySelector('#work');
const plates = document.querySelector('#plates');
const preview = document.querySelector('#preview');
const save = document.querySelector('#save');
const options = document.querySelector('#options');
let baseScene;

for (const effect of printEffects) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.name = effect.id;
  label.append(input, ' ' + effect.label);
  options.append(label);
}

const selectedEffects = () => Object.fromEntries([...options.querySelectorAll('input')].map((input) => [input.name, input.checked]));

function drawPreview() {
  paintPrint(preview, baseScene, { effects: selectedEffects(), pixelWidth: 760 });
}

function clearEffects() {
  for (const input of options.querySelectorAll('input')) input.checked = false;
  drawPreview();
}

function drawPlates() {
  const work = works[select.value];
  document.body.dataset.work = work.id;
  baseScene = buildScene(work, { time: .28, level: 3 });
  const fragments = document.createDocumentFragment();
  for (const preset of printPresets) {
    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    const canvas = document.createElement('canvas');
    caption.textContent = preset.label;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', select.selectedOptions[0].textContent + 'の' + preset.label);
    canvas.dataset.preset = preset.id;
    figure.append(caption, canvas);
    fragments.append(figure);
    paintPrint(canvas, baseScene, { effects: preset.effects, strength: preset.level, pixelWidth: 760 });
  }
  plates.replaceChildren(fragments);
  drawPreview();
  document.body.dataset.ready = 'true';
}

function syncLocation() {
  const id = location.hash.slice(1);
  if (Object.hasOwn(works, id)) select.value = id;
}

syncLocation();
window.addEventListener('hashchange', () => {
  syncLocation();
  drawPlates();
});
select.addEventListener('change', () => {
  history.replaceState(null, '', '#' + select.value);
  drawPlates();
});
options.addEventListener('change', drawPreview);
document.querySelector('#reset').addEventListener('click', clearEffects);
save.addEventListener('click', () => { save.href = preview.toDataURL('image/png'); });
drawPlates();
