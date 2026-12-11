import test from 'node:test';
import assert from 'node:assert/strict';
import { CarPhysics } from '../dist/physics.js';

function run(c,sec,input={},surface='asphalt',hz=60){
  for(let i=0;i<sec*hz;i++)c.step(1/hz,input,surface);
  return c;
}
const drive={throttle:1};
test('launch, boost, shift and terminal speed',()=>{
  const c=run(new CarPhysics(),4.1,drive);
  assert.ok(c.speed*3.6>98 && c.speed*3.6<104 && c.boost>.7);
  assert.equal(c.gear,2);
  run(c,45,drive);
  assert.equal(c.gear,5);
  assert.ok(c.speed*3.6>310 && c.speed*3.6<330);
  assert.equal(c.x,0);
});
test('braking does not reverse; less grip in wet',()=>{
  const stop = surface=>{
    const c=new CarPhysics();c.vz=-100/3.6;
    run(c,7,{brake:1},surface);
    assert.equal(c.speed,0);
    return -c.z;
  };
  const d=stop('asphalt');
  assert.ok(d>32 && d<40 && stop('wet')>d && stop('grass')>d);
});
test('positive input moves right, mirrored input moves left; TC catches spin',()=>{
  const a=run(new CarPhysics(),6,{...drive,steer:.25});
  const b=run(new CarPhysics(),6,{...drive,steer:-.25});
  assert.ok(a.x>0 && a.heading>0 && a.heading<1.6 && a.speed>30);
  assert.equal(a.x,-b.x);
  assert.equal(a.z,b.z);
});
test('impact resolves penetration without trapping a retreating vehicle',()=>{
  const c=new CarPhysics();c.vx=3;c.vz=-20;
  assert.equal(c.collide(0,1,2),20);
  assert.equal(c.z,2);assert.ok(c.vz>0 && c.speed<5 && c.impact===1);
  assert.equal(c.collide(0,1,0),0);
  run(c,1);
  assert.ok(c.impact<.001);
});
test('manual shifts are edge-triggered; reset clears motion',()=>{
  const c=run(new CarPhysics(),1,{automatic:false,shiftUp:true});
  assert.equal(c.gear,2);
  c.reset(2,3,Math.PI/2);
  run(c,1,drive);
  assert.ok(c.x>4 && Math.abs(c.z-3)<.001);
  c.reset();
  assert.deepEqual(c,new CarPhysics());
  run(c,1,{reverse:true});assert.ok(c.z>0);
});
test('substepping preserves trajectories across common frame rates',()=>{
  const a=run(new CarPhysics(),7,{...drive,steer:.2},'asphalt',30);
  const b=run(new CarPhysics(),7,{...drive,steer:.2},'asphalt',60);
  assert.equal(a.z,b.z);
});
test('aggressive unassisted driving on changing surfaces stays finite',()=>{
  const c=new CarPhysics();
  for(let i=0;i<3000;i++){
    c.step(1/30,{throttle:1,steer:Math.sin(i*.039),brake:i%140>122?1:0,ABS:false,TC:false},['kerb','gravel','asphalt','wet'][Math.floor(i/300)%4]);
    assert.ok(Number.isFinite(c.x+c.z+c.heading) && c.speed<95 && c.slip>=0 && c.slip<=1);
  }
});
