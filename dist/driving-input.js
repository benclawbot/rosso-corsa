// Sensor samples are in the device's natural axes. Transform gravity to the
// current screen axes first, including 270° (which iOS may report as -90°).
// This also avoids a sudden left/right flip when beta wraps at ±180°.
const rad=Math.PI/180;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export class TiltWheel{
  constructor(){this.reset()}
  reset(){this.center=null;this.angle=null;this.value=this.target=0}
  measure(beta,gamma,angle=0){
    if(![beta,gamma,angle].every(Number.isFinite))return;
    const a=(angle%360+360)%360;
    if(a!==this.angle){this.reset();this.angle=a}
    const roll=Math.cos(beta*rad)*Math.sin(gamma*rad)*Math.cos(a*rad)
              +Math.sin(beta*rad)*Math.sin(a*rad);
    const tilt=Math.asin(clamp(roll,-1,1))/rad;
    if(this.center===null)this.center=tilt;
    const offset=tilt-this.center;
    // Continuous dead band: resting thumbs shouldn't pull to one side.
    const t=clamp((Math.abs(offset)-1.65)/(28-1.65),0,1);
    this.target=Math.sign(offset)*t*(.78+.22*t);
  }
  sample(dt){
    // Time-based filtering, not a fixed fraction per sensor callback.
    this.value+=(this.target-this.value)*(1-Math.exp(-dt/.045));
    if(Math.abs(this.value)<.0001)this.value=0;
    return this.value;
  }
}

// Pointer capture stays on the original button. Keep independent steering and
// pedal banks so a thumb can slide across its pair without releasing the other.
export class TouchPedals{
  constructor(){this.pointers=new Map();this.buttons={};this.clear()}
  clear(){
    this.pointers.clear();
    this.steer=this.throttle=this.brake=0;
    this.steering=false;this.digital=true;
    for(const b of Object.values(this.buttons))b.classList.remove('hit');
  }
  bind(buttons){
    for(const b of buttons)this.buttons[b.dataset.input]=b;
    for(const b of buttons){
      const id=b.dataset.input, left=id==='left'||id==='right';
      const first=this.buttons[left?'left':'brake'],second=this.buttons[left?'right':'throttle'];
      b.onpointerdown=e=>{
        if(e.button!==0&&e.button!==undefined)return;
        e.preventDefault();
        b.setPointerCapture?.(e.pointerId);
        const a=first.getBoundingClientRect(),z=second.getBoundingClientRect();
        const p={left,id,button:b,start:e.clientX,sliding:false,
          middle:(a.right+z.left)/2,range:Math.max(1,(z.right-a.left)/4),
          lo:a.left-28,hi:z.right+28,top:a.top-32,bottom:a.bottom+32,
          value:b===first?-1:1};
        this.pointers.set(e.pointerId,p);
        this.read();
      };
      b.onpointermove=e=>{
        const p=this.pointers.get(e.pointerId);
        if(!p||p.button!==b)return;
        const x=e.clientX,y=e.clientY;
        if(x<p.lo||x>p.hi||y<p.top||y>p.bottom)p.value=0;
        else if(!p.sliding&&Math.abs(x-p.start)<6)p.value=b===first?-1:1;
        else{
          p.sliding=true;
          const u=clamp((x-p.middle)/p.range,-1,1);
          // Gap is neutral. Slide within the arrows for fine steering;
          // slide fully across the pedals to swap from gas to brake.
          p.value=Math.abs(u)<.13?0:p.left?Math.sign(u)*(Math.abs(u)-.13)/.87:Math.sign(u);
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
    this.steer=r-l;this.brake=b;this.throttle=b?0:t;
    this.buttons.left.classList.toggle('hit',l>0);
    this.buttons.right.classList.toggle('hit',r>0);
    this.buttons.brake.classList.toggle('hit',b>0);
    this.buttons.throttle.classList.toggle('hit',this.throttle>0);
  }
}
