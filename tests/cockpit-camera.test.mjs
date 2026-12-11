import test from 'node:test';
import assert from 'node:assert/strict';
import {CockpitCamera} from '../dist/cockpit-camera.js';

const flat = {pitch:0, roll:0}, hill = {pitch:.07, roll:-.04};
const close = (a,b) => assert(Math.abs(a-b) < 1e-9, a+' vs '+b);

test('cockpit starts on the grade, freezes on pause and forgets impacts on recovery', () => {
  const rig = new CockpitCamera();
  rig.update(1/60, hill, .01, -.01);
  close(rig.pitch, .08); close(rig.roll, -.05);
  close(rig.gazePitch, .0755); close(rig.gazeRoll, -.0255);
  rig.update(1/60, flat, 0, 0, 1);
  const before = {...rig};
  rig.update(0, hill, -.01, .014, 0);
  assert.deepEqual({...rig}, before);
  rig.reset();
  rig.update(1/60, flat, 0, 0);
  close(rig.gazePitch, 0); close(rig.gazeRoll, 0);
});

test('load and bank are damped, not removed; same response at 30, 60 and 120 Hz', () => {
  for (const fps of [30,60,120]) {
    const rig = new CockpitCamera();
    rig.update(0, flat, 0, 0);
    for (let i = 0; i < fps/10; ++i) rig.update(1/fps, hill, -.01, .016);
    const response = 1-Math.exp(-1.8);
    close(rig.pitch, .06 * response); close(rig.roll, -.024 * response);
    close(rig.gazePitch, .0645 * response); close(rig.gazeRoll, -.0112 * response);
  }
});

test('contact causes a small, short nod with no oscillation or displacement', () => {
  for (const fps of [30,60,120]) {
    const rig = new CockpitCamera();
    rig.update(0, flat, 0, 0);
    let peak = 0;
    for (let i=0; i<fps; ++i) {
      rig.update(1/fps, flat, 0, 0, Math.exp(-8*i/fps));
      assert(rig.gazePitch <= 0 && rig.gazePitch >= -.004);
      close(rig.pitch, 0); close(rig.roll, 0);
      peak = Math.max(peak, -rig.gazePitch);
    }
    assert(peak > .001 && Math.abs(rig.gazePitch) < .00001);
    rig.update(1, flat, 0, 0, 10);
    assert(rig.gazePitch >= -.004);
  }
});
