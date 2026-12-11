import { AmbientLight, Box3, Color, DirectionalLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { paintCanvas, svgScene } from 'original-canvas-renderer';

const get = id => document.getElementById(id);
const work = get('work');
const format = get('planar');
const treatment = get('treatment');
const container = get('three');
const controls = ['angle', 'tilt', 'light'].map(get);
const loader = new GLTFLoader();
const geometries = new Map();
const modelNames = { wave: '神奈川沖浪裏', fuji: '赤富士', frog: '跳ねる蛙' };
const treatments = { fold: '折り・左から採光', 'light-right': '折り・右から採光', cut: '切り絵',
  stack: '積層', relief: '浮き彫り', front: '浮き彫り・正面' };
let renderer, scene, camera, light, art, centre;
let request = 0;
let requestFlat = 0;
const basePath = name => './release/' + name + '/';

async function dataFor(name) {
  if (!geometries.has(name)) {
    const response = await fetch(basePath(name) + 'geometry.json');
    if (!response.ok) throw new Error('数式座標を読み込めません。');
    const data = await response.json();
    if (data.work !== name || data.schema !== 'mathematical-paper/1' || data.width !== 760 || data.height !== 470) {
      throw new Error('描画データの対応を確認できません。');
    }
    geometries.set(name, data.layers);
  }
  return geometries.get(name);
}

async function refreshFlat() {
  const probe = ++requestFlat;
  const name = work.value;
  const still = get('still');
  still.src = basePath(name) + treatment.value + '.png';
  still.alt = modelNames[name] + 'の紙の' + treatments[treatment.value];
  get('still-label').textContent = 'Blender・' + treatments[treatment.value];
  get('editable').href = basePath(name) + 'paper.blend';
  get('exchange').href = basePath(name) + 'paper.glb';
  get('geometry').href = basePath(name) + 'geometry.json';
  const flat = get('flat');
  flat.setAttribute('aria-label', modelNames[name] + 'の数式による平面描画');
  try {
    const layers = await dataFor(name);
    if (requestFlat !== probe) return;
    if (format.value === 'svg') flat.replaceChildren(svgScene(layers));
    else {
      const canvas = document.createElement('canvas');
      flat.replaceChildren(canvas);
      paintCanvas(canvas, layers, 760);
    }
  } catch (error) {
    if (requestFlat === probe) get('status').textContent = error.message;
  }
}

function remove(model) {
  model.traverse(node => {
    node.geometry?.dispose();
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) material?.dispose();
  });
  model.removeFromParent();
}

function redraw() {
  if (!renderer || !centre || !art) return;
  const [angle, tilt, side] = controls.map(element => Number(element.value));
  const yaw = angle * Math.PI / 180;
  const pitch = tilt * Math.PI / 180;
  const distance = 11.7;
  const width = container.clientWidth;
  const height = container.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  camera.position.set(
    centre.x + distance * Math.sin(yaw) * Math.cos(pitch),
    centre.y + distance * Math.sin(pitch),
    centre.z + distance * Math.cos(yaw) * Math.cos(pitch),
  );
  camera.lookAt(centre);
  light.position.set(side * 7, 5, 7);
  renderer.render(scene, camera);
}

async function refreshModel() {
  const probe = ++request;
  const name = work.value;
  const status = get('status');
  try {
    if (!renderer) {
      renderer = new WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
      container.replaceChildren(renderer.domElement);
      scene = new Scene();
      scene.background = new Color('#263338');
      scene.add(new AmbientLight('#f3f0e4', 1.05));
      light = new DirectionalLight('#ffdab1', 2.5);
      scene.add(light);
      camera = new PerspectiveCamera(31, 1, 1, 45);
      new ResizeObserver(redraw).observe(container);
    }
    controls.forEach(element => { element.disabled = true; });
    status.textContent = '鑑賞用GLBを読み込んでいます。';
    const gltf = await loader.loadAsync(basePath(name) + 'paper.glb');
    if (request !== probe) { remove(gltf.scene); return; }
    if (art) remove(art);
    art = gltf.scene;
    // glTF converts Blender's Z-up sheet to Y-up. Restore the viewer's XY plane.
    art.rotation.x = Math.PI / 2;
    centre = new Box3().setFromObject(art).getCenter(new Vector3());
    scene.add(art);
    container.hidden = false;
    container.setAttribute('aria-label', modelNames[name] + 'の折りをThree.jsで表示');
    controls.forEach(element => { element.disabled = false; });
    redraw();
    status.textContent = modelNames[name] + 'のGLBを表示しました。';
  } catch {
    if (request !== probe) return;
    container.hidden = true;
    status.textContent = 'この環境で立体を表示できません。上の比較画像で鑑賞できます。';
  }
}

[work, format, treatment].forEach(element => element.addEventListener('change', refreshFlat));
work.addEventListener('change', () => { if (renderer) refreshModel(); });
get('load-model').addEventListener('click', refreshModel);
controls.forEach(element => element.addEventListener('input', redraw));
refreshFlat();
