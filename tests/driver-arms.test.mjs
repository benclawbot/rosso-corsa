import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {makeCar} from '../dist/car.js';

const car=makeCar(T),wheel=car.steeringWheel;
const left=car.root.getObjectByName('driver-left');
const right=car.root.getObjectByName('driver-right');

test('Both cuffs and sleeves share a closed, outward-facing manifold',()=>{
  assert.equal(left.geometry,right.geometry);
  assert.equal(left.material.side,T.FrontSide);
  const {attributes:{position},index}=left.geometry;
  const edges=new Map(),a=new T.Vector3(),b=a.clone(),c=a.clone(),normal=a.clone();
  let volume=0;
  for(let i=0;i<index.count;i+=3){
    const tri=Array.from(index.array.subarray(i,i+3));
    for(let j=0;j<3;j++){
      const u=tri[j],v=tri[(j+1)%3];
      const key=Math.min(u,v)*position.count+Math.max(u,v);
      const edge=edges.get(key)??{count:0,winding:0};
      edge.count++;
      edge.winding+=Math.sign(v-u);
      edges.set(key,edge);
    }
    a.fromBufferAttribute(position,tri[0]);
    b.fromBufferAttribute(position,tri[1]).sub(a);
    c.fromBufferAttribute(position,tri[2]).sub(a);
    normal.crossVectors(b,c);
    assert(normal.lengthSq()>1e-16,'degenerate face');
    volume+=a.dot(normal)/6;
  }
  assert(volume>0,'inside-out sleeve');
  for(const {count,winding} of edges.values()){
    assert.equal(count,2,'hole or overlapping face');
    assert.equal(winding,0,'inconsistent winding');
  }
});

test('All eight curled fingers wrap the rim and turn in the same rigid group',()=>{
  const fingers=wheel.getObjectByName('driver-fingers');
  assert.equal(fingers.parent,wheel);
  const p=new T.Vector3(),pos=fingers.geometry.attributes.position;
  for(const side of [-1,1])for(let finger=0;finger<4;finger++){
    const y=.058-finger*.022;
    let contacts=0;
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i);
      if(side*p.x<.12||Math.abs(p.y-y)>.009)continue;
      if(Math.hypot(Math.hypot(p.x,p.y)-.16,p.z)<.0168)contacts++;
    }
    assert(contacts>=3,'finger detached from rim');
  }
});

test('At every degree through full lock, wrists stay in the glove and elbows stay off screen',()=>{
  const p=new T.Vector3(),eye=new T.Vector3(-.36,1.03,-.09);
  const inverse=new T.Matrix4(),c=Math.cos(.12),s=Math.sin(.12);
  for(let step=-84;step<=84;step++){
    wheel.rotation.z=step*1.45/84;
    car.poseDriver();
    car.root.updateMatrixWorld(true);
    inverse.copy(wheel.matrixWorld).invert();
    for(const [arm,side] of [[left,-1],[right,1]]){
      const pos=arm.geometry.attributes.position;
      const shoulder=new T.Vector3(side*.193,.032,.455).add(wheel.position);
      const elbow=p.set(0,0,.31).applyMatrix4(arm.matrixWorld);
      assert(Math.abs(elbow.distanceTo(shoulder)-.276)<1e-6,'upper arm stretched');
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).applyMatrix4(arm.matrixWorld);
        const depth=eye.z-p.z,drop=eye.y-p.y;
        // 70 mm near plane plus head-pitch margin; 68° max vertical FoV.
        assert(depth*.998-.065*drop>.07,'near-plane intersection');
        if(pos.getZ(i)>.25)assert(drop>depth*.85,'visible elbow end');
        if(pos.getZ(i)<.01){
          p.applyMatrix4(inverse);
          const x=side*p.x-.158,y=p.y-.016;
          const radiusSq=((x*c+y*s)/.038)**2+((y*c-x*s)/.057)**2+((p.z-.009)/.038)**2;
          assert(radiusSq<1,'exposed wrist cap outside the glove');
        }
      }
    }
  }
});
