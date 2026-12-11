// Driver inputs stay authoritative: no path following, throttle creation or
// automated steering. Speed is in m/s, track distance in m and dt in seconds.
const unit=x=>Math.max(0,Math.min(1,x||0))
const angle=d=>Math.atan2(Math.sin(d),Math.cos(d))

// Bend the response close to center, not the endpoints. At full travel
// every profile gets the same lock as before. This curve is monotone, has
// no step or extra dead zone and blends back to linear at both limits.
function steeringResponse(value,speed,profile,ramped){
  const speedBlend=unit(speed/36)
  const strength=profile==='quick' ? 0 : profile==='gentle' ? .47+.22*speedBlend : .24+.20*speedBlend
  const bend=strength*(ramped?unit(speed/12):1)
  return value*(1-bend*(1-Math.abs(value))**2)
}

// Speed envelopes are fixed to the asphalt, not the moving car. The previous
// 10 m moving sample grid could miss an apex and then apply a second jab of
// brakes. One backwards pass over two loops covers the start-line seam.
const envelopes=new WeakMap()
function curveLimit(track,s,lateral){
  const delta=angle(track.sample(s+5).heading-track.sample(s-5).heading)
  const k=Math.abs(delta)/10
  if(k<.0001)return Infinity
  const bank=track.sample(s).bank||0
  return Math.max(81,(lateral-9.81*bank*Math.sign(delta))/k)
}
function envelope(track,easy){
  const cache=envelopes.get(track)??{}
  const name=easy?'easy':'sport'
  if(cache[name])return cache[name]
  const size=Math.ceil(track.length/2),step=track.length/size
  const sq=new Float64Array(size),travel=new Float64Array(size)
  for(let i=0;i<size;i++){
    const s=i*step
    sq[i]=curveLimit(track,s,easy?6.4:8.8)
    // Uphill helps the driver shed speed; downhill needs more braking room.
    const decel=(easy?4.65:6.8)+9.81*(track.sample(s).grade||0)
    travel[i]=2*Math.max(2,decel)*step
  }
  for(let j=size*2-1;j>=0;j--){
    const i=j%size
    sq[i]=Math.min(sq[i],sq[(i+1)%size]+travel[i])
  }
  cache[name]={sq,size,step}
  envelopes.set(track,cache)
  return cache[name]
}
function preview(track,near,state,speed,easy){
  if(!track?.sample||speed<8)return Infinity
  const here=near??track.nearest?.(state.x,state.z)
  if(!Number.isFinite(here?.s)||here.distance>track.roadWidth*.6)return Infinity
  if(Math.abs(angle(state.heading-here.heading))>1.15)return Infinity
  const reserve=speed*(easy?.37:.20)
  let limit=Infinity
  if(track.length>0&&Number.isFinite(track.length)){
    const {sq,size,step}=envelope(track,easy)
    const f=((here.s/step)%size+size)%size
    const interp=i=>{
      const n=Math.floor(i),a=sq[n%size],b=sq[(n+1)%size]
      return a===b?a:a+(b-a)*(i-n)
    }
    const end=f+reserve/step
    limit=Math.min(interp(f),interp(end))
    for(let i=Math.ceil(f);i<end;i++)limit=Math.min(limit,sq[i%size])
  }else{
    // Open road / test course with no known lap length.
    const decel=easy?4.65:6.8
    const horizon=Math.min(600,speed*speed/(2*decel)+speed*.55+16)
    for(let d=0;d<horizon;d+=5){
      limit=Math.min(limit,curveLimit(track,here.s+d,easy?6.4:8.8)+2*decel*Math.max(0,d-reserve))
    }
  }
  return Math.sqrt(limit)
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
    // A held arrow and a sliding thumb share one ramp. Crossing the drag
    // threshold must not jump straight from a small tap to full lock.
    const ramped=digital||raw.padSlide===true
    if(ramped&&steer){
      const response=raw.steering==='quick' ? .86 : raw.steering==='gentle' ? 1.22 : 1
      const rise=((easy?.22:.135)+unit(speed/48)*(easy?.19:.11))*response
      this.steer=Math.sign(steer)*Math.min(Math.abs(steer),Math.abs(this.steer)+time/rise*(1+unit(speed/12)*(easy?.24:0)))
    }else this.steer=steer
    const high=unit((speed-12)/36)
    const cornering=unit((Math.abs(state.yawRate||0)*speed-5)/5)
    const steeringLoad=Math.max(cornering,unit(state.slip))
    const gain=easy?1-.49*unit((speed-10)/31)-steeringLoad*.04:1-high*.11-steeringLoad*.075
    const demandSteer=steeringResponse(this.steer,speed,raw.steering,ramped)*gain
    const throttle=unit(raw.throttle),brake=unit(raw.brake)
    // Steering assistance is independent of pedal control. Do not even
    // sample the circuit or request a stability-brake pulse in direct mode.
    if(raw.cornerAssist!==true){
      this.limit=Infinity
      this.autoBrake=0
      this.brake=brake
      this.throttle=brake?0:throttle
      return {...raw,stability:false,steer:demandSteer,quickReturn:true,brake,throttle:this.throttle}
    }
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
    return {...raw,stability:easy,steer:demandSteer,quickReturn:true,brake:outputBrake,
      throttle:outputBrake?0:this.throttle*unit(-excess/(easy?3.6:1.8))}
  }
}
