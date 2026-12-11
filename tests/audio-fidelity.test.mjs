import test from 'node:test'
import assert from 'node:assert/strict'
import {EngineDSP,RaceAudio} from '../dist/audio.js'
import {CarPhysics} from '../dist/physics.js'

const cruise={rpm:6000,gear:3,throttle:.3,speed:32,boost:.2}
function steady(changes={},rate=48000){
  const dsp=new EngineDSP(rate),l=new Float32Array(rate),r=new Float32Array(rate)
  dsp.set({...cruise,...changes})
  for(let i=0;i<rate;i+=128)dsp.render(l.subarray(i,i+128),r.subarray(i,i+128))
  return l.subarray(rate/2)
}
function rms(a,b){
  let power=0
  for(let i=0;i<a.length;i++)power+=(a[i]-(b?.[i]??0))**2
  return Math.sqrt(power/a.length)
}
const brightness=a=>rms(a.subarray(1),a.subarray(0,-1))

test('Load adds power, clutch removes it, and cabin attenuates high frequencies',()=>{
  const on=steady({throttle:1,boost:1}),off=steady({throttle:0,boost:0})
  assert.ok(rms(on)>rms(off)*1.5)
  assert.ok(rms(steady({throttle:1,boost:1,shiftTime:.1}))<rms(on)*.8)
  assert.ok(brightness(steady({cockpit:true}))<brightness(steady())*.68)
  for(const rate of [44100,48000,96000]){
    const signal=steady({throttle:1,boost:1},rate)
    assert.ok(Math.abs(signal.reduce((n,x)=>n+x,0)/signal.length)<.004,'no sustained DC')
    assert.ok(Math.abs(rms(signal)/rms(on)-1)<.12,'consistent level across host rates')
  }
})

test('Moving wheels communicate scrub, breakaway and distinct kerb/grass/gravel textures',()=>{
  const road=steady(),grass=steady({surface:'grass'}),gravel=steady({surface:'gravel'})
  assert.ok(rms(grass,road)>.04)
  assert.ok(rms(gravel,grass)>.02)
  assert.ok(rms(steady({surface:'kerb'}),road)>.04)
  const corner=rms(steady({ay:9.5}),road),slide=rms(steady({slip:.78}),road)
  assert.ok(corner>.006&&slide>2*corner)
  assert.deepEqual(steady({speed:0,slip:1,surface:'gravel',brake:1}),steady({speed:0}))
})

test('Lift and shifts respect boost and direction, repeated impact samples do not retrigger',()=>{
  const d=new EngineDSP(48000),l=new Float32Array(128),r=new Float32Array(128)
  function play(count){for(let i=0;i<count;i++)d.render(l,r)}
  d.set({...cruise,throttle:1,boost:0});play(50)
  d.set({...cruise,throttle:0,boost:0});assert.equal(d.dump,0)
  d.set({...cruise,throttle:1,boost:1});play(200)
  d.set({...cruise,throttle:0,boost:0});assert.ok(d.dump>.8)
  d.set({...cruise,gear:2});assert.ok(d.blip>0&&d.cut>0)
  d.set({...cruise,gear:2,impact:.85});play(100)
  const remaining=d.crash
  d.set({...cruise,gear:2,impact:.85});assert.equal(d.crash,remaining)
  assert.ok(remaining<.1)
  d.set({paused:true});play(50);assert.ok(l.every(x=>x===0))
  d.set({...cruise,gear:5,impact:1});assert.ok(d.cut<.01&&d.crash<.1)
})

test('The real worklet renders live physics, fades on backgrounding and reconnects only once',async t=>{
  let Processor,instance,loads=0
  const hidden=new EventTarget()
  const mocks={
    document:hidden,
    sampleRate:48000,
    registerProcessor(name,ctor){assert.equal(name,'rosso-v8');Processor=ctor},
    AudioWorkletProcessor:class{constructor(){this.port={}}},
    AudioWorkletNode:class{
      constructor(_,name,options){
        assert.equal(name,'rosso-v8')
        assert.deepEqual(options.outputChannelCount,[2])
        instance=new Processor()
        this.port={postMessage:data=>instance.port.onmessage({data})}
      }
      connect(){}
    },
    AudioContext:class{
      state='running'
      audioWorklet={async addModule(url){loads++;await import(url)}}
      resume(){}
      createGain(){return {gain:{},connect(){}}}
    }
  }
  for(const [key,value] of Object.entries(mocks)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
  const audio=new RaceAudio(),car=new CarPhysics()
  assert.ok(await audio.start())
  assert.ok(await audio.start())
  assert.equal(loads,1)
  const l=new Float32Array(128),r=new Float32Array(128)
  let seenShift=false,peak=0
  for(let block=0,nextFrame=0;block<2100;block++){
    if(block*128>=nextFrame){
      for(let i=0;i<2;i++)car.step(1/120,{throttle:1})
      audio.update(car,{surface:'asphalt'})
      seenShift||=car.shiftTime>0&&instance.engine.target.shifting===1
      nextFrame+=800
    }
    assert.equal(instance.process([],[[l,r]]),true)
    for(let i=0;i<128;i++)peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
  }
  assert.ok(seenShift&&peak>.2&&peak<.97)
  hidden.hidden=true
  hidden.dispatchEvent(new Event('visibilitychange'))
  audio.update(car)
  for(let i=0;i<55;i++)instance.process([],[[l,r]])
  assert.ok(l.every(x=>x===0)&&r.every(x=>x===0))
})

test('Post-impact resonance and wheel envelopes settle instead of accumulating subnormal work',()=>{
  const d=new EngineDSP(48000),l=new Float32Array(128),r=new Float32Array(128)
  d.set(cruise)
  d.set({...cruise,gear:4,impact:.9,surface:'gravel'})
  for(let i=0;i<100;i++)d.render(l,r)
  assert.ok(d.rough>.5&&d.crash>0)
  d.set(cruise)
  for(let i=0;i<2000;i++)d.render(l,r)
  assert.equal(d.rough,0)
  assert.equal(d.crash,0)
  assert.equal(d.stone.y,0)
  assert.equal(d.thump.y,0)
  assert.ok(rms(l)>.03,'settling transient effects must not silence the motor')
})
