// Planar two-axle model. SI, +yaw clockwise facing down -Z. Parameters are
// estimates for a lightweight late-eighties twin-turbo; not telemetry data.
const M = 1100, L = 2.45, A = L*.58, B = L-A, I = 1590, G = 9.81;
const ratios = [0, 10.55, 7.18, 5.26, 3.96, 3.01];
const wheel = .335, rpmPerMS = 30 / (Math.PI * wheel);
const clamp = (x,lo=0,hi=1) => Math.max(lo,Math.min(hi,x));
const lag = (x,t,dt,tau) => t + (x-t)*Math.exp(-dt/tau);
// Friction coefficient and rolling resistance
const roads = {
  asphalt:[1.10,.014], kerb:[.94,.026], wet:[.75,.021],
  grass:[.48,.107], dirt:[.58,.074], gravel:[.53,.165], sand:[.44,.196]
};
roads.curb = roads.kerb;

export class CarPhysics {
  constructor(){ this.reset(); }
  reset(x=0,z=0,heading=0){
    Object.assign(this,{x,z,heading,vx:0,vz:0,speed:0,gear:1,rpm:1050,boost:0,
      steer:0,wheelAngle:0,yawRate:0,slip:0,throttle:0,brake:0,impact:0,
      ax:0,ay:0,shiftTime:0,up:false,down:false,reversing:false});
    return this;
  }
  step(dt,input={},surface='asphalt',slope){
    if (!(dt>0)) return this;
    dt=Math.min(.25,dt);
    const n=Math.ceil(dt*180), road=Object.hasOwn(roads,surface)?roads[surface]:roads.asphalt;
    // pitch is positive uphill; roll is positive with the right edge high.
    const gx=-G*Math.sin(slope?.pitch||0),gy=-G*Math.sin(slope?.roll||0);
    for(let i=0;i<n;i++) this.integrate(dt/n,input,road,gx,gy);
    return this;
  }
  integrate(dt,k,[mu,rr],gx=0,gy=0){
    const sh=Math.sin(this.heading), ch=Math.cos(this.heading);
    const u=this.vx*sh-this.vz*ch, v=this.vx*ch+this.vz*sh;
    const speed=Math.abs(u);
    this.reversing=!!k.reverse && u<1;
    this.brake=clamp(k.brake||0);
    this.throttle=lag(this.throttle,(this.reversing?1:clamp(k.throttle||0))*(1-this.brake),dt,.047);
    // Only assisted steering takes up slack faster and unwinds promptly.
    // Never change tire grip, target angle or direction to correct a line.
    const rack=clamp(k.steer||0,-1,1);
    const unwinding=this.steer*rack<=0||Math.abs(rack)<Math.abs(this.steer);
    const tau=k.quickReturn ? (unwinding ? .036 : .060) : .084;
    this.steer=lag(this.steer,rack,dt,tau);
    // Angle envelope permits tight paddock turns without twitchy highway input.
    const delta=this.wheelAngle=this.steer*(.032+.48/(1+(speed/10)**2));
    const cs=Math.cos(delta), sn=Math.sin(delta);
    this.shiftTime=Math.max(0,this.shiftTime-dt);
    let gear=this.gear;
    const rev=speed*rpmPerMS*ratios[gear];
    if (!this.shiftTime){
      if (k.shiftUp && !this.up) gear++;
      else if(k.shiftDown && !this.down) gear--;
      else if(k.automatic!==false) {
        if(rev>7500) gear++;
        if(rev<3350) gear--;
      }
      gear=clamp(gear,1,5);
      if(gear!==this.gear && speed*rpmPerMS*ratios[gear]<7800){
        this.gear=gear;
        this.shiftTime=.17;
      }
    }
    this.up=!!k.shiftUp; this.down=!!k.shiftDown;
    const load=this.shiftTime?0:this.throttle;
    // The clutch initially lets the motor flare, then loads it down until
    // output shaft and engine speeds match. No sustained 3500 rpm plateau.
    const shaft=speed*rpmPerMS*ratios[this.gear];
    const takeup=1050+(2670-950*clamp(shaft/3350))*load;
    const rpmTarget=Math.max(takeup,shaft);
    this.rpm=lag(this.rpm,Math.min(8100,rpmTarget),dt,.066);
    const spool=load*clamp((this.rpm-1900)/2150);
    this.boost=lag(this.boost,spool,dt,spool>this.boost?.31:.115);
    const torque=(301+276*this.boost)*(1-.235*clamp((this.rpm-4900)/2900)**1.45);
    const drive=load*torque*ratios[this.gear]*.90/wheel*clamp((7900-this.rpm)/155);
    const thrust=this.reversing?-3550*load*clamp((8+u)/2):u<0 && !k.throttle?0:drive;
    const coast=(1-load)*clamp((speed-3)/6)*ratios[this.gear]*57;
    // Quasi-static pitch transfer, mild aero load and rear-biased drive.
    const weight=M*G+.31*u*u;
    const front=clamp(.42*weight-M*.44*this.ax/L,.18*weight,.74*weight);
    const ff=mu*front, fr=mu*(weight-front);
    const brake=M*G*1.22*this.brake;
    const sign=Math.sign(u);
    const abs=k.ABS!==false;
    const locking=!abs && brake>weight*mu && speed>2;
    const fxF=-sign*Math.min(brake*.62,ff*(locking?.79:abs?.97:1));
    const request=thrust-sign*(brake*.38+coast);
    const spin=Math.max(0,request/fr-1);
    const tc=k.TC!==false;
    const corner=clamp(Math.abs(delta)*u*u/(L*G*mu),0,.98);
    const reserve=Math.sqrt(1-corner*corner);
    const fxR=clamp(request,-fr*(locking?.79:abs?.97:1),fr*(tc?.97*reserve:1-.16*clamp(spin*2)));
    // Friction ellipses couple lateral authority to braking / wheelspin.
    const sf=Math.atan2(v+A*this.yawRate,Math.max(3,speed))-delta*clamp(u/3,-1,1);
    const sr=Math.atan2(v-B*this.yawRate,Math.max(3,speed));
    const fyF=-Math.tanh(10*sf)*Math.sqrt(Math.max(0,ff*ff-fxF*fxF))*(locking?.15:1);
    const fyR=-Math.tanh(12*sr)*Math.sqrt(Math.max(0,fr*fr-fxR*fxR))*(tc?1:1-.8*clamp(spin*2));
    const frontLat=fyF*cs+fxF*sn;
    const resist=sign*(.395*u*u+rr*M*G);
    let ax=(fxF*cs-fyF*sn+fxR-resist)/M;
    // Assisted only: model a short outside-wheel brake pulse if the rear
    // rotates faster than the steering rack demands. It only dissipates yaw;
    // no track data or automatic counter-steering enters this calculation.
    if(k.stability && u>8){
      const ref=clamp(u*Math.tan(delta)/(L+.00225*u*u),-9/u,9/u);
      const excess=Math.abs(this.yawRate)-Math.sign(this.yawRate)*ref-.025;
      if(excess>0){
        const halfTrack=.82, demand=clamp((u-8)/10)*Math.min(.19*weight*mu,excess*8*I/halfTrack);
        const bias=Math.min(demand,Math.max(0,-fxF)*.38);
        const grip=Math.sqrt(Math.max(0,(ff+fr)**2-(frontLat+fyR)**2));
        const extra=Math.min(demand-bias,Math.max(0,grip+fxF+fxR));
        this.yawRate-=Math.sign(this.yawRate)*Math.min(Math.abs(this.yawRate),(bias+extra)*halfTrack/I*dt);
        ax-=extra/M;
      }
    }
    // Ground contact (rather than gravity) is what pitches the body.
    const contactX=ax;
    ax+=gx;
    if((u+ax*dt)*sign<0 && (!load || this.brake)) ax=-u/dt;
    if(speed<.05 && Math.abs(thrust)<brake+rr*M*G) ax=-u/dt;
    const contactY=(frontLat+fyR)/M;
    const ay=contactY+gy*clamp(speed/2);
    this.ax=lag(this.ax,gx?contactX:ax,dt,.095);
    this.ay=lag(this.ay,contactY,dt,.062);
    this.yawRate+=(A*frontLat-B*fyR)/I*dt;
    this.yawRate*=Math.exp(-dt*(.23+(tc?1.6*clamp(Math.abs(sr)*5):0)));
    this.heading+=this.yawRate*dt;
    this.vx+=(ax*sh+ay*ch)*dt;
    this.vz+=(-ax*ch+ay*sh)*dt;
    this.speed=Math.hypot(this.vx,this.vz);
    if(this.speed<.06 && load<.03) this.speed=this.vx=this.vz=this.yawRate=0;
    this.x+=this.vx*dt;this.z+=this.vz*dt;
    const skid=Math.max(Math.abs(sf),Math.abs(sr));
    this.slip=lag(this.slip,clamp(Math.max((skid-.055)*6*clamp(speed/6),tc?0:spin*2,locking?1:0)),dt,.05);
    this.impact*=Math.exp(-dt*8);
  }
  collide(nx,nz,penetration=0){
    const length=Math.hypot(nx,nz);
    if(!length)return 0;
    nx/=length;nz/=length;
    this.x+=nx*Math.max(0,penetration);this.z+=nz*Math.max(0,penetration);
    const closing=-(this.vx*nx+this.vz*nz);
    if(closing<=0)return 0;
    const friction=1-Math.min(.33,.27*closing/Math.max(1,this.speed));
    this.vx=(this.vx+nx*closing)*friction+nx*.12*closing;
    this.vz=(this.vz+nz*closing)*friction+nz*.12*closing;
    this.speed=Math.hypot(this.vx,this.vz);
    this.yawRate*=.48;
    this.impact=Math.max(this.impact,clamp(closing/14));
    return closing;
  }
}
