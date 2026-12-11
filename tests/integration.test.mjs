import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {tracks,makeTrack} from '../dist/tracks.js';
import {makeCar} from '../dist/car.js';
import {CarPhysics} from '../dist/physics.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
for(const profile of tracks){
 test(profile.name+' · closed geometry, usable braking zones and clean full lap',()=>{
  const c=makeTrack(T,profile.id,'geometry');
  assert(c.length>2900&&c.length<4300);
  const st=c.sample(c.length-19),car=new CarPhysics();
  car.reset(st.x,st.z,st.heading);
  let travelled=0, maxOffset=0,s0=c.nearest(car.x,car.z).s;
  for(let i=0;i<36000&&travelled<c.length+30;i++){
   const p=c.nearest(car.x,car.z);let bend=0;
   for(let j=6;j<=95;j+=6){const a=c.sample(p.s+j),b=c.sample(p.s+j+10);bend=Math.max(bend,Math.abs(angle(a.heading,b.heading))/10);}
   const speed= Math.min(34,Math.sqrt(7.9/Math.max(.0004,bend)));
   const target=c.sample(p.s+clamp(6+car.speed*.43,7,21));
   const direction=Math.atan2(target.x-car.x,-(target.z-car.z));
   const error=speed-car.speed;
   car.step(1/120,{steer:clamp(angle(car.heading,direction)*3.4,-1,1),throttle:clamp(error*.24,0,1),brake:clamp(-error*.20,0,1),ABS:true,TC:true});
   const n=c.nearest(car.x,car.z),ds=n.s-s0;travelled+=ds>c.length/2?ds-c.length:ds<-c.length/2?ds+c.length:ds;s0=n.s;
   maxOffset=Math.max(maxOffset,n.distance);
  }
  assert(travelled>=c.length+20, 'Scripted input must be able to complete a lap');
  assert(maxOffset<(c.barrierHalfWidth??10)-1,'The car stayed within the bars');
 });
}
test('Original model has valid three-axis geometry, visible F40 footprint and independent wheel pivots',()=>{
 const m=makeCar(T);m.root.updateMatrixWorld(true);const size=new T.Box3().setFromObject(m.root).getSize(new T.Vector3());
 assert(size.x>1.85&&size.x<2.35);assert(size.y>1&&size.y<1.4);assert(size.z>4.2&&size.z<4.7);
 assert.equal(m.wheels.length,4);assert.equal(m.wheels.filter(w=>w.front).length,2);
 for(const o of m.wheels)assert(o.spin?.isObject3D&&o.steer?.isObject3D);
 m.root.traverse(n=>{if(n.isMesh){assert(n.material);assert(n.geometry?.attributes?.position?.count>2);}});
});
