import {TiltWheel} from './driving-input.js?v=9';

// An exposed API or even one finite (sometimes zeroed) reading is not proof
// that steering works. Only a change beyond the wheel's dead band proves it.
const help='Use the arrows, or check Motion sensors in Brave and the browser’s Sensors permission on GrapheneOS.';
const messages={
  off:['Tilt off',''],
  asking:['Checking…','Allow motion access to steer, or use the arrows.'],
  checking:['Checking…','Hold your phone in its normal driving position.'],
  ready:['Tilt ready','Tilt left or right to start steering.'],
  still:['Tilt ready','No movement yet. '+help],
  on:['Tilt on',''],
  denied:['Retry tilt','Motion access was denied. Check site permissions or use the arrows.'],
  error:['Retry tilt','Couldn’t request motion access. Try again or use the arrows.'],
  unavailable:['Retry tilt','No orientation API here. Open the game directly in a browser or use the arrows.'],
  empty:['Retry tilt','No usable tilt readings. '+help],
  silent:['Retry tilt','No tilt signal. '+help],
};

export class TiltSession {
  constructor(host=globalThis,now=()=>performance.now()){
    this.host=host;this.now=now;this.wheel=new TiltWheel();
    this.state='off';this.enabled=false;this.listening=false;
    this.driving=false;this.request=0;
    this.receive=e=>this.measure(e);
  }
  bind(button,notice,centerButton){
    this.button=button;this.notice=notice;this.centerButton=centerButton;
    if(centerButton)centerButton.onclick=()=>{
      // Use the last reading: some phones won't send another until moved.
      if(!this.listening||this.wheel.center===null)return;
      this.wheel.recenter();this.started=this.now();
      this.show(this.active?'on':'ready');
      this.notice.textContent='Centered. Tilt left or right to steer.';
      this.hideAt=this.now()+1800;
    };
    button.hidden=false;button.onclick=()=>this.toggle();
    const rotate=()=>{if(this.listening)this.reset(true)};
    const orientation=this.host.screen?.orientation;
    if(orientation?.addEventListener)orientation.addEventListener('change',rotate);
    else this.host.addEventListener('orientationchange',rotate);
    this.show('off');
  }
  get active(){return this.state==='on'}
  show(state){
    this.state=state;
    const [label,hint]=messages[state];
    this.button.textContent=label;
    if(this.centerButton)this.centerButton.hidden=!this.listening||this.wheel.center===null;
    this.button.setAttribute('aria-pressed',String(this.active));
    this.notice.textContent=hint;
    this.hideAt=hint?this.now()+8000:0;
  }
  async toggle(){
    if(this.enabled||this.state==='asking')return this.stop('off');
    const token=++this.request;
    try{
      const api=this.host.DeviceOrientationEvent;
      if(!api)return this.stop('unavailable');
      // Call synchronously inside the tap on browsers that require a prompt.
      if(typeof api.requestPermission==='function'){
        this.show('asking');
        const permission=await api.requestPermission();
        if(token!==this.request)return;
        if(permission!=='granted')return this.stop('denied');
      }
      this.enabled=true;
      this.reset(this.driving);
    }catch(error){
      if(token===this.request)this.stop(error?.name==='NotAllowedError'?'denied':'error');
    }
  }
  stop(reason){
    ++this.request;
    this.enabled=false;
    this.reset(this.driving);
    this.show(reason);
  }
  reset(driving){
    this.driving=driving;
    this.wheel.reset();
    if(this.listening){
      this.host.removeEventListener?.('deviceorientation',this.receive);
      this.listening=false;
    }
    if(!this.enabled)return;
    if(!driving)return this.show('off');
    this.started=this.now();this.seen=false;
    this.show('checking');
    this.host.addEventListener('deviceorientation',this.receive);
    this.listening=true;
  }
  measure({beta,gamma}){
    if(!this.listening)return;
    this.seen=true;
    const angle=this.host.screen?.orientation?.angle??this.host.orientation??0;
    if(![beta,gamma,angle].every(Number.isFinite)){
      // Some browsers send a single all-null event when blocked. A later
      // valid sample can still arrive during the initial grace period.
      if(this.active)this.stop('empty');
      return;
    }
    const before=this.wheel.angle;
    this.wheel.measure(beta,gamma,angle);
    if(this.wheel.angle!==before){
      this.started=this.now();
      this.show('ready');
    }else if(!this.active&&this.wheel.target!==0)this.show('on');
  }
  sample(dt){
    if(!this.listening&&!this.hideAt)return 0;
    const now=this.now();
    if(this.hideAt&&now>=this.hideAt){this.notice.textContent='';this.hideAt=0}
    if(!this.listening)return 0;
    if(this.state==='checking'&&now-this.started>=2500)this.stop(this.seen?'empty':'silent');
    if(this.state==='ready'&&now-this.started>=4000)this.show('still');
    // Orientation events can be change-only. A long, steady bend needs
    // the last good value until a new event, a pause or a reset.
    return this.active?this.wheel.sample(dt):0;
  }
}
