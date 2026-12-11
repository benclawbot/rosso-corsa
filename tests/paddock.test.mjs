import {test} from 'node:test';
import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import * as T from '../dist/vendor/three.module.min.js';
import {makePaddock} from '../dist/paddock.js';
import {makeCar} from '../dist/car.js';
test('reference framing contains original F40 and an unobstructed camera',()=>{
 const p=makePaddock(T),c=makeCar(T),[x,y,z]=p.camera.position;
 const cam=new T.PerspectiveCamera(p.camera.fov,2.08,.07,2800);cam.position.set(x,y,z);cam.lookAt(...p.camera.target);cam.updateMatrixWorld();c.root.updateMatrixWorld();
 const box=new T.Box3().setFromObject(c.root),rear=new T.Vector3(0,.65,box.max.z).project(cam);
 assert(Math.abs(rear.x)<.65&&Math.abs(rear.y)<.85);assert(box.max.z<z-3);
 assert(p.parts.length>=170);assert(p.parts.some(m=>m.material.isMeshPhysicalMaterial&&m.material.transparent));
});
test('paddock redistributable surface maps are installed locally and not bloated',()=>{
 let bytes=0;
 for(const x of ['floor-color','floor-normal','floor-arm','wall-color','wall-normal']){
  const f=statSync(new URL('../dist/paddock/'+x+'.webp',import.meta.url));assert(f.size>1000);bytes+=f.size;
 }
 assert(bytes<1400000);
});
