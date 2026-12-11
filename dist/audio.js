// Original twin-turbo, flat-plane V8 synthesis. No recordings, decoding or network
// requests on the audio thread. Pipe dimensions and resonance bands are estimates.
const tau=2*Math.PI
const clamp=(x,max=1)=>Math.min(max,Math.max(0,Number(x)||0))
const sat=x=>x/Math.sqrt(1+x*x)
// Keep the ordinary mix untouched. A simultaneous kerb and collision can
// still overshoot after the DC blocker; roll it off instead of clipping.
const ceiling=x=>Math.abs(x)<.78?x:Math.sign(x)*(.78+.18*sat((Math.abs(x)-.78)/.18))
const balance=[1.06,.9,.96,.96,1.13,.83,1.04,.98]
// Arrival differences at the collectors, in seconds, not ignition timing.
const runner=[.00022,.00067,.00032,.00057,.00013,.00052,.00038,.00069]

// First returns in seconds, high-frequency roll-off and left/right send.
// These are short outdoor reflections, not recordings or measured IRs.
const acoustics={
  toscana: {left:.0213,right:.0347,scatter:.0529,band:1770,l:.075,r:.058},
  alpi:    {left:.0377,right:.0493,scatter:.0797,band:2640,l:.190,r:.155},
  costa:   {left:.0143,right:.0409,scatter:.0571,band:3100,l:.200,r:.046},
  ardennes:{left:.0121,right:.0168,scatter:.0319,band:1050,l:.143,r:.141}
}
const envelopes=['load','spool','cut','pop','dump','crash','blip','drive','cabin','rough',
  'kerb','gravel','brake','slip','pan','lift','grit','speed','takeup','rearKerb','charge']

// Precompute static decay, crossover and delay coefficients once. A mobile
// audio thread can have just 1.33 ms per 128-sample block at 96 kHz.
function coefficients(rate){
  const decay=ms=>Math.exp(-1000/(rate*ms)),filter=hz=>1-Math.exp(-tau*hz/rate)
  const noiseGain=Math.sqrt(rate/48000)
  return {
    noiseGain,impactGain:.017/(noiseGain*noiseGain),
    slow:1-decay(26),fast:1-decay(8),spinUp:1-decay(102),spinDown:1-decay(275),
    eCut:decay(46),ePop:decay(57),eDump:decay(137),eCrash:decay(103),
    eLift:decay(365),eRasp:decay(.84),eBlip:decay(84),eGrit:decay(6.8),
    eSeat:decay(41),open:1-decay(5),breathe:1-decay(18),
    enclosure:filter(220),absorb:filter(2450),
    low:filter(82),tread:filter(420),scrub:filter(1420),high:filter(5100),
    cab:filter(1590),outside:filter(6150),dc:filter(24),wander:filter(5.5),
    flutter:filter(16),flutter2:filter(29),pat:filter(178),
    short:Math.round(rate*.0031),long:Math.round(rate*.0083),late:Math.round(rate*.0146)
  }
}

// A bank's response to one valve opening. The expanding pressure wave and
// its inverted reflection are separate from the narrow, load-sensitive rasp.
// Generate once; overlap successive pulses in ring buffers at fractional times.
function manifold(rate,bank){
  const body=new Float32Array(Math.ceil(rate*.018)),edge=new Float32Array(body.length)
  const inlet=new Float32Array(Math.ceil(rate*.011))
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
    // The opposite pair is drawing air while this valve empties. Give the
    // inlet its own low plenum modes and a shorter, brighter runner return.
    if(i<inlet.length){
      const gate=Math.min(1,(inlet.length-i)/(.002*rate))
      inlet[i]=gate*(-.94*mode(204,3.7)+.51*mode(378,2.8)+.37*mode(634,1.76)
        -.37*wave(ms,.19,.78)+.58*wave(ms-.93,.13,.41)+.26*mode(1190,1.41))
    }
  }
  return {body,edge,inlet}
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
    this.coeff=coefficients(rate)
    this.seed=385773
    this.pipes=[manifold(rate,0),manifold(rate,1)]
    const n=2**Math.ceil(Math.log2(.081*rate))
    this.mask=n-1
    this.banks=[new Float32Array(n),new Float32Array(n)]
    this.inlet=new Float32Array(n)
    this.echo=new Float32Array(n)
    this.hallL=0;this.hallR=0
    // A distance line, not a timer: the rear crosses the same rib even if
    // the driver accelerates or brakes between contacts.
    this.axle=new Float32Array(64)
    this.axlePos=0;this.axleIndex=0;this.rearKerb=0
    this.treadPhase=0;this.roll=0
    this.thump=new Mode(rate,89,31)
    this.case=new Mode(rate,395,13)
    this.stone=new Mode(rate,1440,4.6)
    this.d=0;this.rpm=1050;this.cylinder=0
    this.box=0;this.boxHi=0;this.gearPhase=0
    this.charge=0;this.takeup=0;this.reconnect=0;this.pulse=0
    this.liftArmed=false;this.sleeping=false
    this.gust=0;this.gust2=0;this.pressure=0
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
    const shifting=t.shiftTime>0?1:0
    const profile=Object.hasOwn(acoustics,t.track)?acoustics[t.track]:acoustics.toscana
    if(this.profile!==profile){
      this.profile=profile
      this.nearL=Math.round(profile.left*this.rate)
      this.nearR=Math.round(profile.right*this.rate)
      this.scatter=Math.round(profile.scatter*this.rate)
      this.diffuse=1-Math.exp(-tau*profile.band/this.rate)
    }
    if(paused){
      this.reconnect=0
      this.liftArmed=false
    }else if(this.sleeping){
      // Starting a new course after pausing at speed should never replay
      // the last kerb, impact, revs or boost release under the new idle.
      this.sleeping=false
      this.axle.fill(0);this.inlet.fill(0);this.echo.fill(0)
      this.banks[0].fill(0);this.banks[1].fill(0)
      for(const field of envelopes)this[field]=0
      this.thump.y=this.thump.z=this.case.y=this.case.z=this.stone.y=this.stone.z=0
      this.rpm=rpm;this.speed=speed;this.spool=boost;this.cabin=t.cockpit?1:0
      this.clutch=this.crunch=this.hallL=this.hallR=this.rasp=0
      this.box=this.boxHi=this.can=this.chest=this.pressure=0
      this.filteredL=this.filteredR=this.dcL=this.dcR=0
    }
    if(!paused&&!this.target?.paused){
      if(gear>0&&this.gear>0&&gear!==this.gear&&speed>2){
        const up=gear>this.gear
        this.cut=1
        // Selector tick now, driveline thump only when physics reconnects
        // the clutch. A missed shift frame should not leave a queued hit.
        this.clutch=shifting ? .32 : .69
        this.reconnect=shifting*(up ? .50+.47*this.load : .72)
        this.pop=up ? .08+.35*this.load : .06
        if(up)this.dump=Math.max(this.dump,this.spool*.64)
        else this.blip=.85
      }else if(this.target.shifting&&!shifting&&this.reconnect){
        this.clutch=this.takeup=this.reconnect
        this.reconnect=0
      }
      if(this.liftArmed&&throttle<=.48){
        this.liftArmed=false
        this.dump=Math.max(this.dump,this.spool)
        this.lift=this.spool
      }
      if(impact>.02&&impact>this.impact+.01){
        this.crash=Math.max(this.crash,Math.sqrt(impact))
        this.crunch=this.crash
      }
    }
    if(!paused&&throttle>.65)this.liftArmed=true
    this.impact=impact;this.gear=gear
    this.target={rpm,speed,throttle,boost,paused,
      cockpit:t.cockpit?1:0,brake:clamp(t.brake),slip:clamp(t.slip),
      pan:Math.min(1,Math.max(-1,(Number(t.ay)||0)/11)),
      shifting,
      rough:rough?1:0,kerb:/kerb|curb|rumble/i.test(t.surface)?1:0,
      gravel:/gravel|dirt/i.test(t.surface)?1:0}
  }
  rand(){
    this.seed=(Math.imul(1664525,this.seed)+1013904223)|0
    return this.seed/2147483648
  }
  fire(offset,power,rev,breathing,overrun){
    const c=this.cylinder,bank=c&1
    this.cylinder=(c+1)&7
    const {body,edge,inlet}=this.pipes[bank],line=this.banks[bank],mask=this.mask
    const start=(runner[c]+.000076*(1+this.rand()))*this.rate+offset
    const frac=start-(start|0)
    let pos=this.d+(start|0),last=0
    // Pressure memory links adjacent pulses. Small variation at full load;
    // greater breathing irregularity on a trailing throttle or at idle.
    this.pulse+=.25*(this.rand()-this.pulse)
    const variance=.11+.27*(1-power)+.21*(1-rev)
    const strength=balance[c]*(1+this.rand()*variance+.21*this.pulse)*(1+.41*this.rub)
    const low=strength*(.166+.504*power+.071*overrun)*(1.01-.345*rev)
    const high=strength*(.049+.666*power+.055*overrun)*(.16+1.02*rev)*(1+.17*this.rand())
    for(let k=0;k<body.length;k++){
      const x=low*body[k]+high*edge[k]
      line[pos++&mask]+=x+(last-x)*frac
      last=x
    }
    const suction=strength*(.047+.36*breathing)*(.61+.46*rev)
    const mouth=(bank ? .00081 : .00117)*this.rate+offset
    const mix=mouth-(mouth|0)
    pos=this.d+(mouth|0);last=0
    for(let k=0;k<inlet.length;k++){
      const x=suction*inlet[k]
      this.inlet[pos++&mask]+=x+(last-x)*mix
      last=x
    }
    this.rasp+=.59+.41*this.rand()
    if(this.lift>.16&&this.rand()>.985)this.pop=Math.max(this.pop,.21*this.lift)
  }
  render(L,R){
    const t=this.target,sr=this.rate,dt=1/sr
    if(t.paused&&this.gain<.00001){this.sleeping=true;L.fill(0);R.fill(0);return}
    // Keep filtered noise power and impact resonances comparable across host rates.
    const {noiseGain,impactGain,slow,fast,spinUp,spinDown,eCut,ePop,eDump,eCrash,
      eLift,eRasp,eBlip,eGrit,eSeat,open,breathe,enclosure,absorb,low,tread,scrub,
      high,cab,outside,dc,wander,flutter,flutter2,pat,short,long,late}=this.coeff
    const spool=t.boost>this.spool?spinUp:spinDown
    const {profile,nearL,nearR,scatter,diffuse}=this
    const left=this.banks[0],right=this.banks[1],inlet=this.inlet,delay=this.echo,mask=this.mask
    const targetGain=t.paused?0:1
    for(let i=0;i<L.length;i++){
      this.gain+=(targetGain-this.gain)*fast
      this.rpm+=(t.rpm-this.rpm)*slow
      this.speed+=(t.speed-this.speed)*slow
      this.pan+=(t.pan-this.pan)*slow
      this.load+=(t.throttle-this.load)*fast
      this.spool+=(t.boost-this.spool)*spool
      this.drive+=(Math.max(t.shifting,this.cut)-this.drive)*open
      this.slip+=(t.slip-this.slip)*fast
      this.brake+=(t.brake-this.brake)*fast
      this.cabin+=(t.cockpit-this.cabin)*slow
      this.rough+=(t.rough-this.rough)*fast
      this.kerb+=(t.kerb-this.kerb)*fast
      this.gravel+=(t.gravel-this.gravel)*fast
      this.cut*=eCut;this.pop*=ePop;this.dump*=eDump;this.crash*=eCrash
      this.lift*=eLift;this.blip*=eBlip;this.rasp*=eRasp;this.grit*=eGrit
      this.takeup*=eSeat
      const random=this.rand(),noise=random*noiseGain,air=this.rand()*noiseGain
      const v=Math.min(1,this.speed/80)
      const rev=Math.min(1,this.rpm/8000),inside=this.cabin
      this.rpmWander+=wander*(noise-this.rpmWander)
      this.gust+=flutter*(air-this.gust)
      this.gust2+=flutter2*(noise-this.gust2)
      this.bass+=low*(noise-this.bass)
      this.tread+=tread*(noise-this.tread)
      this.tyre+=scrub*(air-this.tyre)
      this.hiss+=high*(air-this.hiss)
      this.breath+=high*(noise-this.breath)
      this.wind+=tread*(air-this.wind)
      this.rub+=low*(air-this.rub)

      // Every 90 degrees on the crank, alternate banks; keep the phase
      // continuous as the clutch unloads or a lower ratio catches the engine.
      // Follow the chassis torque curve and progressive fuel cut. Opening
      // the throttles excites the inlets before the compressors make boost.
      const top=Math.max(0,(rev-.6125)*2.58)
      const fuel=Math.min(1,Math.max(0,(7900-this.rpm)/155))
      const butterfly=Math.min(1,this.load*(1-.94*this.drive)+this.blip*.74)
      this.charge+=breathe*(butterfly-this.charge)
      const power=butterfly*(.54+.46*this.spool)*(1-.235*top*top)*fuel
      const overrun=(1-butterfly)*(1-this.drive)*Math.min(1,this.speed*.11)*rev
      const step=this.rpm*dt/15*(1+this.rpmWander*(.18+2.07*(1-rev)*(1-rev)*(1-rev)))
      this.phase+=step
      if(this.phase>=1){
        this.phase--
        this.fire(1-this.phase/step,power,rev,this.charge,overrun)
      }
      const d=this.d,a=left[d],b=right[d],suction=inlet[d]
      left[d]=right[d]=inlet[d]=0
      const plume=(this.breath-this.tread)*(.018+.155*power+.057*this.spool)*(.23+.69*this.rasp)
      const pipe=sat((a+b)*1.42+plume)
      const early=delay[(d-short)&mask],wall=delay[(d-long)&mask],tail=delay[(d-late)&mask]
      delay[d]=pipe+.145*wall+.045*tail
      this.d=(d+1)&mask
      this.can+=scrub*(a+b-this.can)
      this.chest+=enclosure*(a-b-this.chest)
      const exhaust=(pipe+.17*early-.115*wall+.09*tail)*(.805-.56*inside)
        +.147*this.can+.092*this.chest
      const induction=(this.tyre-this.rub)*(.026+.241*this.charge)*(.31+.7*this.rasp)
      this.pressure+=enclosure*(suction-this.pressure)
      const intake=(induction+suction+.24*this.pressure+.13*(a-b))*(.303+.513*inside)
      // Turbine pair with small speed mismatch, broadband intake and
      // fluttering pressure relief only if boost was present on lift.
      const boostTone=this.spool*(.72+.28*rev)
      this.whistle+=dt*(570+2330*boostTone+850*this.gust+210*this.rub)
      this.whistle2+=dt*(614+2180*boostTone+760*this.gust2+180*this.bass)
      this.flutter+=dt*(11+18*this.dump)
      if(this.whistle>1)this.whistle--
      if(this.whistle2>1)this.whistle2--
      if(this.flutter>1)this.flutter--
      const compressorL=.015*Math.sin(tau*this.whistle),compressorR=.012*Math.sin(tau*this.whistle2)
      const compressor=boostTone*(.73+.27*this.rasp)
      const turbo=(compressor*(compressorL+compressorR+.039*(this.hiss-this.tyre))
        +this.dump*(this.hiss-this.wind)*(.37+.23*Math.sin(tau*this.flutter)))*(.79+.36*inside)
      // Gear engagement, brief exhaust bark and independently damped metal.
      const thud=this.thump.tick(.235*this.clutch+.78*this.crunch+impactGain*this.pop*noise)
      const metal=this.case.tick(.101*this.clutch+.42*this.crunch)
      this.clutch=this.crunch=0
      const transients=(thud+.45*metal+this.takeup*(.42*this.wind+.19*this.tyre))*(.87+.34*inside)
        +this.pop*(.72*this.tread+.21*this.hiss)
        +this.crash*(2.7*this.tread+.74*this.hiss+.68*this.bass)

      // Eight raised ribs over five metres, then the rear axle 2.45 m later.
      // Record contact every 38 mm, with no allocations on the render path.
      this.axlePos+=this.speed*dt*(64/2.45)
      if(this.axlePos>=1){
        this.axlePos--
        this.rearKerb=this.axle[this.axleIndex]
        this.axle[this.axleIndex]=this.kerb
        this.axleIndex=(this.axleIndex+1)&63
      }
      this.wheel+=this.speed*dt/.625
      if(this.wheel>=1)this.wheel--
      const rib=Math.sin(tau*this.wheel),rear=Math.sin(tau*(this.wheel+.08))
      const kerb=Math.min(1,v*5)*(this.kerb*(.128*rib+.066*rib*rib
        +(.18+.24*Math.max(0,rib))*this.tread)
        +this.rearKerb*(.091*rear+.031*rear*rear+.21*this.wind))
      const stone=random>1-dt*this.speed*5 ? this.gravel*(.3+.7*Math.abs(air)/noiseGain) : 0
      this.grit=Math.max(this.grit,stone)
      const gravel=this.stone.tick(stone)*.26+this.grit*(this.breath-this.tread)*.41
      this.treadPhase+=this.speed*dt/(tau*.335)
      if(this.treadPhase>1)this.treadPhase--
      this.roll+=pat*(air-this.roll)
      const contact=.89+.11*Math.sin(tau*this.treadPhase)
      const surface=Math.min(1,v*2.6)*contact*((.44+this.rough*2.15)*this.bass
        +(.16+this.rough*.67)*this.tread+(.25+.36*this.rough)*this.roll+.058*this.tyre)
        +kerb+gravel
      const wind=v*v*(.69*this.wind+.27*this.tyre+.093*this.hiss)*(.98+2.3*this.gust)
      // Breakaway has two wandering tread resonances. The contact patch
      // alternately grips and releases as the outside tyre loads up.
      const slip=this.slip*Math.min(1,this.speed*.21)*(1-.81*this.rough)
      this.skid+=dt*(765+240*slip+780*this.rub+255*this.tread)
      this.skid2+=dt*(1190-130*slip+1160*this.bass+650*this.wind)
      this.skid-=Math.floor(this.skid)
      this.skid2-=Math.floor(this.skid2)
      // Scrub audibly builds with lateral load before the first big slide.
      const scrubLoad=Math.max(0,Math.abs(this.pan)-.48)*Math.min(1,v*6)*(1-this.rough)
      const tyres=slip*(.086*Math.sin(tau*this.skid)+.059*Math.sin(tau*this.skid2))
        *contact*(1+3.3*this.gust+2.1*this.gust2)
        +(slip+.78*scrubLoad)*(.42*(this.tyre-this.wind)+.17*(this.breath-this.tread))
      const pads=this.brake*Math.min(1,this.speed*.35)*(.11*(this.hiss-this.tyre)+.22*this.wind)
      this.gearPhase+=this.speed*dt*17.4
      if(this.gearPhase>1)this.gearPhase--
      const whine=(.5+.5*power)*(1-this.drive)*(.008+.019*inside)*Math.min(1,this.speed/19)
        *(Math.sin(tau*this.gearPhase)+.33*Math.sin(2*tau*this.gearPhase))
      this.box+=enclosure*(pipe-this.box)
      this.boxHi+=absorb*(pipe-this.boxHi)
      const lateReturn=delay[(d-scatter)&mask]
      this.hallL+=diffuse*(profile.l*(delay[(d-nearL)&mask]-.52*lateReturn)-this.hallL)
      this.hallR+=diffuse*(profile.r*(delay[(d-nearR)&mask]+.38*lateReturn)-this.hallR)
      // The cabin shields the exhausts, slipstream and roadside returns
      // but transmits intake howl, gear mesh and road through its structure.
      const airPath=1-.69*inside
      const common=exhaust+intake+turbo+transients+surface*(.94+.09*inside)
        +wind*(.88-.41*inside)+tyres+pads+whine+airPath*.5*(this.hallL+this.hallR)
        +(.31+.51*inside)*this.box+(.17-.081*inside)*this.boxHi
      const side=(.16-.072*inside)*(a-b)+.71*compressor*(compressorL-compressorR)
        +this.pan*(.33*tyres+.16*surface)+airPath*(.121*(early-wall)
          +.5*(this.hallL-this.hallR)+v*(.12*(this.breath-this.hiss)+.24*(this.tread-this.wind)))
      const shell=outside+(cab-outside)*inside
      this.filteredL+=shell*(common+side-this.filteredL)
      this.filteredR+=shell*(common-side-this.filteredR)
      // Remove subsonics *before* setting the final gain; bounded soft knee
      // leaves margin for hardware resampling even during barrier strikes.
      const l=sat(this.filteredL),r=sat(this.filteredR)
      this.dcL+=dc*(l-this.dcL);this.dcR+=dc*(r-this.dcR)
      const g=this.gain*(.88-.055*inside)
      L[i]=ceiling((l-this.dcL)*g)
      R[i]=ceiling((r-this.dcR)*g)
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
      await c.audioWorklet.addModule(new URL('./engine-worklet.js?v=6',import.meta.url).href)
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
      cockpit:!!opts.cockpit,surface:opts.surface??s.surface,track:opts.track??s.track,paused
    })
  }
  mute(value){
    this.muted=!!value
    this.master?.gain.setTargetAtTime(this.muted?0:.8,this.ctx.currentTime,.014)
  }
}
