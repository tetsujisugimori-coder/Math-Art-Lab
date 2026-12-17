import test from 'node:test';
import assert from 'node:assert/strict';
import {studyCase} from '../../research/formula-analysis/phase7-proof-lab.js';
import {readRendering} from '../../research/formula-analysis/phase6-observation.js';

test('integer-aligned sampling misses the sine extrema, which the finite range does not certify', () => {
  const study = studyCase('wave');
  assert.equal(study.finite.count, 97);
  assert.ok(Math.abs(study.finite.max) < 1e-12);
  assert.match(study.proof, /最大 1、最小 −1/);
  assert.match(studyCase('wave', {k: 1, a: .25}).proof, /境界判定保留/);
  assert.ok(studyCase('wave', {k: 59, placement: 'midpoint'}).finite.max > .98);
});

test('narrow peak, cusp, bounded interval and true pole are distinguished', () => {
  const peak = studyCase('peak', {count: 11});
  assert.equal(peak.finite.max, 0);
  assert.equal(peak.adaptive.length, 11);
  assert.match(peak.proof, /最大は 1/);
  assert.match(studyCase('corner').proof, /微分は存在しません/);
  assert.match(studyCase('pole').bounds, /保証できません/);
  assert.match(studyCase('pole', {a: .6, b: 1}).proof, /単調減少/);
  assert.equal(studyCase('pole').vertices.filter(({start})=>start).length, 2);
  assert.throws(() => studyCase('quadratic', {a: 2, b: 2}), RangeError);
  assert.throws(() => studyCase('wave', {k: 1.5}), RangeError);
});

test('an off-center rendering mismatch fails the entire observed sample set', () => {
  const stamp = {artwork: 'cat', model: 'phase7', generation: 2, drawingTime: 1, equationTime: 1};
  const renderer = 'webgl-svg';
  const samples = Array.from({length: 9}, (_, n) => ({xy: [n, n], rgba: [1,2,3,4], webgl: [1,2,3,4]}));
  const receipt = {stamp, renderer, raster: {route: renderer, ...samples[4], samples}};
  assert.equal(readRendering(receipt, stamp).sampleCount, 9);
  assert.equal(readRendering(receipt, stamp).pixelMatch, true);
  samples[7].webgl[1] = 20;
  assert.equal(readRendering(receipt, stamp).pixelError, 18);
  assert.equal(readRendering(receipt, stamp).pixelMatch, false);
  assert.equal(readRendering(receipt, {...stamp, generation: 3}).valid, false);
});
