import { area, brush, clamp, graph, ink, mix, oval, paper, part, polygon, segment, smooth, transform } from './geometry.mjs';

const repeat = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));
const waveInk = '#182d3f';
const cloud = (cx, cy, span, height, phase, color) => {
  const half = span / 2;
  const pulse = (x) => Math.max(0, Math.sin(Math.PI * (x - (cx - half)) / span)) ** 1.28;
  return area(
    (x) => cy - height * pulse(x) * (.67 + .19 * Math.sin(x * .095 + phase)),
    (x) => cy + height * pulse(x) * (.16 + .11 * Math.cos(x * .056 + phase)),
    cx - half, cx + half, color,
    '0≤u≤1、g=cy−H·sin(πu)^1.28·(.67+.19sin(.095x+φ))、h=cy+H·sin(πu)^1.28·(.16+.11cos(.056x+φ))', 46,
  );
};

const summit = (x, peak) => peak + 4 + 4 * Math.cos((x - 479) * .12) + 2 * Math.sin((x - 473) * .37);
const topFuji = (x, peak) => {
  if (x < 473) return summit(473, peak) + 278 * ((473 - x) / 473) ** .81;
  if (x <= 522) return summit(x, peak);
  return summit(522, peak) + 277 * ((x - 522) / 238) ** .65;
};
const fujiEquation = '頂は 473≤x≤522 の余弦と正弦。左斜面 (473−x)^.81、右斜面 (x−522)^.65 の区分関数。';
const foot = (x) => 403 + 8 * Math.sin(.01 * x - .8) + 6 * Math.sin(.024 * x) + 5 * Math.sin(.052 * x);
const treetop = (x) => foot(x) - 3 * (1 + Math.sin(.23 * x)) - 2 * (1 + Math.sin(.64 * x));
const fujiClouds = [
  [104, 89, 182, 20, 1], [207, 104, 258, 17, 3], [108, 137, 160, 20, 4], [47, 159, 145, 12, 5],
  [245, 142, 193, 9, 3], [341, 105, 119, 12, 7], [31, 64, 116, 15, 2], [688, 106, 172, 14, 8],
  [703, 159, 137, 12, 7], [52, 210, 161, 12, 8], [128, 187, 148, 14, 3],
];
const snowStreak = (start, index, peak) => {
  const height = 11 + (index % 6) * 4 + 4 * Math.sin(index * 2.1);
  const direction = start < 497 ? -1 : 1;
  const end = start + direction * height * .46;
  const y = topFuji(start, peak) + 5 + index % 3 * 3;
  return ink([start, y], [
    [start + direction * 5, y + height * .24, end - direction * 6, y + height * .7, end, y + height],
    [end - direction * 9, y + height * .62, start - direction * 4, y + 6, start, y],
  ], index % 4 === 0 ? '#f1ceab' : '#eed8b4');
};

export const fuji = {
  id: 'fuji', code: 'UKI-01', title: '赤富士', sub: '凱風快晴', room: '風景画', levels: true,
  description: '朝の青空を切り分ける、左右で傾きの異なる山腹。白い雲の帯が、樹海の上で山の赤を際立たせる。',
  alt: '藍から水色へ変わる空に帯状の白雲。右寄りの広い赤富士には細い残雪、低い裾野には緑の樹海が重なる。',
  defaults: { peak: 72 },
  controls: [{ key: 'peak', label: '山頂の高さ（画面 y）', min: 52, max: 110, step: 1 }],
  parts: [
    paper('#91babd'),
    part('upperSky', '上空の藍', '平行な y 境界を持つ色面。指数で上空の濃さを配分', () => repeat(16, (i) => {
      const t = Math.exp(-i / 5);
      const rgb = [Math.round(mix(145, 42, t)), Math.round(mix(186, 91, t)), Math.round(mix(189, 116, t))];
      return area(() => i * 7, () => (i + 1) * 7 + .5, 0, 760, 'rgb(' + rgb.join(',') + ')', '7i≤y≤7(i+1)+.5、濃さ e^(−i/5)', 1);
    })),
    part('cloudBand', '笠のない空と巻雲', '正弦窓に周期の凹凸を重ねた上・下の不等式', () =>
      fujiClouds.slice(0, 6).map((v, i) => cloud(...v, i % 3 ? '#e2e5cc' : '#f0e8cc'))),
    part('cloudEdge', '途切れる雲', '雲の定義域を短くし、位相をずらす', () =>
      fujiClouds.slice(6).map((v, i) => cloud(...v, i % 2 ? '#dce2c9' : '#e9e6ce')), 2),
    part('cloudThread', '雲の薄い筋', '正弦窓で雲の厚みを分解', () => repeat(38, (i) => {
      const base = fujiClouds[i % fujiClouds.length];
      return cloud(base[0] + 13 * Math.sin(i * 2), base[1] + 1.9 * (i % 8) - 5, base[2] * (.26 + .05 * (i % 9)),
        1.6 + (i % 4), i * .6, i % 2 ? '#e8e9d2' : '#cbdccf');
    }), 3),
    part('mountain', '左右非対称の稜線と赤い山腹', fujiEquation + ' y上≤y≤470。', ({ peak }) => [
      area((x) => topFuji(x, peak), () => 470, 0, 760, '#b84b37', fujiEquation, 300),
    ]),
    part('mountainLight', '斜面の薄紅', '稜線からの厚みを正弦で変化させた色面', ({ peak }) => [
      area((x) => topFuji(x, peak), (x) => topFuji(x, peak) + 148 * Math.sin(Math.PI * (x - 98) / 655) ** .93,
        98, 753, '#c95e43', 'g(x)≤y≤g(x)+148·sin(π(x−98)/655)^.93', 260),
    ], 2),
    part('mountainShade', '裾へ落ちる朱土', '稜線から離れる量を一次式と正弦で変更', ({ peak }) => [
      area((x) => Math.min(466, topFuji(x, peak) + 54 + 28 * Math.sin(x * .017)), () => 466, 0, 760, '#a34b39',
        'min(466,g(x)+54+28sin(.017x))≤y≤466', 240),
      area((x) => Math.min(466, topFuji(x, peak) + 88 + 24 * Math.cos(x * .013)), () => 466, 15, 745, '#955041',
        'min(466,g(x)+88+24cos(.013x))≤y≤466', 240),
    ], 2),
    part('ridges', '山肌の筋', '山頂から斜めに延びるベジェ曲線。深さと方向は周期式で変化', ({ peak }) => repeat(22, (i) => {
      const x = 138 + i * 26;
      const y = topFuji(x, peak) + 15 + i % 4 * 11;
      const d = x < 494 ? -1 : 1;
      return brush([x, y], [[x + 7 * d, y + 13, x + (26 + i % 6) * d, y + 32, x + (50 + i % 8 * 4) * d, y + 61]],
        ['#c5674c', '#b45942', '#a34a37'][i % 3], .85 + .38 * (i % 5));
    }), 3),
    part('snow', '山頂の細い雪', '稜線の接続近くに置く細い三次ベジェ色面', ({ peak }) =>
      repeat(6, (i) => snowStreak(431 + i * 22, i, peak))),
    part('snowVeins', '残雪の枝', '滑り落ちる方向に制御点をずらす三次ベジェ', ({ peak, level }) =>
      repeat(level === 2 ? 18 : 52, (i) => snowStreak(405 + i % 27 * 6 + Math.sin(i) * 3, i, peak)), 2),
    part('forest', '樹海の輪郭', '複数の正弦を重ねた樹冠の境界。上側境界≤y≤470。', () => [
      area(treetop, () => 470, 0, 760, '#3a5748', 'y=foot(x)−3(1+sin(.23x))−2(1+sin(.64x))、境界以下の画面を塗る', 365),
      area((x) => foot(x) + 13 + 5 * Math.cos(x * .031), () => 470, 0, 760, '#304b43', '', 230),
    ]),
    part('trees', '樹冠の粒', '等間隔の位置と正弦で高さをずらす回転楕円', ({ level }) =>
      repeat(level === 2 ? 20 : 92, (i) => {
        const x = 3 + i * (level === 2 ? 39.4 : 8.24);
        return oval(x, foot(x) + 6 + 25 * (1 + Math.sin(i * 3.7)) / 2, 2.8 + i % 5, 1.2 + i % 4,
          ['#436351', '#526a4d', '#243f3d', '#576c52'][i % 4], 'none', 1, -.3 + .2 * (i % 4));
      }), 2),
  ],
};

function seaBand(y, height, frequency, phase, color) {
  const top = (x) => y + height * Math.sin(x * frequency + phase) + height * .3 * Math.sin(x * .045 - phase);
  return area(top, (x) => Math.max(470, top(x)), 0, 760, color, 'y≥y₀+A·sin(kx+φ)+.3A·sin(.045x−φ)', 145);
}

function vessel(x, y, scale, angle, level) {
  const crew = level === 1 ? 4 : 8;
  const spacing = 134 / (crew - 1);
  const objects = [
    ink([-10, 0], [[45, 10, 105, 24, 221, 11], [178, 32, 101, 46, 30, 25], [12, 18, -3, 7, -10, 0]], '#ac9066', '#293639', 2.3),
    brush([3, 6], [[64, 31, 167, 36, 216, 12]], '#573f32', 2.5),
    brush([22, 15], [[65, 29, 145, 33, 187, 25]], '#e5ce9e', 2.8),
    ...repeat(crew, (i) => {
      const px = 39 + i * spacing;
      const py = 7 + 7 * Math.sin(i * Math.PI / (crew - 1));
      return ink([px - 7, py + 7], [[px - 11, py + 1, px - 2, py - 7, px + 6, py - 2], [px + 9, py, px + 12, py + 5, px + 13, py + 10],
        [px + 4, py + 12, px, py + 8, px - 7, py + 7]], i % 2 ? '#447284' : '#688990', '#233541', 1.25);
    }),
    ...repeat(crew, (i) => oval(42 + i * spacing, 5 + 7 * Math.sin(i * Math.PI / (crew - 1)), 4.5, 3.2, '#c1a17c', '#283642', 1, -.45)),
    ...repeat(level === 3 ? 4 : 0, (i) => segment([94 + 26 * i, 14], [78 + 26 * i, 42], '#8d7957', 1.25)),
  ];
  return objects.map((shape) => transform(shape, { cx: 0, cy: 0, x, y, sx: scale, angle }));
}

function crestFinger(i, time) {
  const u = i / 20;
  const bx = 159 + 269 * u;
  const by = u < .55 ? 151 - 99 * Math.sin(Math.PI * u / 1.1) : 52 + 105 * ((u - .55) / .45) ** 1.8;
  const reach = 13 + 20 * u + 9 * Math.sin(i * 3);
  const dx = reach * (.19 + u * .61);
  const dy = reach * (-1 + 1.04 * u) + 8 * Math.sin(i * 2);
  const tx = bx + dx;
  const ty = by + dy + Math.sin(time * 6.283 + i) * 2;
  const width = 3 + 6 * Math.sin(Math.PI * u / 2);
  return ink([bx - width, by + 3], [
    [bx + dx * .13, by + dy * .53, tx - 10, ty - 7, tx, ty],
    [tx + 9, ty + 6, tx + 9, ty + 16 + 9 * u, tx + 2, ty + 13 + 9 * u],
    [tx + 5, ty + 11, tx - 3, ty + 7, tx - 8, ty + 7],
    [bx + dx * .47, by + 5, bx + 3, by + 14, bx - width, by + 3],
  ], '#f0ead4', '#607779', .72);
}

export const wave = {
  id: 'wave', code: 'UKI-05', title: '神奈川沖浪裏', sub: '富嶽三十六景', room: '風景画', levels: true, motion: 4.6,
  description: '藍の胴に白い波頭がせり上がり、巻き込みの内側に遠い富士と舟が見える。',
  alt: '大きく巻く藍色の波が左から迫り、白い爪状の波頭と飛沫が右へ伸びる。波間に三艘の舟と小さな雪の富士。',
  defaults: { spray: 1 },
  controls: [{ key: 'spray', label: '飛沫の拡がり', min: .35, max: 1.6, step: .01 }],
  parts: [
    paper('#d9c5a5'),
    part('horizon', '冬の空の帯', '定数関数間の色面。指数で地平付近に濃度を集める', () => repeat(11, (i) => {
      const strength = Math.exp(-(10 - i) / 3);
      const rgb = [217 - 41 * strength, 197 - 39 * strength, 165 - 25 * strength].map(Math.round);
      return area(() => 184 + i * 8, () => 193 + i * 8, 0, 760, 'rgb(' + rgb.join(',') + ')', '184+8i≤y≤193+8i', 1);
    })),
    part('distantFuji', '遠景の富士と雪', '左右で指数の違う山。雪面は稜線と正弦関数の間', () => {
      const ridge = (x) => x < 480 ? 188 + 74 * ((480 - x) / 65) ** .73 : 188 + 74 * ((x - 480) / 68) ** .85;
      return [
        area(ridge, () => 265, 415, 548, '#486373', '左 (480−x)^.73、右 (x−480)^.85', 95),
        area(ridge, (x) => ridge(x) + 18 * Math.sin(Math.PI * (x - 449) / 60) + 3 * Math.sin(Math.PI * (x - 449) / 60) * Math.cos(x * .7),
          449, 509, '#ece6d2', 'g(x)≤y≤g(x)+sin(π(x−449)/60)(18+3cos(.7x))', 75),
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
      repeat(level === 1 ? 10 : 21, (i) => crestFinger(level === 1 ? i * 2 + 2 : i, time))),
    part('foamRibs', '波の縞と巻き込み', '制御点を等差数列と正弦で動かした曲線族', ({ level }) => repeat(level === 2 ? 18 : 36, (i) => {
      const shift = (i % 18) * 4.3;
      const phase = Math.floor(i / 18);
      return brush([26 + shift + 32 * phase, 411 + (i % 5) * 5], [[91 + shift, 329, 58 + shift + 12 * phase, 209,
        145 + shift * .91, 157 - .62 * shift], [191 + shift, 120 - .65 * shift, 239 + shift, 86 - .24 * shift,
        280 + shift * 1.62, 95 + .007 * shift ** 2]], ['#566f78', '#9caca0', '#29465f', '#7e9a9c'][i % 4], .83 + .45 * (i % 3));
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
      const begin = 3 + i * 47 % 677;
      return graph((x) => 420 + i * 9 % 46 + 7 * Math.sin(x * .030 + i * .7), begin, begin + 35 + i % 8 * 6,
        ['#6e9ba4', '#aebab0', '#203d57', '#8ea9a9'][i % 4], 1.2, 'y=420+(9i mod 46)+7sin(.03x+.7i)', 20);
    }), 2),
    part('spray', '弧を描く飛沫', '放物状に配した回転楕円。時間は正弦位相', ({ spray, time, level }) =>
      repeat(level === 1 ? 10 : level === 2 ? 23 : 86, (i) => {
        const u = (i * 43 % 89) / 89;
        const branch = i % 7 - 3;
        const x = 333 + spray * (177 * u + branch * 5) + 3 * Math.sin(time * 6.283 + i * .7);
        const y = 87 + 115 * u ** 2 + 17 * branch + 4 * Math.cos(time * 6.283 + i);
        return oval(x, y, .9 + i % 5 * .59, .7 + i % 5 * .36, '#f0ead5', '#7d8980', .38, .8);
      })),
    part('spume', '波間の小さな泡', '幅を変えた線分と楕円を波の傾きに沿わせる', () => repeat(30, (i) => {
      const x = 18 + i * 37 % 705;
      const y = 414 + 23 * Math.sin(i * .81);
      return i % 4 ? segment([x, y], [x + 4 + i % 9, y - 2], '#9eb8b5', .9) : oval(x, y, 3.1, 1.4, '#cbd4be');
    }), 3),
  ],
};
