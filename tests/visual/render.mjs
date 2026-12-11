// Offscreen integration test: native Node EGL, no browser or DOM automation.
// Node 24: npm install --no-save node-gles-webgl2@0.5.2 @napi-rs/canvas@0.1.100
// ANGLE_DEFAULT_PLATFORM=swiftshader node render.mjs /path/to/dist toscana desktop
// repeat with alpi and phone. Output PNGs in working directory, no app writes.
import {createRequire,registerHooks} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {createCanvas,loadImage,ImageData}=require('@napi-rs/canvas');
const [base,id='toscana',profile='desktop',suite='grid']=process.argv.slice(2);
assert(base && ['toscana','alpi','costa','ardennes'].includes(id) && ['phone','desktop','wide'].includes(profile));
assert(['midlap','grid','cockpit','scenic','tracking'].includes(suite));
const coarse=profile!=='desktop';
const [clientWidth,clientHeight]=profile==='wide'?[1940,690]:coarse?[844,390]:[1366,768];
const ratio=Number(process.env.QA_DPR||1);
assert(ratio===1||ratio===1.2,'QA_DPR supports 1 or 1.2');
const width=Math.floor(clientWidth*ratio),height=Math.floor(clientHeight*ratio);
const gl=require('node-gles-webgl2').createWebGLRenderingContext({width,height,majorVersion:3});
const driver=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
console.log({driver,width,height});
const stage={width,height,clientWidth,clientHeight,style:{},addEventListener(){},removeEventListener(){},getContext:()=>gl};
gl.canvas=stage;
const map=createCanvas(188,112);
const node={firstElementChild:{style:{}},style:{},querySelector(){return this}};
Object.assign(globalThis,{
 devicePixelRatio:ratio,matchMedia:()=>({matches:coarse}),addEventListener(){},
 document:{createElement:()=>createCanvas(1,1),createElementNS:()=>createCanvas(1,1),
 getElementById:key=>({stage,scene:stage,map}[key]??node),querySelectorAll:()=>[],querySelector:()=>node},
 fetch:async url=>new Response(readFileSync(url)),
});
const asset=pathToFileURL(resolve(base)+'/');
const T=await import(new URL('vendor/three.module.min.js',asset));
const pending=[];
T.TextureLoader.prototype.load=function(url,done){
 const texture=new T.Texture();
 pending.push(loadImage(fileURLToPath(url)).then(img=>{
   const c=createCanvas(img.width,img.height); c.getContext('2d').drawImage(img,0,0);
   texture.image=c;texture.needsUpdate=true;done?.(texture);
 }));
 return texture;
};
// Node's GLES binding supports raw byte uploads rather than DOM image overloads.
let flip=false;
const ctx=new Proxy(gl,{set(t,k,v){if(k==="drawingBufferColorSpace"||k==="unpackColorSpace")return true;t[k]=v;return true},get(target,key){
 const fn=target[key];
 if(typeof fn!=='function')return fn;
 // ANGLE recycles numeric texture names immediately. WebGL always returns
 // a new object; Three uses identity when caching binds. Without wrappers a
 // released blur target can swallow the next PMREM allocation and black out
 // every reflection in this offscreen fixture (not in the browser).
 if(key==='createTexture')return ()=>({handle:fn.call(gl)});
 if(key==='bindTexture')return (type,obj)=>fn.call(gl,type,obj?.handle??null);
 if(key==='deleteTexture'||key==='isTexture')return obj=>fn.call(gl,obj?.handle??null);
 if(key==='framebufferTexture2D')return (type,pt,face,obj,level)=>fn.call(gl,type,pt,face,obj?.handle??null,level);
 if(key==='createFramebuffer')return ()=>({handle:fn.call(gl)});
 if(key==='bindFramebuffer')return (type,obj)=>fn.call(gl,type,obj?.handle??null);
 if(key==='deleteFramebuffer')return obj=>fn.call(gl,obj?.handle??null);
 if(key==='pixelStorei')return (param,value)=>{
   if(param===37440){flip=!!value;return;}
   if(param===37441||param===37443)return;
   return fn.call(gl,param,value);
 };
 if(key==='texSubImage2D'||key==='texImage2D')return (...args)=>{
   const image=args.at(-1);
   if(image?.getContext){
     const {width:w,height:h}=image;
     const src=image.getContext('2d').getImageData(0,0,w,h).data;
     const data=new Uint8Array(src.length);
     for(let y=0;y<h;y++)data.set(src.subarray(y*w*4,(y+1)*w*4),(flip?h-1-y:y)*w*4);
     if(args.length===7)args.splice(4,0,w,h);
     if(args.length===6)args.splice(3,0,w,h,0);
     args[args.length-1]=data;
   }
   return fn.apply(gl,args);
 };
 return fn.bind(gl);
}});
stage.getContext=()=>ctx;
const game=new URL('game.js',asset).href;
// Load app renderer, camera and race setup unchanged, stopping before UI wiring.
registerHooks({load(url,context,next){
 if(url!==game)return next(url,context);
 const [source,bootstrap]=readFileSync(new URL(url),'utf8').split(/\ntry\s*\{\s*try\s*\{\s*setupRenderer\(\);/);
 assert(bootstrap,'Renderer startup has changed; update the fixture boundary');
 return {format:'module',shortCircuit:true,source:source+`
 export async function run(id){
 setupRenderer();
 sim=new CarPhysics();model=makeCar(THREE);paddock=makePaddock(THREE);scene.add(model.root,paddock.group);
 selected=id;course(id);await probes.load('paddock');
 const render=renderer.render.bind(renderer);
 return {renderer,scene,camera,model,track,finishEnabled:!!finish,passes:0,async show(index,fraction,steer=0,movingKmh){
   mode=index<0?'menu':'drive';inspection=index===-2;cameraIndex=Math.max(0,index);
   syncEnvironment();await probes.load(mode==='menu'?'paddock':id);
   if(fraction!=null){
     // Fixed speed, tangent and path position: camera pullback is speed dependent.
     const point=track.sample(track.length*fraction);
     sim.reset(point.x,point.z,point.heading);
     simState=sim.state??sim;
     Object.assign(simState,{speed:25,vx:point.tx*25,vz:point.tz*25,rpm:5100,gear:2,steer,wheelAngle:steer*.34});
     fx?.reset();shadowKey='';wheelSpin=0;
   }
   renderer.render=()=>{};
   function trackingPose(until){
     if(movingKmh===undefined)return;
     const v=movingKmh/3.6,s=track.sample(track.length*fraction-until*v);
     Object.assign(simState,{x:s.x,z:s.z,heading:s.heading,speed:v,vx:s.tx*v,vz:s.tz*v,rpm:4200,gear:3});
   }
   for(let i=0;i<80;i++){trackingPose((80-i)/30);visual(1/30);}
   trackingPose(0);
   renderer.info.autoReset=false;renderer.info.reset();this.passes=0;
   renderer.render=(...args)=>{this.passes++;return render(...args);};
   renderer.shadowMap.needsUpdate=true;visual(1/60);
   renderer.render=render;renderer.info.autoReset=true;
 }};
 }`};
}});
try{
 const {run}=await import(game);
 const app=await run(id);await Promise.all(pending);
 console.log('textures',pending.length);
 const scenicFraction=Number(process.env.QA_FRACTION??({toscana:.13796,alpi:.26871,costa:.26835,ardennes:.5960}[id]));
 assert(suite!=='scenic'||scenicFraction>=0&&scenicFraction<1,'Scenic fraction must be in [0,1)');
 const shots=suite==='tracking' ? [58,240].flatMap(k=>[[0,'chase-'+k+'kmh',.43,0,k],[3,'rear34-'+k+'kmh',.43,0,k]]) : suite==='scenic' ? [[0,'scenic',scenicFraction]] : suite==='midlap' ? [12,43,67].map(n=>[0,'chase-'+n,n/100]) :
   suite==='cockpit'?[-1,0,1].map((s,i)=>[1,'cockpit-'+['left-lock','center','right-lock'][i],.43,s]):
   [[-2,'paddock'],[0,'chase'],[1,'cockpit'],[2,'bumper'],[3,'rear34']];
 for(const [mode,label,fraction,steer,movingKmh] of shots){
   await app.show(mode,fraction,steer,movingKmh);
   const output=createCanvas(width,height),c=output.getContext('2d');
   const pix=new Uint8Array(width*height*4);
   gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pix);
   const error=gl.getError();
   const data=new Uint8ClampedArray(pix.length);
   for(let i=0;i<height;i++)data.set(pix.subarray(i*width*4,(i+1)*width*4),(height-i-1)*width*4);
   c.putImageData(new ImageData(data,width,height),0,0);
   const name=[id,profile,label].join('-')+(ratio===1?'':'-dpr12');
   writeFileSync(name+'.png',output.toBuffer('image/png'));
   let nearBlack=0,red=0,road=0,n=0;
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
     const i=4*(y*width+x),r=data[i],g=data[i+1],b=data[i+2];
     const luma=.2126*r+.7152*g+.0722*b;
     if(luma<8)nearBlack++;
     if(r>70 && r>g*2.1 && r>b*1.5)red++;
     if(y>=Math.floor(height*.51)&&y<Math.floor(height*.60)&&
        x>=Math.floor(width*.44)&&x<Math.floor(width*.56)){road+=luma;n++;}
   }
   const metrics={name,fraction,kmh:movingKmh,ratio,finish:app.finishEnabled,passes:app.passes,driver,width,height,error,triangles:app.renderer.info.render.triangles,
     calls:app.renderer.info.render.calls,nearBlack:nearBlack/(width*height),red:red/(width*height),
     roadMean:mode<0?null:road/n};
   console.log(JSON.stringify(metrics));
   writeFileSync(name+'.json',JSON.stringify(metrics,null,2)+'\n');
   assert.equal(error,gl.NO_ERROR,name+' native rendering error');
   if(app.finishEnabled)assert(metrics.passes>=2,name+' postprocessing unexpectedly bypassed');
   assert(metrics.triangles>30000,name+' missing geometry');
   assert(metrics.nearBlack<.40,name+' excessive crushed shadows');
   if(mode===-2)assert(metrics.red>.055,name+' no prominent red body');
   if(mode===0 && fraction==null)assert(metrics.roadMean>13 && metrics.roadMean<185,name+' check start straight visibility');
   if(fraction!=null)assert(metrics.red>.001,name+' red bodywork not visible');
 }
} catch(e){console.error(e.message,e.stack?.slice(0,1300));process.exitCode=1}finally{gl.destroy()}
