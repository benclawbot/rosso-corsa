import * as THREE from './vendor/three.module.min.js';
import {makeCar} from './car.js?v=4';
import {makeTrack,tracks} from './tracks.js?v=4';
import {CarPhysics} from './physics.js';
import {RaceAudio} from './audio.js';
import {CanvasRaceView} from './compat.js';
import {makeLightProbes} from './lighting.js';
import {makeMotionFX} from './motion-fx.js';
import {makePaddock} from './paddock.js';
import {DriverAssist} from './driver-assist.js';
import {makeFinish} from './finish.js';

const $=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const lerp=(a,b,t)=>a+(b-a)*t;
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const clockstr=n=>Number.isFinite(n)?Math.floor(n/60)+':'+(n%60).toFixed(3).padStart(6,'0'):'—';
const coarse=matchMedia('(pointer:coarse)').matches;
const quality=coarse?'medium':'high';
const keys=new Set(), pointers=new Map(), driver=new DriverAssist();
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(57,1,.07,2800);
const look=new THREE.Vector3(),want=new THREE.Vector3(),eye=new THREE.Vector3();
const shadowCenter=new THREE.Vector3(), forward=new THREE.Vector3();
const wheelContact=[];const tyreCenter=new THREE.Vector3();
let renderer,fallback,sim,audio,model,simState,track,shadowLight,shading,sky,environment,fx,probes,paddock,hemiLight,fillLight,finish;
let setName='',inspection=false,photoAngle=0,photoDrag=null;
let selected=tracks[0].id, mode='menu', muted=false, cameraIndex=0, oldHeading=0;
let lastFrame=0, accumulator=0, visualClock=0, mapTime=0, hudTime=0, vShake=0, wheelSpin=0;
let lastS=0,crossed=false,progress=0,lapStart=0,raceTime=0,invalid=false,lastLap=NaN,best=NaN,ghostRecord=[],ghostBest=[],ghostCursor=0,ghost=null,lastGhost=-1;
let gpuMode='auto',renderRatio=1,frameEma=0,qualityStamp=0,lightRevision=0;
let assist='easy',automatic=true,lapMessage='',contactUntil=0,shiftUp=false,shiftDown=false,surface='asphalt';
let tiltOn=false,tiltValue=0,tiltCenter=null;
const cameraNames=['Chase','Cockpit','Bumper','Rear ¾'];
const cfg={
  toscana:{sun:[-.48,.71,.52],tint:0xffedda,sky:[.11,.25,.49],haze:[.76,.76,.67],fog:0xc0c1b5,density:.00053,env:.79,light:2.72,skyGain:.54},
  alpi:{sun:[.454,.744,-.491],tint:0xfff0df,sky:[.09,.21,.42],haze:[.68,.79,.87],fog:0xa0b9c8,density:.00048,env:.83,light:2.55,skyGain:.52},
 paddock:{sun:[-.48,.67,.55],tint:0xffeed9,sky:[.12,.32,.57],haze:[.8,.81,.79],fog:0xc8d3df,density:.00032,env:.95,light:3.10,skyGain:.52}
};
const defaultCfg=cfg.toscana;
const sunOffset=new THREE.Vector3();
const setMsg=s=>{if(s!==lapMessage){lapMessage=s;$('message').textContent=s}};
const shadowKeyLow=(x,z)=>Math.round(x/2)*2+'|'+Math.round(z/2)*2;
let shadowKey='';
const shader={
 uniforms:{sun:{value:new THREE.Vector3()},zenith:{value:new THREE.Color()},horizon:{value:new THREE.Color()},environmentPass:{value:0},photo:{value:null},photoMix:{value:0},skyGain:{value:.50}},
 vertexShader:'varying vec3 vD; void main(){vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
 fragmentShader:`varying vec3 vD; uniform vec3 sun; uniform vec3 zenith; uniform vec3 horizon; uniform float environmentPass; uniform sampler2D photo; uniform float photoMix,skyGain;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);}
 float fb(vec2 p){return .56*noise(p)+.27*noise(p*2.08)+.11*noise(p*4.25)+.06*noise(p*8.45);}
 void main(){vec3 d=normalize(vD);float y=max(d.y,0.);float s=max(dot(sun,d),0.);vec3 col=mix(horizon,zenith,smoothstep(0.,.73,pow(y,.67)));
 col+=vec3(.47,.31,.15)*pow(s,9.)*(1.-y*.25);vec2 uv=d.xz/(max(d.y,.02)+.24);
 float cloud=smoothstep(.49,.69,fb(uv*3.7+vec2(54.1,17.2)))*smoothstep(.015,.17,d.y);
 float shape=fb(uv*2.6+vec2(54.32,17.29));
 vec3 vapor=mix(vec3(.57,.63,.67),vec3(1.51,1.41,1.24),smoothstep(.27,.69,shape)+.16*pow(s,4.));
 col=mix(col,vapor,cloud*.85); col+=vec3(1.5,1.09,.73)*pow(s,125.); col+=vec3(3.1,2.5,1.85)*smoothstep(.99979,.99994,s)*(1.-environmentPass*.85);
 if(d.y<0.)col=mix(horizon,vec3(.17,.20,.12),smoothstep(0.,.35,-d.y));
 if(photoMix>0.0){
   vec2 photoUV=vec2(atan(d.z,d.x)*.159154943+.5,asin(clamp(d.y,-1.,1.))*.318309886+.5);
   vec3 captured=min(texture2D(photo,photoUV).rgb*skyGain,vec3(12.));
   // Preserve the geometric skyline and use real sky only above its lower band.
   col=mix(col,captured,photoMix*smoothstep(.023,.24,d.y));
 }
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`
};
function skyObject(radius){
 const m=new THREE.ShaderMaterial({...shader,uniforms:THREE.UniformsUtils.clone(shader.uniforms),side:THREE.BackSide,depthWrite:false});
 const o=new THREE.Mesh(new THREE.SphereGeometry(radius,44,28),m);o.frustumCulled=false;o.renderOrder=-20;return o;
}
function daylight(id){
 const t=cfg[id]??defaultCfg,dir=new THREE.Vector3(...t.sun).normalize(),revision=++lightRevision;
 const u=sky.material.uniforms;
 hemiLight.intensity=id==='paddock'?1.1:1.35;fillLight.intensity=id==='paddock'?.58:.73;
 u.sun.value.copy(dir);u.zenith.value.setRGB(...t.sky);u.horizon.value.setRGB(...t.haze);u.photoMix.value=0;u.skyGain.value=t.skyGain;
 if(environment){environment.dispose();environment=null;}
 const probe=new THREE.Scene(), fallbackDome=skyObject(90),fu=fallbackDome.material.uniforms;
 fu.sun.value.copy(dir);fu.zenith.value.setRGB(...t.sky);fu.horizon.value.setRGB(...t.haze);fu.environmentPass.value=1;
 probe.add(fallbackDome);const pmrem=new THREE.PMREMGenerator(renderer);
 environment=pmrem.fromScene(probe,.04,.1,110,{size:64});scene.environment=environment.texture;scene.environmentIntensity=t.env;
 pmrem.dispose();fallbackDome.geometry.dispose();fallbackDome.material.dispose();
 probes.load(id).then(data=>{
  if(revision!==lightRevision)return;
  scene.environment=data.probe.texture;scene.environmentIntensity=t.env;
  u.photo.value=data.tex;u.photoMix.value=1;
  if(environment){environment.dispose();environment=null;}
 }).catch(()=>{});
 shadowLight.color.setHex(t.tint);shadowLight.intensity=t.light;sunOffset.copy(dir).multiplyScalar(69);
 scene.fog=new THREE.FogExp2(t.fog,t.density);
}
function setupRenderer(){
 renderer=new THREE.WebGLRenderer({canvas:$('scene'),antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 probes=makeLightProbes(THREE,renderer);
 applyGpuMode('auto');
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.AgXToneMapping;renderer.toneMappingExposure=1.14;
 if(renderer.extensions.has('EXT_color_buffer_float'))finish=makeFinish(THREE,renderer);
 hemiLight=new THREE.HemisphereLight(0xd8e8ff,0x9f8e7c,1.33);scene.add(hemiLight);
 fillLight=new THREE.DirectionalLight(0xe2eeff,.63);fillLight.position.set(.2,3,7);scene.add(fillLight);
 shadowLight=new THREE.DirectionalLight(0xffe3b9,3.15);shadowLight.castShadow=true;
 shadowLight.shadow.mapSize.set(coarse?1024:2048,coarse?1024:2048);
 Object.assign(shadowLight.shadow.camera,{left:-31,right:31,top:31,bottom:-31,near:.3,far:143});
 shadowLight.shadow.normalBias=.075;shadowLight.shadow.bias=-.00038;shadowLight.shadow.radius=2.0;
 scene.add(shadowLight,shadowLight.target);sky=skyObject(1600);scene.add(sky);fx=makeMotionFX(THREE,scene,coarse);
 const softShadow=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
  uniforms:{opacity:{value:.18}},
  vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'varying vec2 vUv;uniform float opacity;void main(){vec2 c=(vUv-.5)*2.;float v=max(0.,1.-dot(c,c));gl_FragColor=vec4(.024,.020,.016,pow(v,1.6)*opacity);}'
 });
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(2.66,4.85),softShadow);
 ground.rotation.x=-Math.PI/2;scene.add(ground);shading=ground;
 const rubberContact=softShadow.clone();rubberContact.uniforms.opacity.value=.72;
 const patch=new THREE.PlaneGeometry(.66,.91);
 for(let i=0;i<4;i++){const mark=new THREE.Mesh(patch,rubberContact);mark.rotation.x=-Math.PI/2;wheelContact.push(mark);scene.add(mark);}

 addEventListener('resize',resize);resize();
}
function applyGpuMode(opt){
 gpuMode=opt;
 if(!renderer)return;
 const set=opt==='high'?(coarse?1.65:1.9):opt==='balanced'?.95:(coarse?1.43:1.68);
 renderRatio=Math.min(devicePixelRatio||1,set);
 renderer.setPixelRatio(renderRatio);frameEma=0;qualityStamp=performance.now();
}
function adaptGpu(now,dt){
 if(!renderer||gpuMode!=='auto'||mode!=='drive'||!dt)return;
 frameEma=frameEma?lerp(frameEma,dt,.035):dt;
 if(now-qualityStamp<3300)return;
 qualityStamp=now;
 const max=Math.min(devicePixelRatio||1,coarse?1.52:1.82),low=coarse?.98:.89;
 const target=frameEma>.0245?Math.max(low,renderRatio*.88):frameEma<.018?Math.min(max,renderRatio*1.045):renderRatio;
 if(Math.abs(target-renderRatio)>.025){renderRatio=target;renderer.setPixelRatio(target);}
}
function resize(){const w=$('stage').clientWidth,h=$('stage').clientHeight;if(!w||!h)return;if(fallback){fallback.resize(w,h);return;}if(!renderer)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
const oldTracks=new Map();
function course(id){
 trackId=id;
 if(track?.group)scene.remove(track.group);
 track=oldTracks.get(id);
 if(!track){track=makeTrack(THREE,id,fallback?'geometry':quality);oldTracks.set(id,track);}
 if(renderer){scene.add(track.group);syncEnvironment(true);}
 const data=tracks.find(t=>t.id===id)??tracks[0];
 $('trackname').textContent=data.name.toUpperCase();
 document.querySelectorAll('#track-picker button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.track===id)));
 $('scene-note').querySelector('small').textContent='GARAGE / '+String(tracks.indexOf(data)+1).padStart(2,'0');
 document.querySelector('.eyebrow em').textContent=String(tracks.indexOf(data)+1).padStart(2,'0')+' / '+String(tracks.length).padStart(2,'0');
 loadBest();reset();rebuildMap();
}
function syncEnvironment(force=false){
 if(!renderer||!paddock||!track?.group)return;
 const garage=mode==='menu',want=garage?'paddock':trackId;
 track.group.visible=!garage;paddock.group.visible=garage;
 if(want!==setName||force){
  if(want!==setName)daylight(want);
  setName=want;shadowKey='';renderer.shadowMap.needsUpdate=true;
 }
}
function toggleInspection(){
 if(mode!=='menu')return;
 inspection=!inspection;photoDrag=null;document.body.classList.toggle('inspection',inspection);
 $('setup').hidden=inspection;$('scene-note').hidden=inspection;
 $('inspect').textContent=inspection?'Race setup':'Inspect F40';
 $('inspect').setAttribute('aria-pressed',String(inspection));
 $('photo-help').hidden=!inspection;photoAngle=0;
}
function saveKey(){return 'rosso-corsa/v1/lap/'+selected+'/'+assist+'/'+(automatic?'auto':'manual')}
function loadBest(){best=NaN;ghostBest=[];try{const a=JSON.parse(localStorage.getItem(saveKey()));if(Number.isFinite(a?.time)&&a.time>0){best=a.time;ghostBest=Array.isArray(a.record)?a.record:[]}}catch{}}
function reset(){
 fx?.reset();driver.reset();
 const start=track.sample?.(track.length-19)??track.spawn;
 sim.reset(start.x,start.z,start.heading??track.spawn?.heading??0);simState=sim.state??sim;lastS=track.nearest(start.x,start.z).s;
 crossed=false;progress=0;lapStart=raceTime;invalid=false;lastGhost=-1;ghostRecord=[];ghostCursor=0;
 lastLap=NaN;oldHeading=simState.heading;wheelSpin=0;surface='asphalt';eye.copy(new THREE.Vector3(start.x+4,2.2,start.z+7));look.set(start.x,.55,start.z);
 if(ghost)ghost.visible=false;
 if(mode==='menu'&&paddock)eye.fromArray(paddock.camera.position);
 setMsg('Cross the line to start a timed lap.');contactUntil=0;
}
function recover(){
 if(mode!=='drive')return;
 const n=track.nearest(simState.x,simState.z),q=track.sample(n.s-7);
 sim.reset(q.x,q.z,q.heading);simState=sim.state??sim;lastS=q.s;
 fx?.reset();driver.reset();shiftUp=shiftDown=false;clearControls();surface='asphalt';
 if(crossed){invalid=true;progress=0;setMsg('Back on track · next lap will count');}
 else setMsg('Back on track · cross the start line');
 eye.set(q.x-Math.sin(q.heading)*6,2.28,q.z+Math.cos(q.heading)*6);
 shadowKey='';drawMap();
}
function drive(){
 const resuming=mode==='paused'&&selected===trackId&&assist===$('assists').value&&automatic===($('trans').value==='auto');
 assist=$('assists').value;automatic=$('trans').value==='auto';
 if(!resuming){if(trackId!==selected)course(selected);raceTime=0;loadBest();reset();}
 mode='drive';$('view').textContent=cameraNames[cameraIndex];inspection=false;document.body.classList.remove('inspection');document.body.classList.add('running');$('photo-help').hidden=true;$('inspect').hidden=true;$('hud-toggle').hidden=false;syncEnvironment();
 $('setup').hidden=true;$('hud').hidden=false;$('touch').hidden=false;$('pause').hidden=false;$('drive-extra').hidden=false;$('scene-note').hidden=true;
 $('up').hidden=$('down').hidden=automatic;
 $('drive').textContent='Resume';$('stage').focus({preventScroll:true});audio.start?.()?.catch(()=>{});clearControls();
}
let trackId='';
function choose(id){selected=id;trackId=id;course(id);if(mode==='paused'){mode='menu';document.body.classList.remove('running');$('inspect').hidden=false;$('hud-toggle').hidden=true;syncEnvironment();$('hud').hidden=true;$('scene-note').hidden=false;$('pause').hidden=true;$('drive-extra').hidden=true;}}
function pause(){
 if(mode!=='drive')return;mode='paused';driver.reset();$('setup').hidden=false;$('hud').hidden=true;$('touch').hidden=true;$('drive-extra').hidden=true;clearControls();
}
function clearControls(){keys.clear();pointers.clear();document.querySelectorAll('.touch button').forEach(b=>b.classList.remove('hit'));}
const press=(...codes)=>codes.some(k=>keys.has(k)||[...pointers.values()].includes(k));
function controls(){
 const left=press('ArrowLeft','KeyA','left'),right=press('ArrowRight','KeyD','right');
 return {steer:left||right?Number(right)-Number(left):tiltOn?tiltValue:0,throttle:Number(press('ArrowUp','KeyW','throttle')),brake:Number(press('ArrowDown','KeyS','Space','brake')),shiftUp,shiftDown,automatic,ABS:assist==='easy',TC:assist!=='sim',digitalSteer:left||right||!tiltOn,reverse:press('KeyX')};
}
function frameInput(){
 window.addEventListener('keydown',e=>{
  if(e.target.closest?.('select,input,textarea')&&!['Escape','KeyC','KeyR'].includes(e.code))return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)&&mode==='drive')e.preventDefault();
  if(e.code==='Escape'){if(inspection)toggleInspection();else if(mode==='drive')pause();else if(mode==='paused')drive();return;}
  if(!e.repeat){if(e.code==='KeyC')changeCamera();if(e.code==='KeyR'&&mode==='drive'){if(e.shiftKey)reset();else recover();}if(e.code==='KeyH'&&mode==='drive')toggleHud();if(e.code==='KeyE')shiftUp=true;if(e.code==='KeyQ')shiftDown=true;}
  keys.add(e.code);
 });
 window.addEventListener('keyup',e=>keys.delete(e.code));
 window.addEventListener('blur',()=>{clearControls();if(mode==='drive')pause();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='drive')pause();});
 for(const b of document.querySelectorAll('[data-input]')){
  const release=e=>{pointers.delete(e.pointerId);if(![...pointers.values()].includes(b.dataset.input))b.classList.remove('hit')};
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture?.(e.pointerId);pointers.set(e.pointerId,b.dataset.input);b.classList.add('hit');};
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=release;
 }
 if(coarse&&typeof DeviceOrientationEvent!=='undefined'){
  const b=$('tilt');b.hidden=false;
  b.onclick=async()=>{try{
   if(!tiltOn&&typeof DeviceOrientationEvent.requestPermission==='function'&&await DeviceOrientationEvent.requestPermission()!=='granted')return;
   tiltOn=!tiltOn;tiltValue=0;tiltCenter=null;b.textContent=tiltOn?'Tilt on':'Tilt off';b.setAttribute('aria-pressed',String(tiltOn));
  }catch{tiltOn=false;}};
  addEventListener('deviceorientation',e=>{if(!tiltOn||e.beta==null||e.gamma==null)return;
   const a=screen.orientation?.angle??window.orientation??0, magnitude=Math.abs(a)%180===90?e.beta*(a>0?-1:1):e.gamma;
   if(tiltCenter===null)tiltCenter=magnitude;
   const raw=clamp((magnitude-tiltCenter)/28,-1,1);tiltValue=lerp(tiltValue,Math.abs(raw)>.055?raw:0,.25);
  });
  screen.orientation?.addEventListener('change',()=>{tiltCenter=null;tiltValue=0;});
 }
 $('recover').onclick=recover;$('hud-toggle').onclick=toggleHud;$('pause').onclick=pause;$('view').onclick=changeCamera;$('up').onclick=()=>{shiftUp=true};$('down').onclick=()=>{shiftDown=true};
 $('sound').onclick=()=>{muted=!muted;audio.mute(muted);$('sound').textContent=muted?'Sound off':'Sound on';$('sound').setAttribute('aria-label',muted?'Enable sound':'Mute sound');if(!muted)audio.start?.()?.catch(()=>{});};
 $('fs').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else{await $('stage').requestFullscreen?.();if(coarse)try{await screen.orientation?.lock?.('landscape')}catch{}}}catch{}};
 $('graphics').onchange=()=>applyGpuMode($('graphics').value);
 $('inspect').onclick=toggleInspection;
 const canvas=$('scene');
 canvas.addEventListener('pointerdown',e=>{if(inspection&&renderer){photoDrag={x:e.clientX,id:e.pointerId};canvas.setPointerCapture?.(e.pointerId);}});
 canvas.addEventListener('pointermove',e=>{if(photoDrag?.id===e.pointerId){photoAngle+=(e.clientX-photoDrag.x)*.005;photoDrag.x=e.clientX;}});
 const release=e=>{if(photoDrag?.id===e.pointerId)photoDrag=null};
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
 $('options').onsubmit=e=>{e.preventDefault();drive();};
}
function toggleHud(){const on=document.body.classList.toggle('minimal-hud');$('hud-toggle').setAttribute('aria-pressed',String(on));}
function changeCamera(){if(mode==='menu'){if(!inspection)toggleInspection();else photoAngle+=Math.PI*.54;return;}cameraIndex=(cameraIndex+1)%cameraNames.length;$('view').textContent=cameraNames[cameraIndex];$('view').title=cameraNames[cameraIndex]+' (C)';}
function crossedLine(n,ds){
 if(ds<0)return;
 const l=track.length;
 if(!crossed){crossed=true;lapStart=raceTime;progress=0;invalid=false;ghostCursor=0;ghostRecord=[];lastGhost=-1;setMsg('Lap running');return;}
 if(progress<l*.86){if(invalid){lapStart=raceTime;progress=0;invalid=false;ghostCursor=0;ghostRecord=[];lastGhost=-1;setMsg('Clean lap started');}return;}
 lastLap=raceTime-lapStart;
 if(!invalid&&lastLap>10&&(!Number.isFinite(best)||lastLap<best)){
  best=lastLap;ghostBest=ghostRecord;try{localStorage.setItem(saveKey(),JSON.stringify({time:best,record:ghostBest}))}catch{}
  setMsg('New personal best');
 }else setMsg(invalid?'Lap invalid · off track':'Lap complete');
 lapStart=raceTime;progress=0;invalid=false;ghostCursor=0;ghostRecord=[];lastGhost=-1;
}
function dynamics(dt){
 const s=sim.state??sim;raceTime+=dt;
 const near=track.nearest(s.x,s.z), half=track.roadWidth*.5;
 const d=Math.abs(near.signed??near.distance??0);
 surface=d<half-.35?'asphalt':d<half+1.15?'kerb':(selected==='alpi'?'gravel':'grass');
 const input=driver.update(dt,controls(),s,track,assist,near);sim.step(dt,input,surface);shiftUp=false;shiftDown=false;
 simState=sim.state??sim;
 const n=track.nearest(simState.x,simState.z);
 const dist=Math.abs(n.signed??n.distance??0),wall=(track.barrierHalfWidth??half+4)-.72;
 if(dist>wall){
  let nx=n.nx,nz=n.nz;
  if(!Number.isFinite(nx)||!Number.isFinite(nz)){nx=(simState.x-n.x)/(dist||1);nz=(simState.z-n.z)/(dist||1);}
  sim.collide(-nx,-nz,dist-wall);
  if(raceTime>contactUntil){contactUntil=raceTime+.42;if(coarse&&navigator.vibrate)navigator.vibrate(36);}
 }
 if(crossed&&dist>half+1.45&&!invalid){invalid=true;setMsg('Off track · lap invalid');}
 const ds=n.s-lastS,L=track.length;
 const short=ds>L/2?ds-L:ds<-L/2?ds+L:ds;
 if(crossed&&Math.abs(short)<20)progress=Math.max(0,progress+short);
 if(lastS>L*.85&&n.s<L*.15&&short>0)crossedLine(n,short);
 lastS=n.s;
 if(crossed){const t=raceTime-lapStart;if(t-lastGhost>.18&&ghostRecord.length<3800){lastGhost=t;ghostRecord.push([+t.toFixed(2),+simState.x.toFixed(2),+simState.z.toFixed(2),+simState.heading.toFixed(3)])}}
}
function makeGhost(){
 if(ghost)return;
 ghost=new THREE.Group();
 model.root.updateMatrixWorld(true);
 const mat=new THREE.MeshBasicMaterial({color:0xc1e8f3,transparent:true,opacity:.22,depthWrite:false});
 const ax=new THREE.BoxGeometry(1.91,.59,4.11),bx=new THREE.BoxGeometry(1.44,.37,1.4),wx=new THREE.BoxGeometry(1.87,.08,.37);
 for(const [geo,y,z] of [[ax,.53,0],[bx,.98,-.19],[wx,1.14,1.91]]){const o=new THREE.Mesh(geo,mat);o.position.set(0,y,z);ghost.add(o);}
 scene.add(ghost);ghost.visible=false;
}
function paintGhost(){
 if(!crossed||ghostBest.length<2||mode!=='drive'){if(ghost)ghost.visible=false;return;}
 const t=raceTime-lapStart;while(ghostCursor+1<ghostBest.length&&ghostBest[ghostCursor+1][0]<t)ghostCursor++;
 if(ghostCursor>=ghostBest.length-1){if(ghost)ghost.visible=false;return;}
 makeGhost();
 const a=ghostBest[ghostCursor],b=ghostBest[ghostCursor+1],v=clamp((t-a[0])/Math.max(.01,b[0]-a[0]),0,1),x=lerp(a[1],b[1],v),z=lerp(a[2],b[2],v);
 ghost.visible=Math.hypot(x-simState.x,z-simState.z)>4;
 ghost.position.set(x,track.heightAt(x,z),z);ghost.rotation.y=-(a[3]+angle(a[3],b[3])*v);
}
let mapPoints=[],mapX=0,mapZ=0,mapScale=1;
function rebuildMap(){
 mapPoints=Array.from({length:210},(_,i)=>track.sample(track.length*i/209));
 const a=mapPoints.map(p=>p.x),b=mapPoints.map(p=>p.z),lo=Math.min(...a),hi=Math.max(...a),zl=Math.min(...b),zh=Math.max(...b);
 mapScale=Math.min(155/(hi-lo||1),88/(zh-zl||1));mapX=(lo+hi)/2;mapZ=(zl+zh)/2;drawMap();
}
function drawMap(){
 if(!mapPoints.length)return;const ctx=$('map').getContext('2d');
 const xx=x=>94+(x-mapX)*mapScale,yy=z=>56+(z-mapZ)*mapScale;
 ctx.clearRect(0,0,188,112);ctx.beginPath();mapPoints.forEach((p,i)=>i?ctx.lineTo(xx(p.x),yy(p.z)):ctx.moveTo(xx(p.x),yy(p.z)));ctx.closePath();ctx.lineJoin='round';ctx.lineWidth=5;ctx.strokeStyle='#16170fe0';ctx.stroke();ctx.lineWidth=2.3;ctx.strokeStyle='#f8eed0bc';ctx.stroke();
 const point=mapPoints[0];ctx.fillStyle='#e8e5dd';ctx.fillRect(xx(point.x)-2,yy(point.z)-2,4,4);
 ctx.beginPath();ctx.arc(xx(simState.x),yy(simState.z),3.5,0,Math.PI*2);ctx.fillStyle='#ff563e';ctx.fill();
}
function updateHud(){
 $('gear').textContent=simState.reversing?'R':simState.gear>0?simState.gear:'N';
 $('speed').textContent=String(Math.round((simState.speed||0)*3.6)).padStart(3,'0');$('rpmlabel').textContent=Math.round(simState.rpm/100)*100+' RPM';
 $('boost').textContent=((simState.boost||0)*1.1).toFixed(2)+' BAR';$('rpm').firstElementChild.style.width=clamp(simState.rpm/7800*100,0,100)+'%';
 $('timer').textContent=clockstr(crossed?raceTime-lapStart:0);$('last').textContent=clockstr(lastLap);$('best').textContent=clockstr(best);
}
function visual(dt){
 if(fallback){fallback.paint(track,simState,{menu:mode==='menu',camera:cameraIndex===3?0:cameraIndex,id:selected});return;}
 const s=simState, root=model.root;
 const {pitch,roll}=fx.update(mode==='drive'?dt:0,s,track,surface);
 const garage=mode==='menu',y=garage?0:track.heightAt(s.x,s.z)||0;root.position.set(garage?0:s.x,y+.009,garage?0:s.z);root.rotation.set(garage?0:pitch,garage?0:-s.heading,garage?0:roll,'YXZ');
 forward.set(Math.sin(s.heading),0,-Math.cos(s.heading));
 const sp=(s.speed||0)*(Math.sign(s.vx*forward.x+s.vz*forward.z)||1);
 wheelSpin-=sp*dt/.325;
 for(const w of model.wheels??[]){if(w.front&&w.steer)w.steer.rotation.y=-(s.wheelAngle??s.steer*.47);if(w.spin)w.spin.rotation.x=wheelSpin;}
 if(model.steeringWheel)model.steeringWheel.rotation.z=-(s.steer||0)*1.45;
 if(model.brakeLights)model.brakeLights.emissiveIntensity=s.brake>.2?2.2:.075;
 model.setDials?.(s.rpm,Math.abs(s.speed*3.6));
 root.updateMatrixWorld(true);
 shading.position.set(root.position.x,y+.016,root.position.z);shading.rotation.set(-Math.PI/2,0,root.rotation.y);
 for(let i=0;i<wheelContact.length;i++){
  const patch=wheelContact[i],wheel=model.wheels?.[i]?.steer;if(!wheel){patch.visible=false;continue;}
  wheel.getWorldPosition(tyreCenter);
  const h=garage?0:track.heightAt(tyreCenter.x,tyreCenter.z)||0;
  patch.position.set(tyreCenter.x,h+.022,tyreCenter.z);patch.rotation.set(-Math.PI/2,0,root.rotation.y+wheel.rotation.y);
 }

 if(mode!=='drive'&&mode!=='paused'){
  const spec=paddock.camera,axis=new THREE.Vector3(0,1,0);
  want.fromArray(spec.position).applyAxisAngle(axis,photoAngle);
  if(camera.aspect<1)want.multiplyScalar(1.22);
  if(Math.abs(photoAngle)>.2)want.y+=.10*(1-Math.cos(photoAngle));
  const offset=inspection?0:camera.aspect<1?.02:-.97;
  look.fromArray(spec.target);look.x+=offset;
  eye.lerp(want,1-Math.exp(-dt*6.6));
 }else if(cameraIndex===0){
  want.copy(root.position).addScaledVector(forward,-5.9-Math.min(1.6,s.speed*.045));want.y+=2.22+Math.min(.45,s.speed*.012);
  eye.lerp(want,1-Math.exp(-dt*8));look.copy(root.position).addScaledVector(forward,8.8);look.y+=.55;
 }else if(cameraIndex===3){
  want.copy(root.position).addScaledVector(forward,-5.6-Math.min(1.1,s.speed*.035));
  want.x-=Math.cos(s.heading)*2.15;want.z-=Math.sin(s.heading)*2.15;want.y+=1.50;
  eye.lerp(want,1-Math.exp(-dt*7));look.copy(root.position).addScaledVector(forward,5.6);look.y+=.50;
 }else if(cameraIndex===1){
  eye.set(-.36,1.03,-.09).applyMatrix4(root.matrixWorld);
  look.copy(eye).addScaledVector(forward,25);look.y+=pitch*10-.71;
 }else{
  eye.set(0,.55,-2.23).applyMatrix4(root.matrixWorld);
  look.copy(eye).addScaledVector(forward,23);look.y+=.26;
 }
 const cockpitFov=clamp(2*Math.atan(Math.tan(48*Math.PI/180)/Math.max(camera.aspect,1))*180/Math.PI,49,65);
 const targetFov=mode==='menu'?(camera.aspect<1?32:inspection?17.25:21):(cameraIndex===1?cockpitFov:56)+Math.min(cameraIndex===1?3:9,s.speed*.106);
 if(Math.abs(camera.fov-targetFov)>.04){camera.fov=lerp(camera.fov,targetFov,Math.min(1,dt*4));camera.updateProjectionMatrix();}
 camera.position.copy(eye);if(mode==='drive'){
  vShake=lerp(vShake,(surface==='asphalt'?.01:.06)*Math.min(1,s.speed*.11)+(s.impact||0)*.15,Math.min(1,dt*11));
  camera.position.y+=Math.sin(visualClock*38)*vShake;
 }
 camera.lookAt(look);camera.rotateZ(roll*(cameraIndex===1?.47:.15));sky.position.copy(camera.position);
 const key=shadowKeyLow(root.position.x,root.position.z);
 if(shadowKey!==key||Math.abs(angle(s.heading,oldHeading))>.07){shadowKey=key;oldHeading=s.heading;shadowCenter.set(Math.round(root.position.x/2)*2,y,Math.round(root.position.z/2)*2);shadowLight.target.position.copy(shadowCenter);shadowLight.position.copy(shadowCenter).add(sunOffset);renderer.shadowMap.needsUpdate=true;}
 paintGhost();
 if(finish)finish.render(scene,camera,gpuMode!=='balanced'&&(!coarse||renderRatio>=1.05));else renderer.render(scene,camera);
}
function animate(now){
 requestAnimationFrame(animate);
 const dt=lastFrame?Math.min((now-lastFrame)/1000,.075):.016;lastFrame=now;visualClock+=dt;
 if(mode==='drive'){
  accumulator=Math.min(.1,accumulator+dt);while(accumulator>=1/120){dynamics(1/120);accumulator-=1/120;}
  if(now-hudTime>58){updateHud();hudTime=now;}
  if(now-mapTime>85){drawMap();mapTime=now;}
 }
 if(mode!=='menu'||visualClock<1.2){audio.update(simState,{cockpit:cameraIndex===1,surface,paused:mode!=='drive'});}
 adaptGpu(now,dt);visual(dt);
}
try{
 try{setupRenderer();}catch(e){
  const old=$('scene'),next=old.cloneNode();old.replaceWith(next);renderer=null;
  fallback=new CanvasRaceView(next);$('graphics').disabled=true;$('photo-help').textContent='Still image · WebGL 2 is required to orbit the live car';addEventListener('resize',resize);resize();
  const note=document.createElement('span');note.className='compat-note';note.textContent='Compatibility graphics';note.title='WebGL 2 unavailable. Driving physics and sound are unchanged.';$('stage').append(note);
 }
 sim=new CarPhysics();audio=new RaceAudio();if(renderer){model=makeCar(THREE);paddock=makePaddock(THREE);scene.add(model.root,paddock.group);}
 for(const [i,t] of tracks.entries()){
  const b=document.createElement('button');b.type='button';b.dataset.track=t.id;b.setAttribute('aria-pressed','false');
  const no=document.createElement('em');no.textContent=String(i+1).padStart(2,'0');
  const name=document.createElement('div');name.className='trackname';name.textContent=t.name;
  const detail=document.createElement('small');detail.textContent=t.place||t.description||'Original closed circuit';name.append(detail);
  const badge=document.createElement('span');badge.className='badge';b.append(no,name,badge);b.onclick=()=>choose(t.id);$('track-picker').append(b);
 }
 choose(selected);frameInput();$('drive').textContent='Start time attack';$('drive').disabled=false;
 requestAnimationFrame(animate);
}catch(e){
 console.error(e);$('error').hidden=false;$('error').textContent='The simulator could not start. Try a browser with WebGL 2 and hardware acceleration enabled.';$('drive').textContent='Unable to load simulator';
}
