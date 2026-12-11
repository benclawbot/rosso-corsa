import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {makeCar} from '../dist/car.js';
import {makeVehicleSun} from '../dist/vehicle-sun.js';

// Use the actual chassis and Three shader chunks, but record the depth draw
// instead of requiring a GPU on CI. The visual harness compiles these shaders.
function rig(mobile) {
  const model=makeCar(T);
  const scene=new T.Scene();
  const floor=new T.Mesh(new T.PlaneGeometry(32,32),new T.MeshStandardMaterial());
  floor.receiveShadow=true;scene.add(floor);
  const output={name:'outer target'};
  let target=output;
  const draws=[];
  const mock={
    getRenderTarget:()=>target,
    setRenderTarget:next=>{target=next;},
    render(near,camera){
      assert(camera.isOrthographicCamera);
      assert.equal(near.children.length,5,'one merged chassis and four tire casters');
      assert(near.children[0].geometry.attributes.position.count>1000);
      assert.equal(target.width,mobile?512:768);
      assert.equal(target.depthTexture.compareFunction,T.LessEqualCompare);
      draws.push(target);
    }
  };
  const local=makeVehicleSun(T,mock,mobile);
  const sunlight=new T.Vector3(-.48,.71,.52);
  function refresh(force=false) {
    model.root.updateMatrixWorld(true);
    local.update(model,scene,sunlight,force);
    assert.equal(target,output,'restores outer render target');
  }
  refresh();
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,
    fragmentShader:T.ShaderLib.standard.fragmentShader};
  floor.material.onBeforeCompile(shader,mock);
  return {model,draws,refresh,shader};
}

for(const mobile of [true,false])test('car-space sun cache follows translation and invalidates for pose '+(mobile?'phone':'desktop'),()=>{
  const {model,draws,refresh,shader}=rig(mobile);
  assert.equal(draws.length,1);
  assert.equal(shader.uniforms.rcSun.value,draws[0].depthTexture);
  assert.match(shader.fragmentShader,/directLight.color \*= rcVisibility\(/);
  assert.match(shader.vertexShader,/rcProjection \* worldPosition/);
  model.root.traverse(o=>{if(o.isMesh)assert(!o.castShadow,'no car in static shadow map');});
  const project=()=>new T.Vector3(0,.55,0).applyMatrix4(model.root.matrixWorld)
    .applyMatrix4(shader.uniforms.rcProjection.value);
  const before=project();
  assert(Math.abs(before.x-.5)<1e-6&&Math.abs(before.y-.5)<1e-6);
  model.root.position.set(121.5,4.25,-732);
  refresh();
  assert.equal(draws.length,1,'translation does not regenerate car shadow');
  assert(project().distanceTo(before)<1e-6,'receiver projection must follow the car');
  model.root.rotation.set(.046,.3,.07,'YXZ');
  refresh();
  assert.equal(draws.length,2,'changed grade or heading regenerates shadow');
  model.wheels[0].steer.rotation.y=.3;
  refresh();
  assert.equal(draws.length,3,'steering changes the footprint');
  refresh();
  assert.equal(draws.length,3,'stable pose retains existing depth');
  refresh(true);
  assert.equal(draws.length,4,'forced redraw on change of environment');
  assert(draws.every(t=>t===draws[0]),'recycles the GPU target');
});
