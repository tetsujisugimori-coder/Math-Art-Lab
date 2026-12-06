import { invertCircle, invertPoint, nearImageX } from './circle-inversion';
import './circle-inversion.css';

const extent = 2.55;
const duration = 12_000;
const presets = { outside: 140, boundary: 80, inside: 42 } as const;

export function mountCircleInversion(root: HTMLElement): () => void {
  root.innerHTML = `<main class="inversion">
    <header>
      <p class="inversion-series">MATH ART LAB / EXPERIMENT 023</p>
      <h1>円の鏡</h1>
      <p>原点を通るとき、円の像は直線になる。単位円を鏡にして、その境目を観察します。</p>
    </header>
    <div class="inversion-layout">
      <div class="inversion-plots">
        <figure><figcaption>原像 <span>円と観測点 P</span></figcaption>
          <canvas id="inversion-source" role="img" aria-label="原像の円、単位円、観測点 P"></canvas>
        </figure>
        <figure><figcaption>反転像 <span>対応する像と点 P′</span></figcaption>
          <canvas id="inversion-image" role="img" aria-label="反転像、単位円、対応点 P′"></canvas>
        </figure>
        <p class="inversion-key">破線は単位円。二つの図は同じ縮尺です。画面の外へ続く部分は枠で切り取ります。</p>
      </div>
      <aside aria-label="円反転の操作">
        <label for="inversion-preset">原点と円の関係</label>
        <select id="inversion-preset">
          <option value="outside">原点が円の外</option>
          <option value="boundary">円周が原点を通る</option>
          <option value="inside">原点が円の内</option>
          <option value="custom">手動設定</option>
        </select>
        <label for="inversion-distance">中心までの距離 <output id="inversion-distance-value" for="inversion-distance"></output></label>
        <input id="inversion-distance" type="range" min="25" max="180" step="1" value="140">
        <label for="inversion-radius">原像の半径 <output id="inversion-radius-value" for="inversion-radius"></output></label>
        <input id="inversion-radius" type="range" min="65" max="105" step="1" value="80">
        <div class="inversion-actions">
          <button id="inversion-play" type="button">境界を横切る（12秒）</button>
          <button id="inversion-reset" type="button">初期化</button>
        </div>
        <p id="inversion-result"></p>
        <p id="inversion-point"></p>
        <details>
          <summary>なぜ直線になる？</summary>
          <p>原点 O から同じ方向に点 P′ を取り、距離の積 OP × OP′ = 1 にします。原点そのものには反転像がありません。</p>
          <p>中心までの距離を d、半径を r とすると、反転像の座標 (x, y) は (d² − r²)(x² + y²) − 2dx + 1 = 0 を満たします。d = r では二乗の項が消え、x = 1/(2d) の直線になります。</p>
        </details>
      </aside>
    </div>
  </main>`;

  const find = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#inversion-${id}`)!;
  const preset = find<HTMLSelectElement>('preset');
  const distance = find<HTMLInputElement>('distance');
  const radius = find<HTMLInputElement>('radius');
  const play = find<HTMLButtonElement>('play');
  const result = find('result');
  const pointReadout = find('point');
  const canvases = [find<HTMLCanvasElement>('source'), find<HTMLCanvasElement>('image')];
  const contexts = canvases.map(canvas => {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D を初期化できませんでした');
    return context;
  });
  const life = new AbortController();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame: number | null = null;
  let startedAt: number | null = null;

  function draw(context: CanvasRenderingContext2D, isImage: boolean, d: number, r: number) {
    const canvas = context.canvas;
    const pixels = Math.max(1, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }
    const middle = pixels / 2;
    const scale = pixels / (2 * extent);
    const x = (value: number) => middle + value * scale;
    const y = (value: number) => middle - value * scale;
    context.fillStyle = '#0d1823';
    context.fillRect(0, 0, pixels, pixels);
    context.lineWidth = Math.max(1, pixels / 370);
    context.strokeStyle = '#263b4c';
    context.beginPath();
    for (const tick of [-2, -1, 0, 1, 2]) {
      context.moveTo(x(tick), 0);
      context.lineTo(x(tick), pixels);
      context.moveTo(0, y(tick));
      context.lineTo(pixels, y(tick));
    }
    context.stroke();
    context.beginPath();
    context.strokeStyle = '#a0aabb';
    context.setLineDash([pixels / 82, pixels / 110]);
    context.arc(middle, middle, scale, 0, 2 * Math.PI);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = '#e9f3f6';
    context.beginPath();
    context.arc(middle, middle, pixels / 120, 0, 2 * Math.PI);
    context.fill();

    const color = isImage ? '#ffc07b' : '#75e2db';
    context.lineWidth = pixels / 118;
    context.strokeStyle = color;
    context.beginPath();
    if (!isImage) {
      context.arc(x(d), middle, r * scale, 0, 2 * Math.PI);
    } else {
      const image = invertCircle(d, r);
      if (image.kind === 'line') {
        context.moveTo(x(image.x), 0);
        context.lineTo(x(image.x), pixels);
      } else if (Math.abs(image.q) < 0.03) {
        // The other branch is outside this plot for the supported slider range.
        for (let row = 0; row <= 128; row++) {
          const v = extent * (1 - 2 * row / 128);
          const u = nearImageX(d, image.q, v);
          if (row === 0) context.moveTo(x(u), y(v));
          else context.lineTo(x(u), y(v));
        }
      } else {
        context.arc(x(image.center), middle, image.radius * scale, 0, 2 * Math.PI);
      }
    }
    context.stroke();

    const sourcePoint = { x: d + r / 2, y: r * Math.sqrt(3) / 2 };
    const point = isImage ? invertPoint(sourcePoint)! : sourcePoint;
    if (Math.abs(point.x) < extent && Math.abs(point.y) < extent) {
      context.fillStyle = color;
      context.beginPath();
      context.arc(x(point.x), y(point.y), pixels / 72, 0, 2 * Math.PI);
      context.fill();
      context.font = `${Math.round(pixels / 26)}px system-ui`;
      context.textAlign = point.x > 1.9 ? 'right' : 'left';
      context.fillText(isImage ? 'P′' : 'P', x(point.x) + (point.x > 1.9 ? -1 : 1) * pixels / 40, y(point.y) - pixels / 42);
    }
  }

  function update() {
    const d = Number(distance.value) / 100;
    const r = Number(radius.value) / 100;
    const image = invertCircle(d, r);
    result.dataset.imageKind = image.kind;
    result.textContent = image.kind === 'line'
      ? `反転像：直線 x = ${image.x.toFixed(3)}`
      : `反転像：円（中心 x = ${image.center.toFixed(3)}、半径 ${image.radius.toFixed(3)}）`;
    const magnitude = Math.hypot(d + r / 2, r * Math.sqrt(3) / 2);
    pointReadout.textContent = `観測点 P：OP = ${magnitude.toFixed(3)}、OP′ = ${(1 / magnitude).toFixed(3)}、積 = 1`;
    find('distance-value').textContent = d.toFixed(2);
    find('radius-value').textContent = r.toFixed(2);
    distance.setAttribute('aria-valuetext', d.toFixed(2));
    radius.setAttribute('aria-valuetext', r.toFixed(2));
    contexts.forEach((context, index) => draw(context, index === 1, d, r));
  }

  function stop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    startedAt = null;
    play.textContent = '境界を横切る（12秒）';
  }

  function animate(time: number) {
    startedAt ??= time;
    const progress = Math.min(1, (time - startedAt) / duration);
    const r = Number(radius.value);
    distance.value = String(Math.round(progress <= 0.5
      ? 140 + (r - 140) * progress * 2
      : r + (42 - r) * (progress * 2 - 1)));
    update();
    if (progress === 1) stop();
    else frame = requestAnimationFrame(animate);
  }

  function setPreset(key: keyof typeof presets) {
    stop();
    preset.value = key;
    radius.value = '80';
    distance.value = String(presets[key]);
    update();
  }

  const options = { signal: life.signal };
  preset.addEventListener('change', () => {
    if (preset.value !== 'custom') setPreset(preset.value as keyof typeof presets);
  }, options);
  for (const range of [distance, radius]) {
    range.addEventListener('input', () => {
      stop();
      preset.value = 'custom';
      update();
    }, options);
  }
  find('reset').addEventListener('click', () => setPreset('outside'), options);
  play.addEventListener('click', () => {
    if (frame !== null) stop();
    else if (!motion.matches && !document.hidden) {
      preset.value = 'custom';
      play.textContent = '停止';
      frame = requestAnimationFrame(animate);
    }
  }, options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  }, options);
  function updateMotion() {
    if (motion.matches) stop();
    play.disabled = motion.matches;
    play.title = motion.matches ? '動きの軽減設定が有効です。各スライダーで観察できます。' : '';
  }
  motion.addEventListener('change', updateMotion, options);
  const resize = new ResizeObserver(update);
  canvases.forEach(canvas => resize.observe(canvas));
  updateMotion();
  update();

  return () => {
    stop();
    life.abort();
    resize.disconnect();
  };
}
