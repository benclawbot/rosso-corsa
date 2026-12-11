import test from 'node:test';
import assert from 'node:assert/strict';
import {ChaseCamera,chaseAimY} from '../dist/chase-camera.js';
test('smooths only trailing heading, follows angle wraps and snaps on a camera cut',()=>{
 const c=new ChaseCamera();
 assert.equal(c.update(0,3.11,0,2.81,1/60).cut,true);
 const follow=c.update(0,-3.11,64,2.81,1/60);
 assert.equal(follow.cut,false);
 assert(Math.abs(follow.yaw+3.11)<.07);
 assert.equal(c.update(3,2.13,64,2.81,1/60).yaw,2.13);
 assert.equal(c.update(3,2.13,64,2.0,1/60).cut,true);
 assert.equal(c.update(3,2.13,64,2.0,1/60).cut,false);
});
test('speed adds only a subtle move and lens change in either trailing view',()=>{
 for(const i of [0,3]){
   const c=new ChaseCamera(),low=c.update(i,0,0,2.81,1/60),high=c.update(i,0,500,2.81,1/60);
   assert(high.back-low.back<.2);
   assert(high.fov-low.fov<.6);
 }
});
test('vertical aim places a selected reference at the desired screen height',()=>{
 const ox=2.0,oy=.57,depth=6.2,aim=7,fov=54,position=.68;
 const y=chaseAimY(ox,oy,depth,aim,fov,position);
 const angle=Math.atan2(oy-ox,depth)-Math.atan2(y-ox,aim);
 const actual=.5-Math.tan(angle)/(2*Math.tan(fov*Math.PI/360));
 assert(Math.abs(position-actual)<1e-10);
});
