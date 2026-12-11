import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import { makeCar } from '../dist/car.js';

const car = makeCar(T);
car.root.updateMatrixWorld(true);
const cast = (position, direction) => new T.Raycaster(
  new T.Vector3(...position), new T.Vector3(...direction)
).intersectObject(car.root, true);

test('Car batches retain valid indices, UVs and normals within the live mesh budget', () => {
  let vertices = 0, triangles = 0;
  car.root.traverse(node => {
    if (!node.isMesh) return;
    const { attributes, index } = node.geometry;
    const n = attributes.position.count;
    for (const name of ['position', 'uv', 'normal']) {
      const attribute = attributes[name];
      assert.equal(attribute.count, n);
      assert.ok(attribute.array.every(Number.isFinite));
    }
    if (index) assert.ok(index.array.every(i => i < n));
    vertices += n;
    triangles += (index?.count ?? n) / 3;
  });
  assert.ok(triangles <= 125000, 'triangle budget exceeded');
  assert.ok(vertices < triangles * 1.25, 'batching lost vertex reuse');
});

test('At rest each tire meets the road, and the suspension pivots at the hub', () => {
  for (const wheel of car.wheels) {
    const bounds = new T.Box3().setFromObject(wheel.steer, true);
    assert.ok(Math.abs(bounds.min.y) < 0.0001);
    assert.ok(Math.abs(wheel.radius - wheel.steer.position.y) < 0.0001);
    assert.ok(Math.abs(bounds.max.y - 2 * wheel.radius) < 0.0001);
  }
});

for (const side of [-1, 1]) {
  test('Recessed ducts and sealed valance on side ' + side, () => {
    const d = (y,z) => cast([2 * side,y,z], [-side,0,0])[0]?.distance;
    assert.ok(d(.54,.53) - d(.56,.61) > .08);
    assert.ok(d(.274,.6) - d(.56,.61) > .08);
    assert.ok(d(.596,1.683) - d(.596,1.73) > .03);
    for (const y of [.27,.32,.4,.52]) assert.ok(d(y,2.06) < 1.08);
  });
  test('Inner brake lamp sits behind its clear lens on side ' + side, () => {
    const hits = cast([side * .568, .62, 3], [0,0,-1]);
    assert.equal(hits[0].object.material.transparent, true);
    assert.equal(hits[1].object.material, car.brakeLights);
    assert.ok(hits[1].distance - hits[0].distance > 0);
  });
}

test('RPM and speed move two independent needles without steering the wheel', () => {
  const angles = () => car.root.children.map(o => o.rotation.z);
  const changes = (a,b) => a.flatMap((v,i) => v !== b[i] ? [i] : []);
  const initial = angles();
  car.setDials(7200,0);
  const revved = angles();
  car.setDials(7200,161);
  const moving = angles();
  const rpm = changes(initial,revved), speed = changes(revved,moving);
  assert.equal(rpm.length, 1);
  assert.equal(speed.length, 1);
  assert.notEqual(rpm[0], speed[0]);
  assert.equal(car.steeringWheel.rotation.z, 0);
  car.setDials(950,0);
});
