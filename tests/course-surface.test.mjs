import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import * as T from '../dist/vendor/three.module.min.js';
import { makeTrack, tracks } from '../dist/tracks.js';
import * as detail from '../dist/track-shrub.js';

for (const { id, name } of tracks) {
  test(name + ' · elevations, camber, shoulders and slope orientation', () => {
    const track = makeTrack(T, id, 'geometry');
    assert.deepEqual(track.sample(track.length), track.spawn);
    assert.equal(track.sample(-2).y, 0);
    assert.equal(track.sample(2).y, 0);
    let peak = 0, steepest = 0, maxBank = 0;
    for (let i = 0; i < 1600; i++) {
      const p = track.sample(track.length * i / 1600);
      peak = Math.max(peak, p.y);
      maxBank = Math.max(maxBank, Math.abs(p.bank));
      for (const offset of [-9, 0, 9]) {
        const x = p.x + p.nx * offset, z = p.z + p.nz * offset;
        const y = track.heightAt(x, z);
        assert(Math.abs(y - p.y - offset * p.bank) < .001, 'surface and tyre contact within 1 mm');
        const up = track.slopeAt(x, z, p.heading);
        const backwards = track.slopeAt(x, z, p.heading + Math.PI);
        steepest = Math.max(steepest, Math.abs(up.pitch));
        assert(Math.abs(up.pitch + backwards.pitch) < 1e-6);
        assert(Math.abs(up.roll + backwards.roll) < 1e-6);
        assert(Math.abs(Math.tan(up.roll) / Math.cos(up.pitch) - p.bank) < .0002);
        if (offset === 0) {
          const secant = (track.sample(p.s + 2).y - track.sample(p.s - 2).y) / 4;
          assert(Math.abs(secant - Math.tan(up.pitch)) < .001);
        }
      }
    }
    if (id === 'ardennes') assert(peak > 30 && peak < 31);
    else assert(peak > 12 && peak < 21);
    assert(maxBank > .02 && maxBank < .045);
    assert(steepest > .05 && steepest < .11);
  });
}

test('trackside detail · packed meshes decode into bounded indexed triangles', async () => {
  for (const build of Object.values(detail)) {
    const mesh = build(T);
    const { position, uv, normal } = mesh.attributes;
    assert.equal(position.count, uv.count);
    assert.equal(position.count, normal.count);
    assert(position.count > 0 && mesh.index.count % 3 === 0);
    assert(mesh.index.array.every(n => n < position.count));
    for (const attribute of [position, uv, normal]) assert(attribute.array.every(Number.isFinite));
    assert(!mesh.boundingBox.isEmpty());
    mesh.dispose();
  }
  for (const filename of ['track-lichen.jpg', 'track-blade.webp', 'track-shrub.webp']) {
    await access(new URL('../dist/' + filename, import.meta.url));
  }
});
