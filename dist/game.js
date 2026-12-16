import * as THREE from './vendor/three.module.min.js';
import {makeCar} from './car.js?v=6';
import {makeTrack,tracks} from './tracks.js?v=6';
import {CarPhysics} from './physics.js?v=9';
import {TouchPedals} from './driving-input.js?v=10';
import {clockstr,loadLap,saveLap,maxGhostSamples} from './lap-record.js';
import {TiltSession} from './tilt-session.js?v=9';
import {resolveGuardrails} from './guardrails.js?v=5';
import {RaceAudio} from './audio.js?v=6';
import {CanvasRaceView} from './compat.js?v=6';
import {makeLightProbes} from './lighting.js?v=6';
import {makeMotionFX} from './motion-fx.js';
import {CockpitCamera} from './cockpit-camera.js?v=6';
import {ChaseCamera,chaseAimY} from './chase-camera.js?v=8';
import {makePaddock} from './paddock.js?v=5';
import {DriverAssist} from './driver-assist.js?v=9';
import {makeFinish} from './finish.js?v=5';
import {makeVehicleSun} from './vehicle-sun.js?v=5';
import {lapStorageKey,loadPreferences,savePreferences} from './preferences.js?v=9';

const $=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const lerp=(a,b,t)=>a+(b-a)*t;
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const coarse=matchMedia('(pointer:coarse)').matches;
const quality=coarse?'medium':'high';
const keys=new Set(),touch=new TouchPedals(),tilt=new TiltSession(),driver=new DriverAssist();
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(57,1,.07,2800);
const look=new THREE.Vector3(),want=new THREE.Vector3(),eye=new THREE.Vector3();
const shadowCenter=new THREE.Vector3(), forward=new THREE.Vector3();
const wheelContact=[];const tyreCenter=new THREE.Vector3();
const levelGround={pitch:0,roll:0};
const driverView=new CockpitCamera(), chaseView=new ChaseCamera();
const groundPose=new THREE.Quaternion(),gradeAngles=new THREE.Euler(0,0,0,'YXZ');
const planeTilt=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2);
const lightRight=new THREE.Vector3(), lightUp=new THREE.Vector3(), yAxis=new THREE.Vector3(0,1,0);
let vehicleSun;
let renderer,fallback,sim,audio,model,simState,track,shadowLight,shading,sky,environment,fx,probes,paddock,hemiLight,fillLight,finish;
let setName='',inspection=false,photoAngle=0,photoDrag=null;
let menuArtReady=false;
let selected=tracks[0].id, mode='menu', muted=false, cameraIndex=0, oldHeading=0;
let lastFrame=0, accumulator=0, visualClock=0, mapTime=0, hudTime=0, vShake=0, wheelSpin=0;
let lastS=0,crossed=false,progress=0,lapStart=0,raceTime=0,invalid=false,lastLap=NaN,best=NaN,ghostRecord=[],ghostBest=[],ghostCursor=0,ghost=null,lastGhost=-1;
let gpuMode='auto',renderRatio=1,frameEma=0,qualityStamp=0,lightRevision=0;
let assist='easy',steering='balanced',automatic=true,cornerAssist=false,lapMessage='',contactUntil=0,shiftUp=false,shiftDown=false,surface='asphalt';
const cameraNames=['Chase','Cockpit','Bumper','Rear ¾'];
const cfg={
  toscana:{sun:[-.48,.71,.52],tint:0xffedda,sky:[.11,.25,.49],haze:[.76,.76,.67],fog:0xc0c1b5,density:.00053,env:.44,light:2.67,skyGain:.54},
  alpi:{sun:[.454,.744,-.491],tint:0xfff0df,sky:[.09,.21,.42],haze:[.68,.79,.87],fog:0xa0b9c8,density:.00048,env:.57,light:2.49,skyGain:.52},
 costa:{sun:[-.38,.83,.37],tint:0xffefd9,sky:[.079,.265,.54],haze:[.67,.82,.88],fog:0xb6cdd1,density:.00037,env:.50,light:2.69,skyGain:.55,photoMix:.33},
 ardennes:{sun:[.43,.81,.38],tint:0xf1f1e6,sky:[.20,.34,.46],haze:[.71,.79,.79],fog:0xb6c1bb,density:.00076,env:.55,light:2.41,skyGain:.57,photoMix:.42},
 paddock:{sun:[-.48,.67,.55],tint:0xffeed9,sky:[.12,.32,.57],haze:[.8,.81,.79],fog:0xc8d3df,density:.00032,env:.83,light:2.42,skyGain:.52}
};
const defaultCfg=cfg.toscana;
const sunOffset=new THREE.Vector3();
const setMsg=s=>{if(s!==lapMessage){lapMessage=s;$('message').textContent=s}};
// Static objects cast in world space. Align their light camera to texels
// to keep fine foliage from swimming as it follows the car.
const shadowKeyLow=(x,z)=>Math.round(x/8)+'|'+Math.round(z/8);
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
 hemiLight.intensity=id==='paddock'?.86:1.08;fillLight.intensity=id==='paddock'?.24:.19;
 fillLight.position.set(-dir.x,.28,-dir.z);
 u.sun.value.copy(dir);u.zenith.value.setRGB(...t.sky);u.horizon.value.setRGB(...t.haze);u.photoMix.value=0;u.skyGain.value=t.skyGain;
 if(environment){environment.dispose();environment=null;}
 scene.environmentRotation.set(0,0,0);
 const probe=new THREE.Scene(), fallbackDome=skyObject(90),fu=fallbackDome.material.uniforms;
 fu.sun.value.copy(dir);fu.zenith.value.setRGB(...t.sky);fu.horizon.value.setRGB(...t.haze);fu.environmentPass.value=1;
 probe.add(fallbackDome);const pmrem=new THREE.PMREMGenerator(renderer);
 const showroom=id==='paddock'&&paddock?.probeParts;
 if(showroom)probe.add(paddock.probeParts);
 // PMREM leaves autoClear disabled across all six faces. Explicitly clear
 // depth for a fresh attachment on native GLES; never discard previous color.
 probe.onBeforeRender=r=>r.clearDepth();
 environment=pmrem.fromScene(probe,showroom?0:.04,.1,110,
   {size:showroom?128:64,position:new THREE.Vector3(0,.84,0)});
 scene.environment=environment.texture;scene.environmentIntensity=t.env;
 if(showroom)probe.remove(paddock.probeParts);
 pmrem.dispose();fallbackDome.geometry.dispose();fallbackDome.material.dispose();
 probes.load(id).then(data=>{
  if(revision!==lightRevision)return;
  u.photo.value=data.tex;u.photoMix.value=t.photoMix??1;
  if(showroom)return;
  // Align both measured HDR probes' brightest azimuths with the circuit sun.
  scene.environmentRotation.y= .624-Math.atan2(dir.z,dir.x);
  scene.environment=data.probe.texture;scene.environmentIntensity=t.env;
  if(environment){environment.dispose();environment=null;}
 }).catch(()=>{});
 shadowLight.color.setHex(t.tint);shadowLight.intensity=t.light*1.21;sunOffset.copy(dir).multiplyScalar(94);
 lightRight.crossVectors(yAxis,dir).normalize();lightUp.crossVectors(dir,lightRight).normalize();
 scene.fog=new THREE.FogExp2(t.fog,t.density);
}
function setupRenderer(){
 renderer=new THREE.WebGLRenderer({canvas:$('scene'),antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 probes=makeLightProbes(THREE,renderer);
 applyGpuMode('auto');
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
 if(renderer.extensions.has('EXT_color_buffer_float'))finish=makeFinish(THREE,renderer);
 hemiLight=new THREE.HemisphereLight(0xd8e8ff,0x9f8e7c,1.33);scene.add(hemiLight);
 fillLight=new THREE.DirectionalLight(0xe2eeff,.63);fillLight.position.set(.2,3,7);scene.add(fillLight);
 shadowLight=new THREE.DirectionalLight(0xffe3b9,3.15);shadowLight.castShadow=true;
 shadowLight.shadow.mapSize.set(coarse?1024:2048,coarse?1024:2048);
 Object.assign(shadowLight.shadow.camera,{left:-46,right:46,top:46,bottom:-46,near:.3,far:190});
 shadowLight.shadow.camera.updateProjectionMatrix();
 shadowLight.shadow.normalBias=.05;shadowLight.shadow.bias=-.00022;
 vehicleSun=makeVehicleSun(THREE,renderer,coarse);
 scene.add(shadowLight,shadowLight.target);sky=skyObject(1600);scene.add(sky);fx=makeMotionFX(THREE,scene,coarse);
 const softShadow=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
  uniforms:{opacity:{value:.88},isTire:{value:0}},
  vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`varying vec2 vUv;uniform float opacity,isTire;
  void main(){
   vec2 st=abs(vUv-.5)*2.;
   vec2 q=(st-mix(vec2(.55,.78),vec2(.36,.18),isTire))*mix(vec2(1.42,2.52),vec2(1.,1.19),isTire);
   float m=length(max(q,vec2(0.)));
   gl_FragColor=vec4(.001,.0012,.00155,opacity*(1.-smoothstep(.035,mix(.535,.598,isTire),m)));
  }`
 });
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(2.84,5.04),softShadow);
 ground.rotation.x=-Math.PI/2;scene.add(ground);shading=ground;
 const rubberContact=softShadow.clone();rubberContact.uniforms.opacity.value=.94;rubberContact.uniforms.isTire.value=1;
 const patch=new THREE.PlaneGeometry(.72,.79);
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
 $('circuit-note').textContent=(track.length/1000).toFixed(2)+' km · '+data.description;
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
function saveKey(){return lapStorageKey(selected,assist,automatic,cornerAssist)}
function loadBest(){({time:best,record:ghostBest}=loadLap(saveKey()));}
function placeRaceEye(x,z,heading){
 const y=track.heightAt(x,z)||0;eye.set(x-Math.sin(heading)*5.9,y+2.22,z+Math.cos(heading)*5.9);
}
function reset(){
 fx?.reset();driver.reset();driverView.reset();chaseView.reset();
 const start=track.sample?.(track.length-19)??track.spawn;
 sim.reset(start.x,start.z,start.heading??track.spawn?.heading??0);simState=sim.state??sim;lastS=track.nearest(start.x,start.z).s;
 crossed=false;progress=0;lapStart=raceTime;invalid=false;lastGhost=-1;ghostRecord=[];ghostCursor=0;
 lastLap=NaN;oldHeading=simState.heading;wheelSpin=0;surface='asphalt';placeRaceEye(start.x,start.z,simState.heading);look.set(start.x,(track.heightAt(start.x,start.z)||0)+.55,start.z);
 if(ghost)ghost.visible=false;
 if(mode==='menu'&&paddock)eye.fromArray(paddock.camera.position);
 $('save-warning').hidden=true;
 setMsg('Cross the line to start a timed lap.');contactUntil=0;
}
function recover(){
 if(mode!=='drive')return;
 const n=track.nearest(simState.x,simState.z),q=track.sample(n.s-7);
 sim.reset(q.x,q.z,q.heading);simState=sim.state??sim;lastS=q.s;
 fx?.reset();driver.reset();driverView.reset();chaseView.reset();shiftUp=shiftDown=false;clearControls();surface='asphalt';
 if(crossed){invalid=true;progress=0;setMsg('Back on track · next lap will count');}
 else setMsg('Back on track · cross the start line');
 placeRaceEye(q.x,q.z,q.heading);
 shadowKey='';drawMap();
}
function drive(forceRestart=false){
 const resuming=!forceRestart&&mode==='paused'&&selected===trackId&&!raceRulesChanged();
 assist=$('assists').value;automatic=$('trans').value==='auto';cornerAssist=checkedCornerAid();rememberSettings();
 if(!resuming){if(trackId!==selected)course(selected);raceTime=0;loadBest();reset();placeRaceEye(simState.x,simState.z,simState.heading);}
 mode='drive';$('view').textContent=cameraNames[cameraIndex];inspection=false;document.body.classList.remove('inspection');document.body.classList.add('running');$('photo-help').hidden=true;$('inspect').hidden=true;$('hud-toggle').hidden=false;syncEnvironment();
 $('setup').hidden=true;$('hud').hidden=false;$('touch').hidden=false;$('pause').hidden=false;$('drive-extra').hidden=false;$('scene-note').hidden=true;
 $('up').hidden=$('down').hidden=automatic;
 $('stage').focus({preventScroll:true});audio.start?.()?.catch(()=>{});clearControls();
}
let trackId='';
function checkedCornerAid(){return $('assists').value!=='sim'&&$('corner-aid').checked===true;}
function raceRulesChanged(){return assist!==$('assists').value||automatic!==($('trans').value==='auto')||cornerAssist!==checkedCornerAid();}
function rememberSettings(){savePreferences({track:selected,assists:$('assists').value,trans:$('trans').value,graphics:$('graphics').value,steering,cornerAssist:$('corner-aid').checked,muted});}
function syncRaceButton(){
 const changed=raceRulesChanged();
 const raw=$('assists').value==='sim';
 $('corner-aid').disabled=raw;
 $('steering').disabled=raw;
 $('steering').value=raw?'raw':steering;
 $('drive').textContent=mode==='paused'&&!changed?'Resume race':'Start time attack';
 $('restart').hidden=mode!=='paused'||changed;
 $('paused-title').hidden=mode!=='paused';
}
function choose(id){
 if(id===trackId)return;
 selected=id;
 if(mode==='paused'){
  mode='menu';document.body.classList.remove('running');$('inspect').hidden=false;
  $('hud-toggle').hidden=true;$('hud').hidden=true;$('scene-note').hidden=false;$('pause').hidden=true;$('drive-extra').hidden=true;
 }
 course(id);rememberSettings();syncRaceButton();
}
function pause(){
 if(mode!=='drive')return;mode='paused';driver.reset();$('setup').hidden=false;$('hud').hidden=true;$('touch').hidden=true;$('drive-extra').hidden=true;$('pause').hidden=true;clearControls();syncRaceButton();$('drive').focus({preventScroll:true});
}
function clearControls(){
 keys.clear();touch.clear();tilt.reset(mode==='drive');shiftUp=shiftDown=false;
}
function controls(dt){
 const left=keys.has('ArrowLeft')||keys.has('KeyA'),right=keys.has('ArrowRight')||keys.has('KeyD');
 const wheel=tilt.sample(dt);
 const steer=left||right?Number(right)-Number(left):touch.steering?touch.steer:wheel;
 const footBrake=keys.has('ArrowDown')||keys.has('KeyS')||keys.has('Space');
 const gas=keys.has('ArrowUp')||keys.has('KeyW')||touch.throttle;
 const backing=touch.sampleReverse(dt,simState.speed,footBrake||gas);
 const brake=Number(footBrake||(touch.brake&&!backing));
 const reverse=!brake&&(backing||keys.has('KeyX'));
 const throttle=brake||reverse?0:Number(gas);
 const digitalSteer=left||right||(touch.steering?touch.digital:!tilt.active);
 const padSlide=!left&&!right&&touch.steering&&!touch.digital;
 return {steer,steering,padSlide,throttle,brake,shiftUp,shiftDown,automatic,cornerAssist,ABS:assist==='easy',TC:assist!=='sim',digitalSteer,digitalPedals:true,reverse};
}
function frameInput(){
 window.addEventListener('keydown',e=>{
  if($('controls-guide').open)return;
  if(e.target.closest?.('select,input,textarea')&&!['Escape','KeyC','KeyR'].includes(e.code))return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)&&mode==='drive')e.preventDefault();
  if(e.code==='Escape'){e.preventDefault();if(e.repeat)return;if(inspection)toggleInspection();else if(mode==='drive')pause();else if(mode==='paused')drive();return;}
  if(!e.repeat){if(e.code==='KeyC')changeCamera();if(e.code==='KeyR'&&mode==='drive'){if(e.shiftKey){clearControls();reset();}else recover();}if(e.code==='KeyH'&&mode==='drive')toggleHud();if(mode==='drive'&&e.code==='KeyE')shiftUp=true;if(mode==='drive'&&e.code==='KeyQ')shiftDown=true;}
  if(mode==='drive'&&!e.repeat)keys.add(e.code);
 });
 window.addEventListener('keyup',e=>keys.delete(e.code));
 window.addEventListener('blur',()=>{clearControls();if(mode==='drive')pause();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='drive')pause();});
 touch.bind(document.querySelectorAll('[data-input]'));
 if(coarse||matchMedia('(any-pointer:coarse)').matches)tilt.bind($('tilt'),$('tilt-status'),$('tilt-center'));
 $('recover').onclick=recover;$('hud-toggle').onclick=toggleHud;$('pause').onclick=pause;$('view').onclick=changeCamera;$('up').onclick=()=>{shiftUp=true};$('down').onclick=()=>{shiftDown=true};
 $('sound').onclick=()=>{muted=!muted;syncSound();rememberSettings();if(!muted)audio.start?.()?.catch(()=>{});};
 $('fs').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else{await $('stage').requestFullscreen?.();if(coarse)try{await screen.orientation?.lock?.('landscape')}catch{}}}catch{}};
 $('steering').onchange=()=>{steering=$('steering').value;rememberSettings();};
 $('graphics').onchange=()=>{applyGpuMode($('graphics').value);rememberSettings();};
 for(const field of ['assists','trans','corner-aid'])$(field).onchange=()=>{syncRaceButton();rememberSettings();};
 $('guide').onclick=()=>$('controls-guide').showModal();
 $('restart').onclick=()=>drive(true);
 $('inspect').onclick=toggleInspection;
 const canvas=$('scene');
 canvas.addEventListener('pointerdown',e=>{if(inspection&&renderer){photoDrag={x:e.clientX,id:e.pointerId};canvas.setPointerCapture?.(e.pointerId);}});
 canvas.addEventListener('pointermove',e=>{if(photoDrag?.id===e.pointerId){photoAngle+=(e.clientX-photoDrag.x)*.005;photoDrag.x=e.clientX;}});
 const release=e=>{if(photoDrag?.id===e.pointerId)photoDrag=null};
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
 $('options').onsubmit=e=>{e.preventDefault();drive();};
}
function syncSound(){audio.mute(muted);$('sound').textContent=muted?'Sound off':'Sound on';$('sound').setAttribute('aria-label',muted?'Enable sound':'Mute sound');}
function toggleHud(){const on=document.body.classList.toggle('minimal-hud');$('hud-toggle').setAttribute('aria-pressed',String(on));}
function changeCamera(){if(mode==='menu'){if(!inspection)toggleInspection();else photoAngle+=Math.PI*.54;return;}cameraIndex=(cameraIndex+1)%cameraNames.length;$('view').textContent=cameraNames[cameraIndex];$('view').title=cameraNames[cameraIndex]+' (C)';}
function crossedLine(n,ds){
 if(ds<0)return;
 const l=track.length;
 if(!crossed){crossed=true;lapStart=raceTime;progress=0;invalid=false;ghostCursor=0;ghostRecord=[];lastGhost=-1;setMsg('Lap running');return;}
 if(progress<l*.86){if(invalid){lapStart=raceTime;progress=0;invalid=false;ghostCursor=0;ghostRecord=[];lastGhost=-1;setMsg('Clean lap started');}return;}
 lastLap=raceTime-lapStart;
 if(!invalid&&lastLap>10&&(!Number.isFinite(best)||lastLap<best)){
  best=lastLap;ghostBest=ghostRecord;
  const saved=saveLap(saveKey(),best,ghostBest);
  setMsg(saved?'New personal best':'Personal best · not saved (session only)');
  $('save-warning').hidden=saved;
 }else setMsg(invalid?'Lap invalid · off track':'Lap complete');
 lapStart=raceTime;progress=0;invalid=false;ghostCursor=0;ghostRecord=[];lastGhost=-1;
}
function dynamics(dt){
 const s=sim.state??sim;raceTime+=dt;
 const near=track.nearest(s.x,s.z), half=track.roadWidth*.5;
 const d=Math.abs(near.signed??near.distance??0);
 surface=d<half-.35?'asphalt':d<half+1.15?'kerb':(selected==='alpi'||selected==='costa'?'gravel':'grass');
 const input=driver.update(dt,controls(dt),s,track,assist,near);
 sim.step(dt,input,surface,track.slopeAt?.(s.x,s.z,s.heading));shiftUp=false;shiftDown=false;
 simState=sim.state??sim;
 const n=track.nearest(simState.x,simState.z);
 const dist=Math.abs(n.signed??n.distance??0);
 const impact=resolveGuardrails(sim,track,n);
 if(impact>.8&&raceTime>contactUntil){
  contactUntil=raceTime+.42;
  if(coarse&&navigator.vibrate)navigator.vibrate(Math.min(70,Math.round(18+impact*2)));
 }
 if(crossed&&dist>half+1.45&&!invalid){invalid=true;setMsg('Off track · lap invalid');}
 const ds=n.s-lastS,L=track.length;
 const short=ds>L/2?ds-L:ds<-L/2?ds+L:ds;
 if(crossed&&Math.abs(short)<20)progress=Math.max(0,progress+short);
 if(lastS>L*.85&&n.s<L*.15&&short>0)crossedLine(n,short);
 lastS=n.s;
 if(crossed){const t=raceTime-lapStart;if(t-lastGhost>.18&&ghostRecord.length<maxGhostSamples){lastGhost=t;ghostRecord.push([+t.toFixed(2),+simState.x.toFixed(2),+simState.z.toFixed(2),+simState.heading.toFixed(3)])}}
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
 const heading=a[3]+angle(a[3],b[3])*v,grade=track.slopeAt?.(x,z,heading)??levelGround;
 ghost.position.set(x,track.heightAt(x,z),z);ghost.rotation.set(grade.pitch,-heading,grade.roll,'YXZ');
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
// Fit the true lateral and longitudinal footprint on wide and portrait screens.
function inspectionFov(){
 const r=Math.max(3,Math.hypot(eye.x-look.x,eye.z-look.z));
 const side=Math.abs((eye.x-look.x)/r),end=Math.abs((eye.z-look.z)/r);
 const extent=side*(2.27+Math.abs(look.z))+end*1.09;
 const depth=end*(2.23+Math.abs(look.z))+side*1.02;
 const fit=2*Math.atan((extent+.15)/Math.max(1,(r-.52*depth)*camera.aspect))*180/Math.PI;
 return clamp(Math.max(17.25,fit,2*Math.atan(.82/(r-depth))*180/Math.PI),17.25,102);
}
function visual(dt){
 if(fallback){fallback.paint(track,simState,{menu:mode==='menu',camera:cameraIndex===3?0:cameraIndex,id:selected});return;}
 const s=simState, root=model.root;
 const {pitch,roll}=fx.update(mode==='drive'?dt:0,s,track,surface);
 const garage=mode==='menu',y=garage?0:track.heightAt(s.x,s.z)||0;
 if(!garage)track.updateScenery?.(s.x,s.z);
 const grade=garage?levelGround:(track.slopeAt?.(s.x,s.z,s.heading)??levelGround);
 const cockpit=!garage&&cameraIndex===1;
 if(cockpit)driverView.update(mode==='drive'?dt:0,grade,pitch,roll,s.impact);
 else if(driverView.ready)driverView.reset();
 root.position.set(garage?0:s.x,y+.005,garage?0:s.z);
 if(cockpit)root.rotation.set(driverView.pitch,-s.heading,driverView.roll,'YXZ');
 else root.rotation.set(garage?0:pitch+grade.pitch,garage?0:-s.heading,garage?0:roll+grade.roll,'YXZ');
 forward.set(Math.sin(s.heading),Math.tan(grade.pitch),-Math.cos(s.heading));
 const sp=(s.speed||0)*(Math.sign(s.vx*forward.x+s.vz*forward.z)||1);
 wheelSpin-=sp*dt/.325;
 for(const w of model.wheels??[]){if(w.front&&w.steer)w.steer.rotation.y=-(s.wheelAngle??s.steer*.47);if(w.spin)w.spin.rotation.x=wheelSpin;}
 if(model.steeringWheel)model.steeringWheel.rotation.z=-(s.steer||0)*1.45;
 model.poseDriver?.();
 if(model.brakeLights)model.brakeLights.emissiveIntensity=s.brake>.2?2.2:.075;
 model.setDials?.(s.rpm,Math.abs(s.speed*3.6));
 root.updateMatrixWorld(true);
 groundPose.setFromEuler(gradeAngles.set(grade.pitch,root.rotation.y,grade.roll,'YXZ'));
 shading.position.set(root.position.x,y+.017,root.position.z);shading.quaternion.copy(groundPose).multiply(planeTilt);
 for(let i=0;i<wheelContact.length;i++){
  const patch=wheelContact[i],wheel=model.wheels?.[i]?.steer;if(!wheel){patch.visible=false;continue;}
  const w=model.wheels[i];
  const radius=w.radius??(w.radius=wheel.position.y);
  // Suspension travel counters the sprung body lean, not the road grade.
  // Solve from rest every frame to avoid creeping wheels on slopes.
  tyreCenter.copy(wheel.position);tyreCenter.y=radius;tyreCenter.applyMatrix4(root.matrixWorld);
  const h=garage?0:track.heightAt(tyreCenter.x,tyreCenter.z)||0;
  wheel.position.y=radius+clamp((h+radius-.0015-tyreCenter.y)/root.matrixWorld.elements[5],-.095,.095);
  patch.position.set(tyreCenter.x,h+.018,tyreCenter.z);
  patch.quaternion.copy(groundPose).multiply(wheel.quaternion).multiply(planeTilt);
 }

 const trailing=!garage&&(cameraIndex===0||cameraIndex===3)?chaseView.update(cameraIndex,s.heading,s.speed,camera.aspect,dt):null;
 if(!trailing&&chaseView.view!==null)chaseView.reset();
 if(mode!=='drive'&&mode!=='paused'){
  const spec=paddock.camera,axis=new THREE.Vector3(0,1,0);
  want.fromArray(spec.position).applyAxisAngle(axis,photoAngle);
  if(inspection){
   // The service doors are 7.25 m behind the car. Stay in front of them,
   // moving in and widening the frustum together for the front of the orbit.
   const clearance=want.z< -6.25?-6.25/want.z:1;
   want.x*=clearance;want.z*=clearance;
   want.y+=.12*(1.-Math.cos(photoAngle));
  } else if(camera.aspect<1)want.multiplyScalar(1.22);
  const offset=inspection?0:camera.aspect<1?.02:-.97;
  look.fromArray(spec.target);look.x+=offset;if(inspection)look.z*=Math.max(0,Math.cos(photoAngle))**4;
  eye.lerp(want,1-Math.exp(-dt*6.6));
 }else if(trailing){
  const sy=Math.sin(trailing.yaw),cy=Math.cos(trailing.yaw);
  const ox=-sy*trailing.back+cy*trailing.side,oz=cy*trailing.back+sy*trailing.side;
  const along=ox*forward.x+oz*forward.z,across=ox*Math.cos(s.heading)+oz*Math.sin(s.heading);
  eye.set(root.position.x+ox,root.position.y+trailing.height+along*Math.tan(grade.pitch)+across*Math.tan(grade.roll),root.position.z+oz);
  eye.y=Math.max(eye.y,(track.heightAt(eye.x,eye.z)||0)+1.12);
  look.copy(root.position).addScaledVector(forward,trailing.lead);
  const dx=look.x-eye.x,dz=look.z-eye.z,aimDistance=Math.hypot(dx,dz);
  const depth=((root.position.x-eye.x)*dx+(root.position.z-eye.z)*dz)/Math.max(.001,aimDistance);
  look.y=chaseAimY(eye.y,root.position.y+.57,depth,aimDistance,trailing.fov,trailing.centreY);
 }else if(cameraIndex===1){
  eye.set(-.36,1.03,-.09).applyMatrix4(root.matrixWorld);
  look.copy(eye).addScaledVector(forward,25);look.y=eye.y+25*Math.tan(driverView.gazePitch)-.71;
 }else{
  eye.set(0,.55,-2.23).applyMatrix4(root.matrixWorld);
  look.copy(eye).addScaledVector(forward,23);look.y+=.26;
 }
 const cockpitFov=clamp(2*Math.atan(Math.tan(48*Math.PI/180)/Math.max(camera.aspect,1))*180/Math.PI,49,65);
 // The cockpit uses a fixed lens: the dash shouldn't zoom during gear changes.
 const targetFov=garage?(inspection?inspectionFov():camera.aspect<1?32:21):cockpit?cockpitFov:trailing?trailing.fov:56+Math.min(9,s.speed*.106);
 if(trailing?.cut||Math.abs(camera.fov-targetFov)>.04){camera.fov=trailing?.cut?targetFov:lerp(camera.fov,targetFov,Math.min(1,dt*4));camera.updateProjectionMatrix();}
 camera.position.copy(eye);if(mode==='drive'){
  vShake=lerp(vShake,(surface==='asphalt'?.01:.06)*Math.min(1,s.speed*.11)+(s.impact||0)*.15,Math.min(1,dt*11));
  if(!cockpit)camera.position.y+=Math.sin(visualClock*38)*vShake;
 }
 camera.lookAt(look);camera.rotateZ(cockpit?driverView.gazeRoll:roll*.15);sky.position.copy(camera.position);
 const key=shadowKeyLow(root.position.x,root.position.z);
 if(shadowKey!==key||Math.abs(angle(s.heading,oldHeading))>.35){
  shadowKey=key;oldHeading=s.heading;shadowCenter.copy(root.position);
  if(!garage)shadowCenter.addScaledVector(forward,20);
  const texel=92/shadowLight.shadow.mapSize.x;
  for(const axis of [lightRight,lightUp]){
   const d=shadowCenter.dot(axis);shadowCenter.addScaledVector(axis,Math.round(d/texel)*texel-d);
  }
  shadowLight.target.position.copy(shadowCenter);
  shadowLight.position.copy(shadowCenter).add(sunOffset);
  renderer.shadowMap.needsUpdate=true;
 }
 vehicleSun.update(model,garage?paddock.group:track.group,sunOffset,renderer.shadowMap.needsUpdate);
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
 if(mode!=='menu'||visualClock<1.2){audio.update(simState,{cockpit:cameraIndex===1,surface,paused:mode!=='drive',track:selected});}
 // The cover is static. Draw live 3D only when visible (including Inspect).
 if(mode!=='menu'||inspection||!menuArtReady){adaptGpu(now,dt);visual(dt);}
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
 const prefs=loadPreferences();
 for(const field of ['assists','trans','graphics'])$(field).value=prefs[field];
 $('corner-aid').checked=prefs.cornerAssist;
 steering=prefs.steering;assist=prefs.assists;automatic=prefs.trans==='auto';cornerAssist=checkedCornerAid();muted=prefs.muted;syncSound();applyGpuMode(prefs.graphics);
 choose(prefs.track);frameInput();$('drive').disabled=false;
 const menuArt=$('menu-art').querySelector('img');
 const syncCover=()=>{menuArtReady=menuArt.naturalWidth>0;};
 menuArt.addEventListener('load',syncCover);syncCover();
 requestAnimationFrame(animate);
}catch(e){
 console.error(e);$('error').hidden=false;$('error').textContent='The simulator could not start. Try a browser with WebGL 2 and hardware acceleration enabled.';$('drive').textContent='Unable to load simulator';
}
