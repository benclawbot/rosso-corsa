// Compare steering response from two checkouts without a browser or a sensor.
// node tests/visual/steering-comparison.mjs /path/to/build08 /path/to/build09
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const dt=1/120,deg=180/Math.PI,rows=[];
for(const checkout of process.argv.length>2?process.argv.slice(2):['.']){
 const from=name=>import(pathToFileURL(resolve(checkout,'dist',name+'.js')).href);
 const [{CarPhysics},{DriverAssist},{TiltWheel}]=await Promise.all(['physics','driver-assist','driving-input'].map(from));
 for(const kmh of [72,144,216])for(const offset of [8,18]){
  const wheel=new TiltWheel(),assist=new DriverAssist(),car=new CarPhysics();
  car.speed=kmh/3.6;car.vz=-car.speed;
  const step=()=>{
   const raw={steer:wheel.sample(dt),steering:'balanced',digitalSteer:false,cornerAssist:false,ABS:true,TC:true};
   car.step(dt,assist.update(dt,raw,car,null,'easy'));
  };
  wheel.measure(0,0,0);
  wheel.measure(0,offset,0);
  for(let i=0;i<120;i++)step();
  const initial=car.steer, heading=car.heading;
  let settle=null;
  wheel.measure(0,0,0);
  for(let i=1;i<=120;i++){
   step();
   if(settle===null&&Math.abs(car.steer)<=Math.abs(initial)*.1)settle=Math.round(i*dt*1000);
  }
  rows.push({checkout,kmh,offset,returnTo10PercentMs:settle,
   yawAfterCenterDegrees:+((car.heading-heading)*deg).toFixed(3)});
 }
}
console.table(rows);
