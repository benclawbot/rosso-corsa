import {test} from 'node:test'
import assert from 'node:assert/strict'
import {EngineDSP,RaceAudio} from '../dist/audio.js'
const state={rpm:6000,gear:3,speed:51,slip:.1,boost:.8,throttle:1}
function render(d,s,seconds=.5){
  d.set(s)
  const a=new Float32Array(Math.round(d.rate*seconds)),b=new Float32Array(a.length)
  for(let i=0;i<a.length;i+=128)d.render(a.subarray(i,i+128),b.subarray(i,i+128))
  assert.ok(a.every(x=>Math.abs(x)<1)&&b.every(x=>Math.abs(x)<1))
  return [a,b]
}
for(const rate of [44100,48000,96000])test('Stereo and V8 firing order at '+rate,()=>{
  const d=new EngineDSP(rate)
  const [a,b]=render(d,state,1)
  assert.notDeepEqual(a,b)
  function amp(f){let x=0,y=0;for(let i=rate/2;i<rate;i++){const w=2*Math.PI*i*f/rate;x+=a[i]*Math.cos(w);y+=a[i]*Math.sin(w)}return Math.hypot(x,y)/rate}
  assert.ok(amp(400)>.02&&amp(400)>amp(370)*5)
  render(d,{...state,gear:4,throttle:0,impact:.7,slip:1,surface:'kerb',brake:1,cockpit:true},.01)
  assert.ok(d.dump>.4&&d.crash>.5&&d.cut>.5)
  assert.equal(render(d,{paused:true})[0].at(-1),0)
})
test('Gracefully disabled with no Web Audio',async()=>{
 const a=new RaceAudio();a.mute(true);a.update(state);assert.equal(await a.start(),false)
})
test('Mobile fallback + volume',async()=>{
 globalThis.AudioContext=class{
  state='running';sampleRate=48000
  resume(){} createGain(){return {connect(){},gain:{setTargetAtTime(x){this.value=x}}}}
  createScriptProcessor(){return {connect(){}}}
 }
 const a=new RaceAudio();a.update(state);assert.equal(await a.start(),true)
 const pair=[new Float32Array(1024),new Float32Array(1024)]
 a.node.onaudioprocess({outputBuffer:{getChannelData:i=>pair[i]}})
 assert.ok(pair[0].some(x=>Math.abs(x)>.01));a.mute(true);assert.equal(a.master.gain.value,0)
 delete globalThis.AudioContext
})
