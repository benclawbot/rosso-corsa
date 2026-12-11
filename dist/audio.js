// Original twin-turbo, flat-plane V8 synthesis. No recordings, decoding or network
// requests on the audio thread. Pipe dimensions and resonance bands are estimates.
const tau=2*Math.PI
const clamp=(x,max=1)=>Math.min(max,Math.max(0,Number(x)||0))
const sat=x=>x/Math.sqrt(1+x*x)
const balance=[1.06,.9,.96,.96,1.13,.83,1.04,.98]
// Arrival differences at the collectors, in seconds, not ignition timing.
const runner=[.00022,.00067,.00032,.00057,.00013,.00052,.00038,.00069]

const envelopes=['load','spool','cut','pop','dump','crash','blip','drive','cabin','rough',
  'kerb','gravel','brake','slip','pan','lift','grit','speed']

// A bank's response to one valve opening. The expanding pressure wave and
// its inverted reflection are separate from the narrow, load-sensitive rasp.
// Generate once; overlap successive pulses in ring buffers at fractional times.
function manifold(rate,bank){
  const body=new Float32Array(Math.ceil(rate*.018)),edge=new Float32Array(body.length)
  const tune=bank?1.063:.974
  for(let i=0;i<body.length;i++){
    const ms=1000*i/rate*tune
    const mode=(hz,decay)=>Math.sin(tau*.001*hz*ms)*Math.exp(-ms/decay)
    const wave=(x,rise,fall)=>x<0?0:(1-Math.exp(-x/rise))*Math.exp(-x/fall)
    const tail=Math.min(1,(body.length-i)/(.003*rate))
    body[i]=tail*(.74*mode(140,5.15)+.34*mode(255,2.45)+.21*mode(431,1.93)
      +.85*wave(ms,.16,.62)-.57*wave(ms-1.24,.24,1.17))
    edge[i]=tail*(1.52*wave(ms,.053,.2)-.99*wave(ms-.355,.09,.39)
      +.43*mode(777,1.68)+.42*mode(1490,1.21)+.36*mode(2130,.68)
      +.19*mode(3660,.36)+.26*wave(ms-1.61,.042,.29))
  }
  return {body,edge}
}

// Two-pole resonator for body thumps, overrun and gravel chatter. Exciting
// it with noise rather than a continuous oscillator keeps impacts short.
class Mode {
  constructor(rate,hz,ms){
    const r=Math.exp(-1000/(ms*rate)),w=tau*hz/rate
    this.a=2*r*Math.cos(w);this.b=-r*r;this.k=Math.sin(w)
    this.y=this.z=0
  }
  settle(){
    if(Math.abs(this.y)+Math.abs(this.z)<1e-20)this.y=this.z=0
  }
  tick(x){
    const v=this.a*this.y+this.b*this.z+this.k*x
    this.z=this.y;this.y=v
    return v
  }
}

export class EngineDSP {
  constructor(rate){
    this.rate=rate
    this.seed=385773
    this.pipes=[manifold(rate,0),manifold(rate,1)]
    const n=2**Math.ceil(Math.log2(.043*rate))
    this.mask=n-1
    this.banks=[new Float32Array(n),new Float32Array(n)]
    this.echo=new Float32Array(n)
    this.thump=new Mode(rate,89,31)
    this.case=new Mode(rate,395,13)
    this.stone=new Mode(rate,1440,4.6)
    this.d=0;this.rpm=1050;this.cylinder=0
    this.box=0;this.boxHi=0;this.hall=0;this.gearPhase=0
    this.gain=0;this.phase=0;this.whistle=0;this.whistle2=0
    this.skid=0;this.skid2=0;this.wheel=0;this.load=0
    this.spool=0;this.rpmWander=0;this.cut=0;this.pop=0
    this.dump=0;this.crash=0;this.impact=0;this.blip=0
    this.drive=0;this.cabin=0;this.wind=0;this.bass=0
    this.tyre=0;this.hiss=0;this.tread=0;this.speed=0
    this.rough=0;this.kerb=0;this.gravel=0;this.brake=0
    this.slip=0;this.pan=0;this.filteredL=0;this.filteredR=0
    this.dcL=0;this.dcR=0;this.breath=0;this.lift=0
    this.clutch=0;this.flutter=0;this.crunch=0;this.rasp=0
    this.rub=0;this.grit=0;this.can=0;this.chest=0
    this.set({paused:true})
  }
  // A compact, clean set of controls once per game frame. Event detection is
  // separate from sample interpolation, so one long impact never retriggers.
  set(t){
    const speed=clamp(Math.abs(t.speed),120),rpm=Math.max(750,clamp(t.rpm??1050,10000))
    const throttle=clamp(t.throttle),impact=clamp(t.impact),gear=clamp(t.gear,6)
    const boost=clamp(t.boost??(throttle*(rpm-2600)/2900))
    const paused=!!t.paused,rough=/gravel|sand|grass|off|dirt/i.test(t.surface)
    if(!paused&&!this.target?.paused){
      if(gear>0&&this.gear>0&&gear!==this.gear&&speed>2){
        const up=gear>this.gear
        this.cut=1
        this.clutch=1
        this.pop=up ? .15+.85*this.load : .12
        if(up)this.dump=Math.max(this.dump,this.spool*.77)
        else this.blip=.78
      }
      if(this.prevLoad>.52&&throttle<=.52){
        this.dump=Math.max(this.dump,this.spool)
        this.lift=this.spool
      }
      if(impact>.02&&impact>this.impact+.01){
        this.crash=Math.max(this.crash,Math.sqrt(impact))
        this.crunch=this.crash
      }
    }
    this.impact=impact;this.prevLoad=throttle;this.gear=gear
    this.target={rpm,speed,throttle,boost,paused,
      cockpit:t.cockpit?1:0,brake:clamp(t.brake),slip:clamp(t.slip),
      pan:Math.min(1,Math.max(-1,(Number(t.ay)||0)/11)),
      shifting:t.shiftTime>0?1:0,
      rough:rough?1:0,kerb:/kerb|curb|rumble/i.test(t.surface)?1:0,
      gravel:/gravel|dirt/i.test(t.surface)?1:0}
  }
  rand(){
    this.seed=(Math.imul(1664525,this.seed)+1013904223)|0
    return this.seed/2147483648
  }
  fire(offset,power,rev){
    const c=this.cylinder,bank=c&1
    this.cylinder=(c+1)&7
    const {body,edge}=this.pipes[bank],line=this.banks[bank],mask=this.mask
    const start=(runner[c]+.000109*(1+this.rand()))*this.rate+offset
    const frac=start-(start|0)
    let pos=this.d+(start|0),last=0
    const variance=.168+.28*(1-power)+.23*(1-rev)
    const strength=balance[c]*(1+this.rand()*variance)*(1+.41*this.rub)
    const low=strength*(.185+.486*power)*(1.05-.412*rev)
    const high=strength*(.061+.63*power)*(.26+.85*rev)*(1+.25*this.rand())
    for(let k=0;k<body.length;k++){
      const x=low*body[k]+high*edge[k]
      line[pos++&mask]+=x+(last-x)*frac
      last=x
    }
    this.rasp+=.55+.45*this.rand()
    if(this.lift>.16&&this.rand()>.977)this.pop=Math.max(this.pop,.3*this.lift)
  }
  render(L,R){
    const t=this.target,sr=this.rate,dt=1/sr
    if(t.paused&&this.gain<.00001){L.fill(0);R.fill(0);return}
    // Keep filtered noise power and impact resonances comparable across host rates.
    const noiseGain=Math.sqrt(sr/48000),impactGain=.017/(noiseGain*noiseGain)
    const decay=ms=>Math.exp(-1000*dt/ms),filter=hz=>1-Math.exp(-tau*hz*dt)
    const slow=1-decay(26),fast=1-decay(8),spool=1-decay(t.boost>this.spool?102:275)
    const eCut=decay(55),ePop=decay(57),eDump=decay(175),eCrash=decay(103)
    const eLift=decay(365),eRasp=decay(.84),eBlip=decay(84),eGrit=decay(6.8)
    const enclosure=filter(220),absorb=filter(2450),diffuse=filter(1770)
    const low=filter(82),tread=filter(420),scrub=filter(1420),high=filter(5100)
    const cab=filter(1380),outside=filter(6000),dc=filter(24),wander=filter(5.5)
    const left=this.banks[0],right=this.banks[1],delay=this.echo,mask=this.mask
    const distant=Math.round(sr*.0223),far=Math.round(sr*.0413)
    const short=Math.round(sr*.0031),long=Math.round(sr*.0083),late=Math.round(sr*.0146)
    const targetGain=t.paused?0:1
    for(let i=0;i<L.length;i++){
      this.gain+=(targetGain-this.gain)*fast
      this.rpm+=(t.rpm-this.rpm)*slow
      this.speed+=(t.speed-this.speed)*slow
      this.pan+=(t.pan-this.pan)*slow
      this.load+=(t.throttle-this.load)*fast
      this.spool+=(t.boost-this.spool)*spool
      this.drive+=(t.shifting-this.drive)*fast
      this.slip+=(t.slip-this.slip)*fast
      this.brake+=(t.brake-this.brake)*fast
      this.cabin+=(t.cockpit-this.cabin)*slow
      this.rough+=(t.rough-this.rough)*fast
      this.kerb+=(t.kerb-this.kerb)*fast
      this.gravel+=(t.gravel-this.gravel)*fast
      this.cut*=eCut;this.pop*=ePop;this.dump*=eDump;this.crash*=eCrash
      this.lift*=eLift;this.blip*=eBlip;this.rasp*=eRasp;this.grit*=eGrit
      const random=this.rand(),noise=random*noiseGain,air=this.rand()*noiseGain
      const v=Math.min(1,this.speed/80)
      const rev=Math.min(1,this.rpm/8000),inside=this.cabin
      this.rpmWander+=wander*(noise-this.rpmWander)
      this.bass+=low*(noise-this.bass)
      this.tread+=tread*(noise-this.tread)
      this.tyre+=scrub*(air-this.tyre)
      this.hiss+=high*(air-this.hiss)
      this.breath+=high*(noise-this.breath)
      this.wind+=tread*(air-this.wind)
      this.rub+=low*(air-this.rub)

      // Every 90 degrees on the crank, alternate banks; keep the phase
      // continuous as the clutch unloads or a lower ratio catches the engine.
      const power=Math.min(1,this.load*(1-.87*Math.max(this.cut,this.drive))
        *(.72+.28*this.spool)+this.blip*.56)
      const step=this.rpm*dt/15*(1+this.rpmWander*(.18+2.07*(1-rev)*(1-rev)*(1-rev)))
      this.phase+=step
      if(this.phase>=1){
        this.phase--
        this.fire(1-this.phase/step,power,rev)
      }
      const d=this.d,a=left[d],b=right[d]
      left[d]=right[d]=0
      const plume=(this.breath-this.tread)*(.022+.22*power+.117*this.spool)*(.26+.52*this.rasp)
      const pipe=sat((a+b)*1.38+plume)
      const early=delay[(d-short)&mask],wall=delay[(d-long)&mask],tail=delay[(d-late)&mask]
      delay[d]=pipe+.19*wall+.065*tail
      this.d=(d+1)&mask
      this.can+=scrub*(a+b-this.can)
      this.chest+=enclosure*(a-b-this.chest)
      const exhaust=(pipe+.17*early-.115*wall+.09*tail)*(.764-.48*inside)
        +.141*this.can+.081*this.chest
      const induction=(this.tyre-this.rub)*(.04+.32*power)*(.35+.65*this.rasp)
      const intake=(induction+.28*(a-b))*(.44+.56*inside)
      // Turbine pair with small speed mismatch, broadband intake and
      // fluttering pressure relief only if boost was present on lift.
      this.whistle+=dt*(640+2410*this.spool+120*this.rub)
      this.whistle2+=dt*(700+2300*this.spool+95*this.bass)
      this.flutter+=dt*(11+18*this.dump)
      if(this.whistle>1)this.whistle--
      if(this.whistle2>1)this.whistle2--
      if(this.flutter>1)this.flutter--
      const spoolTone=(.022*Math.sin(tau*this.whistle)+.014*Math.sin(tau*this.whistle2))
      const turbo=this.spool*(spoolTone+.05*(this.hiss-this.tyre))
        +this.dump*(this.hiss-this.wind)*(.45+.27*Math.sin(tau*this.flutter))
      // Gear engagement, brief exhaust bark and independently damped metal.
      const thud=this.thump.tick(.235*this.clutch+.78*this.crunch+impactGain*this.pop*noise)
      const metal=this.case.tick(.13*this.clutch+.42*this.crunch)
      this.clutch=this.crunch=0
      const transients=thud+.45*metal+this.pop*(.72*this.tread+.21*this.hiss)
        +this.crash*(2.7*this.tread+.74*this.hiss+.68*this.bass)

      // Eight raised ribs over five metres, then the rear axle 2.45 m later.
      this.wheel+=this.speed*dt/.625
      if(this.wheel>=1)this.wheel--
      const rib=Math.sin(tau*this.wheel)
      const kerb=this.kerb*Math.min(1,v*5)*(.13*rib+.062*Math.sin(tau*(this.wheel+.08))+.061*rib*rib
        +(.25+.28*Math.max(0,rib))*this.tread)
      const stone=random>1-dt*this.speed*5 ? this.gravel*(.3+.7*Math.abs(air)/noiseGain) : 0
      this.grit=Math.max(this.grit,stone)
      const gravel=this.stone.tick(stone)*.26+this.grit*(this.breath-this.tread)*.41
      const surface=Math.min(1,v*2.6)*((.46+this.rough*2.15)*this.bass
        +(.15+this.rough*.67)*this.tread+.066*this.tyre)+kerb+gravel
      const wind=v*v*(.63*this.wind+.36*this.tyre+.11*this.hiss)
      // Breakaway has two wandering tread resonances, not a single sine.
      const slip=this.slip*Math.min(1,this.speed*.21)*(1-.81*this.rough)
      this.skid+=dt*(765+240*slip+780*this.rub+255*this.tread)
      this.skid2+=dt*(1190-130*slip+1160*this.bass+650*this.wind)
      this.skid-=Math.floor(this.skid)
      this.skid2-=Math.floor(this.skid2)
      // Scrub audibly builds with lateral load before the first big slide.
      const scrubLoad=Math.max(0,Math.abs(this.pan)-.48)*Math.min(1,v*6)*(1-this.rough)
      const tyres=slip*(.101*Math.sin(tau*this.skid)+.08*Math.sin(tau*this.skid2))
        +(slip+.78*scrubLoad)*(.42*(this.tyre-this.wind)+.17*(this.breath-this.tread))
      const pads=this.brake*Math.min(1,this.speed*.35)*(.11*(this.hiss-this.tyre)+.22*this.wind)
      this.gearPhase+=this.speed*dt*17.4
      if(this.gearPhase>1)this.gearPhase--
      const whine=(.5+.5*power)*(1-this.drive)*(.008+.019*inside)*Math.min(1,this.speed/19)
        *(Math.sin(tau*this.gearPhase)+.33*Math.sin(2*tau*this.gearPhase))
      this.box+=enclosure*(pipe-this.box)
      this.boxHi+=absorb*(pipe-this.boxHi)
      this.hall+=diffuse*(delay[(d-distant)&mask]-.67*delay[(d-far)&mask]-this.hall)
      const common=exhaust+intake+turbo+transients+surface+wind+tyres+pads+whine
        +.14*this.hall+(.36+.41*inside)*this.box+.18*this.boxHi
      const side=.09*(a-b)+.08*(early-wall)+.135*this.hall+this.pan*(.3*tyres+.12*surface)
        +v*(.16*(this.breath-this.hiss)+.2*(this.tread-this.wind))
      const shell=outside+(cab-outside)*inside
      this.filteredL+=shell*(common+side-this.filteredL)
      this.filteredR+=shell*(common-side-this.filteredR)
      // Remove subsonics *before* setting the final gain; bounded soft knee
      // leaves margin for hardware resampling even during barrier strikes.
      const l=sat(this.filteredL),r=sat(this.filteredR)
      this.dcL+=dc*(l-this.dcL);this.dcR+=dc*(r-this.dcR)
      const g=this.gain*(.88-.055*inside)
      L[i]=Math.max(-.96,Math.min(.96,(l-this.dcL)*g))
      R[i]=Math.max(-.96,Math.min(.96,(r-this.dcR)*g))
    }
    // Very long coasts after a shift/impact can otherwise leave a processor
    // multiplying inaudible subnormal values for the rest of a session.
    this.thump.settle();this.case.settle();this.stone.settle()
    for(let k=0;k<envelopes.length;k++){
      const field=envelopes[k]
      if(Math.abs(this[field])<1e-20)this[field]=0
    }
  }
}

export class RaceAudio {
  constructor(){
    this.state={paused:true}
    this.muted=false
    // requestAnimationFrame may stop before the next game tick in a hidden tab.
    this.hide=()=>{if(!this.state.paused)this.send({...this.state,paused:true})}
    this.visibility=()=>{if(globalThis.document?.hidden)this.hide()}
  }
  async start(){
    try{
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!Context)return false
      const c=this.ctx??=new Context({latencyHint:'interactive'})
      const running=c.resume()
      // Keep an already-connected node on suspended mobile-context retries.
      if(!this.ready)this.ready=this.connect(c).catch(e=>{this.ready=null;throw e})
      await Promise.all([running,this.ready])
      return c.state==='running'
    }catch{return false}
  }
  async connect(c){
    const gain=c.createGain()
    try{
      await c.audioWorklet.addModule(new URL('./engine-worklet.js?v=5',import.meta.url).href)
      this.node=new AudioWorkletNode(c,'rosso-v8',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]})
      this.node.port.postMessage(this.state)
    }catch{
      const node=c.createScriptProcessor(1024,0,2)
      const dsp=this.dsp=new EngineDSP(c.sampleRate)
      dsp.set(this.state)
      node.onaudioprocess=({outputBuffer:b})=>dsp.render(b.getChannelData(0),b.getChannelData(1))
      this.node=node
    }
    this.master=gain
    gain.gain.value=this.muted?0:.8
    this.node.connect(gain)
    gain.connect(c.destination)
    globalThis.document?.addEventListener?.('visibilitychange',this.visibility)
    globalThis.addEventListener?.('pagehide',this.hide)
    this.visibility()
  }
  send(state){
    this.state=state
    this.node?.port?.postMessage(state)
    this.dsp?.set(state)
  }
  update(s={},opts={}){
    const paused=!!opts.paused||!!globalThis.document?.hidden
    if(paused&&this.state.paused)return
    this.send({
      rpm:s.rpm??s.RPM,speed:s.speed,gear:s.gear,boost:s.boost,slip:s.slip,
      throttle:s.throttle,brake:s.brake,impact:s.impact,ay:s.ay,shiftTime:s.shiftTime,
      cockpit:!!opts.cockpit,surface:opts.surface??s.surface,paused
    })
  }
  mute(value){
    this.muted=!!value
    this.master?.gain.setTargetAtTime(this.muted?0:.8,this.ctx.currentTime,.014)
  }
}
