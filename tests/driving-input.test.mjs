import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TiltWheel,TouchPedals} from '../dist/driving-input.js';

const event=(pointerId,clientX,clientY=540)=>({pointerId,clientX,clientY,button:0,preventDefault(){}});
function pads(){
  const state=new TouchPedals(),buttons={};
  for(const [id,x] of [['left',20],['right',84],['brake',420],['throttle',484]]){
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
test('Sliding pedals passes through neutral; brake wins overlap; no stuck gas after interruption',()=>{
  const {state,throttle,brake}=pads();
  throttle.onpointerdown(event(1,512));
  throttle.onpointermove(event(1,480));assert.equal(state.throttle+state.brake,0);
  throttle.onpointermove(event(1,448));assert.equal(state.brake,1);assert.equal(state.throttle,0);
  throttle.onpointermove(event(1,512));assert.equal(state.throttle,1);
  brake.onpointerdown(event(2,448));assert.equal(state.throttle,0);assert.equal(state.brake,1);
  brake.onpointerup(event(2,448));assert.equal(state.throttle,1);
  throttle.onpointermove(event(1,512,200));assert.equal(state.throttle,0);
  state.clear();throttle.onpointermove(event(1,512));assert.equal(state.throttle,0);
  assert.equal(brake.hit,false);assert.equal(throttle.hit,false);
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
