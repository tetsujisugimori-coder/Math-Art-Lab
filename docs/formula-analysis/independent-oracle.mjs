import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const referenceFiles = {
  'geometry.mjs': '39557451c7ebc0b0db8cd867b6b6126d9347c504',
  'animals.mjs': 'f424392674e76354415b622d750a97a8fcedee5b',
};

function gitBlobHash(bytes) {
  return createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
}

function moduleUrl(source) {
  return 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
}

export async function originalWorks(directory = process.env.FORMULA_REFERENCE_DIR) {
  const sources = {};
  for (const [name, hash] of Object.entries(referenceFiles)) {
    const bytes = directory
      ? await readFile(join(directory, name))
      : execFileSync('git', ['cat-file', 'blob', hash]);
    if (gitBlobHash(bytes) !== hash) throw new Error('Reference blob mismatch: ' + name);
    sources[name] = bytes.toString();
  }
  return import(moduleUrl(sources['animals.mjs'].replace('./geometry.mjs', moduleUrl(sources['geometry.mjs']))));
}

function interpolate(point, next, fraction) {
  return [point[0] + (next[0] - point[0]) * fraction, point[1] + (next[1] - point[1]) * fraction];
}

// Cat head segment 1. Use three levels of linear interpolation over the old
// control polygon as an independent check of Bernstein polynomial evaluation.
export function catEar(fraction) {
  const vertices = [[243, 223], [224, 203], [211, 169], [218, 157]];
  const first = vertices.slice(0, -1).map((p, i) => interpolate(p, vertices[i + 1], fraction));
  const second = first.slice(0, -1).map((p, i) => interpolate(p, first[i + 1], fraction));
  return interpolate(second[0], second[1], fraction);
}

// Eye ellipse starts at angle zero. Its landmark at pi/2 can be computed from
// the rotated vertical axis alone. At normalized t=.37, cos(0)^46 equals one.
export function catEyeVerticalLandmark(peakBlink) {
  const ry = peakBlink ? 0.444 : 7.4;
  return [265 + ry * Math.sin(.17), 232 + ry * Math.cos(.17)];
}

// The rendered path's center at flight midpoint follows by completing the
// square in the trajectory and evaluating the pose angles at pi/2.
export function frogBodyStartAtApex() {
  const x = -90 * 1.13;
  const y = 6;
  const angle = -.04;
  return [386 + x * Math.cos(angle) - y * Math.sin(angle), 180 + x * Math.sin(angle) + y * Math.cos(angle)];
}

export const sourceBlobs = referenceFiles;
