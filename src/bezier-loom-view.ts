import {constructBezier, loomPresets, type ControlPoints, type Point} from './bezier-loom';
import './bezier-loom.css';

const duration = 12_000;
const strandCount = 48;
const curveSegments = 180;
const padding = 30;
const pointLabels = ['P0', 'P1', 'P2', 'P3'];
const lesson = [
  '制御点を結んだ3本の線分に、同じ割合 t の点を取ります。',
  'できた3点を結び、次の2本の線分にも、同じ割合 t の点を取ります。',
  '残った線分でも同じ操作をすると、曲線上の点 B(t) が決まります。',
];

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

export function mountBezierLoom(host: HTMLElement) {
  host.innerHTML = `
    <main class="bezier-loom">
      <header>
        <h1>曲線の織り機</h1>
        <p>4点から始め、同じ比率で点を取り直す。最後の一点がたどる道を、糸の軌跡で見てみよう。</p>
      </header>
      <section class="workspace loom-workspace" aria-label="曲線と操作">
        <div>
          <figure class="loom-figure">
            <canvas id="loom-art" role="img" aria-label="ベジェ曲線と制御点。位置は座標スライダーでも変更できます"></canvas>
            <figcaption>
              <span class="loom-wire">制御点</span><span class="loom-first">1回目</span>
              <span class="loom-second">2回目</span><span class="loom-curve">曲線 B(t)</span>
            </figcaption>
          </figure>
          <div class="actions loom-actions">
            <button type="button" id="loom-play">12秒で織る</button>
            <button type="button" id="loom-finish">完成図</button>
            <button type="button" id="loom-reset">初期化</button>
          </div>
        </div>
        <aside>
          <label for="loom-preset">初期形
            <select id="loom-preset"><option value="ribbon">リボン</option><option value="arch">アーチ</option><option value="loop">折り返し</option></select>
          </label>
          <label for="loom-t">割合 t <span aria-hidden="true" id="loom-t-value"></span>
            <input id="loom-t" type="range" min="0" max="1000" value="1000">
          </label>
          <label for="loom-stage">補間の段
            <select id="loom-stage">
              <option value="1">1　3つの中間点</option>
              <option value="2">2　2つの中間点</option>
              <option value="3" selected>3　曲線上の1点</option>
            </select>
          </label>
          <p id="loom-lesson"></p>
          <label for="loom-guides" class="loom-check"><input id="loom-guides" type="checkbox" checked> 補間ガイドを表示</label>
          <fieldset>
            <legend>制御点を動かす</legend>
            <label for="loom-control">制御点
              <select id="loom-control"><option value="0">P0</option><option value="1" selected>P1</option><option value="2">P2</option><option value="3">P3</option></select>
            </label>
            <label for="loom-x">横位置 <span aria-hidden="true" id="loom-x-value"></span><input id="loom-x" type="range" min="0" max="1000"></label>
            <label for="loom-y">縦位置（下向き） <span aria-hidden="true" id="loom-y-value"></span><input id="loom-y" type="range" min="0" max="1000"></label>
          </fieldset>
          <p id="loom-position"></p>
          <details><summary>曲線の式</summary>
            <p>B(t) = (1−t)³P0 + 3(1−t)²tP1 + 3(1−t)t²P2 + t³P3</p>
            <p>t=0 で P0、t=1 で P3 を通ります。P1・P2 を動かすと、両端を保ったまま曲がり方が変わります。</p>
          </details>
        </aside>
      </section>
    </main>`;

  const root = host.querySelector<HTMLElement>('.bezier-loom')!;
  const canvas = root.querySelector<HTMLCanvasElement>('#loom-art')!;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2Dを利用できません');
  const drawing = ctx;

  const play = root.querySelector<HTMLButtonElement>('#loom-play')!;
  const finish = root.querySelector<HTMLButtonElement>('#loom-finish')!;
  const reset = root.querySelector<HTMLButtonElement>('#loom-reset')!;
  const preset = root.querySelector<HTMLSelectElement>('#loom-preset')!;
  const progress = root.querySelector<HTMLInputElement>('#loom-t')!;
  const stage = root.querySelector<HTMLSelectElement>('#loom-stage')!;
  const guides = root.querySelector<HTMLInputElement>('#loom-guides')!;
  const control = root.querySelector<HTMLSelectElement>('#loom-control')!;
  const xInput = root.querySelector<HTMLInputElement>('#loom-x')!;
  const yInput = root.querySelector<HTMLInputElement>('#loom-y')!;
  const tValue = root.querySelector<HTMLElement>('#loom-t-value')!;
  const xValue = root.querySelector<HTMLElement>('#loom-x-value')!;
  const yValue = root.querySelector<HTMLElement>('#loom-y-value')!;
  const lessonText = root.querySelector<HTMLElement>('#loom-lesson')!;
  const position = root.querySelector<HTMLElement>('#loom-position')!;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const options = {signal: listeners.signal};

  let points: ControlPoints = loomPresets.ribbon;
  let t = 1;
  let selected = 1;
  let elapsedStart = 0;
  let frame: number | null = null;
  let dragging: {pointer: number; point: number} | null = null;
  let width = 0;
  let height = 0;
  let weave = sampleWeave();

  function sampleWeave() {
    return {
      strands: Array.from({length: strandCount + 1}, (_, i) => constructBezier(points, i / strandCount).second),
      curve: Array.from({length: curveSegments + 1}, (_, i) => constructBezier(points, i / curveSegments).point),
    };
  }

  function project(point: Point): Point {
    return {x: padding + point.x * (width - 2 * padding), y: padding + point.y * (height - 2 * padding)};
  }

  function stroke(path: readonly Point[], color: string | CanvasGradient, weight: number) {
    drawing.beginPath();
    for (const [i, point] of path.entries()) {
      const {x, y} = project(point);
      if (i === 0) drawing.moveTo(x, y);
      else drawing.lineTo(x, y);
    }
    drawing.strokeStyle = color;
    drawing.lineWidth = weight;
    drawing.stroke();
  }

  function dot(point: Point, radius: number, color: string) {
    const {x, y} = project(point);
    drawing.beginPath();
    drawing.arc(x, y, radius, 0, 2 * Math.PI);
    drawing.fillStyle = color;
    drawing.fill();
  }

  function draw(construction = constructBezier(points, t)) {
    if (width <= padding * 2 || height <= padding * 2) return;
    const background = drawing.createRadialGradient(width * .5, height * .43, 0, width * .5, height * .43, Math.hypot(width, height) * .6);
    background.addColorStop(0, '#173241');
    background.addColorStop(1, '#071424');
    drawing.fillStyle = background;
    drawing.fillRect(0, 0, width, height);
    drawing.strokeStyle = '#425f70';
    drawing.lineWidth = 1;
    drawing.strokeRect(11.5, 11.5, width - 23, height - 23);
    drawing.strokeStyle = '#263e50';
    drawing.strokeRect(16.5, 16.5, width - 33, height - 33);

    drawing.lineCap = 'round';
    drawing.lineJoin = 'round';
    const strandCountShown = Math.floor(t * strandCount);
    for (let i = 0; i <= strandCountShown; i++) {
      const alpha = i % 4 === 0 ? .48 : .25;
      stroke(weave.strands[i], i % 2 === 0 ? `rgba(105,224,209,${alpha})` : `rgba(244,170,105,${alpha})`, i % 4 === 0 ? 1.3 : .8);
    }

    const curveGradient = drawing.createLinearGradient(0, height, width, 0);
    curveGradient.addColorStop(0, '#65eed5');
    curveGradient.addColorStop(.48, '#fff0b2');
    curveGradient.addColorStop(1, '#ffa984');
    const trace = weave.curve.slice(0, Math.floor(t * curveSegments) + 1);
    trace.push(construction.point);
    stroke(trace, '#ffe8b523', 11);
    stroke(trace, '#ffe8b53d', 6);
    stroke(trace, curveGradient, 2.8);

    if (guides.checked) {
      drawing.setLineDash([5, 5]);
      stroke(points, '#b4c7d4', 1);
      drawing.setLineDash([]);
      stroke(construction.first, '#78e6d6', 1.5);
      construction.first.forEach(point => dot(point, 3, '#78e6d6'));
      if (Number(stage.value) >= 2) {
        stroke(construction.second, '#ffbe88', 2);
        construction.second.forEach(point => dot(point, 3.5, '#ffbe88'));
      }
    }

    drawing.font = '600 11px system-ui';
    drawing.textBaseline = 'middle';
    points.forEach((point, i) => {
      if (i === selected) dot(point, 9, '#fff0b2');
      dot(point, 5, i === selected ? '#243e4a' : '#c0d1de');
      const {x, y} = project(point);
      drawing.lineWidth = 3;
      drawing.strokeStyle = '#071424';
      drawing.fillStyle = '#ebf4f8';
      drawing.strokeText(pointLabels[i], x + 10, y - 11);
      drawing.fillText(pointLabels[i], x + 10, y - 11);
    });
    if (Number(stage.value) === 3) dot(construction.point, 3, '#fff7d8');
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    width = box.width;
    height = box.height;
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * scale);
    const pixelHeight = Math.round(height * scale);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    drawing.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    draw();
  }

  function render() {
    const construction = constructBezier(points, t);
    progress.value = String(Math.round(t * 1000));
    const fraction = t.toFixed(3);
    tValue.textContent = fraction;
    progress.setAttribute('aria-valuetext', fraction);
    position.textContent = `B(t) の位置：横 ${construction.point.x.toFixed(3)}、縦 ${construction.point.y.toFixed(3)}`;
    draw(construction);
  }

  function syncPointControls() {
    const point = points[selected];
    control.value = String(selected);
    xInput.value = String(Math.round(point.x * 1000));
    yInput.value = String(Math.round(point.y * 1000));
    xValue.textContent = point.x.toFixed(3);
    yValue.textContent = point.y.toFixed(3);
    xInput.setAttribute('aria-valuetext', xValue.textContent);
    yInput.setAttribute('aria-valuetext', yValue.textContent);
  }

  function setPoint(point: Point) {
    const next: [Point, Point, Point, Point] = [...points];
    next[selected] = point;
    points = next;
    weave = sampleWeave();
    syncPointControls();
    render();
  }

  function stop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    play.textContent = t === 1 ? '12秒で織る' : '織り進める';
  }

  function tick(now: number) {
    t = clamp((now - elapsedStart) / duration);
    render();
    if (t < 1) frame = requestAnimationFrame(tick);
    else stop();
  }

  function finishDrawing() {
    t = 1;
    stop();
    render();
  }

  function syncMotion() {
    play.disabled = reducedMotion.matches;
    if (reducedMotion.matches && frame !== null) stop();
  }

  function loadPreset() {
    points = loomPresets[preset.value as keyof typeof loomPresets];
    weave = sampleWeave();
    finishDrawing();
    syncPointControls();
  }

  function syncStage() {
    lessonText.textContent = lesson[Number(stage.value) - 1];
    draw();
  }

  play.addEventListener('click', () => {
    if (frame !== null) {
      stop();
      return;
    }
    if (t === 1) t = 0;
    elapsedStart = performance.now() - t * duration;
    play.textContent = '一時停止';
    render();
    frame = requestAnimationFrame(tick);
  }, options);
  finish.addEventListener('click', finishDrawing, options);
  reset.addEventListener('click', () => {
    preset.value = 'ribbon';
    stage.value = '3';
    guides.checked = true;
    selected = 1;
    loadPreset();
    syncStage();
  }, options);
  progress.addEventListener('input', () => {
    t = Number(progress.value) / 1000;
    stop();
    render();
  }, options);
  preset.addEventListener('change', loadPreset, options);
  stage.addEventListener('change', syncStage, options);
  guides.addEventListener('change', () => draw(), options);
  control.addEventListener('change', () => {
    selected = Number(control.value);
    syncPointControls();
    draw();
  }, options);
  xInput.addEventListener('input', () => {
    stop();
    setPoint({...points[selected], x: Number(xInput.value) / 1000});
  }, options);
  yInput.addEventListener('input', () => {
    stop();
    setPoint({...points[selected], y: Number(yInput.value) / 1000});
  }, options);

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || dragging || width <= padding * 2 || height <= padding * 2) return;
    const rect = canvas.getBoundingClientRect();
    const distances = points.map(point => {
      const {x, y} = project(point);
      return Math.hypot(event.clientX - rect.left - x, event.clientY - rect.top - y);
    });
    const distance = Math.min(...distances);
    if (distance > 22) return;
    selected = distances[selected] === distance ? selected : distances.indexOf(distance);
    dragging = {pointer: event.pointerId, point: selected};
    canvas.setPointerCapture(event.pointerId);
    stop();
    syncPointControls();
    draw();
  }, options);
  canvas.addEventListener('pointermove', event => {
    if (dragging?.pointer !== event.pointerId || width <= padding * 2 || height <= padding * 2) return;
    const rect = canvas.getBoundingClientRect();
    selected = dragging.point;
    setPoint({
      x: clamp((event.clientX - rect.left - padding) / (width - 2 * padding)),
      y: clamp((event.clientY - rect.top - padding) / (height - 2 * padding)),
    });
  }, options);
  canvas.addEventListener('lostpointercapture', event => {
    if (dragging?.pointer === event.pointerId) dragging = null;
  }, options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  }, options);
  reducedMotion.addEventListener('change', syncMotion, options);
  window.addEventListener('resize', resize, options);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  resize();
  syncPointControls();
  syncStage();
  syncMotion();
  render();

  return () => {
    listeners.abort();
    observer.disconnect();
    stop();
  };
}
