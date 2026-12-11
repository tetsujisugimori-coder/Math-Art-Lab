import assert from 'node:assert/strict';
import test from 'node:test';
import { frameData, materials, newProject, readProject, shapeIdentity, solveLeg, validateProject } from './scene.mjs';

test('print effects and atmospheric controls preserve original formula geometry', () => {
  for (const work of ['fuji','wave']) {
    const base=newProject(work);
    const reference=shapeIdentity(frameData(base,'print',3.5,false));
    for (const key of Object.keys(materials)) {
      const variant={...base,print:{[key]:.8}};
      assert.equal(shapeIdentity(frameData(variant,'print',3.5)),reference);
    }
    assert.equal(shapeIdentity(frameData({...base,mood:'night',sky:'rain',camera:'pan'},'cinema',6)),reference);
    assert.ok(shapeIdentity(frameData({...base,shapeMotion:true,timing:'linear'},'cinema',3)) !== reference, work + ' geometry opt-in');
  }
});

test('inverse kinematics preserves both link lengths and limits unreachable goals', () => {
  for (const target of [[81,32],[-150,20],[0,0],[21,-35],[52,48]]) {
    for (const turn of [-1,1]) {
      const {knee,foot}=solveLeg([0,0],target,48,52,turn);
      assert.ok(Math.abs(Math.hypot(...knee)-48)<1e-8);
      assert.ok(Math.abs(Math.hypot(foot[0]-knee[0],foot[1]-knee[1])-52)<1e-8);
      assert.ok(Math.hypot(...foot)<=100);
    }
  }
});

test('same project and time reproduce sampled layers; moving character frame differs', () => {
  for (const work of ['frog','cat','ghost']) {
    const project={...newProject(work),overlay:true,timing:'linear'};
    const a=frameData(project,'character',3);
    const b=frameData(validateProject(project),'character',3);
    assert.deepEqual(a,b);
    assert.notEqual(shapeIdentity(a),shapeIdentity(frameData(project,'character',0,false)));
    assert.equal(JSON.stringify(JSON.parse(JSON.stringify(a))),JSON.stringify(a));
  }
});

test('bounded bad configuration and limited legacy projection with no mutation', () => {
  assert.throws(()=>validateProject({...newProject(), seed:-4}),RangeError);
  assert.throws(()=>validateProject({...newProject(), print:{wear:4}}),RangeError);
  const legacy={version:'ukiyoe-comparison/1',work:'frog',detail:3,duration:7,tracks:[{...newProject()}]};
  const copy=structuredClone(legacy);
  assert.equal(readProject(legacy).project.level,3);
  assert.equal(readProject(legacy).legacy,true);
  assert.deepEqual(legacy,copy);
});
