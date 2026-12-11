import test from 'node:test'
import assert from 'node:assert/strict'
import {EngineDSP,RaceAudio} from '../dist/audio.js'

const full={rpm:6100,gear:3,speed:41,throttle:1,boost:1,surface:'asphalt'}
function render(d,s,seconds=.25){
  d.set(s)
  const n=Math.round(seconds*d.rate),l=new Float32Array(n),r=new Float32Array(n)
  for(let i=0;i<n;i+=128)d.render(l.subarray(i,i+128),r.subarray(i,i+128))
  return [l,r]
}
function rms(a,b){
  let energy=0
  for(let i=0;i<a.length;i++)energy+=(a[i]-(b?b[i]:0))**2
  return Math.sqrt(energy/a.length)
}

test('First returns vary by course, feed through RaceAudio and recede behind the cabin',()=>{
  function take(track,cockpit){
    const audio=new RaceAudio(),d=audio.dsp=new EngineDSP(48000)
    audio.update(full,{track,cockpit})
    assert.equal(audio.state.track,track)
    const [l,r]=render(d,audio.state,.5)
    return [l.subarray(12000),r.subarray(12000)]
  }
  const tracks=['toscana','alpi','costa','ardennes']
  const exterior=tracks.map(name=>take(name,false)),inside=tracks.map(name=>take(name,true))
  assert.deepEqual(take('unrecognized',false),exterior[0])
  for(let i=0;i<tracks.length;i++){
    const [l,r]=exterior[i],[a,b]=inside[i]
    assert.ok(rms(l,r)>1.3*rms(a,b),'outside bank separation is wider')
    assert.ok(rms(l,r)<rms(l),'centre remains strong on mono speakers')
    for(let j=0;j<i;j++){
      const delta=rms(l,exterior[j][0])+rms(r,exterior[j][1])
      const enclosed=rms(a,inside[j][0])+rms(b,inside[j][1])
      assert.ok(delta>.02&&enclosed<delta*.55,'discernible returns with cabin attenuation')
    }
  }
})

test('A shift releases load before the clutch comes back once; small pedal corrections do not vent boost',()=>{
  const d=new EngineDSP(48000)
  const [on]=render(d,full,.55),up={...full,rpm:4600,gear:4,shiftTime:.17}
  assert.ok(d.charge>.95)
  const [cut]=render(d,up,.165)
  assert.ok(d.charge<.09&&rms(cut.subarray(4800))<.8*rms(on.subarray(12000)))
  assert.equal(d.takeup,0)
  d.set({...up,shiftTime:0})
  assert.ok(d.takeup>.75)
  render(d,{...up,shiftTime:0},.24)
  assert.ok(d.takeup<.01&&d.charge>.95)
  render(d,{...up,shiftTime:0,throttle:.3},.55)
  assert.ok(d.dump<.025)
  for(const throttle of [.53,.45,.57,.4]){
    d.set({...up,shiftTime:0,throttle})
    assert.ok(d.dump<.025)
  }
  d.set({...up,shiftTime:0})
  d.set({...up,shiftTime:0,throttle:0})
  assert.ok(d.dump>.6,'loaded throttle lift opens relief again')
})

test('Kerb sound travels one 2.45 m wheelbase, not one fixed delay',()=>{
  for(const [rate,speed] of [[44100,10],[48000,20],[96000,40]]){
    const d=new EngineDSP(rate)
    render(d,{...full,speed},.45)
    const state={...full,speed,surface:'kerb'}
    render(d,state,2.36/speed)
    assert.ok(d.kerb>.95&&d.rearKerb===0)
    render(d,state,.29/speed+.006)
    assert.ok(d.rearKerb>.5)
    render(d,{...full,speed},2.34/speed)
    assert.ok(d.kerb<.01&&d.rearKerb>.9)
  }
})

test('Fuel cut changes the note and a paused restart cannot replay old course sounds',()=>{
  const d=new EngineDSP(48000)
  const [below]=render(d,{...full,rpm:7600},.6)
  const [above]=render(d,{...full,rpm:8100},.45)
  assert.ok(rms(above.subarray(12000))<.72*rms(below.subarray(12000)))
  render(d,{...full,track:'alpi',impact:1,slip:1,surface:'kerb'},.16)
  render(d,{...full,paused:true},.14)
  d.set({gear:1,speed:0,rpm:1050,track:'costa'})
  for(const key of ['dump','cut','crash','takeup','spool','slip','rearKerb'])assert.equal(d[key],0)
  assert.equal(d.rpm,1050)
  assert.ok(d.echo.every(x=>x===0)&&d.axle.every(x=>x===0))
})

test('Rapid contact, load and view changes keep stereo headroom at common host rates',()=>{
  for(const rate of [44100,48000,96000]){
    const d=new EngineDSP(rate)
    let peak=0
    for(let i=0;i<32;i++){
      const pair=render(d,{...full,gear:i%2?3:4,speed:91,slip:1,ay:-10,brake:1,
        impact:i%2,throttle:i%3?1:0,surface:['gravel','kerb','asphalt'][i%3],
        cockpit:i%5<2,track:'alpi',shiftTime:i%3?.14:0},.032)
      for(const channel of pair)for(const x of channel)peak=Math.max(peak,Math.abs(x))
    }
    assert.ok(peak>.5&&peak<.96,`peak at ${rate} Hz was ${peak}`)
  }
})
