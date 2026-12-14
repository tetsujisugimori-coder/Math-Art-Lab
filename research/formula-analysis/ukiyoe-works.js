import { makeWork } from './ukiyoe-common.js';
import { fuji, wave } from './ukiyoe-landscapes.js';
import { faces, dance, ghost } from './ukiyoe-people.js';

const group = (id, name, parts) => ({ id, name, parts: parts.split(' ') });

export const ukiyoeWorks = [
  makeWork(wave, {
    file: 'landscapes', section: '142-L221', rawViewBox: [-15, -12, 795, 490],
    groups: [
      group('setting', '空・遠景・沖', 'paper horizon distantFuji sea'),
      group('boats', '舟と漕ぎ手', 'farBoat nearBoat leftBoat'),
      group('wave-body', '大波', 'mainWave middleWave foamCrown foamFingers foamRibs spray'),
      group('foreground', '手前の波', 'foreground foregroundDetails spume'),
    ],
    locations: {
      horizon: '150-L154', distantFuji: '155-L162', sea: '163-L165', farBoat: '105-L121',
      mainWave: '167-L171', middleWave: '172-L178', nearBoat: '105-L121', foamCrown: '180-L184',
      foamFingers: '124-L140', foamRibs: '187-L193', leftBoat: '105-L121', foreground: '195-L201',
      foregroundDetails: '202-L206', spray: '207-L214', spume: '215-L220',
    },
    keyframes: [{ time: 0, label: '周期の始点' }, { time: 2.3, label: '半周期' }, { time: 4.6, label: '周期の終点' }],
  }),
  makeWork(fuji, {
    file: 'landscapes', section: '41-L98', rawViewBox: [-53, -10, 833, 495],
    groups: [
      group('sky', '空と雲', 'paper upperSky cloudBand cloudEdge cloudThread'),
      group('mountain', '富士の稜線と山肌', 'mountain mountainLight mountainShade ridges snow snowVeins'),
      group('forest', '樹海', 'forest trees'),
    ],
    locations: {
      upperSky: '49-L53', cloudBand: '54-L55', cloudEdge: '56-L57', cloudThread: '58-L62', mountain: '63-L65',
      mountainLight: '66-L69', mountainShade: '70-L75', ridges: '76-L82', snow: '83-L84', snowVeins: '85-L86',
      forest: '87-L90', trees: '91-L96',
    },
  }),
  makeWork(faces, {
    file: 'people', section: '17-L109',
    groups: [
      group('setting', '地色と着物', 'paper robe'), group('outline', '顔の輪郭と髪', 'neck face hair'),
      group('expression', '表情', 'brows eyes nose mouth'),
    ],
    locations: { robe: '27-L36', neck: '37-L43', face: '44-L51', hair: '52-L64', brows: '65-L77', eyes: '78-L86', nose: '87-L94', mouth: '95-L107' },
  }),
  makeWork(dance, {
    file: 'people', section: '142-L224',
    groups: [
      group('setting', '地色と踏み板', 'paper ground'), group('body', '足・衣装・身体', 'feet hem sleeves torso'), group('head', '横顔と菅笠', 'head'),
    ],
    locations: { ground: '151-L153', feet: '154-L166', hem: '167-L184', sleeves: '185-L192', torso: '193-L204', head: '205-L222' },
    keyframes: [{ time: 0, label: '周期の始点' }, { time: 2.8, label: '半周期' }, { time: 5.6, label: '周期の終点' }],
  }),
  makeWork(ghost, {
    file: 'people', section: '236-L325',
    groups: [
      group('night', '夜の地色と月', 'paper night'), group('skull', '肩・頭蓋・顎', 'neck skull sockets jaw'), group('net', '蚊帳と手', 'net hands'),
    ],
    locations: { night: '244-L251', neck: '252-L261', skull: '262-L273', sockets: '274-L284', jaw: '285-L303', net: '304-L312', hands: '313-L323' },
    keyframes: [{ time: 0, label: '周期の始点' }, { time: 2.75, label: '顎の開きが最大' }, { time: 5.5, label: '周期の終点' }],
  }),
];
