// Node 24: run node chase-motion.mjs [repo-root]. No WebGL or external packages.
// Probe four tracks at maximal grade & curvature in both directions and views,
// then verify exterior camera cuts and aspect changes do not clip the car.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const args=process.argv.slice(2);
const game=pathToFileURL(resolve(args.find(s=>!s.startsWith('--'))||'.','dist/game.js')).href;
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
    export function cases(){
      return tracks.flatMap(({id})=>{
        const map=makeTrack(THREE,id,'geometry');
        return ['curvature','grade'].flatMap(key=>[-1,1].map(sign=>{
          const p=map.points.reduce((a,b)=>a[key]*sign<b[key]*sign?b:a);
          // Sample local cornering loads up to 8 m/s², capped at 240 km/h.
          const speed=Math.min(240/3.6,Math.sqrt(8/Math.max(.0001,Math.abs(p.curvature))));
          return {id,map,s:p.s,speed,name:key+(sign===1?'+':'-')};
        }));
      });
    }
    export function begin(c,view,aspect){
      selected=trackId=c.id;track=c.map;
      cameraIndex=view;camera.aspect=aspect;camera.fov=21;camera.updateProjectionMatrix();
      const start=track.sample(c.s-2*c.speed);
      // Use the real restart path, stubbing only the status label.
      globalThis.document??={getElementById:()=>({})};
      reset();sim.reset(start.x,start.z,start.heading);visualClock=vShake=wheelSpin=0;
      placeRaceEye(start.x,start.z,start.heading);
    }
    export function frame(c,view,aspect,frameNumber){
      const speed=c.speed,dt=1/60;
      cameraIndex=view;camera.aspect=aspect;camera.updateProjectionMatrix();
      const p=track.sample(c.s-(2-frameNumber*dt)*speed);
      Object.assign(simState,{x:p.x,z:p.z,heading:p.heading,vx:speed*p.tx,vz:speed*p.tz,speed,
         yawRate:speed*p.curvature,ay:speed*speed*p.curvature,wheelAngle:Math.atan(2.45*p.curvature)});
      visualClock+=dt;visual(dt);
      camera.updateMatrixWorld(true);model.root.updateMatrixWorld(true);
      return {root:model.root,camera,THREE,viewName:cameraNames[view]};
    }
  `};
}});
const {begin,frame,cases}=await import(game);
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

const paths=cases(),rows=[];
function check(c,view,a,b,tag){
 const r=bounds(b);
 rows.push({id:c.id,view:b.viewName,a:+a.toFixed(2),name:c.name,tag,...Object.fromEntries(Object.entries(r).map(([k,v])=>[k,+v.toFixed(2)]))});
}
for(const c of paths)for(const view of [0,3])for(const a of [16/9,844/390,1940/690]){
  begin(c,view,a);
  for(let i=1;i<120;i++)frame(c,view,a,i);
  check(c,view,a,frame(c,view,a,120),'apex');
}
for(const a of [16/9,844/390,1940/690,390/844,4/3]){
  const c={...paths.at(-1),s:60,name:'straight',speed:0};begin(c,0,a);
  check(c,0,a,frame(c,0,a,1),'garage>chase');
  c.speed=160/3.6;
  for(let i=1;i<60;i++)frame(c,2,a,i);
  check(c,3,a,frame(c,3,a,60),'bumper>rear');
  check(c,0,a,frame(c,0,a,61),'rear>chase');
  check(c,0,1940/690,frame(c,0,1940/690,62),'resize to wide');
}
console.log('Number of motion tests',rows.length);
const casesOnly=rows.filter(r=>r.tag==='apex');
console.table([16/9,844/390,1940/690].flatMap(a=>['Chase','Rear ¾'].map(view=>{
 const v=casesOnly.filter(r=>r.view===view&&r.a===+a.toFixed(2));
 return {a:+a.toFixed(2),view,...Object.fromEntries(['width','height','cx','cy','top','bottom'].map(k=>[k,Math.min(...v.map(r=>r[k]))+' - '+Math.max(...v.map(r=>r[k]))]))};
})));
console.log('All '+rows.filter(r=>r.tag!=='apex').length+' first-frame transition projections stay inside the frustum.');
const fail=casesOnly.filter(r=>r.width<(r.view==='Chase'?26:14.1)||r.top<(r.view==='Chase'?39:45)||r.bottom>95||r.cy<60||r.cy>81);
if(fail.length)console.table(fail);
assert.equal(fail.length,0,'Framing failed at speed on a corner or gradient');

