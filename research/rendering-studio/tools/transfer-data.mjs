import { writeFileSync } from 'node:fs';
import { bloomPresets, buildBloom } from '../../../src/apollonian-bloom.ts';
import { PRIME, createPrimeDataset, createPrimeLayout } from '../../../src/prime-constellation.ts';
import { constructBezier, loomPresets } from '../../../src/bezier-loom.ts';
import { invertPoint } from '../../../src/circle-inversion.ts';

const tau = Math.PI*2;
const circle = (x,y,r,n = 96) => Array.from({ length:n+1 }, (_,i) => [x+r*Math.cos(tau*i/n), y+r*Math.sin(tau*i/n)]);
const model = (paths, points = []) => ({paths, points});
const pack = (name, formula, note, variants, models) => ({name, formula, note, variants, models});
const bloom = key => model(buildBloom(bloomPresets[key].seed, 2).circles.map(c => circle(c.x,c.y,c.radius,96)));
const sky = layout => {
  const n = 529;
  const { kinds } = createPrimeDataset(n);
  const { x, y } = createPrimeLayout(layout,n);
  const scale = layout === 'ulam' ? 12 : 24;
  return model([], Array.from({length:n}, (_,i) => [x[i+1]/scale,y[i+1]/scale,kinds[i+1] === PRIME ? 1 : 0]));
};
const loomPoint = ({x,y}) => [2*x-1,1-2*y];
const loom = points => model([
  points.map(loomPoint),
  Array.from({length:361}, (_,i) => {
    const { point } = constructBezier(points,i/360);
    return loomPoint(point);
  }),
], points.map(point => [...loomPoint(point),1]));
const mirror = distance => model([circle(0,0,1,240), circle(distance,0,.43,240),
  circle(distance,0,.43,240).map(([x,y]) => { const q = invertPoint({x,y}); return [q.x,q.y]; })
].map(path => path.map(([x,y]) => [(x-.55)/1.65,y/1.65])));

const keys = Object.keys(bloomPresets);
const loomKeys = Object.keys(loomPresets);
const data = {
  bloom: pack('020 無限に咲く円の花', 'Descartes の接円配置　深さ 2', '接円の種を変え、円同士の接点を観察できます。原版の接円計算を使用。', keys, keys.map(bloom)),
  sky: pack('021 素数の星図', '2 ≤ n ≤ 529 の素数と正整数の配置', '光る点は素数です。微小な点は配置の比較に使う残りの整数です。', ['極座標','ウラム螺旋'], ['polar','ulam'].map(sky)),
  loom: pack('022 曲線の織り機', 'P(t) = de Casteljau(P₀, P₁, P₂, P₃; t)', '四つの制御点と制御多角形が曲線を決めます。原版の補間計算を使用。', loomKeys, loomKeys.map(key => loom(loomPresets[key]))),
  mirror: pack('023 円の鏡', 'P ↦ P/‖P‖²', '基準円・原像・反転像を同じ縮尺で描きます。中心を変えると反転像の半径も変わります。', ['中心 1.30','中心 1.62'], [1.3,1.62].map(mirror)),
};
const serialized = JSON.stringify(data, (_, v) => typeof v === 'number' ? Number(v.toFixed(8)) : v);
writeFileSync(new URL('../transfers.mjs',import.meta.url), `// Generated from the fixed original work models by tools/transfer-data.mjs.\nexport const transfers = ${serialized};\n`);
