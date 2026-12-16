// Rosso Corsa on Node 24. Run from the project root: node tests/visual/controls-smoke.mjs
// Loads the real game input, assist, vehicle and lap code. No browser, audio,
// renderer, saved profile, live user's records, or physical sensor required.
// All events are synthetic and all storage lives in memory for this process.
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const game=pathToFileURL(process.cwd()+'/dist/game.js').href;
const events={},buttons={},elements={},memory={};
const on=(t,f)=>{events[t]=f};
const noop=()=>{};
const fake=()=>({classList:{remove:noop,add:noop,toggle:noop},addEventListener:on,setAttribute:noop,focus:noop,querySelector(){return this}});
const el=x=>elements[x]??=fake();
for(const [id,x] of [['left',20],['right',84],['brake',420],['throttle',484]])buttons[id]={...fake(),dataset:{input:id},getBoundingClientRect:()=>({left:x,right:x+56,top:510,bottom:570})};
Object.assign(globalThis,{
 matchMedia:()=>({matches:true}),addEventListener:on,DeviceOrientationEvent:{},screen:{orientation:{angle:270,addEventListener:on}},
 window:{addEventListener:on},document:{body:fake(),addEventListener:on,getElementById:el,querySelectorAll:s=>s==='[data-input]'?Object.values(buttons):[],querySelector:el},
 localStorage:{setItem:(k,v)=>memory[k]=v,getItem:k=>memory[k]??null}
});
el('assists').value='easy';el('trans').value='auto';el('graphics').value='auto';el('map').getContext=()=>new Proxy({},{get:()=>noop});
registerHooks({load(url,context,next){
 if(url!==game)return next(url,context);
 const [source,bootstrap]=readFileSync(new URL(url),'utf8').split(/\ntry\s*\{\s*try\s*\{\s*setupRenderer\(\);/);
 assert(bootstrap,'Update fixture if the renderer boundary changes');
 return {format:'module',shortCircuit:true,source:source+`
  sim=new CarPhysics();fallback={};audio={};choose(selected);frameInput();
  export function verifyFinish(time){
    crossed=true;invalid=false;progress=track.length;lapStart=0;raceTime=time;
    best=NaN;lastLap=NaN;
    updateHud();
    crossedLine(null,1);
  }
  export {updateHud,loadBest,controls,dynamics,drive,mode,sim,track,choose,lastLap,crossed,invalid,progress,best,automatic,assist,simState};
 `};
}});
const app=await import(game);
const dt=1/120, step=n=>{for(let i=0;i<n;i++)app.dynamics(dt)};
const key=(code,repeat=false,shiftKey=false)=>events.keydown({code,target:{},preventDefault:noop,repeat,shiftKey});
const submit=()=>el('options').onsubmit({preventDefault:noop});
const ev=(pointerId,clientX,clientY=540)=>({pointerId,clientX,clientY,button:0,preventDefault:noop});
assert.equal(el('steering').value,'balanced');
el('assists').value='sim';el('assists').onchange();
assert(el('steering').disabled);assert.equal(el('steering').value,'raw');
el('assists').value='easy';el('assists').onchange();
assert(!el('steering').disabled);assert.equal(el('steering').value,'balanced');
submit();assert.equal(app.mode,'drive');assert.equal(app.controls(dt).cornerAssist,false);
buttons.throttle.onpointerdown(ev(2,512));step(360);assert(app.sim.speed>15);assert(app.crossed);
buttons.throttle.onpointerup(ev(2,512));
buttons.brake.onpointerdown(ev(3,448));step(440);
assert(!app.sim.reversing&&app.sim.speed<.8&&!app.invalid);
buttons.brake.onpointerup(ev(3,448));
buttons.brake.onpointerdown(ev(3,448));step(65);assert(!app.sim.reversing);
step(75);assert(app.sim.reversing&&app.sim.speed>1&&!app.invalid&&app.crossed);
buttons.brake.onpointerup(ev(3,448));step(1);assert(!app.sim.reversing);
buttons.throttle.onpointerdown(ev(2,512));step(130);
console.log('Touch reverse from rest during a clean lap PASS');
buttons.left.onpointerdown(ev(1,48));step(20);assert(app.sim.steer<0);
buttons.left.onpointermove(ev(1,97));step(30);assert(app.sim.steer>0);assert(app.sim.throttle>.75);
buttons.left.onlostpointercapture(ev(1,97));buttons.throttle.onpointermove(ev(2,448));step(12);
assert.equal(app.controls(dt).brake,0);assert.equal(app.controls(dt).throttle,0);
buttons.throttle.onpointerup(ev(2,448));buttons.brake.onpointerdown(ev(3,448));step(50);assert.equal(app.sim.brake,1);
key('KeyE');key('Escape');assert.equal(app.mode,'paused');key('Escape',true);assert.equal(app.mode,'paused');
const pausedProgress=app.progress,pausedSpeed=app.sim.speed;
el('steering').value='gentle';el('steering').onchange();
assert.equal(el('drive').textContent,'Resume race');
assert.equal(JSON.parse(memory['rosso-corsa/v1/preferences']).steering,'gentle');
key('Escape');assert.equal(app.mode,'drive');assert(!app.controls(dt).shiftUp);assert(!app.controls(dt).brake);
assert.equal(app.progress,pausedProgress);assert.equal(app.sim.speed,pausedSpeed);
assert.equal(app.controls(dt).steering,'gentle');
key('Escape');el('steering').value='balanced';el('steering').onchange();submit();
key('KeyW');key('KeyR',false,true);assert.equal(app.sim.speed,0);assert.equal(app.controls(dt).throttle,0);
globalThis.DeviceOrientationEvent=undefined;await el('tilt').onclick();
assert.equal(el('tilt').textContent,'Retry tilt');assert(el('tilt-center').hidden);
buttons.right.onpointerdown(ev(1,112));buttons.throttle.onpointerdown(ev(2,512));
assert.equal(app.controls(dt).steer,1);assert.equal(app.controls(dt).throttle,1);
buttons.right.onpointerup(ev(1,112));buttons.throttle.onpointerup(ev(2,512));
globalThis.DeviceOrientationEvent={};
await el('tilt').onclick();events.deviceorientation({beta:null,gamma:null});
assert.equal(el('tilt').textContent,'Checking…');assert.equal(app.controls(dt).steer,0);
buttons.left.onpointerdown(ev(1,48));assert.equal(app.controls(dt).steer,-1);buttons.left.onpointerup(ev(1,48));
events.deviceorientation({beta:0,gamma:0});assert.equal(el('tilt').textContent,'Tilt ready');events.deviceorientation({beta:-20,gamma:0});step(25);
assert(app.sim.steer>.4);assert.equal(el('tilt').textContent,'Tilt on');
buttons.left.onpointerdown(ev(1,48));assert.equal(app.controls(dt).steer,-1);
buttons.left.onpointerup(ev(1,48));assert(app.controls(dt).steer>.4);
assert(!el('tilt-center').hidden);buttons.throttle.onpointerdown(ev(2,512));el('tilt-center').onclick();
assert.equal(app.controls(dt).steer,0);assert.equal(app.controls(dt).throttle,1);
assert.equal(el('tilt').textContent,'Tilt on');assert.match(el('tilt-status').textContent,/Centered/);
events.deviceorientation({beta:-20,gamma:0});assert.equal(app.controls(dt).steer,0);
events.deviceorientation({beta:0,gamma:0});assert(app.controls(dt).steer<0);
buttons.throttle.onpointerup(ev(2,512));
events.change();assert.equal(app.controls(dt).steer,0);assert(el('tilt-center').hidden);
screen.orientation.angle=90;events.change();events.deviceorientation({beta:0,gamma:0});events.deviceorientation({beta:20,gamma:0});step(25);
assert(app.sim.steer>.4);events.deviceorientation({beta:-20,gamma:0});step(35);assert(app.sim.steer<-.4);
await el('tilt').onclick();
events.blur();assert.equal(app.mode,'paused');el('trans').value='manual';el('trans').onchange();submit();
assert(!app.automatic);el('up').onclick();step(2);assert.equal(app.sim.gear,2);
key('Escape');el('trans').value='auto';el('trans').onchange();submit();assert(app.automatic);assert.equal(app.sim.gear,1);
key('Escape');console.log('buttons, slide, tilt, pause, recovery, shifts PASS');
el('corner-aid').checked=true;el('corner-aid').onchange();
for(const id of ['alpi','toscana','costa','ardennes']){
 app.choose(id);submit();assert.equal(app.controls(dt).cornerAssist,true);const track=app.track;const car=app.sim;assert.equal(track.id,id,'the requested circuit must not fall back to another');let pending=0,held=0,far=0;
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 buttons.throttle.onpointerdown(ev(2,512));
 for(let i=0;i<120*310&&!Number.isFinite(app.lastLap);i++){
  const n=track.nearest(car.x,car.z);
  if(i%12===0){const t=track.sample(n.s+8+car.speed*.55);
   const e=wrap(Math.atan2(t.x-car.x,car.z-t.z)-car.heading);
   pending=Math.abs(e)>.022?Math.sign(e):0;
  }
  if(i%12===10&&pending!==held){if(held)buttons[held===1?'right':'left'].onpointerup(ev(1,held===1?112:48));held=pending;if(held)buttons[held===1?'right':'left'].onpointerdown(ev(1,held===1?112:48));}
  far=Math.max(far,n.distance);step(1);
 }
 assert.ok(Number.isFinite(app.best)&&!app.invalid&&far<5.3);
 console.log({id,lap:app.lastLap,best:app.best,maxOffset:far,grade:!!track.slopeAt});
 key('KeyR');assert(app.invalid);assert.equal(app.sim.speed,0);assert.equal(app.controls(dt).throttle,0);key('Escape');
}
const laps=Object.keys(memory).filter(k=>k.includes('/lap/'));
assert.equal(laps.length,4);
for(const k of laps){const lap=JSON.parse(memory[k]);assert(lap.time>100&&lap.record.length>300)}
console.log('In-memory lap / ghost save checks passed',laps);


// Check the real timing HUD and the storage failure path using fixture-only time.
el('rpm').firstElementChild={style:{}};
localStorage.setItem=()=>{throw new DOMException('Full','QuotaExceededError')};
app.verifyFinish(59.9996);
assert.equal(el('timer').textContent,'1:00.000');
assert.match(el('message').textContent,/not saved/);
assert.equal(el('save-warning').hidden,false);
app.loadBest();app.updateHud();
assert.equal(el('last').textContent,'1:00.000');
assert.equal(el('best').textContent,'1:00.000');
console.log('Timer, last and best round through the minute; unsaved best retained PASS');
