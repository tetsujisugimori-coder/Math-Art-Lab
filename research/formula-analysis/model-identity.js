export const evaluatorSpec = 'formula-ast-v3:ordered-parameters;global-u;element-local-parent;finite-10000';
export const effectSpec = Object.freeze({
  art: 'authored-geometry', camera: 64, light: .19, cloud: 24,
});

const primes = [];
for (let value = 2; primes.length < 64; value++) {
  if (!primes.some((prime) => value % prime === 0)) primes.push(value);
}
const fraction = (value) => Math.floor((value - Math.floor(value)) * 0x100000000);
const initial = primes.slice(0, 8).map((prime) => fraction(Math.sqrt(prime)));
const constants = primes.map((prime) => fraction(Math.cbrt(prime)));
const right = (n, s) => (n >>> s) | (n << (32 - s));
const encoder = new TextEncoder();

// SHA-256 also works in local HTTP Safari, where Web Crypto may be unavailable.
export function sha256(content) {
  const data = encoder.encode(content);
  const pad = new Uint8Array(Math.ceil((data.length + 9) / 64) * 64);
  pad.set(data); pad[data.length] = 0x80;
  const bytes = new DataView(pad.buffer);
  bytes.setUint32(pad.length - 8, Math.floor(data.length * 8 / 0x100000000));
  bytes.setUint32(pad.length - 4, data.length * 8);
  const state = [...initial];
  const schedule = new Uint32Array(64);
  for (let block = 0; block < pad.length; block += 64) {
    for (let i = 0; i < 16; i++) schedule[i] = bytes.getUint32(block + i * 4);
    for (let i = 16; i < 64; i++) {
      const x = schedule[i - 15], y = schedule[i - 2];
      schedule[i] = schedule[i - 16] + (right(x, 7) ^ right(x, 18) ^ (x >>> 3)) + schedule[i - 7]
        + (right(y, 17) ^ right(y, 19) ^ (y >>> 10));
    }
    let [a, b, c, d, e, f, g, h] = state;
    for (let i = 0; i < 64; i++) {
      const high = h + (right(e, 6) ^ right(e, 11) ^ right(e, 25)) + ((e & f) ^ (~e & g)) + constants[i] + schedule[i];
      const low = (right(a, 2) ^ right(a, 13) ^ right(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
      [a, b, c, d, e, f, g, h] = [(high + low) >>> 0, a, b, c, (d + high) >>> 0, e, f, g];
    }
    [a, b, c, d, e, f, g, h].forEach((value, i) => { state[i] = (state[i] + value) >>> 0; });
  }
  return state.map((value) => value.toString(16).padStart(8, '0')).join('');
}

function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => [key, normalize(value[key])]));
  }
  if (typeof value === 'function' || (typeof value === 'number' && !Number.isFinite(value))) {
    throw new TypeError('履歴IDには有限で構造化された数式モデルを指定してください。');
  }
  return value;
}

export function modelGeneration(work) {
  const {id, viewBox, rawViewBox, duration, loop, formulas} = work;
  const contents = {id, viewBox, rawViewBox, duration, loop, evaluatorSpec, effects: effectSpec,
    formulas: formulas.map(({parameterExpressions, name, provenance, source, ...model}) => ({
      ...model, evaluationOrder: Object.entries(parameterExpressions ?? {}),
    }))};
  return 'formula-studio/3/' + id + '/sha256:' + sha256(JSON.stringify(normalize(contents)));
}
