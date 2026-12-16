import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TiltWheel,TouchPedals} from '../dist/driving-input.js';

const event=(pointerId,clientX,clientY=540)=>({pointerId,clientX,clientY,button:0,preventDefault(){}});
function pads(){
  const state=new TouchPedals(),buttons={};
  for(const [id,x] of [['left',20],['right',84],['brake',396],['throttle',484]]){
    const b={dataset:{input:id},getBoundingClientRect:()=>({left:x,right:x+56,top:510,bottom:570})};
    b.classList={remove(){b.hit=false},toggle(name,value){b.hit=value}};
    buttons[id]=b;
  }
  state.bind(Object.values(buttons));
  return {state,...buttons};
}
test('A single thumb steers proportionally across the pad without losing the other pedal',()=>{
  const {state,left,right,throttle}=pads();
  throttle.onpointerdown(event(1,512));left.onpointerdown(event(2,48));
  assert.equal(state.throttle,1);assert.equal(state.steer,-1);assert.equal(state.digital,true);
  left.onpointermove(event(2,51));assert.equal(state.steer,-1);
  left.onpointermove(event(2,65));assert.ok(state.steer>-.5&&state.steer<-.2);assert.equal(state.digital,false);
  left.onpointermove(event(2,80));assert.equal(state.steer,0);
  left.onpointermove(event(2,112));assert.equal(state.steer,1);
  assert.equal(left.hit,false);assert.equal(right.hit,true);
  left.onlostpointercapture(event(2,112));assert.equal(state.steer,0);
  assert.equal(state.throttle,1);assert.equal(state.steering,false);
  throttle.onpointercancel(event(1,512));assert.equal(state.throttle,0);
});
test('A drifting thumb stays in button mode until deliberately sliding toward center',()=>{
  for(const [id,start,side] of [['left',48,-1],['right',112,1]]){
    const pad=pads(),b=pad[id];
    b.onpointerdown(event(1,start));
    for(const delta of [7,18,0,-7]){
      b.onpointermove(event(1,start+side*delta));
      assert.equal(pad.state.digital,true);assert.equal(pad.state.steer,side);
    }
    b.onpointermove(event(1,start-side*16));
    assert.equal(pad.state.digital,false);assert.ok(Math.abs(pad.state.steer)<.5);
    b.onpointermove(event(1,80));assert.equal(pad.state.steer,0);
  }
});
test('Each captured pedal tolerates drift but never slides into the opposite pedal',()=>{
  for(const id of ['throttle','brake']){
    const pad=pads(),{state}=pad,b=pad[id],gas=id==='throttle';
    const x=gas?512:424,other=gas?424:512;
    const own=()=>{assert.equal(state[id],1);assert.equal(state[gas?'brake':'throttle'],0);assert.equal(b.hit,true)};
    b.onpointerdown(event(1,x));own();
    b.onpointermove(event(1,x+(gas?-34:34),500));own();
    for(const at of [468,other]){
      b.onpointermove(event(1,at));
      assert.equal(state.throttle+state.brake,0);assert.equal(b.hit,false);
    }
    b.onpointermove(event(1,x));own();
    b.onpointermove(event(1,x,200));assert.equal(state.throttle+state.brake,0);
    state.clear();b.onpointermove(event(1,x));assert.equal(state.throttle+state.brake,0);
  }
});
test('Steer + GAS + BRAKE: only deliberate brake input wins, gas resumes on brake release',()=>{
  const {state,left,throttle,brake}=pads();
  left.onpointerdown(event(1,48));throttle.onpointerdown(event(2,512));
  for(const x of [48,80,112]){
    left.onpointermove(event(1,x));assert.equal(state.throttle,1);assert.equal(state.brake,0);
  }
  brake.onpointerdown(event(3,424));assert.equal(state.steer,1);
  assert.equal(state.throttle,0);assert.equal(state.brake,1);
  assert.equal(brake.hit,true);assert.equal(throttle.hit,false);
  left.onpointermove(event(1,48));assert.equal(state.steer,-1);assert.equal(state.brake,1);
  brake.onpointerup(event(3,424));assert.equal(state.throttle,1);assert.equal(state.brake,0);
  assert.equal(throttle.hit,true);assert.equal(brake.hit,false);
  left.onpointercancel(event(1,48));assert.equal(state.steer,0);assert.equal(state.throttle,1);
  throttle.onlostpointercapture(event(2,512));assert.equal(state.throttle,0);
  assert.equal(state.pointers.size,0);
});
test('Cancelling one contact never drops another finger or leaves a stuck pedal',()=>{
  const {state,throttle,brake}=pads();
  throttle.onpointerdown(event(4,512));throttle.onpointerdown(event(5,523));
  throttle.onlostpointercapture(event(4,512));assert.equal(state.throttle,1);
  brake.onpointerdown(event(4,424));throttle.onlostpointercapture(event(4,512));
  assert.equal(state.brake,1);assert.equal(state.throttle,0);
  throttle.onpointercancel(event(5,523));brake.onpointerup(event(4,424));
  assert.equal(state.throttle+state.brake,0);
  assert.equal(state.pointers.size,0);
});
test('Calibrated tilt: both landscape rotations, Apple -90 convention, beta wrap and recenter',()=>{
  const wheel=new TiltWheel();
  for(const [angle,beta,gamma] of [[0,0,18],[90,18,0],[180,0,-18],[270,-18,0],[-90,-18,0]]){
    wheel.reset();wheel.measure(0,0,angle);wheel.measure(beta,gamma,angle);
    assert.ok(wheel.sample(.3)>.5);
    wheel.measure(-beta,-gamma,angle);assert.ok(wheel.sample(.3)<-.5);
  }
  wheel.measure(16,2,90);assert.equal(wheel.sample(.2),0);
  wheel.measure(17.1,2,90);assert.equal(wheel.sample(.2),0);
  wheel.measure(null,10,90);assert.equal(wheel.sample(.2),0);
  wheel.reset();wheel.measure(179,5,90);wheel.measure(-179,5,90);
  assert.ok(Math.abs(wheel.sample(.1))<.04);
});
test('Tilt filtering has the same response at 30, 60 and 120 Hz',()=>{
  const values=[30,60,120].map(hz=>{
    const wheel=new TiltWheel();
    wheel.measure(0,0,0);wheel.measure(0,20,0);
    for(let i=0;i<hz/10;i++)wheel.sample(1/hz);
    return wheel.value;
  });
  assert.ok(Math.max(...values)-Math.min(...values)<1e-12);
});

test('Reverse needs a fresh low-speed hold and releases on throttle conflict, cancel or lost capture',()=>{
  const {state,brake,throttle,left}=pads();
  const hold=(speed=0,dt=.61)=>state.sampleReverse(dt,speed,false);
  left.onpointerdown(event(1,48));
  brake.onpointerdown(event(2,424));
  assert.equal(hold(6),false);
  assert.equal(hold(0),false);
  brake.onpointerup(event(2,424));
  for(const release of ['onpointercancel','onlostpointercapture','onpointerup']){
    brake.onpointerdown(event(2,424));
    assert.equal(hold(0,.5),false);
    assert.equal(hold(0,.11),true);
    assert.equal(hold(4),true);
    assert.equal(state.steer,-1);
    brake[release](event(2,424));
    assert.equal(hold(),false);
  }
  brake.onpointerdown(event(2,424));assert(hold());
  throttle.onpointerdown(event(3,512));
  assert(!hold());assert.equal(state.throttle,0);
  throttle.onpointerup(event(3,512));assert(!hold());
  brake.onpointermove(event(2,512));brake.onpointermove(event(2,424));
  assert(!hold());
  state.clear();assert(!hold());
});
