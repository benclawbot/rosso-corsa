// Sensor samples are in the device's natural axes. Transform gravity to the
// current screen axes first, including 270° (which iOS may report as -90°).
// This also avoids a sudden left/right flip when beta wraps at ±180°.
const rad=Math.PI/180;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export class TiltWheel{
  constructor(){this.reset()}
  reset(){this.center=null;this.angle=null;this.value=this.target=0;this.plane=null}
  degrees(){
    const gain=1+this.mix*(1/Math.max(.5,this.plane)-1);
    return Math.asin(clamp(this.roll*gain,-1,1))/rad;
  }
  recenter(){
    if(this.plane===null)return;
    // Blend normalization in over shallow grips. No abrupt gain change
    // when calibrating just above vs below 30°, and at most 2× gain.
    const elevation=clamp((this.plane-.25)/.25,0,1);
    const upright=clamp((.9-Math.abs(this.roll)/Math.max(.25,this.plane))/.2,0,1);
    this.mix=elevation*upright;
    this.center=this.degrees();this.value=this.target=0;
  }
  measure(beta,gamma,angle=0){
    if(![beta,gamma,angle].every(Number.isFinite))return;
    const a=(angle%360+360)%360;
    if(a!==this.angle){this.reset();this.angle=a}
    const x=Math.cos(beta*rad)*Math.sin(gamma*rad),y=Math.sin(beta*rad);
    this.roll=x*Math.cos(a*rad)+y*Math.sin(a*rad);
    // Screen rotation like a steering wheel should have the same effect
    // whether the phone is upright or pitched back. If calibrated nearly
    // flat, keep the original gravity control instead of amplifying noise.
    this.plane=Math.hypot(x,y);
    if(this.center===null)this.recenter();
    const offset=this.degrees()-this.center;
    // Continuous dead band: resting thumbs shouldn't pull to one side.
    const t=clamp((Math.abs(offset)-1.65)/(28-1.65),0,1);
    this.target=Math.sign(offset)*t*(.78+.22*t);
  }
  sample(dt){
    // Keep sensor noise out of turn-in, but never keep asking the rack to
    // turn the wrong way after the driver has come back through center.
    if(this.target*this.value<=0)this.value=0;
    const tau=Math.abs(this.target)<Math.abs(this.value) ? .016 : .030;
    this.value+=(this.target-this.value)*(1-Math.exp(-dt/tau));
    if(Math.abs(this.value)<.0001)this.value=0;
    return this.value;
  }
}

// Each contact owns its original control until release. Steering can slide
// across both arrows, but only a fresh press can engage the other pedal.
export class TouchPedals{
  constructor(){this.pointers=new Map();this.buttons={};this.clear()}
  clear(){
    this.pointers.clear();
    this.steer=this.throttle=this.brake=0;
    this.gasHeld=false;
    this.resetReverse();
    this.steering=false;this.digital=true;
    for(const b of Object.values(this.buttons))b.classList.remove('hit');
  }
  resetReverse(){
    this.holdTime=0;
    this.reverseBlocked=false;
    this.reversing=false;
    this.reverseHint('HOLD · R');
  }
  reverseHint(label){
    if(this.hint&&this.hint.textContent!==label){
      this.hint.textContent=label;
      this.buttons.brake.classList.toggle('in-reverse',this.reversing);
    }
  }
  // Only a fresh press near rest can back up. Normal braking from speed
  // stays braking even if the driver holds the pedal all the way to zero.
  sampleReverse(dt,speed,blocked){
    if(!this.brake)return false;
    if(blocked||this.gasHeld||(!this.reversing&&speed>=.8)){
      this.reverseBlocked=true;
      this.reversing=false;
    }
    if(this.reverseBlocked){
      this.reverseHint(speed<.8?'REPRESS':'');
      return false;
    }
    this.holdTime+=dt;
    this.reversing=this.holdTime>=.6;
    this.reverseHint(this.reversing?'REVERSE':'HOLD…');
    return this.reversing;
  }
  bind(buttons){
    for(const b of buttons)this.buttons[b.dataset.input]=b;
    this.hint=this.buttons.brake?.querySelector?.('small');
    for(const b of buttons){
      const id=b.dataset.input, left=id==='left'||id==='right';
      const sign=id==='left'||id==='brake'?-1:1;
      b.onpointerdown=e=>{
        if(e.button!==0&&e.button!==undefined)return;
        e.preventDefault();
        b.setPointerCapture?.(e.pointerId);
        const p={left,button:b,value:sign};
        if(left){
          const a=this.buttons.left.getBoundingClientRect(),z=this.buttons.right.getBoundingClientRect();
          Object.assign(p,{start:e.clientX,sliding:false,
            middle:(a.right+z.left)/2,range:Math.max(1,(z.right-a.left)/4),
            lo:a.left-28,hi:z.right+28,top:a.top-32,bottom:a.bottom+32});
        }else{
          // Allow a little thumb drift as the phone tilts. Keep the gap
          // neutral and never transfer a captured finger to another pedal.
          const r=b.getBoundingClientRect();
          Object.assign(p,{lo:r.left-8,hi:r.right+8,top:r.top-18,bottom:r.bottom+18});
        }
        this.pointers.set(e.pointerId,p);
        this.read();
      };
      b.onpointermove=e=>{
        const p=this.pointers.get(e.pointerId);
        if(!p||p.button!==b)return;
        const x=e.clientX,y=e.clientY;
        if(x<p.lo||x>p.hi||y<p.top||y>p.bottom)p.value=0;
        else if(!p.left||(!p.sliding&&(p.start-x)*sign<8&&(x-p.middle)*sign>0))p.value=sign;
        else{
          p.sliding=true;
          const u=clamp((x-p.middle)/p.range,-1,1);
          // The center of the steering pad is neutral.
          p.value=Math.abs(u)<.13?0:Math.sign(u)*(Math.abs(u)-.13)/.87;
        }
        this.read();
      };
      b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
        if(this.pointers.get(e.pointerId)?.button!==b)return;
        this.pointers.delete(e.pointerId);
        this.read();
      };
      b.oncontextmenu=e=>e.preventDefault();
    }
  }
  read(){
    let l=0,r=0,b=0,t=0;
    this.steering=false;this.digital=true;
    for(const p of this.pointers.values()){
      if(p.left){
        this.steering=true;
        if(p.sliding)this.digital=false;
        l=Math.max(l,-p.value);r=Math.max(r,p.value);
      }else{
        b=Math.max(b,-p.value);t=Math.max(t,p.value);
      }
    }
    if(!b){
      this.resetReverse();
      // Sliding out and back in isn't a new press.
      for(const p of this.pointers.values())if(p.button===this.buttons.brake)this.reverseBlocked=true;
    }
    this.gasHeld=t>0;
    this.steer=r-l;this.brake=b;this.throttle=b?0:t;
    this.buttons.left.classList.toggle('hit',l>0);
    this.buttons.right.classList.toggle('hit',r>0);
    this.buttons.brake.classList.toggle('hit',b>0);
    this.buttons.throttle.classList.toggle('hit',this.throttle>0);
  }
}
