// Original procedural twin-turbo flat-plane V8. No downloaded sounds.
// EngineDSP runs independently of the render clock on the audio thread.
const clamp=(x,max=1)=>Math.min(max,Math.max(0,Number(x)||0))
const tau=2*Math.PI
const balance=[1,.94,1.02,.97,.96,1.04,.93,1.01]
const sat=x=>x/(1+Math.abs(x))
export class EngineDSP {
  constructor(rate){
    this.rate=rate
    this.seed=385773
    this.delay=new Float32Array(Math.ceil(.016*rate))
    this.d=0
    this.rpm=950
    for(const name of 'gain cycle whistle wheel skid load spool low high hiss body road rumble cabinetL cabinetR cut pop dump crash impact'.split(' ')) this[name]=0
    this.set({paused:true})
  }
  set(t){
    if(!t.paused){
      if(this.gear!=null && t.gear!=null && t.gear!==this.gear && t.speed>2){
        this.cut=1; this.pop=.45+.55*this.load; this.dump=Math.max(this.dump,this.spool*.65)
      }
      if(this.prevLoad>.48 && t.throttle<=.48)
        this.dump=Math.max(this.dump,this.spool)
      if(t.impact>.02 && t.impact>this.impact+.01)this.crash=Math.max(this.crash,Math.sqrt(t.impact))
      this.impact=t.impact||0
      this.prevLoad=t.throttle
      this.gear=t.gear
    }
    this.target=t
  }
  render(L,R){
    const t=this.target,sr=this.rate,dt=1/sr,vel=clamp(Math.abs(t.speed)/80),inside=t.cockpit
    const rough=/gravel|sand|grass|off|dirt/i.test(t.surface),kerb=/kerb|curb|rumble/i.test(t.surface)
    const slip=Math.min(1,clamp(t.slip)*1.35)*Math.min(1,vel*18)
    const rpm=Math.max(750,clamp(t.rpm,10000)),throttle=clamp(t.throttle)
    const boost=clamp(t.boost??(throttle*(rpm-2600)/2900))
    const exp=ms=>Math.exp(-1000*dt/ms)
    const eCut=exp(46),ePop=exp(60),eDump=exp(181),eCrash=exp(110)
    const slow=1-exp(30),fast=1-exp(9),spool=1-exp(boost>this.spool?140:350)
    const filter=hz=>1-Math.exp(-tau*hz*dt)
    const exhaust=filter(inside?1250:2550),shell=filter(inside?1450:8100)
    const lp=filter(310),hp=filter(2100),bass=filter(115),tread=filter(690),low=filter(55)
    const delay=this.delay
    for(let i=0;i<L.length;i++){
      this.gain+=((t.paused?0:1)-this.gain)*fast
      this.rpm+=(rpm-this.rpm)*slow
      this.load+=(throttle-this.load)*fast
      this.spool+=(boost-this.spool)*spool
      this.cut*=eCut; this.pop*=ePop; this.dump*=eDump;this.crash*=eCrash
      if(this.gain<.00001 && t.paused){ L[i]=R[i]=0; continue }
      this.seed=(Math.imul(1664525,this.seed)+1013904223)|0
      const noise=this.seed/2147483648
      this.low+=lp*(noise-this.low)
      this.high+=hp*(noise-this.high)
      this.road+=bass*(noise-this.road)
      this.rumble+=low*(noise-this.rumble)
      this.hiss+=tread*(noise-this.hiss)
      // An exhaust event every 90 crank degrees; opposing banks alternate.
      this.cycle+=this.rpm*dt/15*(1+this.rumble*.038)
      if(this.cycle>=8)this.cycle-=8
      const n=this.cycle|0,phase=this.cycle-n,bank=n&1?1:-1
      const power=(.27+.73*this.load)*(1-.9*this.cut)*(.73+.27*this.rpm/8000)
      const pulse=balance[n]*(Math.max(0,1-phase*6)-1/12)
      this.body+=exhaust*(pulse*(1+.28*noise)-this.body)
      const firing=tau*this.cycle
      const primary=this.body*1.8+.28*Math.sin(firing)+.14*Math.sin(firing*.5)+.08*Math.sin(firing*.25)
      // Unequal acoustic paths to the two banks, short pipe reflections.
      let d=this.d
      const echo=delay[d],other=delay[(d+Math.floor(sr*.0064))%delay.length]
      delay[d]=primary*power+.25*echo
      this.d=(d+1)%delay.length
      const motor=sat((primary+.23*bank*this.body)*power*2.8+.48*other+.24*echo)
      const breath=(this.high-this.low)*(.042+.21*power+.18*this.spool)*(.8+.2*Math.sin(firing))
      this.whistle=(this.whistle+(600+2170*this.spool)*dt)%1
      const turbo=.041*this.spool*Math.sin(tau*this.whistle)+this.dump*(noise-this.hiss)*.32*(.72+.28*Math.sin(28*this.dump))
      const transients=this.pop*(.25*this.high+1.65*this.road)+this.crash*(5*this.road+.72*this.high)
      this.wheel=(this.wheel+vel*80*dt/.84)%1
      const surface=vel*(this.road*(rough?2.8:.32)+this.hiss*.13+(kerb?.26*Math.sin(tau*this.wheel):0))
      const wind=vel*vel*(this.low*.47+this.high*.09)
      this.skid=(this.skid+dt*(820+360*slip+1700*this.road))%1
      const tyres=slip*(.145*Math.sin(tau*this.skid)+.37*(this.high-this.hiss))*(rough?.28:1)
      const pads=clamp(t.brake)*Math.min(1,vel*20)*(.036*Math.sin(tau*this.wheel*15)+.08*this.high)
      const common=pads+motor+breath+turbo+transients+surface+wind+tyres
      const side=.15*(other-echo)+.085*bank*this.body*power+.043*vel*(noise-this.high)
      this.cabinetL+=shell*(common+side-this.cabinetL)
      this.cabinetR+=shell*(common-side-this.cabinetR)
      const g=this.gain*(inside?.82:.95)
      L[i]=sat(this.cabinetL)*g;R[i]=sat(this.cabinetR)*g
    }
  }
}

export class RaceAudio {
  constructor(){this.state={paused:true};this.muted=false}
  async start(){
    try{
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!Context)return false
      const c=this.ctx??=new Context({latencyHint:'interactive'})
      const running=c.resume()
      if(!this.ready)this.ready=this.connect(c)
      await running
      await this.ready
      return c.state==='running'
    }catch{this.ready=null;return false}
  }
  async connect(c){
    this.master=c.createGain()
    this.master.gain.value=this.muted?0:.8
    this.master.connect(c.destination)
    try{
      await c.audioWorklet.addModule(new URL('./engine-worklet.js',import.meta.url).href)
      this.node=new AudioWorkletNode(c,'rosso-v8',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]})
      this.node.port.postMessage(this.state)
    }catch{
      const dsp=this.dsp=new EngineDSP(c.sampleRate)
      dsp.set(this.state)
      this.node=c.createScriptProcessor(1024,0,2)
      this.node.onaudioprocess=({outputBuffer:b})=>dsp.render(b.getChannelData(0),b.getChannelData(1))
    }
    this.node.connect(this.master)
  }
  update(s={},opts={}){
    const state=this.state={rpm:s.rpm??s.RPM,speed:s.speed,gear:s.gear,boost:s.boost,slip:s.slip,throttle:s.throttle,brake:s.brake,impact:s.impact,cockpit:!!opts.cockpit,surface:opts.surface??s.surface,paused:!!opts.paused}
    this.node?.port?.postMessage(state)
    this.dsp?.set(state)
  }
  mute(value){
    this.muted=!!value
    this.master?.gain.setTargetAtTime(this.muted?0:.8,this.ctx.currentTime,.014)
  }
}
