import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {makeMotionFX} from '../dist/motion-fx.js';

const car=Object.freeze({x:0,z:0,heading:0,ax:-20,ay:15,brake:1,speed:30,slip:0});
const road={heightAt:()=>0};
test('normal road is clean, skids fade, dust needs loose surface, no leaks',()=>{
  const scene=new T.Scene(),fx=makeMotionFX(T,scene),[marks,dust]=scene.children;
  const pose=fx.update(.05,car,road);
  assert.ok(pose.pitch<0 && pose.roll>0);
  assert.ok(!marks.visible && !dust.visible);
  for(let i=0;i<600;i++)fx.update(.05,{...car,z:-i,slip:1},road);
  assert.ok(marks.visible && !dust.visible);
  assert.equal(marks.geometry.attributes.position.count,1280);
  assert.ok(marks.geometry.attributes.color.getW(0)>0);
  fx.update(.05,car,road,'gravel');
  assert.ok(dust.visible);
  for(let i=0;i<180;i++)fx.update(.05,car,road);
  assert.ok(!marks.visible && !dust.visible);
  fx.reset();
  assert.deepEqual(pose,{pitch:0,roll:0});
  fx.dispose();assert.equal(scene.children.length,0);
});
test('touch quality omits dust and teleports cannot bridge trails',()=>{
  const scene=new T.Scene(),fx=makeMotionFX(T,scene,true);
  const [marks]=scene.children;
  assert.equal(scene.children.length,1);
  const s={...car,slip:1};
  fx.update(.05,s,road);
  fx.update(.05,{...s,z:90},road);
  assert.equal(marks.visible,false);
  fx.update(.05,{...s,z:91},road);
  assert.equal(marks.visible,true);
  fx.reset();assert.equal(marks.visible,false);
  fx.dispose();
});
