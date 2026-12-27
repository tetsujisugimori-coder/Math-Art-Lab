// Derived from the fixed PR #77 research/ukiyoe/landscapes.mjs artwork recipes.
// Numeric operators lift to expression trees when a coordinate depends on a variable.
import { add, area, brush, choose, cosine, divide, graph, ink, less, lessEqual, maximum, minimum, mix, multiply, negate, oval, paper, part, power, segment, sine, subtract, transform } from './ukiyoe-common.js';

const repeat = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));
const waveInk = '#182d3f';
const cloud = (cx, cy, span, height, phase, color) => {
  const half = divide(span, 2);
  const pulse = (x) => power(maximum(0, sine(divide(multiply(Math.PI, subtract(x, subtract(cx, half))), span))), 1.28);
  return area(
    (x) => subtract(cy, multiply(multiply(height, pulse(x)), add(.67, multiply(.19, sine(add(multiply(x, .095), phase)))))),
    (x) => add(cy, multiply(multiply(height, pulse(x)), add(.16, multiply(.11, cosine(add(multiply(x, .056), phase)))))),
    subtract(cx, half), add(cx, half), color, 46,
  );
};

const summit = (x, peak) => add(add(add(peak, 4), multiply(4, cosine(multiply(subtract(x, 479), .12)))), multiply(2, sine(multiply(subtract(x, 473), .37))));
const topFuji = (x, peak) => {
  return choose(less(x, 473),
    () => add(summit(473, peak), multiply(278, power(divide(subtract(473, x), 473), .81))),
    () => choose(lessEqual(x, 522),
    () => summit(x, peak),
    () => add(summit(522, peak), multiply(277, power(divide(subtract(x, 522), 238), .65)))));
};
const fujiEquation = '頂は 473≤x≤522 の余弦と正弦。左斜面 (473−x)^.81、右斜面 (x−522)^.65 の区分関数。';
const foot = (x) => add(add(add(403, multiply(8, sine(subtract(multiply(.01, x), .8)))), multiply(6, sine(multiply(.024, x)))), multiply(5, sine(multiply(.052, x))));
const treetop = (x) => subtract(subtract(foot(x), multiply(3, add(1, sine(multiply(.23, x))))), multiply(2, add(1, sine(multiply(.64, x)))));
const fujiClouds = [
  [104, 89, 182, 20, 1], [207, 104, 258, 17, 3], [108, 137, 160, 20, 4], [47, 159, 145, 12, 5],
  [245, 142, 193, 9, 3], [341, 105, 119, 12, 7], [31, 64, 116, 15, 2], [688, 106, 172, 14, 8],
  [703, 159, 137, 12, 7], [52, 210, 161, 12, 8], [128, 187, 148, 14, 3],
];
const snowStreak = (start, index, peak) => {
  const height = add(add(11, multiply((index % 6), 4)), multiply(4, sine(multiply(index, 2.1))));
  const direction = start < 497 ? -1 : 1;
  const end = add(start, multiply(multiply(direction, height), .46));
  const y = add(add(topFuji(start, peak), 5), multiply(index % 3, 3));
  return ink([start, y], [
    [add(start, multiply(direction, 5)), add(y, multiply(height, .24)), subtract(end, multiply(direction, 6)), add(y, multiply(height, .7)), end, add(y, height)],
    [subtract(end, multiply(direction, 9)), add(y, multiply(height, .62)), subtract(start, multiply(direction, 4)), add(y, 6), start, y],
  ], index % 4 === 0 ? '#f1ceab' : '#eed8b4');
};

export const fuji = {
  id: 'fuji', code: 'UKI-01', title: '赤富士', sub: '凱風快晴', room: '風景画', levels: true,
  description: '朝の青空を切り分ける、左右で傾きの異なる山腹。白い雲の帯が、樹海の上で山の赤を際立たせる。',
  defaults: { peak: 72 },
  controls: [{ key: 'peak', label: '山頂の高さ（画面 y）', min: 52, max: 110, step: 1 }],
  parts: [
    paper('#91babd'),
    part('upperSky', '上空の藍', '平行な y 境界を持つ色面。指数で上空の濃さを配分', () => repeat(16, (i) => {
      const t = Math.exp(divide(negate(i), 5));
      const rgb = [Math.round(mix(145, 42, t)), Math.round(mix(186, 91, t)), Math.round(mix(189, 116, t))];
      return area(() => multiply(i, 7), () => add(multiply(add(i, 1), 7), .5), 0, 760, add(add('rgb(', rgb.join(',')), ')'), 1);
    })),
    part('cloudBand', '笠のない空と巻雲', '正弦窓に周期の凹凸を重ねた上・下の不等式', () =>
      fujiClouds.slice(0, 6).map((v, i) => cloud(...v, i % 3 ? '#e2e5cc' : '#f0e8cc'))),
    part('cloudEdge', '途切れる雲', '雲の定義域を短くし、位相をずらす', () =>
      fujiClouds.slice(6).map((v, i) => cloud(...v, i % 2 ? '#dce2c9' : '#e9e6ce')), 2),
    part('cloudThread', '雲の薄い筋', '正弦窓で雲の厚みを分解', () => repeat(38, (i) => {
      const base = fujiClouds[i % fujiClouds.length];
      return cloud(add(base[0], multiply(13, sine(multiply(i, 2)))), subtract(add(base[1], multiply(1.9, (i % 8))), 5), multiply(base[2], add(.26, multiply(.05, (i % 9)))),
        add(1.6, (i % 4)), multiply(i, .6), i % 2 ? '#e8e9d2' : '#cbdccf');
    }), 3),
    part('mountain', '左右非対称の稜線と赤い山腹', add(fujiEquation, ' y上≤y≤470。'), ({ peak }) => [
      area((x) => topFuji(x, peak), () => 470, 0, 760, '#b84b37', 300),
    ]),
    part('mountainLight', '斜面の薄紅', '稜線からの厚みを正弦で変化させた色面', ({ peak }) => [
      area((x) => topFuji(x, peak), (x) => add(topFuji(x, peak), multiply(148, power(sine(divide(multiply(Math.PI, subtract(x, 98)), 655)), .93))),
        98, 753, '#c95e43', 260),
    ], 2),
    part('mountainShade', '裾へ落ちる朱土', '稜線から離れる量を一次式と正弦で変更', ({ peak }) => [
      area((x) => minimum(466, add(add(topFuji(x, peak), 54), multiply(28, sine(multiply(x, .017))))), () => 466, 0, 760, '#a34b39', 240),
      area((x) => minimum(466, add(add(topFuji(x, peak), 88), multiply(24, cosine(multiply(x, .013))))), () => 466, 15, 745, '#955041', 240),
    ], 2),
    part('ridges', '山肌の筋', '山頂から斜めに延びるベジェ曲線。深さと方向は周期式で変化', ({ peak }) => repeat(22, (i) => {
      const x = add(138, multiply(i, 26));
      const y = add(add(topFuji(x, peak), 15), multiply(i % 4, 11));
      const d = x < 494 ? -1 : 1;
      return brush([x, y], [[add(x, multiply(7, d)), add(y, 13), add(x, multiply(add(26, i % 6), d)), add(y, 32), add(x, multiply(add(50, multiply(i % 8, 4)), d)), add(y, 61)]],
        ['#c5674c', '#b45942', '#a34a37'][i % 3], add(.85, multiply(.38, (i % 5))));
    }), 3),
    part('snow', '山頂の細い雪', '稜線の接続近くに置く細い三次ベジェ色面', ({ peak }) =>
      repeat(6, (i) => snowStreak(add(431, multiply(i, 22)), i, peak))),
    part('snowVeins', '残雪の枝', '滑り落ちる方向に制御点をずらす三次ベジェ', ({ peak, level }) =>
      repeat(level === 2 ? 18 : 52, (i) => snowStreak(add(add(405, multiply(i % 27, 6)), multiply(sine(i), 3)), i, peak)), 2),
    part('forest', '樹海の輪郭', '複数の正弦を重ねた樹冠の境界。上側境界≤y≤470。', () => [
      area(treetop, () => 470, 0, 760, '#3a5748', 365),
      area((x) => add(add(foot(x), 13), multiply(5, cosine(multiply(x, .031)))), () => 470, 0, 760, '#304b43', 230),
    ]),
    part('trees', '樹冠の粒', '等間隔の位置と正弦で高さをずらす回転楕円', ({ level }) =>
      repeat(level === 2 ? 20 : 92, (i) => {
        const x = add(3, multiply(i, (level === 2 ? 39.4 : 8.24)));
        return oval(x, add(add(foot(x), 6), divide(multiply(25, add(1, sine(multiply(i, 3.7)))), 2)), add(2.8, i % 5), add(1.2, i % 4),
          ['#436351', '#526a4d', '#243f3d', '#576c52'][i % 4], 'none', 1, add(-.3, multiply(.2, (i % 4))));
      }), 2),
  ],
};

function seaBand(y, height, frequency, phase, color) {
  const top = (x) => add(add(y, multiply(height, sine(add(multiply(x, frequency), phase)))), multiply(multiply(height, .3), sine(subtract(multiply(x, .045), phase))));
  return area(top, (x) => maximum(470, top(x)), 0, 760, color, 145);
}

function vessel(x, y, scale, angle, level) {
  const crew = level === 1 ? 4 : 8;
  const spacing = divide(134, subtract(crew, 1));
  const objects = [
    ink([-10, 0], [[45, 10, 105, 24, 221, 11], [178, 32, 101, 46, 30, 25], [12, 18, -3, 7, -10, 0]], '#ac9066', '#293639', 2.3),
    brush([3, 6], [[64, 31, 167, 36, 216, 12]], '#573f32', 2.5),
    brush([22, 15], [[65, 29, 145, 33, 187, 25]], '#e5ce9e', 2.8),
    ...repeat(crew, (i) => {
      const px = add(39, multiply(i, spacing));
      const py = add(7, multiply(7, sine(divide(multiply(i, Math.PI), subtract(crew, 1)))));
      return ink([subtract(px, 7), add(py, 7)], [[subtract(px, 11), add(py, 1), subtract(px, 2), subtract(py, 7), add(px, 6), subtract(py, 2)], [add(px, 9), py, add(px, 12), add(py, 5), add(px, 13), add(py, 10)],
        [add(px, 4), add(py, 12), px, add(py, 8), subtract(px, 7), add(py, 7)]], i % 2 ? '#447284' : '#688990', '#233541', 1.25);
    }),
    ...repeat(crew, (i) => oval(add(42, multiply(i, spacing)), add(5, multiply(7, sine(divide(multiply(i, Math.PI), subtract(crew, 1))))), 4.5, 3.2, '#c1a17c', '#283642', 1, -.45)),
    ...repeat(level === 3 ? 4 : 0, (i) => segment([add(94, multiply(26, i)), 14], [add(78, multiply(26, i)), 42], '#8d7957', 1.25)),
  ];
  return objects.map((shape) => transform(shape, { cx: 0, cy: 0, x, y, sx: scale, angle }));
}

function crestFinger(i, time) {
  const u = divide(i, 20);
  const bx = add(159, multiply(269, u));
  const by = u < .55 ? subtract(151, multiply(99, sine(divide(multiply(Math.PI, u), 1.1)))) : add(52, multiply(105, power(divide(subtract(u, .55), .45), 1.8)));
  const reach = add(add(13, multiply(20, u)), multiply(9, sine(multiply(i, 3))));
  const dx = multiply(reach, add(.19, multiply(u, .61)));
  const dy = add(multiply(reach, add(-1, multiply(1.04, u))), multiply(8, sine(multiply(i, 2))));
  const tx = add(bx, dx);
  const ty = add(add(by, dy), multiply(sine(add(multiply(time, 6.283), i)), 2));
  const width = add(3, multiply(6, sine(divide(multiply(Math.PI, u), 2))));
  return ink([subtract(bx, width), add(by, 3)], [
    [add(bx, multiply(dx, .13)), add(by, multiply(dy, .53)), subtract(tx, 10), subtract(ty, 7), tx, ty],
    [add(tx, 9), add(ty, 6), add(tx, 9), add(add(ty, 16), multiply(9, u)), add(tx, 2), add(add(ty, 13), multiply(9, u))],
    [add(tx, 5), add(ty, 11), subtract(tx, 3), add(ty, 7), subtract(tx, 8), add(ty, 7)],
    [add(bx, multiply(dx, .47)), add(by, 5), add(bx, 3), add(by, 14), subtract(bx, width), add(by, 3)],
  ], '#f0ead4', '#607779', .72);
}

export const wave = {
  id: 'wave', code: 'UKI-05', title: '神奈川沖浪裏', sub: '富嶽三十六景', room: '風景画', levels: true, motion: 4.6,
  description: '藍の胴に白い波頭がせり上がり、巻き込みの内側に遠い富士と舟が見える。',
  defaults: { spray: 1 },
  controls: [{ key: 'spray', label: '飛沫の拡がり', min: .35, max: 1.6, step: .01 }],
  parts: [
    paper('#d9c5a5'),
    part('horizon', '冬の空の帯', '定数関数間の色面。指数で地平付近に濃度を集める', () => repeat(11, (i) => {
      const strength = Math.exp(divide(negate(subtract(10, i)), 3));
      const rgb = [subtract(217, multiply(41, strength)), subtract(197, multiply(39, strength)), subtract(165, multiply(25, strength))].map(Math.round);
      return area(() => add(184, multiply(i, 8)), () => add(193, multiply(i, 8)), 0, 760, add(add('rgb(', rgb.join(',')), ')'), 1);
    })),
    part('distantFuji', '遠景の富士と雪', '左右で指数の違う山。雪面は稜線と正弦関数の間', () => {
      const ridge = (x) => choose(less(x, 480),
    () => add(188, multiply(74, power(divide(subtract(480, x), 65), .73))),
    () => add(188, multiply(74, power(divide(subtract(x, 480), 68), .85))));
      return [
        area(ridge, () => 265, 415, 548, '#486373', 95),
        area(ridge, (x) => add(add(ridge(x), multiply(18, sine(divide(multiply(Math.PI, subtract(x, 449)), 60)))), multiply(multiply(3, sine(divide(multiply(Math.PI, subtract(x, 449)), 60))), cosine(multiply(x, .7)))),
          449, 509, '#ece6d2', 75),
      ];
    }),
    part('sea', '水平線と沖の波', '周波数の違う二つの正弦波を重ねた不等式', () => [
      seaBand(260, 6, .019, .2, '#91a9a1'), seaBand(289, 21, .014, 1.5, '#5d8d9e'), seaBand(319, 22, .016, 2.8, '#36647b'),
    ]),
    part('farBoat', '右奥の舟と漕ぎ手', '船底の三次曲線と等間隔の乗員を回転・縮小', ({ level }) => vessel(596, 243, .65, -.15, level)),
    part('mainWave', 'せり上がる大波の胴', '外側と内側を接続する三次ベジェの閉曲線', () => [
      ink([0, 405], [[76, 368, 30, 249, 104, 155], [144, 89, 221, 57, 282, 60], [337, 56, 390, 81, 432, 132],
        [443, 151, 444, 167, 452, 186], [414, 173, 369, 152, 329, 167], [258, 192, 239, 266, 278, 309],
        [301, 346, 360, 371, 421, 395], [461, 413, 503, 448, 560, 470], [360, 470, 140, 470, 0, 470]], '#203b55', waveInk, 2.2),
    ]),
    part('middleWave', '大波の明るい稜', '大波の両側に沿う三次ベジェ色面', () => [
      ink([0, 411], [[65, 386, 62, 270, 108, 184], [159, 97, 219, 75, 285, 74], [341, 71, 380, 92, 425, 135],
        [389, 117, 344, 97, 295, 114], [218, 135, 160, 219, 155, 285], [151, 354, 192, 407, 276, 459],
        [178, 450, 65, 430, 0, 425]], '#527d91'),
      ink([176, 241], [[207, 175, 247, 145, 287, 124], [338, 99, 383, 124, 425, 148], [365, 127, 305, 153, 261, 201],
        [232, 247, 230, 285, 255, 327], [223, 308, 184, 286, 176, 241]], '#385b73'),
    ]),
    part('nearBoat', '浪間の舟と身を伏せる人々', '三次曲線の船体を一次式・三角関数で配置', ({ level }) => vessel(381, 338, 1.14, -.27, level)),
    part('foamCrown', '波頭の白い面', '胴の外側と巻き込みの折り返しを三次式でつなぐ', () => [
      ink([112, 177], [[137, 113, 209, 67, 265, 58], [310, 40, 376, 65, 415, 107], [438, 128, 452, 149, 451, 183],
        [419, 159, 376, 137, 344, 140], [314, 136, 280, 159, 257, 164], [285, 133, 323, 120, 350, 111],
        [334, 95, 302, 96, 267, 106], [223, 113, 170, 144, 112, 177]], '#ece5cc', '#506e75', 1.45),
    ]),
    part('foamFingers', '爪状に割れる波頭', '上縁は sin(πu/1.1) と ((u−.55)/.45)^1.8 の区分式。各枝を局所ベジェで作る', ({ time, level }) =>
      repeat(level === 1 ? 10 : 21, (i) => crestFinger(level === 1 ? add(multiply(i, 2), 2) : i, time))),
    part('foamRibs', '波の縞と巻き込み', '制御点を等差数列と正弦で動かした曲線族', ({ level }) => repeat(level === 2 ? 18 : 36, (i) => {
      const shift = multiply((i % 18), 4.3);
      const phase = Math.floor(divide(i, 18));
      return brush([add(add(26, shift), multiply(32, phase)), add(411, multiply((i % 5), 5))], [[add(91, shift), 329, add(add(58, shift), multiply(12, phase)), 209,
        add(145, multiply(shift, .91)), subtract(157, multiply(.62, shift))], [add(191, shift), subtract(120, multiply(.65, shift)), add(239, shift), subtract(86, multiply(.24, shift)),
        add(280, multiply(shift, 1.62)), add(95, multiply(.007, power(shift, 2)))]], ['#566f78', '#9caca0', '#29465f', '#7e9a9c'][i % 4], add(.83, multiply(.45, (i % 3))));
    }), 2),
    part('leftBoat', '手前の舟', '回転と平行移動で同じ船体の図案を再使用', ({ level }) => vessel(65, 363, .84, .16, level)),
    part('foreground', '手前から立つ第二の波', '三次の輪郭と周期的な前景の層', () => [
      ink([0, 457], [[79, 404, 113, 374, 173, 382], [209, 384, 243, 401, 290, 407], [224, 421, 206, 441, 236, 456],
        [299, 458, 362, 437, 436, 411], [485, 396, 537, 381, 615, 401], [665, 415, 710, 397, 760, 385],
        [760, 417, 760, 446, 760, 470], [606, 470, 199, 470, 0, 470]], '#25536a', '#233b4e', 2),
      brush([0, 454], [[88, 392, 141, 368, 188, 390], [222, 402, 253, 407, 284, 407]], '#e8e4cb', 9),
      brush([236, 455], [[357, 449, 423, 390, 533, 396], [618, 388, 649, 433, 760, 384]], '#bbccbd', 5),
    ]),
    part('foregroundDetails', '小波の白線', '周期と位相を変えた陽関数。各線の定義域をずらす', ({ level }) => repeat(level === 2 ? 16 : 38, (i) => {
      const begin = add(3, multiply(i, 47) % 677);
      return graph((x) => add(add(420, multiply(i, 9) % 46), multiply(7, sine(add(multiply(x, .030), multiply(i, .7))))), begin, add(add(begin, 35), multiply(i % 8, 6)),
        ['#6e9ba4', '#aebab0', '#203d57', '#8ea9a9'][i % 4], 1.2, 20);
    }), 2),
    part('spray', '弧を描く飛沫', '放物状に配した回転楕円。時間は正弦位相', ({ spray, time, level }) =>
      repeat(level === 1 ? 10 : level === 2 ? 23 : 86, (i) => {
        const u = divide(multiply(i, 43) % 89, 89);
        const branch = subtract(i % 7, 3);
        const x = add(add(333, multiply(spray, add(multiply(177, u), multiply(branch, 5)))), multiply(3, sine(add(multiply(time, 6.283), multiply(i, .7)))));
        const y = add(add(add(87, multiply(115, power(u, 2))), multiply(17, branch)), multiply(4, cosine(add(multiply(time, 6.283), i))));
        return oval(x, y, add(.9, multiply(i % 5, .59)), add(.7, multiply(i % 5, .36)), '#f0ead5', '#7d8980', .38, .8);
      })),
    part('spume', '波間の小さな泡', '幅を変えた線分と楕円を波の傾きに沿わせる', () => repeat(30, (i) => {
      const x = add(18, multiply(i, 37) % 705);
      const y = add(414, multiply(23, sine(multiply(i, .81))));
      return i % 4 ? segment([x, y], [add(add(x, 4), i % 9), subtract(y, 2)], '#9eb8b5', .9) : oval(x, y, 3.1, 1.4, '#cbd4be');
    }), 3),
  ],
};
