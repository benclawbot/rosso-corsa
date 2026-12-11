// Node 24. Run from the project root: node tests/visual/cockpit-smoke.mjs
// Exercise the actual visual(dt) and Three.js projection, replacing only GL,
// lighting and browser setup. No application files, devices or records touched.
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const game=pathToFileURL(process.cwd()+'/dist/game.js').href;
globalThis.matchMedia=()=>({matches:true});
registerHooks({load(url,context,next){
  if(url!==game)return next(url,context);
  const [source,bootstrap]=readFileSync(new URL(url),'utf8').split(/\ntry\s*\{\s*try\s*\{\s*setupRenderer\(\);/);
  assert(bootstrap,'Update fixture if the renderer boundary changes');
  return {format:'module',shortCircuit:true,source:source+`
    model=makeCar(THREE);simState=sim=new CarPhysics();fx=makeMotionFX(THREE,scene,true);
    renderer={shadowMap:{},render(){}};vehicleSun={update(){}};
    shadowLight=new THREE.DirectionalLight();sky=new THREE.Group();shading=new THREE.Group();
    mode='drive';camera.aspect=844/390;camera.updateProjectionMatrix();
    export const ids=tracks.map(t=>t.id);
    export function circuit(id){track=makeTrack(THREE,id,'geometry');return track;}
    export function sample(index,dt,road,state){
      cameraIndex=index;surface=road;Object.assign(simState,state);
      visualClock+=dt;visual(dt);camera.updateMatrixWorld(true);
      const local=model.root.worldToLocal(camera.position.clone());
      const hub=model.steeringWheel.getWorldPosition(new THREE.Vector3()).project(camera);
      const dir=camera.getWorldDirection(new THREE.Vector3());
      return {offset:local.distanceTo(new THREE.Vector3(-.36,1.03,-.09)),
        eyeY:local.y,hubY:(1-hub.y)*195,fov:camera.fov,yaw:Math.atan2(dir.x,-dir.z)};
    }
  `};
}});
const {sample,circuit,ids}=await import(game);
const span=(rows,k)=>Math.max(...rows.map(p=>p[k]))-Math.min(...rows.map(p=>p[k]));
for(const id of ids){
  const track=circuit(id), start=track.sample(50);
  for(const fps of [30,60,120]){
    const steady=(view,road,speed=65)=>{
      // Isolate any camera shake by holding a constant pose.
      const pose={x:start.x,z:start.z,heading:start.heading,speed,vz:start.tz*speed,
        vx:start.tx*speed,ax:0,ay:0,impact:0};
      for(let i=0;i<fps*2;i++)sample(view,1/fps,road,pose);
      return Array.from({length:fps},()=>sample(view,1/fps,road,pose));
    };
    const asphalt=steady(1,'asphalt'), kerb=steady(1,'kerb'), idle=steady(1,'asphalt',0);
    const shake=rows=>({eyeMm: +(1000*span(rows,'eyeY')).toFixed(3),hubPx:+span(rows,'hubY').toFixed(3)});
    console.log({id,fps,asphalt:shake(asphalt),kerb:shake(kerb)});
    for(const frames of [asphalt,kerb, idle]){
      assert(span(frames,'hubY')<.01,'steady steering wheel projection');
      assert(frames.every(p=>p.offset<1e-8),'eye stays at its seat mount');
    }
    assert(Math.abs(asphalt[0].fov-idle[0].fov)<.05,'no zoom induced by speed');
    // Advance along a banked section under braking/steering. Yaw is direct,
    // and a collision does not break the attachment to the interior.
    for(let i=0;i<fps;i++){
      const p=track.sample(380+30*i/fps);
      const v=sample(1,1/fps,'asphalt',{x:p.x,z:p.z,heading:p.heading,ax:-9,ay:7,speed:30,
        vx:p.tx*30,vz:p.tz*30,steer:.8,impact:Math.exp(-8*i/fps)});
      assert(v.offset<1e-8);
      assert(Math.abs(Math.sin(v.yaw-p.heading))<1e-8 && Math.cos(v.yaw-p.heading)>0);
    }
    for(const view of [0,2,3]){
      const other=steady(view,'asphalt');
      assert(span(other,'eyeY')>.015,'other racing cameras retain road movement');
    }
  }
}
