// Derived from the fixed PR #77 research/ukiyoe/people.mjs artwork recipes.
// Numeric operators lift to expression trees when a coordinate depends on a variable.
import { TAU, absolute, add, area, brush, cosine, divide, graph, ink, maximum, mix, multiply, negate, oval, paper, part, polygon, power, segment, sine, subtract, transform } from './ukiyoe-common.js';

const repeat = (count, make) => Array.from({ length: count }, (_, i) => make(i));
const sumi = '#322b2b';
const skin = '#dcb592';
const darkSkin = '#b58467';

export const expressions = {
  喜: { mouth: .9, open: .36, brow: .08, eye: .31, tilt: 0 },
  怒: { mouth: -.59, open: .22, brow: -.85, eye: .47, tilt: 0 },
  哀: { mouth: -.79, open: .18, brow: .66, eye: .28, tilt: -.08 },
  楽: { mouth: 1, open: .86, brow: .40, eye: .18, tilt: .06 },
  驚き: { mouth: -.04, open: .96, brow: .95, eye: 1, tilt: 0 },
  困惑: { mouth: -.38, open: .48, brow: .22, eye: .65, tilt: -.38 },
};

export const faces = {
  id: 'faces', code: 'UKI-03', title: '百面相', sub: '北斎漫画「百面相」より', room: '人物・キャラクター',
  description: '眉、まぶた、口の曲率を同じ顔の上で動かす。喜怒哀楽から驚き、困惑まで、表情の途中も絵になる。',
  defaults: expressions.喜, presets: expressions,
  controls: [{ key: 'mouth', label: '口角', min: -1, max: 1, step: .01 }, { key: 'open', label: '口の開き', min: .02, max: 1, step: .01 },
    { key: 'brow', label: '眉の傾き', min: -1, max: 1, step: .01 }, { key: 'eye', label: '目の開き', min: .1, max: 1, step: .01 },
    { key: 'tilt', label: '左右の表情差', min: -.55, max: .55, step: .01 }],
  parts: [
    paper('#ead7ae'),
    part('robe', '肩と着物の交差する衿', '肩の輪郭は三次式、衿は線分で囲んだ多角形', () => [
      ink([125, 470], [[163, 397, 240, 368, 300, 346], [349, 324, 428, 325, 470, 345],
        [563, 370, 617, 406, 647, 470]], '#4f6263', sumi, 3.5),
      polygon([[282, 356], [313, 341], [461, 470], [389, 470]], '#d8cab0', sumi, 2),
      polygon([[484, 350], [455, 337], [344, 470], [409, 470]], '#a89981', sumi, 2),
      ...repeat(26, (i) => {
        const x = add(add(146, multiply(i, 11.6)), (i > 11 ? 160 : 0));
        return brush([x, 469], [[add(x, 8), 452, add(x, 23), 431, add(x, 27), add(409, multiply(i % 4, 9))]], i % 2 ? '#687a76' : '#3e5154', 1.8);
      }),
    ]),
    part('neck', '首と耳', '三次曲線と傾きのある楕円', () => [
      ink([312, 300], [[325, 326, 315, 346, 301, 359], [330, 390, 403, 419, 441, 376],
        [431, 343, 446, 319, 458, 294]], skin, sumi, 3),
      oval(279, 242, 20, 33, skin, sumi, 2.5, -.21), oval(492, 240, 18, 30, skin, sumi, 2.5, .26),
      brush([275, 254], [[267, 249, 268, 228, 280, 226]], darkSkin, 3),
      brush([494, 254], [[504, 243, 502, 228, 493, 227]], darkSkin, 3),
    ]),
    part('face', '額、頬、顎', '頬の制御点を口角と同じ係数で動かす三次曲線', ({ mouth }) => [
      ink([282, 214], [[266, 145, 307, 103, 374, 100], [425, 91, 481, 126, 492, 191],
        [504, 244, add(486, multiply(mouth, 5)), 288, 461, 320], [445, 348, 415, 373, 381, 368],
        [342, 366, 320, 351, 295, 316], [278, 289, subtract(273, multiply(mouth, 6)), 248, 282, 214]], skin, sumi, 3.5),
      ink([289, 250], [[292, 285, 311, 324, 342, 340], [378, 361, 420, 356, 443, 329],
        [428, 356, 408, 365, 381, 367], [334, 366, 294, 329, 289, 250]], '#c39574'),
      oval(316, 276, 24, 7, '#cd9d80', 'none', 1, -.15), oval(462, 269, 20, 6, '#cd9d80', 'none', 1, .15),
    ]),
    part('hair', '髷、鬢、剃り跡', '髷と鬢の輪郭に三次式、剃り跡には分布を変えた線分', () => [
      ink([281, 232], [[262, 189, 273, 139, 302, 114], [320, 96, 342, 94, 359, 91], [335, 70, 358, 35, 386, 47],
        [408, 31, 432, 48, 419, 75], [419, 78, 411, 85, 405, 93], [449, 97, 481, 124, 496, 158],
        [502, 184, 502, 208, 490, 231], [484, 210, 477, 184, 465, 171], [452, 142, 435, 127, 416, 120],
        [382, 121, 349, 118, 326, 128], [301, 143, 290, 180, 281, 232]], '#342e30', sumi, 3),
      ...repeat(17, (i) => {
        const x = add(318, multiply(i, 7.5));
        const y = subtract(143, multiply(18, sine(divide(multiply(Math.PI, i), 16))));
        return brush([subtract(x, 4), add(y, 4)], [[subtract(x, 5), y, x, subtract(y, 3), add(x, 1), subtract(y, 5)]], '#8e7266', 1.5);
      }),
      brush([359, 90], [[376, 87, 399, 90, 415, 85]], '#7f6557', 3),
      brush([362, 72], [[369, 58, 396, 44, 415, 54]], '#605452', 2.5),
    ]),
    part('brows', '眉と額のしわ', '眉の内外で brow の符号を反転。額には余弦の弧', ({ brow, tilt }) => [
      ...[-1, 1].flatMap((d) => {
        const a = add(brow, multiply(d, tilt));
        const x = add(385, multiply(d, 28));
        const y = subtract(188, multiply(15, a));
        const endX = add(x, multiply(d, 56));
        const endY = add(197, multiply(a, 7));
        return [ink([x, y], [[add(x, multiply(19, d)), subtract(y, 5), subtract(endX, multiply(12, d)), subtract(endY, 10), endX, endY],
          [subtract(endX, multiply(23, d)), subtract(endY, 1), add(x, multiply(15, d)), add(y, 7), x, y]], '#463533', sumi, 1.4)];
      }),
      ...repeat(3, (i) => graph((x) => subtract(add(161, multiply(i, 6)), multiply(add(2, multiply(absolute(brow), 3)), cosine(divide(subtract(x, 378), 27)))), add(344, multiply(i, 5)), subtract(421, multiply(i, 6)),
        '#a97d66', 1.15, 32)),
    ]),
    part('eyes', '目と瞳', '目の開きと左右差で回転楕円の縦半径を変える', ({ eye, tilt }) => [329, 441].flatMap((x, i) => {
      const h = add(2, multiply(15, maximum(.07, add(eye, multiply((i ? tilt : negate(tilt)), .21)))));
      return [
        oval(x, subtract(220, multiply(i, 2)), 21, h, '#f0dcc0', sumi, 2.65, i ? -.15 : .12),
        oval(add(x, 4), subtract(221, multiply(i, 2)), 6.9, multiply(h, .82), '#52433a'),
        oval(add(x, 6), subtract(220, multiply(i, 2)), 2.15, multiply(h, .35), '#262525'),
        brush([subtract(x, 24), 226], [[subtract(x, 12), add(232, multiply(h, .4)), add(x, 11), add(239, multiply(h, .1)), add(x, 24), 231]], '#a67863', 1.35),
      ];
    })),
    part('nose', '鼻とほうれい線', '鼻梁と鼻翼を非対称な三次曲線で接続', ({ mouth }) => [
      brush([391, 204], [[380, 221, 382, 235, 372, 252], [363, 262, 363, 269, 377, 272],
        [383, 271, 389, 275, 401, 267], [408, 259, 414, 260, 420, 266]], '#5b4239', 2.4),
      brush([404, 221], [[407, 241, 416, 251, 420, 266]], '#a97960', 1.8),
      ...[-1, 1].flatMap((d) => repeat(3, (i) => brush([add(389, multiply(d, add(32, multiply(i, 7)))), subtract(264, multiply(i, 5))], [
        [add(389, multiply(d, add(42, multiply(i, 10)))), 273, add(389, multiply(d, add(59, multiply(i, 8)))), subtract(291, multiply(mouth, 7)), add(389, multiply(d, add(55, multiply(i, 10)))), subtract(308, multiply(mouth, 12))],
      ], '#a87964', 1.3))),
    ]),
    part('mouth', '一つの口の輪郭と歯', '口角、開き、左右差で上下の三次式の制御点を連続変形', ({ mouth, open, tilt }) => {
      const ly = add(subtract(300, multiply(21, mouth)), multiply(tilt, 19));
      const ry = subtract(subtract(299, multiply(21, mouth)), multiply(tilt, 19));
      const width = add(add(27, multiply(subtract(1, open), 11)), multiply(maximum(0, mouth), 20));
      const h = add(5, multiply(open, 31));
      return [
        ink([subtract(385, width), ly], [[363, 289, 404, 292, add(385, width), ry],
          [409, add(ry, h), 368, add(ly, h), subtract(385, width), ly]], '#56322d', sumi, 2.6),
        ink([subtract(385, multiply(width, .66)), mix(ly, 289, .63)], [[371, 292, 401, 292, add(385, multiply(width, .67)), mix(ry, 292, .62)],
          [401, 303, 371, 301, subtract(385, multiply(width, .66)), mix(ly, 289, .63)]], '#ebd5b2'),
        brush([354, add(323, multiply(open, 12))], [[372, add(332, multiply(open, 10)), 400, add(334, multiply(open, 10)), 414, add(322, multiply(open, 12))]], '#a67865', 1.8),
      ];
    }),
  ],
};

const blue = '#354c60';
const teal = '#587b83';
const gold = '#be9561';

export function dancerPose(time, energy) {
  const phase = multiply(TAU, time);
  const waist = [add(393, multiply(multiply(24, sine(phase)), energy)), add(278, multiply(multiply(9, cosine(multiply(2, phase))), energy))];
  const shoulder = [add(subtract(waist[0], 25), multiply(multiply(15, sine(add(phase, .7))), energy)), subtract(waist[1], 105)];
  const left = [subtract(subtract(shoulder[0], 101), multiply(multiply(31, cosine(phase)), energy)), add(113, multiply(multiply(41, sine(add(phase, .6))), energy))];
  const right = [add(add(shoulder[0], 141), multiply(multiply(22, cosine(add(phase, .3))), energy)), subtract(125, multiply(multiply(43, sine(phase)), energy))];
  const rightFoot = [add(add(waist[0], 81), multiply(multiply(22, cosine(phase)), energy)), subtract(420, multiply(multiply(39, maximum(0, sine(add(phase, .65)))), energy))];
  const leftFoot = [subtract(subtract(waist[0], 57), multiply(multiply(27, cosine(phase)), energy)), subtract(423, multiply(multiply(17, maximum(0, negate(sine(add(phase, .65))))), energy))];
  return { waist, shoulder, left, right, leftFoot, rightFoot };
}

function sleeve(shoulder, wrist, flutter, color, d) {
  const [x, y] = shoulder;
  const [u, v] = wrist;
  const elbow = [mix(x, u, .52), add(mix(y, v, .64), 19)];
  return [
    ink([x, subtract(y, 14)], [[elbow[0], subtract(elbow[1], 24), add(u, multiply(14, d)), subtract(v, 8), u, subtract(v, 7)], [subtract(u, multiply(2, d)), add(v, 13), add(u, multiply(9, d)), add(v, 32), add(u, multiply(12, d)), add(v, 40)],
      [add(u, multiply(31, d)), add(add(v, 68), flutter), elbow[0], add(add(elbow[1], 84), flutter), x, add(y, 57)], [add(x, multiply(12, d)), add(y, 24), add(x, multiply(14, d)), add(y, 3), x, subtract(y, 14)]], color, sumi, 3),
    brush([add(u, multiply(12, d)), add(v, 39)], [[add(u, multiply(24, d)), add(add(v, 43), flutter), elbow[0], add(add(elbow[1], 58), flutter), x, add(y, 43)]], '#c8ac77', 3.2),
    ...repeat(4, (i) => brush([add(u, multiply(add(12, multiply(i, 5)), d)), add(v, 24)], [[elbow[0], add(elbow[1], multiply(i, 11)), add(x, multiply(20, d)), add(add(y, 16), multiply(i, 11)), x, add(add(y, 22), multiply(i, 6))]], i % 2 ? '#829395' : '#365264', 1.5)),
    ink([add(u, multiply(8, d)), subtract(v, 6)], [[subtract(u, multiply(3, d)), subtract(v, 25), subtract(u, multiply(19, d)), subtract(v, 38), subtract(u, multiply(24, d)), subtract(v, 33)],
      [subtract(u, multiply(20, d)), subtract(v, 24), subtract(u, multiply(10, d)), subtract(v, 15), subtract(u, multiply(11, d)), subtract(v, 15)],
      [subtract(u, multiply(29, d)), subtract(v, 25), subtract(u, multiply(30, d)), subtract(v, 14), subtract(u, multiply(13, d)), subtract(v, 7)],
      [subtract(u, multiply(13, d)), add(v, 2), subtract(u, multiply(4, d)), add(v, 11), add(u, multiply(7, d)), add(v, 9)]], skin, sumi, 2.4),
  ];
}

export const dance = {
  id: 'dance', code: 'UKI-06', title: '笠の舞', sub: '北斎漫画 三編「踊り」より', room: '人物・キャラクター', motion: 5.6,
  description: '笠をかぶった踊り手が一歩踏み替える。肩・腰・足の周期運動に、袖と裾の遅れて揺れる動きを重ねる。',
  defaults: { energy: 1, cloth: 1 },
  controls: [{ key: 'energy', label: '身体の振り幅', min: 0, max: 1.35, step: .01 },
    { key: 'cloth', label: '袖・裾の遅れ', min: 0, max: 1.6, step: .01 }],
  parts: [
    paper('#ded4b5'),
    part('ground', '踏み板と地面', '楕円の影と間隔を変えた線分', () => [
      oval(391, 429, 218, 14, '#c9b998'), ...repeat(9, (i) => segment([add(98, multiply(55, i)), add(444, multiply(5, (i % 3)))], [add(159, multiply(55, i)), add(444, multiply(5, (i % 3)))], '#bcad92', 1.2)),
    ]),
    part('feet', '足袋と草履', '腰の移動に追随する足先。閉曲線を平行移動', ({ time, energy }) => {
      const pose = dancerPose(time, energy);
      return [pose.leftFoot, pose.rightFoot].flatMap(([x, y], i) => {
        const d = i ? 1 : -1;
        return [
          ink([subtract(x, multiply(d, 12)), subtract(y, 39)], [[subtract(x, multiply(d, 14)), subtract(y, 20), subtract(x, multiply(d, 10)), subtract(y, 13), subtract(x, multiply(d, 12)), subtract(y, 3)],
            [add(x, multiply(d, 4)), add(y, 4), add(x, multiply(d, 38)), add(y, 5), add(x, multiply(d, 40)), subtract(y, 1)],
            [add(x, multiply(d, 43)), subtract(y, 10), add(x, multiply(d, 23)), subtract(y, 15), add(x, multiply(d, 18)), subtract(y, 16)], [add(x, multiply(d, 6)), subtract(y, 20), add(x, multiply(d, 10)), subtract(y, 38), add(x, multiply(d, 8)), subtract(y, 42)]], '#e5d5ae', sumi, 2.6),
          brush([subtract(x, multiply(d, 14)), y], [[add(x, multiply(d, 5)), add(y, 6), add(x, multiply(d, 29)), add(y, 8), add(x, multiply(d, 42)), add(y, 1)]], '#6e503e', 5),
          brush([add(x, multiply(d, 8)), subtract(y, 11)], [[add(x, multiply(d, 15)), subtract(y, 11), add(x, multiply(d, 20)), subtract(y, 6), add(x, multiply(d, 24)), add(y, 1)]], '#52443b', 2.7),
        ];
      });
    }),
    part('hem', '縞の裾と膝の曲がり', '腰と足先に沿う三次曲線。袖とは異なる位相で裾をずらす', ({ time, energy, cloth }) => {
      const { waist: [x, y], leftFoot: [lx, ly], rightFoot: [rx, ry] } = dancerPose(time, energy);
      const drift = multiply(multiply(13, cloth), sine(subtract(multiply(TAU, time), .9)));
      return [
        ink([subtract(x, 49), subtract(y, 8)], [[subtract(x, 24), add(y, 13), add(x, 25), add(y, 13), add(x, 50), subtract(y, 4)], [add(x, 71), add(y, 39), subtract(rx, 7), subtract(ry, 66), add(add(rx, 20), drift), subtract(ry, 33)],
          [add(rx, 10), subtract(ry, 21), add(x, 39), subtract(ry, 17), add(x, 13), add(y, 63)], [subtract(x, 5), add(y, 96), add(lx, 37), subtract(ly, 27), add(subtract(lx, 26), drift), subtract(ly, 23)],
          [subtract(lx, 19), subtract(ly, 70), subtract(x, 59), add(y, 52), subtract(x, 49), subtract(y, 8)]], blue, sumi, 3.2),
        ...repeat(18, (i) => {
          const d = i < 10 ? -1 : 1;
          const k = i < 10 ? i : subtract(i, 10);
          const fx = d < 0 ? add(subtract(lx, 21), multiply(k, 5.8)) : add(subtract(rx, 27), multiply(k, 5.9));
          const fy = subtract((d < 0 ? subtract(ly, 28) : subtract(ry, 37)), (d > 0 ? multiply(subtract(7, k), 2) : multiply(maximum(0, subtract(k, 7)), 3)));
          const sx = add(add(x, multiply(d, 12)), multiply(subtract(k, 4), 5));
          return brush([sx, add(y, 12)], [[mix(sx, fx, .32), add(y, 37), add(fx, multiply(drift, .65)), subtract(fy, 23), add(fx, multiply(drift, .57)), fy]],
            ['#a6a696', '#779092', '#c8b185'][i % 3], 2);
        }),
      ];
    }),
    part('sleeves', '両袖と手', '肩→肘→手の三次曲線。衣服の振れには位相差を追加', ({ time, energy, cloth }) => {
      const pose = dancerPose(time, energy);
      const swish = multiply(multiply(21, cloth), sine(subtract(multiply(TAU, time), .7)));
      return [
        ...sleeve([subtract(pose.shoulder[0], 26), add(pose.shoulder[1], 2)], pose.left, swish, teal, 1),
        ...sleeve([add(pose.shoulder[0], 35), add(pose.shoulder[1], 9)], pose.right, negate(swish), '#5c737b', -1),
      ];
    }),
    part('torso', '上衣、襟、朱の帯', '腰と肩を基準に三次色面を組む', ({ time, energy }) => {
      const { waist: [x, y], shoulder: [u, v] } = dancerPose(time, energy);
      return [
        ink([subtract(u, 37), v], [[subtract(u, 9), subtract(v, 23), add(u, 26), subtract(v, 22), add(u, 45), add(v, 7)], [add(u, 50), add(v, 41), add(x, 43), subtract(y, 28), add(x, 52), y],
          [add(x, 27), add(y, 21), subtract(x, 20), add(y, 15), subtract(x, 47), add(y, 6)], [subtract(x, 44), subtract(y, 17), subtract(u, 33), add(v, 44), subtract(u, 37), v]], '#607986', sumi, 3.2),
        polygon([[subtract(u, 22), subtract(v, 6)], [subtract(u, 7), subtract(v, 16)], [add(u, 33), add(v, 42)], [add(u, 9), add(v, 69)]], '#d6c49d', sumi, 1.8),
        polygon([[add(u, 32), subtract(v, 12)], [add(u, 43), add(v, 4)], [add(u, 3), add(v, 72)], [subtract(u, 9), add(v, 52)]], '#c4af83', sumi, 1.7),
        ink([subtract(x, 49), subtract(y, 7)], [[subtract(x, 21), subtract(y, 13), add(x, 24), subtract(y, 10), add(x, 48), subtract(y, 15)], [add(x, 55), subtract(y, 8), add(x, 54), add(y, 4), add(x, 52), add(y, 8)],
          [add(x, 24), add(y, 14), subtract(x, 21), add(y, 18), subtract(x, 50), add(y, 12)]], '#a45445', sumi, 2.4),
        brush([subtract(x, 44), add(y, 4)], [[subtract(x, 10), add(y, 1), add(x, 21), add(y, 5), add(x, 47), subtract(y, 5)]], '#cd8f61', 2.4),
      ];
    }),
    part('head', '横顔と菅笠', '笠の表面を放物線に近い三次色面で包み、放射状の編み筋を重ねる', ({ time, energy }) => {
      const [x, y] = dancerPose(time, energy).shoulder;
      return [
        ink([subtract(x, 17), subtract(y, 44)], [[subtract(x, 11), subtract(y, 62), add(x, 16), subtract(y, 68), add(x, 30), subtract(y, 52)], [add(x, 40), subtract(y, 41), add(x, 40), subtract(y, 29), add(x, 53), subtract(y, 26)],
          [add(x, 46), subtract(y, 20), add(x, 40), subtract(y, 19), add(x, 39), subtract(y, 7)], [add(x, 28), add(y, 11), add(x, 3), add(y, 5), subtract(x, 6), subtract(y, 9)],
          [subtract(x, 19), subtract(y, 15), subtract(x, 23), subtract(y, 30), subtract(x, 17), subtract(y, 44)]], skin, sumi, 2.6),
        ink([subtract(x, 70), subtract(y, 40)], [[subtract(x, 61), subtract(y, 65), subtract(x, 21), subtract(y, 99), add(x, 10), subtract(y, 100)], [add(x, 37), subtract(y, 96), add(x, 44), subtract(y, 60), add(x, 75), subtract(y, 49)],
          [add(x, 23), subtract(y, 34), subtract(x, 26), subtract(y, 28), subtract(x, 70), subtract(y, 40)]], gold, sumi, 3),
        ...repeat(24, (i) => {
          const u = add(subtract(x, 65), multiply(6, i));
          return brush([add(add(x, 5), multiply(subtract(i, 12), .63)), add(subtract(y, 93), multiply(absolute(subtract(i, 12)), 1.3))],
            [[mix(x, u, .32), subtract(y, 84), mix(x, u, .68), subtract(y, 60), u, subtract(subtract(y, 39), multiply(.0016, power(subtract(u, x), 2)))]], i % 2 ? '#9b784f' : '#d6b581', 1.25);
        }),
        brush([subtract(x, 63), subtract(y, 43)], [[subtract(x, 32), subtract(y, 42), add(x, 38), subtract(y, 44), add(x, 68), subtract(y, 52)]], '#7b5e44', 2),
        brush([add(x, 24), subtract(y, 33)], [[add(x, 27), subtract(y, 37), add(x, 33), subtract(y, 35), add(x, 36), subtract(y, 32)]], sumi, 1.9),
        brush([add(x, 32), subtract(y, 15)], [[add(x, 34), subtract(y, 14), add(x, 38), subtract(y, 15), add(x, 40), subtract(y, 16)]], '#825345', 1.8),
      ];
    }),
  ],
};

const bone = '#d9ccb0';
const ochre = '#7e6456';
const gloom = '#3b322e';
const lantern = '#a67457';
const makeGhost = (pose, shapes) => shapes.map((shape) => transform(shape, pose));
const ghostPose = ({ time, haunt }) => ({
  x: multiply(multiply(8, haunt), sine(multiply(TAU, time))), y: multiply(multiply(-12, haunt), sine(multiply(TAU, time))), sx: subtract(1, multiply(.035, haunt)),
  sy: add(add(1, multiply(.077, haunt)), multiply(.026, sine(multiply(TAU, time)))), angle: multiply(multiply(-.04, haunt), cosine(multiply(TAU, time))), cx: 402, cy: 360,
});

export const ghost = {
  id: 'ghost', code: 'UKI-07', title: '夜の小平二', sub: '百物語 こはだ小平二より', room: '妖怪画', motion: 5.5,
  description: '蚊帳の向こうから小平二の骸骨がのぞく。眼窩の形、顎の開き、頭の伸縮を連続変形させる。',
  defaults: { haunt: .55, jaw: .58 },
  controls: [{ key: 'haunt', label: '頭部の伸縮', min: 0, max: 1.65, step: .01 }, { key: 'jaw', label: '顎の開き', min: .05, max: 1.4, step: .01 }],
  parts: [
    paper('#24343c'),
    part('night', '夜気と月の領域', '同心楕円の不等式を重ねた夜空', () => [
      oval(433, 178, 306, 204, '#304047'), oval(432, 170, 243, 165, '#3b494b'),
      oval(638, 97, 34, 35, '#8b8370'), oval(640, 97, 27, 29, '#d0b993'),
      ...repeat(11, (i) => {
        const x = add(34, multiply(i, 67) % 686);
        return brush([x, add(77, multiply(i, 26) % 211)], [[add(x, 17), add(74, multiply(i, 26) % 211), add(x, 52), add(70, multiply(i, 26) % 211), add(x, 64), add(74, multiply(i, 26) % 211)]], '#49595b', .9);
      }),
    ]),
    part('neck', '首と肩、念珠', '肩の三次曲線と弧状に並ぶ楕円の念珠', (state) => makeGhost(ghostPose(state), [
      ink([224, 365], [[240, 306, 300, 287, 355, 282], [407, 262, 472, 270, 503, 304],
        [543, 323, 583, 340, 596, 379], [485, 418, 355, 412, 224, 365]], '#524744', gloom, 3),
      ink([337, 242], [[343, 273, 327, 292, 343, 326], [360, 345, 416, 350, 457, 324],
        [435, 304, 444, 263, 459, 245]], '#a5957a', gloom, 3.2),
      ...repeat(16, (i) => {
        const t = divide(i, 15);
        return oval(add(315, multiply(i, 11)), add(293, multiply(61, sine(multiply(Math.PI, t)))), 7.6, 7, i % 3 ? '#806251' : '#ba8b62', gloom, 1.9);
      }),
    ])),
    part('skull', '頭蓋と頬骨', '三次曲線の頭蓋全体を時間と係数で縦伸縮', (state) => makeGhost(ghostPose(state), [
      ink([299, 183], [[282, 124, 298, 77, 333, 51], [373, 23, 437, 28, 474, 58], [502, 78, 514, 116, 509, 150],
        [510, 171, 495, 197, 478, 208], [471, 227, 466, 250, 452, 254], [439, 252, 428, 237, 411, 238],
        [382, 245, 373, 258, 354, 247], [341, 239, 338, 214, 326, 211], [314, 205, 306, 193, 299, 183]], bone, gloom, 4.2),
      ink([309, 111], [[320, 57, 369, 43, 402, 46], [429, 46, 445, 50, 463, 62], [430, 57, 398, 59, 375, 75],
        [352, 96, 331, 127, 323, 152]], '#eee1bf'),
      ink([444, 66], [[493, 79, 509, 114, 501, 147], [498, 178, 478, 177, 468, 191], [472, 145, 470, 99, 444, 66]], '#a99680'),
      brush([362, 57], [[371, 79, 392, 83, 390, 99], [388, 112, 402, 116, 398, 129]], '#9e8974', 1.6),
      brush([395, 91], [[398, 96, 408, 96, 415, 99]], '#9e8974', 1.3),
      ...repeat(11, (i) => brush([add(324, multiply(i, 15.1)), add(108, multiply(10, sine(multiply(i, 1.2))))], [[add(326, multiply(i, 15.1)), add(104, multiply(10, sine(multiply(i, 1.2)))),
        add(326, multiply(i, 15.1)), add(102, multiply(10, sine(multiply(i, 1.2)))), add(327, multiply(i, 15.1)), add(99, multiply(10, sine(multiply(i, 1.2))))]], '#b4a388', .95)),
    ])),
    part('sockets', '眼窩と鼻の空洞', '眼窩の窪みは回転楕円、瞳は同じ中心を基準に移動', (state) => makeGhost(ghostPose(state), [
      ...[[348, 165, .19], [454, 155, -.26]].flatMap(([x, y, angle], i) => [
        oval(x, y, add(30, i), add(20, multiply(5, state.haunt)), '#9b8874', 'none', 1, angle),
        oval(x, add(y, 3), add(26, i), add(17, multiply(5, state.haunt)), '#362e2c', gloom, 2.6, angle),
        oval(add(x, 5), add(y, 4), 6, add(6.7, multiply(2.4, state.haunt)), '#b6835e', 'none', 1, angle),
        oval(add(x, 5), add(y, 4), 2.1, 4.4, '#554037'),
        brush([subtract(x, 25), add(y, 18)], [[subtract(x, 8), add(y, 28), add(x, 18), add(y, 26), add(x, 27), add(y, 15)]], ochre, 2.2),
      ]),
      ink([400, 171], [[390, 176, 380, 191, 381, 202], [386, 208, 394, 202, 400, 199],
        [405, 208, 413, 206, 415, 200], [415, 190, 404, 191, 400, 171]], '#352d2b', ochre, 1.4),
    ])),
    part('jaw', '顎と歯の間隔', '開きは係数 jaw と時間の余弦で制御。歯列の y は x の二次式', (state) => {
      const gap = add(multiply(13, state.jaw), multiply(multiply(6, state.jaw), subtract(1, cosine(multiply(TAU, state.time)))));
      return makeGhost(ghostPose(state), [
        ink([348, 222], [[362, 234, 371, 235, 396, 225], [421, 224, 454, 211, 466, 219],
          [463, add(252, gap), 449, add(279, gap), 419, add(286, gap)], [383, add(297, gap), 348, add(275, gap), 348, 222]], '#3b302b', gloom, 3.4),
        ink([350, 238], [[362, add(265, gap), 385, add(278, gap), 410, add(273, gap)], [439, add(270, gap), 454, add(250, gap), 465, 235],
          [462, add(261, gap), 447, add(290, gap), 420, add(292, gap)], [389, add(300, gap), 350, add(282, gap), 350, 238]], '#b6a489', gloom, 2.9),
        ...repeat(11, (i) => {
          const x = add(355, multiply(i, 9.25));
          const y = subtract(subtract(231, multiply(.0036, power(subtract(x, 395), 2))), multiply(subtract(x, 400), .056));
          return oval(x, y, 5.1, subtract(10, multiply(i % 3, .75)), bone, gloom, 1.2, multiply(subtract(i, 6), .034));
        }),
        ...repeat(10, (i) => {
          const x = add(359, multiply(i, 9.35));
          const y = subtract(add(270, gap), multiply(.007, power(subtract(x, 408), 2)));
          return oval(x, y, 4.9, 7.3, '#cbbaa1', gloom, 1.05, multiply(subtract(i, 4), .042));
        }),
      ]);
    }),
    part('net', '蚊帳の縁と編み目', 'ゆるい傾きの不等式と、縁から下に伸びる線の格子', () => {
      const top = (x) => add(subtract(342, multiply(.052, x)), multiply(8, sine(multiply(x, .012))));
      return [
        area(top, () => 470, 0, 760, '#72564a'),
        area(top, (x) => add(top(x), 12), 0, 760, lantern),
        ...repeat(51, (i) => { const x = multiply(i, 15); return segment([x, add(top(x), 12)], [add(x, 16), 470], i % 5 ? '#826150' : '#97725a', .8); }),
        ...repeat(13, (i) => graph((x) => add(add(top(x), 18), multiply(i, 13)), 0, 760, '#846352', .8, 75)),
      ];
    }),
    part('hands', '蚊帳をつかむ指', '指の関節を角度の異なる三次式でつなぐ', ({ time, haunt }) => [264, 558].flatMap((x, k) => {
      const y = k ? 315 : 345;
      return repeat(5, (i) => {
        const bx = add(x, multiply(i, 14));
        const h = add(multiply(15, sine(multiply(add(i, 1), .6))), (k ? 0 : 5));
        const flex = multiply(multiply(4, haunt), sine(add(multiply(TAU, time), multiply(i, .7))));
        return ink([subtract(bx, 6), add(y, 19)], [[subtract(bx, 3), add(y, 5), subtract(bx, 8), subtract(y, h), bx, subtract(subtract(y, h), 5)],
          [add(bx, 9), subtract(subtract(y, h), 9), add(bx, 11), subtract(y, 3), add(bx, 12), add(y, 2)], [add(bx, 18), add(y, 4), add(add(bx, 16), flex), add(y, 25), add(bx, 8), add(y, 28)],
          [add(bx, 2), add(y, 29), add(bx, 5), add(y, 16), add(bx, 3), add(y, 11)], [bx, add(y, 16), subtract(bx, 2), add(y, 23), subtract(bx, 6), add(y, 19)]], i % 2 ? '#d6c1a2' : '#b4a187', gloom, 2.1);
      });
    })),
  ],
};
