import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {tracks,makeTrack} from '../dist/tracks.js';
import {CarPhysics} from '../dist/physics.js';
import {DriverAssist} from '../dist/driver-assist.js';
import {resolveGuardrails} from '../dist/guardrails.js';
const dt=1/120;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

test('Clutch flares, takes load and couples without idling at one pitch',()=>{
  const car=new CarPhysics(),samples=[];
  for(let i=0;i<240;i++){
    car.step(dt,{throttle:1});
    if((i+1)%24===0)samples.push(car.rpm);
  }
  assert.ok(samples[1]>3300&&samples[6]<samples[1]-400&&samples[9]>samples[6]+800);
});
test('Road grade acts on a rolling car; crossfall pulls downhill; the foot brake holds',()=>{
  function coast(pitch=0,roll=0,brake=0){
    const car=new CarPhysics();car.speed=20;car.vz=-20;
    for(let i=0;i<360;i++)car.step(dt,{brake},'asphalt',{pitch,roll});
    return car;
  }
  const up=coast(.06),flat=coast(),down=coast(-.06);
  assert.ok(up.speed+1<flat.speed&&flat.speed+1<down.speed);
  assert.ok(coast(0,.035).x<-.1&&coast(0,-.035).x>.1);
  assert.equal(coast(-.065,.03,1).speed,0);
});
test('Stability braking requires both Assisted mode and explicit corner assist; it cannot steer to a target',()=>{
  const driver=new DriverAssist(),state={speed:36};
  assert.equal(driver.update(dt,{},state,null,'sport').stability,false);
  assert.equal(driver.update(dt,{},state,null,'sim').stability,undefined);
  assert.equal(driver.update(dt,{},state,null,'easy').stability,false);
  assert.equal(driver.update(dt,{cornerAssist:true},state,null,'sport').stability,false);
  const control=driver.update(dt,{cornerAssist:true},state,null,'easy');
  assert.equal(control.stability,true);assert.equal(control.steer,0);
  function upset(stability,yawRate){
    const car=new CarPhysics();Object.assign(car,{speed:36,vz:-36,yawRate});
    car.step(dt,{stability});
    return car;
  }
  const a=upset(true,.6),b=upset(false,.6);
  assert.ok(a.yawRate>0&&a.yawRate<b.yawRate&&a.speed<b.speed);
  assert.equal(a.yawRate,-upset(true,-.6).yawRate);
  assert.equal(upset(true,0).yawRate,0);
});
for(const {id} of tracks){
  const track=makeTrack(T,id,'geometry');
  test(id+' · both rails contain the whole vehicle at speed, including swept approaches and spins',()=>{
    const car=new CarPhysics();
    for(let i=0;i<32;i++)for(const side of [-1,1])for(let k=0;k<12;k++){
      const p=track.sample(i*track.length/32);
      const along=side*(track.barrierHalfWidth-.8);
      car.reset(p.x+p.nx*along,p.z+p.nz*along,p.heading+Math.PI*k/6);
      Object.assign(car,{vx:p.nx*side*85,vz:p.nz*side*85,speed:85});
      car.step(dt,{});
      const impact=resolveGuardrails(car,track,track.nearest(car.x,car.z));
      assert.ok(impact>70&&car.speed<25);
      const c=Math.cos(car.heading),s=Math.sin(car.heading);
      for(const x of [-1.085,1.085])for(const z of [-2.24,0,2.24]){
        const n=track.nearest(car.x+x*c+z*s,car.z+x*s-z*c);
        assert.ok(n.distance<track.barrierHalfWidth,'vehicle corner passed the rail');
      }
    }
  });
  // This deliberately crude driver is a test fixture, not part of the game:
  // only update the command at 10 Hz and delay the response another 83 ms.
  for(const digital of [true,false])test(id+' · assisted lap on held gas with delayed '+(digital?'buttons':'analog steering'),()=>{
    const car=new CarPhysics(),driver=new DriverAssist(),p=track.sample(-19);
    car.reset(p.x,p.z,p.heading);
    let s=p.s,travel=0,maxOffset=0,worst=0,next=0,steer=0,peak=0;
    for(let i=0;i<120*210&&travel<track.length+20;i++){
      const near=track.nearest(car.x,car.z),ds=near.s-s;
      travel+=ds<-track.length/2?ds+track.length:ds>track.length/2?ds-track.length:ds;
      s=near.s;
      if(i%12===0){
        const look=track.sample(s+8+car.speed*.55);
        const error=wrap(Math.atan2(look.x-car.x,car.z-look.z)-car.heading);
        next=digital?(Math.abs(error)<.022?0:Math.sign(error)):Math.max(-1,Math.min(1,4.8*error));
      }
      if(i%12===10)steer=next;
      const input=driver.update(dt,{steer,throttle:1,brake:0,automatic:true,ABS:true,TC:true,digitalSteer:digital,digitalPedals:true,cornerAssist:true},car,track,'easy',near);
      assert.ok(input.steer*steer>=0&&(!input.brake||!input.throttle));
      if(!steer)assert.equal(input.steer,0);
      car.step(dt,input,'asphalt',track.slopeAt?.(car.x,car.z,car.heading));
      maxOffset=Math.max(maxOffset,near.distance);
      worst=Math.max(worst,Math.abs(car.yawRate));peak=Math.max(peak,car.speed);
    }
    assert.ok(travel>=track.length+20&&maxOffset<track.roadWidth/2-1.1&&peak>27&&worst<1.2,
      JSON.stringify({travel,maxOffset,worst,peak}));
  });
}
