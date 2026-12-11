// Node 24: from a Rosso Corsa checkout run node tests/visual/chase-smoke.mjs.
// --measure reports rather than enforcing release gates. --frozen is a control
// experiment: the simulated speed changes, but the car does not travel.
// --fps=30,60,120 runs more than one display cadence. No WebGL or packages needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const args=process.argv.slice(2);
const game=pathToFileURL(resolve(args.find(s=>!s.startsWith('--'))||'.','dist/game.js')).href;
const measure=args.includes('--measure'), frozen=args.includes('--frozen');
const cadences=(args.find(s=>s.startsWith('--fps='))?.slice(6)||'60').split(',').map(Number);
assert(cadences.every(n=>Number.isInteger(n)&&n>=15&&n<=240));
globalThis.matchMedia=()=>({matches:true});

// Keep visual(), the track, moving car geometry, and the real Three.js camera.
// Replace only the renderer/lighting and browser shell before app bootstrap.
registerHooks({load(url,context,next){
  if(url!==game)return next(url,context);
  const [source,bootstrap]=readFileSync(new URL(url),'utf8').split(/\ntry\s*\{\s*try\s*\{\s*setupRenderer\(\);/);
  assert(bootstrap,'Update fixture if renderer startup changes');
  return {format:'module',shortCircuit:true,source:source+`
    model=makeCar(THREE);simState=sim=new CarPhysics();fx=makeMotionFX(THREE,scene,true);
    renderer={shadowMap:{},render(){}};vehicleSun={update(){}};
    shadowLight=new THREE.DirectionalLight();sky=new THREE.Group();shading=new THREE.Group();
    for(let i=0;i<4;i++)wheelContact.push(new THREE.Group());
    selected=trackId='ardennes';track=makeTrack(THREE,selected,'geometry');mode='drive';
    export function run(view,aspect,kmh,fps,frozen){
      cameraIndex=view;camera.aspect=aspect;camera.updateProjectionMatrix();
      const speed=kmh/3.6,dt=1/fps;
      const start=track.sample(65-(frozen?0:2*speed));
      sim.reset(start.x,start.z,start.heading);fx.reset();visualClock=vShake=wheelSpin=0;
      placeRaceEye(start.x,start.z,start.heading);
      // Two seconds of ACTUAL movement at a steady speed over the level start
      // straight. A frozen pose hides speed-dependent world-space camera lag.
      for(let frame=1;frame<=2*fps;frame++){
        const p=track.sample(65-(frozen?0:(2-frame*dt)*speed));
        Object.assign(simState,{x:p.x,z:p.z,heading:p.heading,vx:speed*p.tx,vz:speed*p.tz,speed});
        visualClock+=dt;visual(dt);
      }
      camera.updateMatrixWorld(true);model.root.updateMatrixWorld(true);
      const eyeLocal=model.root.worldToLocal(camera.position.clone());
      return {root:model.root,camera,eyeLocal,THREE,viewName:cameraNames[view]};
    }
  `};
}});
const {run}=await import(game);
// Project actual visible mesh vertices, not a world-axis-aligned bounding box:
// a rotated box would overstate the angular size of this tapered body.
function bounds({root,camera,THREE}){
  const box=new THREE.Box3(),point=new THREE.Vector3(),m=new THREE.Matrix4();
  const vp=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  root.traverseVisible(mesh=>{
    if(!mesh.isMesh||mesh.material?.visible===false)return;
    m.multiplyMatrices(vp,mesh.matrixWorld);
    const positions=mesh.geometry.attributes.position;
    for(let i=0;i<positions.count;i++)
      box.expandByPoint(point.fromBufferAttribute(positions,i).applyMatrix4(m));
  });
  const {min,max}=box;
  assert(min.z>-1&&max.z<1&&min.x>-1&&max.x<1&&min.y>-1&&max.y<1,'Entire car inside frustum');
  return {width:(max.x-min.x)*50,height:(max.y-min.y)*50,
    cx:50+25*(min.x+max.x),cy:50-25*(min.y+max.y),top:50-50*max.y,bottom:50-50*min.y};
}
const result=[],failures=[];
for(const fps of cadences)for(const [w,h] of [[1920,1080],[844,390],[1940,690]])for(const view of [0,3]){
  const rows=[];
  for(const kmh of [0,58,160,240]){
    const app=run(view,w/h,kmh,fps,frozen),b=bounds(app);
    const {camera,eyeLocal,viewName}=app;
    const row={fps,viewport:w+'x'+h,view:viewName,kmh,...b,px:b.width*w/100,
      backM:eyeLocal.z,upM:eyeLocal.y,fovY:camera.fov,
      fovX:2*Math.atan(1/camera.projectionMatrix.elements[0])*180/Math.PI};
    rows.push(row);result.push(row);
    const label=[fps,row.viewport,viewName,kmh].join(' ');
    if(view===0?(b.width<28||b.width>48):(b.width<14.5||b.width>30))failures.push(label+' size');
    if(b.cy<61||b.cy>80||b.bottom>94||b.top<(view===0?39:45))failures.push(label+' vertical framing');
    if(Math.abs(b.cx-50)>(view===0?1.5:16))failures.push(label+' horizontal framing');
  }
  const widths=rows.map(row=>row.width);
  if(Math.min(...widths)/Math.max(...widths)<.87)
    failures.push([fps,w+'x'+h,rows[0].view,'excess speed-dependent zoom'].join(' '));
}
const rounded=result.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(2):v])));
if(args.includes('--json'))console.log(JSON.stringify(rounded,null,2));
else console.table(rounded);
if(!measure)assert.equal(failures.length,0,failures.join('\n'));

