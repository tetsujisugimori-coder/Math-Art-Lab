import * as THREE from 'three';
import sample from 'wave-formula-sample';
import { paintCanvas } from 'original-canvas-renderer';

const flat = document.querySelector('#flat');
const study = document.querySelector('#study');
const status = document.querySelector('#status');
const view = document.querySelector('#view');
const depth = document.querySelector('#depth');
const angle = document.querySelector('#angle');

const WIDTH = 608;
const HEIGHT = 376;
flat.width = WIDTH;
flat.height = HEIGHT;
paintCanvas(flat, sample.layers, WIDTH);

function getThreeRenderer() {
  try {
    return new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  } catch {
    return null;
  }
}

const renderer = getThreeRenderer();
if (renderer) {
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.setClearColor('#233b4a', 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.id = 'three-preview';
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', '浪裏の数式から構成した紙の層');
  study.replaceChildren(renderer.domElement);

  const coordinates = ([x, y]) => [(x - sample.width / 2) * .01, (sample.height / 2 - y) * .01];
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight('#e1ecf5', 1.55));
  const lamp = new THREE.DirectionalLight('#ffe2b3', 2.05);
  lamp.position.set(-3.8, 2.6, 4.4);
  scene.add(lamp);
  const aspect = WIDTH / HEIGHT;
  const ortho = new THREE.OrthographicCamera(-4.4, 4.4, 4.4 / aspect, -4.4 / aspect, .1, 50);
  const perspective = new THREE.PerspectiveCamera(32, aspect, .1, 50);
  const groups = sample.layers.map((layer) => {
    const group = new THREE.Group();
    group.name = layer.id;
    scene.add(group);
    const pieces = layer.shapes.map((path, index) => {
      const points = path.points.map(coordinates);
      if (path.fill !== 'none') {
        const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
        outline.closePath();
        const geometry = new THREE.ExtrudeGeometry(outline, { depth: .10, bevelEnabled: false, curveSegments: 1 });
        const ink = new THREE.MeshStandardMaterial({ color: path.fill, roughness: .82 });
        const mesh = new THREE.Mesh(geometry, ink);
        mesh.position.z = index * .0007;
        group.add(mesh);
        return mesh;
      }
      const geometry = new THREE.BufferGeometry().setFromPoints(points.map(([x, y]) => new THREE.Vector3(x, y, 0)));
      const ink = new THREE.LineBasicMaterial({ color: path.stroke });
      const line = new THREE.Line(geometry, ink);
      line.position.z = index * .0007 + .002;
      group.add(line);
      return line;
    });
    return { group, pieces };
  });

  function update() {
    const usePerspective = view.value === 'perspective';
    const selected = usePerspective ? perspective : ortho;
    const radius = 9.8;
    const turn = THREE.MathUtils.degToRad(Number(angle.value));
    selected.position.set(Math.sin(turn) * radius, usePerspective ? -1.0 : 0, Math.cos(turn) * radius);
    selected.lookAt(0, 0, .17);
    for (const [index, { group, pieces }] of groups.entries()) {
      group.position.z = index * (.003 + Number(depth.value) * .042);
      pieces.forEach((part) => { part.scale.z = usePerspective ? .84 : .035; });
    }
    renderer.render(scene, selected);
    status.textContent = `Three.js r${THREE.REVISION}・${usePerspective ? '透視投影／押し出し' : '平行投影／薄い層'}`;
    document.body.dataset.rendered = 'true';
  }

  for (const control of [view, depth, angle]) control.addEventListener('input', update);
  update();
} else {
  status.textContent = 'この環境ではWebGL 2を利用できません。Canvas 2Dの数式画を表示しています。';
  [view, depth, angle].forEach((control) => { control.disabled = true; });
  document.body.dataset.rendered = 'fallback';
}
