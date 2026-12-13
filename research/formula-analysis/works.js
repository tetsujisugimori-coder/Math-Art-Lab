// Geometry adapted from research/ukiyoe/animals.mjs. The source artwork remains untouched.
export const sourceRevision = '1af9119e99b922e88c2446a33aec7a39721b4628';
const sourcePath = `https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/${sourceRevision}/research/ukiyoe/animals.mjs`;
const geometryPath = `https://github.com/tetsujisugimori-coder/Math-Art-Lab/blob/${sourceRevision}/research/ukiyoe/geometry.mjs`;
const viewBox = [0, 0, 760, 470];
const TAU = 2 * Math.PI;
const repeat = (count, make) => Array.from({ length: count }, (_, index) => make(index));
const add = (...terms) => ['+', ...terms];
const sub = (a, b) => ['-', a, b];
const mul = (...factors) => ['*', ...factors];
const div = (a, b) => ['/', a, b];
const sin = (value) => ['sin', value];
const cos = (value) => ['cos', value];
const smooth = (value) => ['smooth', value];

function style(fill, stroke = 'none', width = 1) {
  return { fill, stroke, width, opacity: 1 };
}

function ink(start, rows, fill, stroke, width, closed = true) {
  let previous = start;
  const segments = rows.map(([x1, y1, x2, y2, x3, y3]) => {
    const end = [x3, y3];
    const segment = [previous, [x1, y1], [x2, y2], end];
    previous = end;
    return segment;
  });
  return { kind: 'bezier', domain: [0, 1], elements: [{ geometry: { kind: 'bezier', segments, samples: 16 }, style: style(fill, stroke, width), closed }] };
}

const brush = (start, rows, color, width = 2) => ink(start, rows, 'none', color, width, false);

function oval(cx, cy, rx, ry, fill, stroke, width, angle = 0, drivers = {}) {
  const params = { angle, ...drivers.params };
  const coordinates = { cx, cy, rx, ry };
  for (const [name, value] of Object.entries(coordinates)) {
    if (typeof value === 'number') {
      params[name] = value;
      coordinates[name] = name;
    }
  }
  return {
    ...drivers, kind: 'ellipse', params, domain: [0, TAU],
    paramLimits: { angle: [-Math.PI, Math.PI, .01], rx: [.1, 400, .1], ry: [.1, 400, .1], ...drivers.paramLimits },
    elements: [{ geometry: { kind: 'ellipse', center: [coordinates.cx, coordinates.cy], radii: [coordinates.rx, coordinates.ry], angle: 'angle', samples: 48 }, style: style(fill, stroke, width), closed: true }],
  };
}

function line(start, end, color, width) {
  return { kind: 'polyline', domain: [0, 1], elements: [{ geometry: { kind: 'polyline', points: [start, end] }, style: style('none', color, width) }] };
}

function paper(color) {
  return {
    kind: 'manual', domain: [0, 1], source: `${geometryPath}#L107-L109`,
    provenance: '元の地色。4頂点の手動指定と線分補間。',
    elements: [{ geometry: { kind: 'polyline', points: [[0, 0], [760, 0], [760, 470], [0, 470]] }, style: style(color), closed: true }],
  };
}

function references(value, name) {
  if (Array.isArray(value)) return value.some((entry) => references(entry, name));
  if (value && typeof value === 'object') return Object.values(value).some((entry) => references(entry, name));
  return value === name;
}

function part(id, groupId, name, lines, shapes, options = {}) {
  return { id, groupId, name, source: `${sourcePath}#L${lines[0]}-L${lines[1]}`, shapes, ...options };
}

function artwork({ parts, ...metadata }) {
  const formulas = parts.flatMap((layer) => layer.shapes.map((shape, index) => {
    const id = `${metadata.id}-${layer.id}-${String(index + 1).padStart(2, '0')}`;
    const editable = Object.fromEntries(Object.entries(layer.params ?? {}).filter(([key]) =>
      [shape.elements, shape.parameterExpressions, shape.visibleExpression, layer.parentExpressions].some((data) => references(data, key))));
    const params = { ...shape.params, ...editable };
    const motion = [...(shape.motion ?? []), ...(layer.parentExpressions ? ['parent'] : [])];
    const limits = { ...layer.paramLimits, ...shape.paramLimits };
    const paramLimits = Object.fromEntries(Object.entries(limits).filter(([key]) => Object.hasOwn(params, key)));
    const provenance = shape.provenance ?? layer.provenance ?? '元作品の制御点と描画順から構造化。';
    return {
      schemaVersion: 1, artworkId: metadata.id, id, formulaId: id,
      name: shape.name ?? (layer.shapes.length === 1 ? layer.name : `${layer.name} ${index + 1}`),
      groupId: layer.groupId, partId: layer.id, part: layer.name, kind: shape.kind,
      domain: shape.domain, motion, params, paramLimits, parentExpressions: layer.parentExpressions,
      source: shape.source ?? layer.source, provenance, units: '作品座標・下向きが正',
      parameterExpressions: shape.parameterExpressions,
      visibleExpression: shape.visibleExpression,
      elements: shape.elements.map((element, offset) => ({ ...element, id: `${id}-${offset + 1}` })),
    };
  }));
  return { schemaVersion: 1, viewBox, source: sourcePath, ...metadata, formulas };
}

const sumi = '#352c27';
const russet = '#af7652';
const light = '#d8ac80';
const cream = '#ead2a9';
const cycle = mul(2, 'pi');
const eyesOpening = sub(1, mul(.94, 'blink', ['^', ['max', 0, cos(mul(cycle, sub('phase', .37)))], 46]));
const tailParameters = { dx: mul(22, 'swing', sin(mul(cycle, 'phase'))), dy: mul(8, 'swing', sin(add(mul(cycle, 'phase'), .4))) };

function catTail(shape) {
  return { ...shape, motion: ['time'], parameterExpressions: tailParameters };
}

function catEye(cx, cy, rx, ry, fill, stroke, width, angle) {
  return oval(cx, cy, rx, mul('baseRy', 'opening'), fill, stroke, width, angle, {
    params: { baseRy: ry }, motion: ['time'], parameterExpressions: { opening: eyesOpening },
    paramLimits: { baseRy: [.1, 30, .1] },
  });
}

const cat = artwork({
  id: 'cat', title: '弧を描く猫', subtitle: 'UKI-02 · 北斎漫画 二編「ねこ」より', duration: 4.8, loop: true,
  description: '背を丸めた猫がこちらを向く。目の開きと尾の制御点を周期的に動かす。',
  groups: [{ id: 'setting', name: '地面' }, { id: 'body', name: '背・尾・脚' }, { id: 'face', name: '顔' }],
  keyframes: [{ time: 0, label: '開始' }, { time: 1.2, label: '尾の振れ' }, { time: .37 * 4.8, label: 'まばたきの頂点' }, { time: 4.8, label: '周期末' }],
  parts: [
    part('paper', 'setting', '地色', [18, 18], [paper('#ebdaba')]),
    part('ground', 'setting', '足元の影と草', [19, 25], [
      oval(400, 393, 211, 16, '#dfc7a2'), oval(376, 390, 152, 6, '#ceb093'),
      ...repeat(13, (i) => {
        const x = i < 7 ? 83 + i * 7 : 637 + (i - 7) * 9;
        return brush([x, 398 + i % 4 * 3], [[x - 3, 376, x + 1, 366 - i % 3 * 8, x - 9 + i % 5 * 5, 359 - i % 3 * 9]], '#a49b75', 1.65);
      }),
    ]),
    part('farLegs', 'body', '奥側の前脚と後脚', [26, 32], [
      ink([345, 264], [[360, 288, 349, 338, 361, 362], [371, 374, 368, 389, 347, 386],
        [325, 388, 315, 381, 322, 366], [336, 346, 321, 305, 316, 278]], '#b89471', sumi, 3),
      ink([493, 246], [[505, 277, 503, 307, 525, 335], [529, 344, 504, 361, 509, 379],
        [509, 393, 476, 391, 467, 383], [468, 365, 488, 344, 481, 334],
        [459, 311, 462, 277, 470, 247]], '#b89471', sumi, 3),
    ]),
    part('tail', 'body', '曲がる尾', [33, 42], [
      catTail(ink([508, 234], [[553, 223, 577, 177, 566, 136], [561, 104, add(533, mul('dx', .6)), add(75, 'dy'), add(540, 'dx'), add(56, 'dy')],
        [add(546, 'dx'), add(41, 'dy'), add(560, 'dx'), add(47, 'dy'), add(556, 'dx'), add(57, 'dy')],
        [add(547, 'dx'), add(64, 'dy'), 577, 90, 585, 131], [601, 186, 574, 242, 520, 257]], '#794945', sumi, 3.3)),
      catTail(brush([add(545, 'dx'), add(59, 'dy')], [[add(534, mul('dx', .7)), add(88, 'dy'), 574, 112, 574, 144], [580, 179, 554, 219, 523, 231]], '#b98261', 4)),
    ], { params: { swing: 1 }, paramLimits: { swing: [0, 1.7, .01] } }),
    part('body', 'body', '弧を描く背と胸', [43, 53], [
      ink([252, 249], [[257, 213, 287, 208, 335, sub(167, 'arch')], [376, sub(123, 'arch'), 424, sub(110, 'arch'), 469, sub(138, 'arch')],
        [513, 158, 546, 207, 539, 249], [536, 283, 514, 307, 491, 326], [483, 333, 483, 361, 481, 373],
        [490, 382, 480, 394, 464, 395], [444, 394, 435, 387, 440, 372], [441, 347, 443, 329, 431, 296],
        [389, 311, 357, 296, 332, 280], [327, 309, 317, 348, 311, 370], [323, 380, 309, 395, 288, 394],
        [264, 392, 262, 383, 270, 371], [278, 339, 267, 310, 257, 287], [247, 274, 249, 260, 252, 249]], light, sumi, 3.4),
      ink([329, sub(173, mul('arch', .9))], [[383, sub(123, 'arch'), 428, sub(116, 'arch'), 468, sub(139, 'arch')],
        [483, 159, 485, 187, 471, 214], [446, 222, 425, 210, 389, 231], [350, 255, 343, 210, 329, sub(173, mul('arch', .9))]], russet),
      ink([488, sub(153, mul('arch', .5))], [[530, 176, 548, 219, 534, 254], [521, 283, 498, 295, 480, 299],
        [513, 264, 481, 244, 494, 218], [503, 197, 499, 172, 488, sub(153, mul('arch', .5))]], '#70514a'),
    ], { params: { arch: 0 }, paramLimits: { arch: [-22, 23, 1] } }),
    part('coat', 'body', '毛並みと白い脚先', [54, 69], [
      ink([270, 358], [[287, 363, 290, 358, 313, 356], [311, 363, 310, 366, 311, 370],
        [323, 380, 309, 392, 288, 392], [265, 391, 263, 383, 271, 371], [273, 367, 271, 362, 270, 358]], cream),
      ink([441, 360], [[450, 358, 464, 360, 480, 355], [480, 366, 479, 370, 481, 373],
        [490, 382, 478, 392, 465, 393], [443, 392, 435, 387, 441, 374]], cream),
      ...repeat(26, (i) => {
        const x = 347 + i * 6;
        const y = sub(158 + 28 * (1 - Math.sin(i * .12)) + i * 11 % 39, mul('arch', .8));
        return brush([x, y], [[x + 3, add(y, 4), x + 9, add(y, 6), x + 12, add(y, 17)]],
          ['#8a5b48', '#bf8860', '#d3a376'][i % 3], 1.2);
      }),
      ...repeat(8, (i) => {
        const x = (i < 4 ? 280 : 450) + i % 4 * 7;
        return brush([x, 380], [[x - 1, 384, x - 4, 387, x - 2, 390]], '#8d6c55', 1.2);
      }),
    ], { params: { arch: 0 }, paramLimits: { arch: [-22, 23, 1] } }),
    part('head', 'face', '耳・額・頬の輪郭', [70, 79], [
      ink([243, 223], [[224, 203, 211, 169, 218, 157], [229, 158, 249, 175, 264, 189],
        [285, 178, 302, 183, 320, 187], [335, 171, 353, 158, 363, 159], [371, 181, 358, 200, 351, 222],
        [363, 245, 354, 268, 332, 282], [313, 303, 276, 305, 254, 283], [231, 278, 225, 253, 243, 223]], '#d5a578', sumi, 3.6),
      ink([222, 166], [[235, 174, 248, 190, 250, 209], [240, 204, 230, 194, 222, 166]], '#a66158'),
      ink([355, 169], [[343, 178, 334, 190, 332, 209], [343, 202, 352, 186, 355, 169]], '#a66158'),
      ink([243, 226], [[260, 209, 283, 212, 291, 238], [301, 213, 329, 211, 346, 234],
        [361, 260, 336, 288, 312, 292], [273, 305, 233, 274, 239, 248]], '#ecd1a6'),
      ...repeat(5, (i) => brush([271 + i * 9, 188], [[274 + i * 8, 196, 283 + i * 5, 199, 289 + i * 3, 215]], '#805347', 2.5)),
    ]),
    part('eyes', 'face', '目のまばたき', [80, 87], [265, 322].flatMap((x, i) => [
      catEye(x, 232 + i * 2, 16, 7.4, '#b7a959', sumi, 2.1, i ? .18 : -.17),
      catEye(x + 1, 232 + i * 2, 2.6, 6.6, '#362e24'),
      catEye(x + 3, 230.9 + i * 2, 1.4, 1.2, '#f4e6c3'),
    ]), { params: { blink: 1 }, paramLimits: { blink: [0, 1, .01] } }),
    part('muzzle', 'face', '鼻・口・左右のひげ', [88, 94], [
      ink([285, 250], [[289, 248, 302, 248, 306, 252], [303, 260, 296, 264, 294, 264], [289, 260, 284, 255, 285, 250]], '#82514a', sumi, 1.2),
      brush([272, 267], [[283, 274, 293, 268, 294, 262], [295, 269, 305, 275, 317, 268]], sumi, 2.2),
      ...[-1, 1].flatMap((sign) => repeat(5, (i) => brush([296 + sign * (20 + i % 2 * 3), 249 + i * 4],
        [[296 + sign * 43, 245 + i * 6, 296 + sign * 61, 239 + i * 9, 296 + sign * (82 + i * 4), 238 + i * 10]],
        '#655647', 1.25 + (i % 2) * .28))),
    ]),
  ],
});

function graph(y, domain, color, width, samples = 56) {
  return { kind: 'explicit', domain, elements: [{ geometry: { kind: 'explicit', y, samples }, style: style('none', color, width) }] };
}

const jumpParams = { params: { jump: 1 }, paramLimits: { jump: [.35, 1.28, .01] } };
const flight = (time) => ['max', 0, ['min', 1, div(sub(time, .27), .5)]];
const crouch = (time) => mul(smooth(div(sub(time, .1), .15)), sub(1, smooth(div(sub(time, .25), .09))));
const landing = (time) => mul(smooth(div(sub(time, .73), .06)), sub(1, smooth(div(sub(time, .8), .16))));
const lift = (position) => mul(-552, 'jump', position, sub(1, position));
const baseY = (position) => add(318, lift(position));
const centerX = (position) => add(249, mul(274, position));
const centerY = (time, position = flight(time)) => add(baseY(position), mul(12, crouch(time)), mul(10, landing(time)));
const stretch = sin(mul('pi', flight('phase')));
const pitch = mul(add(-.3, mul(.52, flight('phase'))), stretch);
const scaleX = add(1, mul(.13, stretch));
const scaleY = sub(1, mul(.12, crouch('phase')));
const frogParent = [mul(scaleX, cos(pitch)), mul(scaleX, sin(pitch)), mul(-1, scaleY, sin(pitch)), mul(scaleY, cos(pitch)), centerX(flight('phase')), centerY('phase')];
const frogBodyOptions = { ...jumpParams, parentExpressions: frogParent };
const trajectoryOptions = { params: { ...jumpParams.params, trail: 0 }, paramLimits: { ...jumpParams.paramLimits, trail: [0, 1, 1] } };

function trajectory(shape) {
  return { ...shape, visibleExpression: 'trail', provenance: '元作品の任意表示。軌道の表示スイッチを有効にすると描画する。' };
}

const olive = '#737e4c';
const frogDark = '#343d30';

function frogLimb(a, knee, tip, color, footSign = 1) {
  const [kx, ky] = knee;
  const [tx, ty] = tip;
  const limb = brush(a, [[add(a[0], mul(sub(kx, a[0]), .6)), a[1] - 6, sub(kx, 7), sub(ky, 6), kx, ky], [add(kx, 4), add(ky, 4), sub(tx, 11), sub(ty, 5), tx, ty]], frogDark, 21);
  limb.elements.push({ ...limb.elements[0], style: style('none', color, 16) });
  return [limb, ...repeat(4, (i) => {
    const dx = (11 + i * 5) * footSign;
    const dy = -2 + 5 * i;
    return brush([sub(tx, 5 * footSign), sub(ty, 2)], [[add(tx, dx * .62), sub(ty, 1), add(tx, dx * .84), add(ty, dy), add(tx, dx), add(ty, dy)]], frogDark, 2);
  })].map((shape) => {
    const parameterExpressions = Object.fromEntries(Object.entries({ stretch, crouch: crouch('phase') }).filter(([key]) => references(shape.elements, key)));
    return { ...shape, motion: ['time'], parameterExpressions };
  });
}

const frog = artwork({
  id: 'frog', title: '跳ねる蛙', subtitle: 'UKI-04 · 北斎漫画 初編「蛙」より', duration: 3.5, loop: false,
  description: '水辺で身を縮め、後ろ脚を伸ばして跳ぶ。局所の関節と描画重心の移動を観察できる。',
  groups: [{ id: 'setting', name: '水辺' }, { id: 'motion', name: '運動の補助線' }, { id: 'body', name: '胴と手足' }, { id: 'face', name: '顔と斑点' }],
  keyframes: [{ time: 0, label: '開始' }, { time: .1 * 3.5, label: '身を縮める' }, { time: .27 * 3.5, label: '離陸' }, { time: .52 * 3.5, label: '基準軌道の頂点' }, { time: .77 * 3.5, label: '着地' }, { time: .96 * 3.5, label: '姿勢補正の終了' }],
  parts: [
    part('paper', 'setting', '地色', [139, 139], [paper('#e8dfbf')]),
    part('water', 'setting', '池の波紋と水草', [140, 155], [
      ...repeat(12, (i) => {
        const lo = 30 + (i * 83) % 570;
        return { ...graph(add(371, mul(6.6, 'i'), mul('amplitude', sin(add(mul('frequency', 'x'), 'i')))), [lo, lo + 67 + i % 5 * 12], '#a6aa8a', 1.2, 27),
          name: `水面の波紋 ${i + 1}`, params: { i, amplitude: 1.8, frequency: .052 }, paramLimits: { i: [0, 11, 1], amplitude: [0, 10, .1], frequency: [0, .2, .001] } };
      }),
      ...[74, 135, 638, 702].flatMap((x, i) => repeat(6, (j) => {
        const d = j % 2 ? 1 : -1;
        const y = 370 - 25 * j + 8 * i;
        return ink([x + j * 2, 414], [[x - d * 6, y + 19, x + d * 19, y + 12, x + d * (27 + j), y],
          [x + d * 23, y + 17, x + d * 13, y + 38, x + j * 2, 414]], j % 2 ? '#8a9369' : '#667755');
      })),
      ...[[144, 399], [559, 402], [598, 420]].flatMap(([x, y], i) => [
        oval(x, y, 34 + i * 5, 9.5, '#8f9b6e', '#687853', 1.5, .05),
        line([x - 24, y], [x + 26, y + 4], '#b4b58c', 1.2),
      ]),
    ]),
    part('trajectory', 'motion', '跳躍軌道', [156, 161], [
      trajectory({ ...graph(baseY(div(sub('x', 249), 274)), [249, 523], '#88462f', 2.5), name: '基準放物線' }),
      trajectory({ kind: 'parametric', name: '姿勢補正後の描画重心', domain: [0, 1],
        elements: [{ geometry: { kind: 'parametric', x: centerX(flight('u')), y: centerY('u'), samples: 160 }, style: style('none', '#246864', 1.6) }] }),
    ], trajectoryOptions),
    part('shadow', 'motion', '着地面の影', [162, 165], [
      oval('shadowX', 379, add(89, mul('lift', .26)), add(9, mul('lift', .049)), '#c5c29e', 'none', 1, 0,
        { motion: ['time'], parameterExpressions: { lift: lift(flight('phase')), shadowX: add(centerX(flight('phase')), 6) } }),
    ], jumpParams),
    part('farLimbs', 'body', '奥側の前脚と後脚', [166, 172], [
      ...frogLimb([-45, -3], [sub(-103, mul(44, 'stretch')), 20], [sub(-60, mul(77, 'stretch')), sub(44, mul(30, 'stretch'))], '#596742', -1),
      ...frogLimb([49, -5], [add(67, mul(19, 'stretch')), 22], [add(83, mul(35, 'stretch')), sub(44, mul(12, 'stretch'))], '#636e4a'),
    ], frogBodyOptions),
    part('body', 'body', '胴体と喉の丸み', [173, 183], [
      ink([-90, 6], [[-97, -17, -68, -44, -29, -52], [8, -62, 11, -62, 30, -57], [41, -72, 62, -72, 77, -56],
        [93, -55, 112, -38, 107, -23], [102, -12, 84, -2, 65, 8], [48, 16, 32, 43, -5, 41],
        [-37, 45, -80, 34, -90, 6]], olive, frogDark, 3.4),
      ink([-65, 18], [[-19, 24, 27, 11, 51, -2], [66, -8, 92, -20, 105, -24], [101, -12, 80, 1, 65, 9],
        [45, 18, 26, 42, -8, 40], [-39, 41, -62, 32, -65, 18]], '#c4ae73'),
      brush([-80, -1], [[-63, -31, -29, -51, 24, -46]], '#a6a96d', 7),
    ], frogBodyOptions),
    part('frontLimbs', 'body', '手前の関節と四指', [184, 191], [
      ...frogLimb([-45, 8], [sub(-88, mul(42, 'stretch')), add(14, mul(17, 'crouch'))], [sub(-25, mul(110, 'stretch')), sub(45, mul(21, 'stretch'))], '#87935f', -1),
      ...frogLimb([46, -4], [add(38, mul(29, 'stretch')), 31], [add(69, mul(50, 'stretch')), sub(45, mul(13, 'stretch'))], '#9b9d62'),
      brush([-68, 9], [[-62, 17, -50, 22, -39, 13]], '#bdad73', 2.2),
    ], frogBodyOptions),
    part('face', 'face', '飛び出した眼と口', [192, 203], [
      oval(62, -53, 17, 14, '#92934e', frogDark, 2.8, .13), oval(66, -54, 10, 8.5, '#c8a65b', frogDark, 1.7),
      oval(68, -55, 8, 3.2, '#292e25', 'none', 1, -.17), oval(70, -57, 2.2, 1.5, '#e9d7a4'),
      oval(98, -34, 2.2, 1.6, frogDark), brush([51, -20], [[68, -21, 90, -24, 105, -27]], frogDark, 2.1),
      ...repeat(20, (i) => {
        const x = -64 + i * 5.2;
        const y = -22 + i * 17 % 28 - 11 * Math.sin(i * .19);
        return oval(x, y, 2.1 + i % 4, 1.3 + i % 3, ['#4d5f40', '#9d9960', '#56704b'][i % 3], 'none', 1, -.4);
      }),
    ], frogBodyOptions),
  ],
});

export const works = [cat, frog];
