// Driver inputs stay authoritative: no path following, throttle creation or
// automated steering. Speed is in m/s, track distance in m and dt in seconds.
const unit=x=>Math.max(0,Math.min(1,x||0))
const angle=d=>Math.atan2(Math.sin(d),Math.cos(d))

// Estimate safe entry speeds from heading change over road segments.
// Work backwards with v² = entry² + 2*a*distance, reserving reaction time.
function preview(track,near,state,speed,easy){
  if(!track?.sample || speed<8)return Infinity
  const here=near??track.nearest?.(state.x,state.z)
  if(!Number.isFinite(here?.s) || here.distance>track.roadWidth*.6)return Infinity
  if(Math.abs(angle(state.heading-here.heading))>1.15)return Infinity
  const lateral=easy?6.4:8.8, decel=easy?5.1:6.8
  const horizon=Math.min(600,speed*speed/(2*decel)+speed*.55+16)
  const stride=10, reserve=speed*(easy?.37:.20)
  let previous=track.sample(here.s-stride*.5).heading, limitSq=Infinity
  for(let d=0;d<horizon;d+=stride){
    const heading=track.sample(here.s+d+stride*.5).heading
    const curvature=Math.abs(angle(heading-previous))/stride
    previous=heading
    if(curvature>.0001){
      const entrySq=Math.max(9*9,lateral/curvature)
      limitSq=Math.min(limitSq,entrySq+2*decel*Math.max(0,d-reserve))
    }
  }
  return Math.sqrt(limitSq)
}

export class DriverAssist{
  constructor(){this.reset()}
  reset(){this.steer=this.throttle=this.brake=this.autoBrake=0;this.limit=Infinity}
  update(dt,raw,state,track,mode='easy',near){
    const easy=mode==='easy'||mode==='assisted'||mode==='default'
    if((!easy&&mode!=='sport')||raw.reverse||state.reversing){
      this.reset()
      return raw
    }
    const time=Math.min(.1,Math.max(0,dt||0)),speed=Math.abs(state.speed||0)
    const steer=Math.max(-1,Math.min(1,raw.steer||0))
    const digital=raw.digitalSteer??(Math.abs(steer)===1)
    // Release and reversal are immediate here; the chassis already applies
    // rack inertia. A quick thumb tap should not swing into the next bend.
    if(steer*this.steer<=0)this.steer=0
    if(digital&&steer){
      const rise=(easy?.22:.135)+unit(speed/48)*(easy?.19:.11)
      this.steer=Math.sign(steer)*Math.min(Math.abs(steer),Math.abs(this.steer)+time/rise)
    }else this.steer=steer
    const high=unit((speed-12)/36)
    const cornering=unit((Math.abs(state.yawRate||0)*speed-5)/5)
    const steeringLoad=Math.max(cornering,unit(state.slip))
    const gain=1-high*(easy?.27:.11)-steeringLoad*(easy?.15:.075)
    const throttle=unit(raw.throttle),brake=unit(raw.brake)
    // Never soften analog brake input. Optional one-button progressive
    // braking starts with immediate bite and reaches full force in 80 ms.
    this.brake=raw.digitalPedals===true&&brake===1?
      Math.min(1,Math.max(.45,this.brake)+time/.145):brake
    this.throttle=brake?0:raw.digitalPedals!==false&&throttle===1?
      Math.min(1,this.throttle+time/(easy?.26:.14)):throttle
    this.limit=preview(track,near,state,speed,easy)
    const excess=speed-this.limit
    const demand=unit((excess+.35)/3.5)*(easy?.73:.28)
    this.autoBrake+=(demand-this.autoBrake)*(1-Math.exp(-time/.055))
    if(this.autoBrake<.005)this.autoBrake=0
    const outputBrake=Math.max(this.brake,this.autoBrake)
    return {...raw,steer:this.steer*gain,brake:outputBrake,
      throttle:outputBrake?0:this.throttle*unit(-excess/(easy?3.6:1.8))}
  }
}
