import { brush, contour, graph, ink, mix, oval, paper, part, sample, segment, smooth, TAU, transform } from './geometry.mjs';

const repeat = (count, make) => Array.from({ length: count }, (_, i) => make(i));
const sumi = '#352c27';
const russet = '#af7652';
const light = '#d8ac80';
const cream = '#ead2a9';

export const cat = {
  id: 'cat', code: 'UKI-02', title: '弧を描く猫', sub: '北斎漫画 二編「ねこ」より', room: '動物画', motion: 4.8,
  description: '背を丸めた猫がこちらを向く。肩から尾先までの弧を描き、目の開きと尾の動きを変える。',
  alt: '黄土色の紙の上、背を高く丸めた三毛模様の猫が前を向く。脚の先は白く、細く伸びた尾が頭より高いところで弧を描く。',
  defaults: { arch: 0, blink: 1, swing: 1 },
  controls: [{ key: 'arch', label: '背の反り', min: -22, max: 23, step: 1 },
    { key: 'blink', label: 'まばたきの強さ', min: 0, max: 1, step: .01 },
    { key: 'swing', label: '尾先の振れ幅', min: 0, max: 1.7, step: .01 }],
  parts: [
    paper('#ebdaba'),
    part('ground', '足元の影と草', '楕円の内部と、茎ごとの三次曲線', () => [
      oval(400, 393, 211, 16, '#dfc7a2'), oval(376, 390, 152, 6, '#ceb093'),
      ...repeat(13, (i) => {
        const x = i < 7 ? 83 + i * 7 : 637 + (i - 7) * 9;
        return brush([x, 398 + i % 4 * 3], [[x - 3, 376, x + 1, 366 - i % 3 * 8, x - 9 + i % 5 * 5, 359 - i % 3 * 9]], '#a49b75', 1.65);
      }),
    ]),
    part('farLegs', '奥側の前脚と後脚', '閉じた三次曲線。胴の下に重ねる脚の輪郭', () => [
      ink([345, 264], [[360, 288, 349, 338, 361, 362], [371, 374, 368, 389, 347, 386],
        [325, 388, 315, 381, 322, 366], [336, 346, 321, 305, 316, 278]], '#b89471', sumi, 3),
      ink([493, 246], [[505, 277, 503, 307, 525, 335], [529, 344, 504, 361, 509, 379],
        [509, 393, 476, 391, 467, 383], [468, 365, 488, 344, 481, 334],
        [459, 311, 462, 277, 470, 247]], '#b89471', sumi, 3),
    ]),
    part('tail', '曲がる尾', '尾の付け根を固定し、先端と湾曲の制御点を sin(2πt) で移動', ({ time, swing }) => {
      const dx = 22 * swing * Math.sin(TAU * time);
      const dy = 8 * swing * Math.sin(TAU * time + .4);
      return [
        ink([508, 234], [[553, 223, 577, 177, 566, 136], [561, 104, 533 + dx * .6, 75 + dy, 540 + dx, 56 + dy],
          [546 + dx, 41 + dy, 560 + dx, 47 + dy, 556 + dx, 57 + dy],
          [547 + dx, 64 + dy, 577, 90, 585, 131], [601, 186, 574, 242, 520, 257]], '#794945', sumi, 3.3),
        brush([545 + dx, 59 + dy], [[534 + dx * .7, 88 + dy, 574, 112, 574, 144], [580, 179, 554, 219, 523, 231]], '#b98261', 4),
      ];
    }),
    part('body', '弧を描く背と胸', '肩から腰へ続く三次曲線。中央制御点を背の反りで移動', ({ arch }) => [
      ink([252, 249], [[257, 213, 287, 208, 335, 167 - arch], [376, 123 - arch, 424, 110 - arch, 469, 138 - arch],
        [513, 158, 546, 207, 539, 249], [536, 283, 514, 307, 491, 326], [483, 333, 483, 361, 481, 373],
        [490, 382, 480, 394, 464, 395], [444, 394, 435, 387, 440, 372], [441, 347, 443, 329, 431, 296],
        [389, 311, 357, 296, 332, 280], [327, 309, 317, 348, 311, 370], [323, 380, 309, 395, 288, 394],
        [264, 392, 262, 383, 270, 371], [278, 339, 267, 310, 257, 287], [247, 274, 249, 260, 252, 249]], light, sumi, 3.4),
      ink([329, 173 - arch * .9], [[383, 123 - arch, 428, 116 - arch, 468, 139 - arch],
        [483, 159, 485, 187, 471, 214], [446, 222, 425, 210, 389, 231], [350, 255, 343, 210, 329, 173 - arch * .9]], russet),
      ink([488, 153 - arch * .5], [[530, 176, 548, 219, 534, 254], [521, 283, 498, 295, 480, 299],
        [513, 264, 481, 244, 494, 218], [503, 197, 499, 172, 488, 153 - arch * .5]], '#70514a'),
    ]),
    part('coat', '毛並みと白い脚先', '細い三次式を間隔と傾きを変えて重ねる', ({ arch }) => [
      ink([270, 358], [[287, 363, 290, 358, 313, 356], [311, 363, 310, 366, 311, 370],
        [323, 380, 309, 392, 288, 392], [265, 391, 263, 383, 271, 371], [273, 367, 271, 362, 270, 358]], cream),
      ink([441, 360], [[450, 358, 464, 360, 480, 355], [480, 366, 479, 370, 481, 373],
        [490, 382, 478, 392, 465, 393], [443, 392, 435, 387, 441, 374]], cream),
      ...repeat(26, (i) => {
        const x = 347 + i * 6;
        const y = 158 + 28 * (1 - Math.sin(i * .12)) + i * 11 % 39 - arch * .8;
        return brush([x, y], [[x + 3, y + 4, x + 9, y + 6, x + 12, y + 17]],
          ['#8a5b48', '#bf8860', '#d3a376'][i % 3], 1.2);
      }),
      ...repeat(8, (i) => {
        const x = (i < 4 ? 280 : 450) + i % 4 * 7;
        return brush([x, 380], [[x - 1, 384, x - 4, 387, x - 2, 390]], '#8d6c55', 1.2);
      }),
    ]),
    part('head', '耳・額・頬の輪郭', '耳先を含む短い三次曲線と、頬の滑らかな長い三次曲線', () => [
      ink([243, 223], [[224, 203, 211, 169, 218, 157], [229, 158, 249, 175, 264, 189],
        [285, 178, 302, 183, 320, 187], [335, 171, 353, 158, 363, 159], [371, 181, 358, 200, 351, 222],
        [363, 245, 354, 268, 332, 282], [313, 303, 276, 305, 254, 283], [231, 278, 225, 253, 243, 223]], '#d5a578', sumi, 3.6),
      ink([222, 166], [[235, 174, 248, 190, 250, 209], [240, 204, 230, 194, 222, 166]], '#a66158'),
      ink([355, 169], [[343, 178, 334, 190, 332, 209], [343, 202, 352, 186, 355, 169]], '#a66158'),
      ink([243, 226], [[260, 209, 283, 212, 291, 238], [301, 213, 329, 211, 346, 234],
        [361, 260, 336, 288, 312, 292], [273, 305, 233, 274, 239, 248]], '#ecd1a6'),
      ...repeat(5, (i) => brush([271 + i * 9, 188], [[274 + i * 8, 196, 283 + i * 5, 199, 289 + i * 3, 215]], '#805347', 2.5)),
    ]),
    part('eyes', '目のまばたき', 'まばたきは max(0,cos(2π(t−.37)))^46。まぶたの開きは楕円の縦半径', ({ time, blink }) => {
      const opening = 1 - .94 * blink * Math.max(0, Math.cos(TAU * (time - .37))) ** 46;
      return [265, 322].flatMap((x, i) => [
        oval(x, 232 + i * 2, 16, 7.4 * opening, '#b7a959', sumi, 2.1, i ? .18 : -.17),
        oval(x + 1, 232 + i * 2, 2.6, 6.6 * opening, '#362e24'),
        oval(x + 3, 230.9 + i * 2, 1.4, 1.2 * opening, '#f4e6c3'),
      ]);
    }),
    part('muzzle', '鼻・口・左右のひげ', '鼻と口を三次式で閉じ、ひげは符号を反転して描き分ける', () => [
      ink([285, 250], [[289, 248, 302, 248, 306, 252], [303, 260, 296, 264, 294, 264], [289, 260, 284, 255, 285, 250]], '#82514a', sumi, 1.2),
      brush([272, 267], [[283, 274, 293, 268, 294, 262], [295, 269, 305, 275, 317, 268]], sumi, 2.2),
      ...[-1, 1].flatMap((sign) => repeat(5, (i) => brush([296 + sign * (20 + i % 2 * 3), 249 + i * 4],
        [[296 + sign * 43, 245 + i * 6, 296 + sign * 61, 239 + i * 9, 296 + sign * (82 + i * 4), 238 + i * 10]],
        '#655647', 1.25 + (i % 2) * .28))),
    ]),
  ],
};

export function frogPose(time, jump) {
  const flight = Math.max(0, Math.min(1, (time - .27) / .5));
  const crouch = smooth((time - .10) / .15) * (1 - smooth((time - .25) / .09));
  const landing = smooth((time - .73) / .06) * (1 - smooth((time - .80) / .16));
  const lift = -4 * 138 * jump * flight * (1 - flight);
  const baseY = 318 + lift;
  const crouchOffset = 12 * crouch;
  const landingOffset = 10 * landing;
  return { x: 249 + 274 * flight, y: baseY + crouchOffset + landingOffset, baseY, crouchOffset, landingOffset, lift, crouch, landing,
    angle: (-.3 + .52 * flight) * Math.sin(Math.PI * flight), stretch: Math.sin(Math.PI * flight) };
}

const frogMove = (pose, shapes) => shapes.map((shape) => transform(shape, {
  x: pose.x, y: pose.y, sx: 1 + .13 * pose.stretch, sy: 1 - .12 * pose.crouch, angle: pose.angle, cx: 0, cy: 0,
}));
const marsh = '#5c6751';
const olive = '#737e4c';
const frogDark = '#343d30';

function frogLimb(a, knee, tip, color, footSign = 1) {
  const [kx, ky] = knee;
  const [tx, ty] = tip;
  return [
    brush(a, [[mix(a[0], kx, .6), a[1] - 6, kx - 7, ky - 6, kx, ky], [kx + 4, ky + 4, tx - 11, ty - 5, tx, ty]], frogDark, 21),
    brush(a, [[mix(a[0], kx, .6), a[1] - 6, kx - 7, ky - 6, kx, ky], [kx + 4, ky + 4, tx - 11, ty - 5, tx, ty]], color, 16),
    ...repeat(4, (i) => {
      const dx = (11 + i * 5) * footSign;
      const dy = -2 + 5 * i;
      return brush([tx - 5 * footSign, ty - 2], [[tx + dx * .62, ty - 1, tx + dx * .84, ty + dy, tx + dx, ty + dy]], frogDark, 2);
    }),
  ];
}

export const frog = {
  id: 'frog', code: 'UKI-04', title: '跳ねる蛙', sub: '北斎漫画 初編「蛙」より', room: '動物画', motion: 3.5,
  description: '水辺で身を縮め、後脚のばねで跳び上がる。放物線の軌道と、関節の開き方を重ねて観察できる。',
  alt: '墨緑色の蛙と水草を、暖色の紙の余白に置いた絵。蛙には長い後ろ脚と広がる指がある。',
  defaults: { jump: 1, trail: 0 },
  controls: [{ key: 'jump', label: '跳躍の高さ', min: .35, max: 1.28, step: .01 },
    { key: 'trail', label: '軌道を表示', min: 0, max: 1, step: 1 }],
  parts: [
    paper('#e8dfbf'),
    part('water', '池の波紋と水草', '回転楕円、周期関数と三次曲線で描く水辺', () => [
      ...repeat(12, (i) => {
        const lo = 30 + (i * 83) % 570;
        return graph((x) => 371 + i * 6.6 + 1.8 * Math.sin(.052 * x + i), lo, lo + 67 + i % 5 * 12, '#a6aa8a', 1.2, 'y=371+6.6i+1.8sin(.052x+i)', 27);
      }),
      ...[74, 135, 638, 702].flatMap((x, i) => repeat(6, (j) => {
        const d = j % 2 ? 1 : -1;
        const y = 370 - 25 * j + 8 * i;
        return ink([x + j * 2, 414], [[x - d * 6, y + 19, x + d * 19, y + 12, x + d * (27 + j), y],
          [x + d * 23, y + 17, x + d * 13, y + 38, x + j * 2, 414]], j % 2 ? '#8a9369' : '#667755');
      })),
      ...[[144, 399], [559, 402], [598, 420]].flatMap(([x, y], i) => [
        oval(x, y, 34 + i * 5, 9.5, '#8f9b6e', '#687853', 1.5, .05),
        segment([x - 24, y], [x + 26, y + 4], '#b4b58c', 1.2),
      ]),
    ]),
    part('trajectory', '基準放物線と姿勢補正後の軌道', '茶：基準放物線。青緑：しゃがみ込みと着地を加えた描画重心。', ({ jump, trail }) => trail ? [
      graph((x) => { const u = (x - 249) / 274; return 318 - 4 * 138 * jump * u * (1 - u); }, 249, 523,
        '#88462f', 2.5, '基準 y=318−552H·u(1−u)'),
      { ...contour(sample((t) => { const { x, y } = frogPose(t, jump); return [x, y]; }, 0, 1, 160),
        'none', '#246864', 1.6, false, '描画中心 (x(t), 基準y(t)+12·しゃがみ(t)+10·着地(t))'), domain: [0, 1] },
    ] : []),
    part('shadow', '着地面の影', '重心の x と滞空高度に応じた楕円', ({ time, jump }) => {
      const pose = frogPose(time, jump);
      return [oval(pose.x + 6, 379, 89 + pose.lift * .26, 9 + pose.lift * .049, '#c5c29e')];
    }),
    part('farLimbs', '奥側の前脚と後脚', '共有関節の近くから伸びる三次曲線', ({ time, jump }) => {
      const pose = frogPose(time, jump);
      return frogMove(pose, [
        ...frogLimb([-45, -3], [-103 - 44 * pose.stretch, 20], [-60 - 77 * pose.stretch, 44 - 30 * pose.stretch], '#596742', -1),
        ...frogLimb([49, -5], [67 + 19 * pose.stretch, 22], [83 + 35 * pose.stretch, 44 - 12 * pose.stretch], '#636e4a'),
      ]);
    }),
    part('body', '胴体と喉の丸み', '背中・喉・腹を短い三次式で接続し、重心に合わせて拡縮・回転', ({ time, jump }) => {
      const pose = frogPose(time, jump);
      return frogMove(pose, [
        ink([-90, 6], [[-97, -17, -68, -44, -29, -52], [8, -62, 11, -62, 30, -57], [41, -72, 62, -72, 77, -56],
          [93, -55, 112, -38, 107, -23], [102, -12, 84, -2, 65, 8], [48, 16, 32, 43, -5, 41],
          [-37, 45, -80, 34, -90, 6]], olive, frogDark, 3.4),
        ink([-65, 18], [[-19, 24, 27, 11, 51, -2], [66, -8, 92, -20, 105, -24], [101, -12, 80, 1, 65, 9],
          [45, 18, 26, 42, -8, 40], [-39, 41, -62, 32, -65, 18]], '#c4ae73'),
        brush([-80, -1], [[-63, -31, -29, -51, 24, -46]], '#a6a96d', 7),
      ]);
    }),
    part('frontLimbs', '手前の関節と四指', '伸展角に応じて膝・足先を連動させる三次曲線', ({ time, jump }) => {
      const pose = frogPose(time, jump);
      return frogMove(pose, [
        ...frogLimb([-45, 8], [-88 - 42 * pose.stretch, 14 + 17 * pose.crouch], [-25 - 110 * pose.stretch, 45 - 21 * pose.stretch], '#87935f', -1),
        ...frogLimb([46, -4], [38 + 29 * pose.stretch, 31], [69 + 50 * pose.stretch, 45 - 13 * pose.stretch], '#9b9d62'),
        brush([-68, 9], [[-62, 17, -50, 22, -39, 13]], '#bdad73', 2.2),
      ]);
    }),
    part('face', '飛び出した眼と口', '楕円の不等式と三次曲線', ({ time, jump }) => frogMove(frogPose(time, jump), [
      oval(62, -53, 17, 14, '#92934e', frogDark, 2.8, .13), oval(66, -54, 10, 8.5, '#c8a65b', frogDark, 1.7),
      oval(68, -55, 8, 3.2, '#292e25', 'none', 1, -.17), oval(70, -57, 2.2, 1.5, '#e9d7a4'),
      oval(98, -34, 2.2, 1.6, frogDark), brush([51, -20], [[68, -21, 90, -24, 105, -27]], frogDark, 2.1),
      ...repeat(20, (i) => {
        const x = -64 + i * 5.2;
        const y = -22 + i * 17 % 28 - 11 * Math.sin(i * .19);
        return oval(x, y, 2.1 + i % 4, 1.3 + i % 3, ['#4d5f40', '#9d9960', '#56704b'][i % 3], 'none', 1, -.4);
      }),
    ])),
  ],
};
