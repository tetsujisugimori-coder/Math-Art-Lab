const tau = 2 * Math.PI;
const pole = 0.51;
const corner = 0.37;

const exhibits = {
  wave: {
    label: '標本に隠れた波', formula: 'f(x) = sin(2πkx)', coefficient: '周波数 k', initial: 96, min: 1, max: 192, step: 1,
    value: (x, k) => Math.sin(tau * k * x),
    limit: ([a, b], k) => {
      const contains = (phase) => {
        const left = k * a - phase, right = k * b - phase;
        const nearInteger = (value) => Math.abs(value - Math.round(value)) < 1e-11;
        if (nearInteger(left) || nearInteger(right)) return undefined;
        return Math.floor(right) >= Math.ceil(left);
      };
      const bounds = [Math.sin(tau * k * a), Math.sin(tau * k * b)];
      const maximum = contains(.25), minimum = contains(.75);
      return {
        bounds: '全域の保証区間 [−1, 1]',
        proof: '端点と停留点 kx = 1/4 + n, 3/4 + n を比較します。最大 '
          + (maximum === undefined ? '境界判定保留' : maximum ? '1' : '約 ' + format(Math.max(...bounds))) + '、最小 '
          + (minimum === undefined ? '境界判定保留' : minimum ? '−1' : '約 ' + format(Math.min(...bounds))) + '。',
      };
    },
    prompt: '97点の等間隔標本を、96周期の波に重ねてみましょう。周波数や配置を一つ変えると何が見えますか。',
  },
  peak: {
    label: '細い頂の見落とし', formula: 'f(x) = max(0, 1 − |x − 0.37| / k)', coefficient: '半幅 k', initial: .003, min: .001, max: .2, step: .001,
    value: (x, k) => Math.max(0, 1 - Math.abs(x - corner) / k),
    limit: ([a, b], k) => {
      const distance = Math.max(a - corner, corner - b, 0);
      return {
        bounds: '全域の保証区間 [0, 1]。標本のあいだの変化量の上界は距離 ÷ k。',
        proof: '最大は ' + format(Math.max(0, 1 - distance / k)) + '。中心または中心に最も近い端点で達します。',
      };
    },
    prompt: '狭い頂を適応標本で探し、中心を含む区間と含まない区間を比較しましょう。',
  },
  pole: {
    label: '区間の中の特異点', formula: 'f(x) = k / (x − 0.51)', coefficient: '倍率 k', initial: 1, min: .1, max: 3, step: .1,
    value: (x, k) => k / (x - pole),
    breaks: [pole],
    limit: ([a, b], k) => ({
      bounds: a <= pole && pole <= b ? '分母の区間に0を含みます。有限の両側区間は保証できません。'
        : '分母の符号が一定。端点の値 ' + format(k / (b - pole)) + ' と ' + format(k / (a - pole)) + ' が厳密な範囲を定めます（表示は丸め）。',
      proof: a <= pole && pole <= b ? 'x = 0.51は定義域の穴です。少なくとも片側で絶対値が発散します。'
        : '選択区間上で微分は −k/(x−0.51)² < 0。単調減少なので端点で極値を取ります。',
    }),
    prompt: '特異点を含む区間と外した区間で、表示された値と保証範囲を比べましょう。',
  },
  corner: {
    label: '接線が一つにならない点', formula: 'f(x) = k |x − 0.37|', coefficient: '傾き k', initial: 1, min: .1, max: 3, step: .1,
    value: (x, k) => k * Math.abs(x - corner),
    limit: ([a, b], k) => ({
      bounds: '保証区間 [0, k × max(|a−0.37|, |b−0.37|)]。表示した式を選択区間の端点に適用します。',
      proof: a <= corner && corner <= b ? '頂点で連続。元の式の左微分は −' + format(k) + '、右微分は ' + format(k)
        + '。中央差分は対称性で0になりますが、微分は存在しません。'
        : '選択区間では直線です。元の式の折れ点 x = 0.37 は選択区間外です。',
    }),
    prompt: '左右の傾きと中央差分を比べましょう。中央差分が0でも、接線を引けるとは限りません。',
  },
  quadratic: {
    label: '平方完成で求める極値', formula: 'f(x) = 1 − k (x − 0.37)²', coefficient: '曲率の係数 k', initial: 2, min: .1, max: 3, step: .1,
    value: (x, k) => 1 - k * (x - corner) ** 2,
    limit: ([a, b], k) => {
      const near = Math.max(a - corner, corner - b, 0);
      const far = Math.max(Math.abs(a - corner), Math.abs(b - corner));
      return {
        bounds: 'x ∈ [a,b] なら |x−0.37| ∈ [d近, d遠]。平方と係数の符号から区間の上下界を導けます。',
        proof: '最大 ' + format(1 - k * near ** 2) + '、最小 ' + format(1 - k * far ** 2)
          + '。区間内で中心に近い点と遠い端点が極値を与えます。',
      };
    },
    prompt: '中心 x = 0.37 を区間の外へ動かすと、最大がどこへ移るでしょうか。',
  },
  dependency: {
    label: '区間の幅と同じ変数の依存', formula: 'f(x) = x − x + k', coefficient: '定数 k',
    initial: .1, min: .01, max: 2, step: .01,
    value: (x, k) => (x - x) + k,
    limit: ([a, b], k) => ({
      bounds: '実数区間演算で x の二つの出現を別々に囲うと [a−b+k, b−a+k]。端点の概算 [' +
        format(a-b+k) + ', ' + format(b-a+k) + ']。',
      proof: '定義域 [a,b]、仮定 k > 0。同じ実数 x が二度現れるため x−x=0。真の値域は [k,k]、' +
        '従って全域で正。区間端点の概算や標本値は丸めを含み、証明には使いません。',
    }),
    prompt: '区間を広げると数値の囲いは広がります。標本点を変えても真の値域は変わりません。',
  },
};

const format = (value) => Number.isFinite(value) ? String(Number(value.toPrecision(6))) : '有限値なし';
const clamp = (value, a, b) => Math.max(a, Math.min(b, value));

export function studyCase(id, {a = 0, b = 1, count = 97, placement = 'endpoints', k} = {}) {
  const exhibit = exhibits[id];
  if (!exhibit) throw new RangeError('Unknown exhibit');
  if (![a, b, count].every(Number.isFinite) || a < -1 || a >= b || b > 2 || !Number.isInteger(count) || count < 5 || count > 257) {
    throw new RangeError('Choose −1 ≤ a < b ≤ 2 and 5–257 points');
  }
  k ??= exhibit.initial;
  if (!Number.isFinite(k) || k < exhibit.min || k > exhibit.max || (id === 'wave' && !Number.isInteger(k))) throw new RangeError('Invalid coefficient');
  const sample = (x) => [x, exhibit.value(x, k)];
  const finite = (point) => Number.isFinite(point[1]);
  const regular = Array.from({length: count}, (_, index) => sample(a + (b - a) * (
    placement === 'midpoint' ? (index + .5) / count : index / (count - 1))));
  const points = new Map([a, (a + b) / 2, b].map((x) => [x, sample(x)]));
  const span = b - a;
  while (points.size < count) {
    const xs = [...points.keys()].sort((x, y) => x - y);
    let chosen = [xs[0], xs[1]];
    let best = -Infinity;
    for (let i = 0; i < xs.length - 1; ++i) {
      const left = xs[i], right = xs[i + 1];
      const width = right - left;
      const delta = Math.abs(points.get(left)[1] - points.get(right)[1]);
      const score = width / span * (1 + (Number.isFinite(delta) ? Math.min(40, delta) : 40));
      if (score > best) { best = score; chosen = [left, right]; }
    }
    const middle = (chosen[0] + chosen[1]) / 2;
    if (points.has(middle)) break;
    points.set(middle, sample(middle));
  }
  const adaptive = [...points.values()].sort((left, right) => left[0] - right[0]);
  const extrema = (samples) => {
    const chosen = new Map(samples.filter(finite));
    const values = [...chosen.values()];
    return values.length ? {min: Math.min(...values), max: Math.max(...values), count: values.length} : {count: 0};
  };
  const denseCount = Math.max(512, count * 4);
  const guide = Array.from({length: denseCount + 1}, (_, index) => sample(a + span * index / denseCount));
  const breaks = exhibit.breaks ?? [];
  const vertices = guide.map(([x, y], index) => ({
    x, y, start: index === 0 || !finite(guide[index - 1]) || breaks.some((boundary) => guide[index - 1][0] <= boundary && x >= boundary),
  }));
  return {exhibit, regular, adaptive, vertices, finite: extrema(regular), search: extrema(adaptive), ...exhibit.limit([a, b], k)};
}

export function installProofLab() {
  const form = document.querySelector('#proof-lab-form');
  const find = (id) => document.getElementById('proof-' + id);
  const graph = find('graph');
  const selector = find('case');
  for (const [value, {label}] of Object.entries(exhibits)) selector.append(new Option(label, value));
  const paint = (tag, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    graph.append(node);
  };
  const report = (row) => row.count
    ? '相異なる有効点 ' + row.count + ' · 最小 ' + format(row.min) + ' · 最大 ' + format(row.max)
    : '有効な観測点なし';
  function render() {
    const a = find('a').valueAsNumber, b = find('b').valueAsNumber;
    let result;
    try {
      result = studyCase(selector.value, {a, b, count: find('count').valueAsNumber, placement: find('placement').value, k: find('k').valueAsNumber});
    } catch (error) {
      find('status').textContent = '−1 ≤ 下端 < 上端 ≤ 2、標本数5〜257、有効な係数を指定してください。';
      graph.replaceChildren();
      for (const key of ['finite','search','range','conclusion']) find(key).textContent = '未観測';
      return;
    }
    find('status').textContent = '';
    find('prompt').textContent = result.exhibit.prompt;
    find('formula').textContent = result.exhibit.formula;
    find('finite').textContent = report(result.finite);
    find('search').textContent = report(result.search);
    find('range').textContent = result.bounds;
    find('conclusion').textContent = result.proof;
    graph.replaceChildren();
    const values = result.vertices.map(({y}) => y).filter(Number.isFinite);
    const cap = selector.value === 'pole' ? 12 : 8;
    const bottom = Math.max(-cap, Math.min(-.15, ...values));
    const top = Math.min(cap, Math.max(.15, ...values));
    const px = (x) => 16 + (x - a) / (b - a) * 608;
    const py = (y) => 224 - (clamp(y, bottom, top) - bottom) / (top - bottom) * 208;
    for (let i = 1; i < 8; i++) paint('path', {d: 'M ' + (16 + 76 * i) + ' 16 V 224', class: 'proof-grid'});
    paint('path', {d: 'M 16 ' + py(0) + ' H 624', class: 'proof-grid'});
    let path = '';
    let disconnected = true;
    for (const {x, y, start} of result.vertices) {
      if (!Number.isFinite(y) || y < bottom || y > top) { disconnected = true; continue; }
      path += (start || disconnected ? 'M' : 'L') + px(x).toFixed(2) + ' ' + py(y).toFixed(2) + ' ';
      disconnected = false;
    }
    paint('path', {d: path, class: 'proof-guide'});
    for (const [points, style] of [[result.regular, 'proof-regular'], [result.adaptive, 'proof-adaptive']]) {
      for (const [x, y] of points) {
        if (Number.isFinite(y) && y >= bottom && y <= top) paint('circle', {cx: px(x), cy: py(y), r: 3, class: style});
      }
    }
  }
  function choose() {
    const config = exhibits[selector.value];
    find('coefficient').textContent = config.coefficient;
    Object.assign(find('k'), {min: config.min, max: config.max, step: config.step, value: config.initial});
    render();
  }
  selector.addEventListener('change', choose);
  form.addEventListener('input', (event) => { if (event.target !== selector) render(); });
  choose();
}
