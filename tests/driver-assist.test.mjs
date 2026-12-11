import test from 'node:test'
import assert from 'node:assert/strict'
import {DriverAssist} from '../dist/driver-assist.js'
import * as T from '../dist/vendor/three.module.min.js'
import {tracks,makeTrack} from '../dist/tracks.js'
import {CarPhysics} from '../dist/physics.js'
const input={steer:1,throttle:1,brake:0,automatic:true,ABS:true,TC:true}
const state={heading:0,speed:34}
const corner={sample:s=>({heading:Math.min(1.4,Math.max(0,s-40)/36)}),nearest:()=>({heading:0,s:0})}
test('Simulation, reverse and manual override are untouched',()=>{
 const a=new DriverAssist()
 for(const m of ['sim','unassisted'])assert.equal(a.update(.02,input,state,corner,m),input)
 const reverse={...input,reverse:true}
 assert.equal(a.update(.02,reverse,state,corner),reverse)
 const b=a.update(.02,{...input,brake:1},state,corner)
 assert.equal(b.brake,1);assert.equal(b.throttle,0);assert.equal(b.ABS,true)
})
test('Digital steering ramps independent of frame rate; no counter-steer or throttle after release',()=>{
 for(const hz of [30,60,120]){
  const a=new DriverAssist()
  let x
  for(let i=0;i<hz/10;i++)x=a.update(1/hz,input,{speed:0})
  assert.ok(Math.abs(x.steer-.1/.22)<1e-6)
  assert.equal(x.throttle,1);assert.equal(x.brake,0)
  assert.ok(a.update(.02,{steer:-1},state).steer<0)
  const released=a.update(.02,{},state,corner)
  assert.equal(released.steer,0);assert.equal(released.throttle,0)
 }
})
test('Direct pedals stay authoritative in turns regardless of steering, speed, slip or frame rate',()=>{
 const track={sample(){assert.fail('Direct mode must not anticipate corners')}}
 for(const mode of ['easy','sport','assisted','default'])for(const hz of [30,60,120]){
  const a=new DriverAssist()
  const drift={...state,speed:54,yawRate:.8,slip:1}
  for(const cornerAssist of [undefined,false,'false',1])for(const steer of [-1,-.4,0,.6,1]){
   for(const [throttle,brake] of [[1,0],[.27,0],[0,0],[1,.45],[1,1]]){
    const raw={...input,steer,throttle,brake,cornerAssist,digitalPedals:true}
    const x=a.update(1/hz,raw,drift,track,mode,{s:0,distance:0,heading:0})
    assert.equal(x.throttle,brake?0:throttle);assert.equal(x.brake,brake)
    assert.equal(x.stability,false);assert.equal(x.ABS,raw.ABS);assert.equal(x.TC,raw.TC)
    assert.equal(a.autoBrake,0);assert.equal(a.limit,Infinity)
   }
  }
 }
})
test('Turning corner assist off immediately clears pending intervention, even without resetting',()=>{
 for(const mode of ['easy','sport']){
  const a=new DriverAssist()
  const help=a.update(.05,{...input,cornerAssist:true},state,corner,mode)
  assert.ok(help.brake>0);assert.equal(help.throttle,0)
  const manual=a.update(1/120,{...input,cornerAssist:false},state,corner,mode)
  assert.equal(manual.throttle,1);assert.equal(manual.brake,0);assert.equal(manual.stability,false)
  assert.equal(a.autoBrake,0);assert.equal(a.limit,Infinity)
 }
})
test('Assist decelerates in advance; Sport softer; never steers itself or brakes on straight',()=>{
 const run=(track,m,s=state)=>{
  const a=new DriverAssist()
  for(let i=0;i<30;i++)a.update(1/60,{...input,cornerAssist:true},s,track,m)
  return a.update(.02,{...input,steer:0,cornerAssist:true},s,track,m)
 }
 const x=run(corner,'easy'),y=run(corner,'sport')
 assert.ok(x.brake>y.brake&&y.brake>0);assert.equal(x.steer,0)
 assert.equal(run({...corner,sample:()=>({heading:0})},'easy').throttle,1)
 assert.equal(run(corner,'easy',{...state,heading:Math.PI}).brake,0)
})
test('Tap modulation opt-in and immediate brake priority',()=>{
 const a=new DriverAssist()
 const k={...input,brake:1,digitalPedals:true,cornerAssist:true}
 const first=a.update(.016,k,state)
 assert.ok(first.brake>=.45&&first.brake<1);assert.equal(first.throttle,0)
 assert.equal(a.update(.09,k,state).brake,1)
 assert.equal(a.update(.01,{...k,brake:.68},state).brake,.68)
})
for(const {id} of tracks)test(id+' physics: assisted straight launch anticipates first turn with independent steering',()=>{
 const track=makeTrack(T,id,'geometry'),car=new CarPhysics(),a=new DriverAssist()
 const p=track.sample(0);car.reset(p.x,p.z,p.heading)
 let fastest=0,braking=false
 for(let frame=0;frame<900;frame++){
  const near=track.nearest(car.x,car.z)
  if(near.distance>4)break
  const look=track.sample(near.s+25)
  const steer=Math.max(-1,Math.min(1,5*(Math.atan2(look.x-car.x,car.z-look.z)-car.heading)))
  const cmd=a.update(1/60,{...input,steer,digitalSteer:false,cornerAssist:true},car,track,'easy',near)
  assert.ok(cmd.steer*steer>=0);car.step(1/60,cmd)
  fastest=Math.max(fastest,car.speed)
  if(cmd.brake>.1)braking=true
  if(braking&&car.speed<fastest-5)break
 }
 assert.ok(fastest>25&&braking&&car.speed<fastest-4,JSON.stringify({fastest,speed:car.speed,braking,z:car.z}))
})
