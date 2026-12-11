import test from 'node:test';
import assert from 'node:assert/strict';
import {DriverAssist} from '../dist/driver-assist.js';
import {TiltWheel} from '../dist/driving-input.js';
import {CarPhysics} from '../dist/physics.js';
import * as T from '../dist/vendor/three.module.min.js';
import {tracks,makeTrack} from '../dist/tracks.js';

const dt=1/120,rad=Math.PI/180;
const profiles=['gentle','balanced','quick'];
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Synthesize the physical gravity vector of a phone turned like a wheel,
// then convert back to the W3C sensor fields. Elevation is above horizontal.
function turn(wheel,angle,elevation,degrees){
  const a=(degrees-angle)*rad,h=Math.sin(elevation*rad);
  const x=h*Math.sin(a),y=h*Math.cos(a),z=Math.cos(elevation*rad);
  wheel.measure(Math.asin(y)/rad,Math.atan2(x,z)/rad,angle);
}

test('Same wheel travel for pitched and vertical phones; dead band, recenter and shallow grips',()=>{
  const wheel=new TiltWheel();
  for(const angle of [0,90,180,270,-90])for(const elevation of [30,45,60,90]){
    wheel.reset();turn(wheel,angle,elevation,6);
    turn(wheel,angle,elevation,7.5);assert.equal(wheel.sample(dt),0);
    turn(wheel,angle,elevation,18);
    const t=(12-1.65)/(28-1.65);
    assert.ok(Math.abs(wheel.target-t*(.78+.22*t))<1e-8);
    wheel.recenter();assert.equal(wheel.sample(dt),0);
    turn(wheel,angle,elevation,6);
    assert.ok(Math.abs(wheel.target+t*(.78+.22*t))<1e-8);
    turn(wheel,angle,elevation,-12);assert.equal(wheel.target,-1);
  }
  const sample=h=>{
    wheel.reset();turn(wheel,90,h,0);turn(wheel,90,h,18);return wheel.target;
  };
  assert.ok(Math.abs(sample(29.99)-sample(30.01))<.002);
  assert.equal(sample(1),0);
});

test('Profiles change center precision, not lock, pedal authority, left/right symmetry or Sim',()=>{
  for(const speed of [0,8,22,40,70])for(const mode of ['easy','sport']){
    const driver=new DriverAssist();
    const at=(steer,steering)=>driver.update(dt,{steer,steering,digitalSteer:false,throttle:.93},{speed},null,mode);
    for(const profile of profiles){
      let last=0;
      for(let i=1;i<=100;i++){
        const pos=at(i/100,profile),neg=at(-i/100,profile);
        assert.equal(pos.steer,-neg.steer);
        assert.ok(pos.steer>last&&pos.steer<=1);last=pos.steer;
        assert.equal(pos.throttle,.93);assert.equal(pos.brake,0);
      }
      assert.equal(last,at(1,'quick').steer);
      if(speed<=8)assert.equal(last,1);
      const raw={steer:.14,steering:profile,digitalSteer:false};
      assert.equal(driver.update(dt,raw,{speed},null,'sim'),raw);
    }
    assert.ok(at(.12,'gentle').steer<at(.12,'balanced').steer);
    assert.ok(at(.12,'balanced').steer<at(.12,'quick').steer);
  }
});

test('A steering-button tap cannot become a full-lock jump when sliding; pedal contact stays independent',()=>{
  for(const steering of profiles){
    const driver=new DriverAssist();
    const step=(steer,padSlide)=>driver.update(dt,{steering,steer,padSlide,digitalSteer:!padSlide,throttle:1},{speed:38});
    const a=step(1,false),b=step(.92,true);
    assert.ok(a.steer>0&&b.steer>a.steer&&b.steer<.05);
    assert.equal(b.throttle,1);assert.equal(step(0,true).steer,0);
    assert.ok(step(-1,true).steer<0);
  }
});

function run(kph,seconds,input,digital=false){
  const car=new CarPhysics(),driver=new DriverAssist(),wheel=new TiltWheel();
  Object.assign(car,{speed:kph/3.6,vz:-kph/3.6,gear:kph<60?1:kph<180?4:5});
  wheel.measure(0,0,90);
  const frames=[];
  for(let i=0;i<seconds*120;i++){
    const command=input(i*dt);
    wheel.measure(command,0,90);
    const steer=digital?command:wheel.sample(dt);
    const ctrl=driver.update(dt,{steer,digitalSteer:digital,throttle:0,brake:0},car);
    car.step(dt,ctrl);
    frames.push({rack:car.steer,yaw:car.yawRate,heading:car.heading,x:car.x,angle:car.wheelAngle});
  }
  return frames;
}

test('At speed: unwind to 10% inside 100 ms, reverse promptly and keep the physical yaw response',()=>{
  for(const speed of [72,144,200]){
    const release=run(speed,2,t=>t<1?8:0),turn=release[119];
    assert.ok(turn.rack>.05&&turn.yaw>0);
    assert.ok(release[131].rack<turn.rack*.1);
    assert.ok(release[121].yaw>0,'no instant velocity reset');
    const reverse=run(speed,2,t=>t<1?8:-8);
    assert.ok(reverse[127].rack<0&&reverse[150].yaw<0);
    const tap=run(speed,1,t=>t<.1?1:0,true);
    assert.ok(tap[11].rack>.03&&tap[23].rack<tap[11].rack*.1);
  }
});

test('Small highway wobble stays within lane; slalom changes direction, and slow hairpins retain lock',()=>{
  for(const speed of [145,200,250]){
    const x=run(speed,3,t=>6*Math.sin(t*3*Math.PI)).map(f=>f.x);
    assert.ok(Math.max(...x)-Math.min(...x)<.4);
  }
  const slalom=run(100,4,t=>19*Math.sin(t*Math.PI));
  for(const offset of [89,209,329,449])assert.ok(slalom[offset].yaw*Math.sign(Math.sin(offset*dt*Math.PI))>.06);
  for(const digital of [false,true]){
    const turn=run(30,1,()=>digital?1:28,digital).at(-1);
    assert.ok(turn.rack>.95&&turn.angle>17*rad&&turn.heading>35*rad);
  }
});

// Test driver only. A delayed human-style fixture looks ahead, then taps the
// two pedals. The game receives no track or target and auto-brake is OFF.
for(const {id} of tracks){
  const track=makeTrack(T,id,'geometry');
  const count=Math.ceil(track.length/3),step=track.length/count;
  const pace=Array.from({length:count},(_,i)=>{
    const delta=wrap(track.sample(i*step+6).heading-track.sample(i*step-6).heading);
    return Math.min(41**2,5.4*12/Math.abs(delta));
  });
  for(let i=2*count-1;i>=0;i--)pace[i%count]=Math.min(pace[i%count],pace[(i+1)%count]+2*step*3.5);
  for(const steering of profiles)test(id+' · '+steering+' direct pedals, grade and bank, delayed tilt lap',()=>{
    const car=new CarPhysics(),driver=new DriverAssist(),wheel=new TiltWheel(),start=track.sample(0);
    car.reset(start.x,start.z,start.heading);wheel.measure(0,0,90);
    let far=0,peak=0,moved=0,prev=0,command=0,pending=0,pedal=0,throttle=0,brake=0;
    for(let n=0;moved<track.length&&n<120*220;n++){
      const near=track.nearest(car.x,car.z),ds=near.s-prev;
      far=Math.max(far,near.distance);
      moved+=ds<-track.length/2?ds+track.length:ds>track.length/2?ds-track.length:ds;
      prev=near.s;
      if(n%12===0){
        const look=track.sample(near.s+8+car.speed*.70);
        const error=wrap(Math.atan2(look.x-car.x,car.z-look.z)-car.heading-.12*car.yawRate);
        pending=Math.sign(error)*Math.min(28,Math.abs(error)*180);
        pedal=Math.sqrt(pace[Math.floor((near.s+car.speed*.12)/step)%count])-car.speed;
      }
      if(n%12===10){command=pending;throttle=pedal>1.2?1:0;brake=pedal<-.8?1:0}
      if(n%4===2)wheel.measure(command,0,90);
      const ctrl=driver.update(dt,{steer:wheel.sample(dt),throttle,brake,steering,digitalSteer:false,
        ABS:true,TC:true,digitalPedals:true},car,null,'easy');
      assert.equal(ctrl.throttle,throttle);assert.equal(ctrl.brake,brake);
      car.step(dt,ctrl,'asphalt',track.slopeAt(car.x,car.z,car.heading));
      peak=Math.max(peak,car.speed);
    }
    assert.ok(moved>=track.length&&far<track.roadWidth/2-1.05&&peak>39,JSON.stringify({moved,far,peak}));
  });
}
