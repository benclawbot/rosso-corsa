import test from 'node:test';
import assert from 'node:assert/strict';
import {TiltSession} from '../dist/tilt-session.js';

function harness(api={}){
  let now=0,reads=0;
  const host=new EventTarget(),orientation=new EventTarget();
  host.DeviceOrientationEvent=api;host.screen={orientation};orientation.angle=90;
  const add=host.addEventListener.bind(host),remove=host.removeEventListener.bind(host);
  host.addEventListener=(type,fn)=>{if(type==='deviceorientation')reads++;add(type,fn)};
  host.removeEventListener=(type,fn)=>{if(type==='deviceorientation')reads--;remove(type,fn)};
  const tilt=new TiltSession(host,()=>now);
  const button={hidden:true,setAttribute(k,v){this[k]=v}},notice={};
  tilt.bind(button,notice);tilt.reset(true);
  const send=(beta,gamma=0)=>host.dispatchEvent(Object.assign(new Event('deviceorientation'),{beta,gamma}));
  const advance=ms=>{now+=ms;return tilt.sample(.2)};
  return {host,tilt,button,notice,send,orientation,advance,reads:()=>reads};
}

test('Sensor subscription starts only from a tap and never claims a null or missing stream works',async()=>{
  for(const kind of ['silent','empty']){
    const {button,notice,send,tilt,advance,reads}=harness();
    assert(!button.hidden);assert.equal(reads(),0);
    await button.onclick();
    assert.equal(reads(),1);assert.equal(button['aria-pressed'],'false');
    if(kind==='empty'){send(null,null);send(12,null);send(NaN);send(Infinity)}
    assert.equal(advance(2499),0);assert.equal(tilt.state,'checking');
    assert.equal(advance(1),0);assert.equal(tilt.state,kind);
    assert.equal(reads(),0);assert.equal(button.textContent,'Retry tilt');
    assert.match(notice.textContent,/arrows.*Brave.*GrapheneOS/);
    send(0);send(15);assert.equal(advance(100),0);
    await button.onclick();send(null,null);send(0);send(18);
    assert(advance(50)>.5);assert.equal(button.textContent,'Tilt on');
    assert.equal(notice.textContent,'');
  }
});

test('Zeroed readings and a stationary phone are not movement; a real turn still engages after a delay',async()=>{
  const {button,notice,send,tilt,advance}=harness();
  await button.onclick();send(0);
  for(let i=0;i<200;i++){send(0);assert.equal(advance(25),0)}
  assert.equal(tilt.state,'still');assert.equal(button['aria-pressed'],'false');
  assert.match(notice.textContent,/No movement/);
  advance(9000);assert.equal(notice.textContent,'');
  send(.4);assert(!tilt.active);send(-24);assert(advance(50)<-.7);
  assert.equal(button['aria-pressed'],'true');
  send(0);advance(5000);send(24);assert(advance(50)>.7);
});

test('Missing API, denial, exceptions and a successful user retry get different outcomes',async()=>{
  for(const [api,reason] of [
    [null,'unavailable'],
    [{requestPermission:async()=>'denied'},'denied'],
    [{requestPermission(){throw new DOMException('Blocked','NotAllowedError')}},'denied'],
    [{requestPermission:async()=>{throw new Error('Failure')}},'error']
  ]){
    const {host,button,tilt,reads,advance,send,notice}=harness(api);
    await button.onclick();
    assert.equal(tilt.state,reason);assert.equal(reads(),0);assert.equal(advance(5),0);
    assert.match(notice.textContent,/arrows/);assert.equal(button['aria-pressed'],'false');
    host.DeviceOrientationEvent={requestPermission:async()=>'granted'};
    await button.onclick();assert.equal(reads(),1);assert(!tilt.active);
    send(12);assert.equal(advance(1),0);send(36);assert(advance(50)>.7);
    await button.onclick();assert.equal(reads(),0);assert.equal(advance(1),0);
  }
});

test('Cancelled permission promises cannot reactivate steering or overwrite a more recent choice',async()=>{
  let resolve;
  const {host,button,tilt,reads}=harness({requestPermission:()=>new Promise(r=>resolve=r)});
  const first=button.onclick();assert.equal(tilt.state,'asking');assert.equal(reads(),0);
  await button.onclick();assert.equal(tilt.state,'off');
  host.DeviceOrientationEvent={requestPermission:async()=>'denied'};
  await button.onclick();resolve('granted');await first;
  assert.equal(reads(),0);assert.equal(tilt.state,'denied');
});

test('Pause detaches the listener even across a permission prompt; resume and rotation re-center only once',async()=>{
  let resolve;
  const {button,tilt,reads,advance,send,orientation}=harness({requestPermission:()=>new Promise(r=>resolve=r)});
  const first=button.onclick();tilt.reset(false);resolve('granted');await first;
  assert.equal(reads(),0);send(22);assert.equal(advance(10000),0);
  tilt.reset(true);assert.equal(reads(),1);send(15);send(36);assert(advance(50)>.6);
  orientation.angle=270;orientation.dispatchEvent(new Event('change'));
  assert.equal(advance(1),0);assert.equal(reads(),1);send(24);assert.equal(advance(1),0);
  send(3);assert(advance(50)>.6);
  tilt.reset(false);assert.equal(reads(),0);assert.equal(advance(10000),0);
  tilt.reset(true);send(24);assert.equal(advance(50),0);send(44);assert(advance(50)<-.6);
});

test('A steady turn works on change-only sensors until release or an invalid event',async()=>{
  const {button,tilt,send,advance,reads}=harness();
  await button.onclick();send(9);send(-14);assert(advance(25)<-.7);
  assert(advance(9000)<-.7);assert(tilt.active);
  send(9);assert(Math.abs(advance(50))<.02);send(32);assert(advance(50)>.7);
  send(null,null);assert.equal(advance(1),0);assert.equal(reads(),0);
  assert.equal(tilt.state,'empty');assert.equal(button['aria-pressed'],'false');
});
