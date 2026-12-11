import {addCircuitLandmarks} from './circuit-landmarks.js?v=6'
import {shrubGeometry,grassGeometry,boulderGeometry,screeGeometry} from './track-shrub.js?v=5'
// Original circuit layouts. Surface photos: CC0 Poly Haven, see track-credits.txt.
export const tracks=[
 {id:"toscana",name:"Colli Rossi",place:"Tuscany · Italy",description:"A fast main straight, vineyard sweepers and a tightening double apex."},
 {id:"alpi",name:"Lago Bianco",place:"Swiss Alps",description:"Technical hairpins linked by lakeside sprints beneath a glacial ridge."},
 {id:"costa",name:"Porto Azzurro",place:"Italian Riviera",description:"Sweep along the sea cliffs, brake for the inland hairpin and sprint past the harbour."},
 {id:"ardennes",name:"Forêt de Spa",place:"Belgian Ardennes",description:"Climb through the pines, then link two descending hairpins and a blind woodland S."}
]
const pi=Math.PI, tau=2*pi, {sin,cos,hypot}=Math
export function makeTrack(T,id,quality='high'){
 const coast=id==='costa',woodland=id==='ardennes',alpine=id==='alpi'
 const high=quality==='high',group=new T.Group(),roadWidth=13,barrierHalfWidth=10
 let seed=coast?90311:woodland?8153:alpine?4937:31007
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const nodes=coast?[
   [0,0],[0,-168],[0,-270],[17,-362],[79,-428],[180,-449],[296,-431],[413,-502],
   [522,-529],[630,-491],[731,-452],[764,-367],[743,-266],[645,-184],[556,-130],[473,-61],
   [482,3],[583,64],[646,135],[653,217],[596,278],[470,289],[337,234],[267,158],
   [234,66],[205,26],[157,31],[135,88],[157,231],[146,335],[90,382],[26,352],
   [0,260],[0,151]
 ]:woodland?[
   [0,0],[0,-115],[0,-196],[28,-258],[92,-262],[174,-214],[235,-224],[264,-294],
   [241,-384],[260,-444],[328,-471],[435,-432],[506,-347],[527,-261],[489,-194],[407,-150],
   [376,-101],[410,-64],[531,-82],[582,-46],[579,23],[520,64],[421,71],[364,112],
   [383,174],[462,225],[487,284],[452,338],[374,340],[294,277],[269,179],[205,139],
   [170,78],[180,-36],[150,-81],[102,-66],[85,21],[117,137],[211,234],[227,301],
   [170,363],[88,364],[20,305],[0,197],[0,111]
 ]:alpine?
 [[0,0],[0,-220],[45,-320],[170,-350],[240,-410],[320,-421],[358,-360],[309,-287],[150,-230],[103,-148],[166,-100],[327,-155],[469,-137],[515,-72],[460,13],[300,57],[245,120],[271,180],[434,211],[470,267],[428,315],[220,280],[168,333],[75,379],[7,314],[0,170]]:
 [[0,0],[0,-280],[45,-406],[172,-440],[335,-350],[423,-368],[520,-458],[636,-430],[674,-277],[594,-178],[437,-185],[314,-224],[209,-174],[178,-59],[276,28],[535,78],[646,171],[582,287],[425,263],[318,165],[218,191],[132,321],[37,320],[0,230]]
 let path=nodes.map(([x,z])=>new T.Vector3(x,0,z))
 if(coast||woodland){
   // Ease into bends rather than jumping to full curvature at a control point.
   // A circular, triangular kernel works in metres, not arbitrary knot count.
   // Grade, physics, lap distance and rendered rails all use the eased line.
   const guide=new T.CatmullRomCurve3(path,true,'centripetal')
   guide.arcLengthDivisions=5000
   const count=Math.ceil(guide.getLength()/8)
   const knots=Array.from({length:count},(_,i)=>guide.getPointAt(i/count))
   path=knots.map((_,i)=>{
     const v=new T.Vector3()
     for(let j=-4;j<=4;j++)v.addScaledVector(knots[(i+j+count)%count],(5-Math.abs(j))/25)
     return v
   })
   const origin=path[0].clone()
   for(const v of path)v.sub(origin)
 }
 const spline=new T.CatmullRomCurve3(path,true,'centripetal')
 spline.arcLengthDivisions=5000
 const length=spline.getLength(),N=Math.ceil(length/2),step=length/N
 const points=Array.from({length:N},(_,i)=>{
   const p=spline.getPointAt(i/N),t=spline.getTangentAt(i/N)
   return {x:p.x,y:0,z:p.z,tx:t.x,tz:t.z,nx:-t.z,nz:t.x,s:i*step,heading:Math.atan2(t.x,-t.z)}
 })
 const wrap=s=>(s%length+length)%length
 // Vertical easements at the pit straight, climbing esses and crests. Distances
 // remain plan-view metres, so existing lap and ghost timing stay compatible.
 // Positive banking means the right edge rises. Bank transitions average over
 // 46 m, rather than introducing a kink at each Catmull–Rom control point.
 const profile=coast?
   [[0,0],[144,0],[420,8],[634,5.5],[983,18.8],[1210,13.7],[1540,2.6],
    [1753,7.4],[2072,20.2],[2367,9.2],[2541,14.7],[2696,11],[2954,2.2],
    [3109,5.5],[3302,0],[length,0]]:woodland?
   [[0,0],[115,0],[274,5.8],[405,2.9],[734,19.8],[968,16.9],[1226,29.3],
    [1344,30.7],[1597,20.3],[1761,25.1],[1919,18.7],[2160,7.6],
    [2396,15.6],[2564,19.3],[2765,12.1],[3091,26.5],[3232,21.4],
    [3467,11.5],[3672,0],[length,0]]:alpine?
   [[0,0],[145,0],[410,10.7],[519,8.2],[754,18.7],[1054,4.6],[1201,7.1],
    [1393,1.1],[1614,5.8],[1838,1.9],[1981,7.9],[2258,19.4],[2530,7.4],
    [2657,9.4],[2920,0],[length,0]]:
   [[0,0],[138,0],[310,4.8],[531,13.4],[738,6.5],[995,14.5],[1207,8.5],
    [1382,10.7],[1556,4.1],[1709,8.8],[1882,2.3],[2158,11.9],[2390,4.4],
    [2590,12.6],[2812,6.1],[3030,11.9],[3210,4.9],[3420,0],[length,0]]
 const lerp=(a,b,u)=>a+(b-a)*u
 const unit=x=>Math.min(1,Math.max(0,x))
 const smooth=t=>t*t*(3-2*t)
 const ramp=(a,b,x)=>smooth(unit((x-a)/(b-a)))
 for(let i=0,j=1;i<N;i++){
   const p=points[i],s=p.s
   while(s>profile[j][0])j++
   const [x,a]=profile[j-1],[y,b]=profile[j]
   p.y=lerp(a,b,smooth((s-x)/(y-x)))
   const left=points[(i+N-12)%N],right=points[(i+12)%N]
   const bend=left.nx*right.tx+left.nz*right.tz
   p.bank=-(coast?.039:woodland?.044:alpine?.042:.034)*Math.tanh(1.7*bend)*ramp(98,165,Math.min(s,length-s))
   p.curvature=(points[(i+1)%N].tx-points[(i+N-1)%N].tx)*p.nx/(2*step)
              +(points[(i+1)%N].tz-points[(i+N-1)%N].tz)*p.nz/(2*step)
 }
 for(let i=0;i<N;i++){
   const p=points[i],left=points[(i+N-1)%N],right=points[(i+1)%N]
   p.grade=(right.y-left.y)/(2*step)
   p.bankRate=(right.bank-left.bank)/(2*step)
 }
 function sample(s){
   s=wrap(s)
   const f=s/step,i=Math.floor(f)%N,a=points[i],b=points[(i+1)%N],u=f-Math.floor(f)
   const dx=a.tx+(b.tx-a.tx)*u,dz=a.tz+(b.tz-a.tz)*u,m=hypot(dx,dz),tx=dx/m,tz=dz/m
   return {x:lerp(a.x,b.x,u),y:lerp(a.y,b.y,u),z:lerp(a.z,b.z,u),s,tx,tz,nx:-tz,nz:tx,heading:Math.atan2(tx,-tz),
     bank:lerp(a.bank,b.bank,u),grade:lerp(a.grade,b.grade,u),curvature:lerp(a.curvature,b.curvature,u),bankRate:lerp(a.bankRate,b.bankRate,u)}
 }
 // Coarse pass then exact nearest segment; no trajectory assumptions, including after a spin.
 function nearest(x,z){
   let best=Infinity,k=0,at=0
   for(let i=0;i<N;i+=10){
     const p=points[i],d=(x-p.x)**2+(z-p.z)**2
     if(d<best){best=d;k=i}
   }
   best=Infinity
   for(let j=-11;j<=11;j++){
     const i=(k+j+N)%N,p=points[i],q=points[(i+1)%N],dx=q.x-p.x,dz=q.z-p.z
     const t=Math.max(0,Math.min(1,((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz)))
     const d=(x-p.x-t*dx)**2+(z-p.z-t*dz)**2
     if(d<best){best=d;at=(i+t)*step}
   }
   const p=sample(at),side=(x-p.x)*p.nx+(z-p.z)*p.nz<0?-1:1
   p.distance=Math.sqrt(best); p.signed=p.distance*side;p.nx*=side;p.nz*=side
   return p
 }
 // Use the smoothly interpolated tangent, not a polygon edge, for the local
 // uphill vector. The radius correction keeps banking continuous in a hairpin.
 function roadFrame(x,z){
   const q=nearest(x,z),offset=(x-q.x)*q.tx+(z-q.z)*q.tz
   const p=sample(q.s+offset/Math.max(.42,1-q.curvature*q.signed))
   p.d=(x-p.x)*p.nx+(z-p.z)*p.nz
   return p
 }
 const heightAt=(x,z)=>{const p=roadFrame(x,z);return p.y+p.d*p.bank}
 function slopeAt(x,z,heading){
   const p=roadFrame(x,z),grade=(p.grade+p.bankRate*p.d)/Math.max(.42,1-p.curvature*p.d)
   const turn=(heading??p.heading)-p.heading,c=cos(turn),s=sin(turn)
   const pitch=Math.atan(c*grade+s*p.bank)
   return {pitch,roll:Math.atan((c*p.bank-s*grade)*cos(pitch))}
 }
 const result={id,group,roadWidth,length,points,spawn:sample(0),nearest,heightAt,slopeAt,sample,barrierHalfWidth}
 if(typeof document==='undefined'||quality==='geometry')return result
 build()
 return result
 function build(){
 // The 3D close-up layer is spatially streamed, not generated during driving.
 // A few fixed buffers are repopulated only after moving 5 m. An extra 15 m
 // fading band removes the distracting ring of grass popping in at speed.
 const detailUpdates=[]
 let cx=Infinity,cz=Infinity
 result.updateScenery=(x,z)=>{
   if((x-cx)**2+(z-cz)**2<25)return
   cx=x;cz=z
   const s=nearest(x,z).s
   for(const f of detailUpdates)f(x,z,s)
 }
 function population(name,geometry,material,capacity,radius,casts=false){
   const instance=new T.InstancedMesh(geometry,material,capacity)
   instance.name=name;instance.frustumCulled=false
   instance.receiveShadow=true;instance.castShadow=casts;instance.count=0
   instance.instanceMatrix.setUsage(T.DynamicDrawUsage)
   instance.setColorAt(0,new T.Color(1,1,1));instance.instanceColor.setUsage(T.DynamicDrawUsage)
   group.add(instance)
   const bins=new Map(),bin=32,rank=[]
   detailUpdates.push((x,z)=>{
     rank.length=0
     for(let i=Math.floor((x-radius)/bin);i<=Math.floor((x+radius)/bin);i++){
       for(let j=Math.floor((z-radius)/bin);j<=Math.floor((z+radius)/bin);j++){
         const list=bins.get(i*2048+j)
         if(!list)continue
         for(const p of list){
           p.dd=(p.x-x)**2+(p.z-z)**2
           if(p.dd<radius*radius)rank.push(p)
         }
       }
     }
     if(rank.length>capacity)rank.sort((a,b)=>a.dd-b.dd)
     const count=instance.count=Math.min(rank.length,capacity)
     for(let i=0;i<count;i++){
       const p=rank[i],k=1.-ramp(.74,1.,Math.sqrt(p.dd)/radius)
       tmp.position.set(p.x,p.y,p.z);tmp.scale.set(p.w*k,p.h*k,p.d*k)
       tmp.rotation.set(p.rx,p.ry,p.rz,'YXZ');tmp.updateMatrix()
       instance.setMatrixAt(i,tmp.matrix);instance.setColorAt(i,p.color)
     }
     instance.visible=count>0;instance.instanceMatrix.needsUpdate=true;instance.instanceColor.needsUpdate=true
   })
   return (x,y,z,w,h,d,rx,ry,rz,color)=>{
     const k=Math.floor(x/bin)*2048+Math.floor(z/bin)
     let list=bins.get(k);if(!list){list=[];bins.set(k,list)}
     list.push({x,y,z,w,h,d,rx,ry,rz,color,dd:0})
   }
 }
 const add=(g,m)=>{const o=new T.Mesh(g,m);o.receiveShadow=true;group.add(o);return o}
 const paint=(color,opts={})=>new T.MeshStandardMaterial({color,roughness:.82,side:T.DoubleSide,...opts})
 const repeat=t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
 function canvas(w,h,fn){
   const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h)
   return repeat(new T.CanvasTexture(c))
 }
 const photo=name=>repeat(new T.TextureLoader().load(new URL('track-'+name+'.jpg',import.meta.url).href))
 const grass=photo('grass'),asphalt=photo('asphalt'),meadow=photo('meadow')
 const grassEdge=paint(coast?0xf4dec0:woodland?0x90be8b:alpine?0xb0ddad:0xe2dba5,{map:meadow,roughness:.96})
 grassEdge.customProgramCacheKey=()=> 'rosso-shoulder-v5'
 grassEdge.onBeforeCompile=shader=>{
   shader.uniforms.shoulder={value:grass}
   shader.fragmentShader='uniform sampler2D shoulder;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec3 dust=texture2D(shoulder,vMapUv*vec2(1.56,2.21)).rgb;
     float broken=texture2D(map,vMapUv*.69).r;
     float mixDust=1.-smoothstep(.27,.59,vMapUv.x-.53*broken);
     diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.04,1.48,.94),dust*vec3(1.71,1.76,1.61),mixDust*.89);
     diffuseColor.rgb*=1.-.42*smoothstep(.78,1.36,vMapUv.x);
   `)
 }
 const darken=opacity=>new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,color:0x121617,opacity})
 // Ribbons always share the collision spline. Width is measured normal to its tangent.
 function ribbon(a,b,ya,yb,mat,tile=4,across=1,skip=1,apexSide=0){
   const xyz=[],uv=[],idx=[]
   let lastWidth=0
   for(let j=0;j<=Math.ceil(N/skip);j++){
     const i=Math.min(j*skip,N),p=points[i%N],k=j*2
     // Painted paving is restricted to real apexes and corner exits.
     // A six-metre taper keeps the ends planar and clear of the verge.
     let width=1
     if(apexSide){
       const inside=apexSide*p.curvature
       const exit=-apexSide*points[(i+N-15)%N].curvature
       width=ramp(.0025,.0065,Math.max(inside,exit*.74))
     }
     for(const [u,h] of [[a,ya],[b,yb]]){
       const d=apexSide?apexSide*(6.48+(Math.abs(u)-6.48)*width):u
       xyz.push(p.x+p.nx*d,p.y+d*p.bank+(apexSide?h*width:h),p.z+p.nz*d)
     }
     uv.push(0,Math.round(length/tile)*i/N,across,Math.round(length/tile)*i/N)
     if(j&&(!apexSide||width>0||lastWidth>0))idx.push(k-2,k-1,k,k,k-1,k+1)
     lastWidth=width
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   g.setIndex(idx);g.computeVertexNormals();add(g,mat);return g
 }
 // Keep the rubber on the line drivers actually use. Sample the bend at two
 // distances for a late apex and a wider approach; bake once, not every frame.
 const tarmac=paint(0xe0ecff,{map:asphalt,roughness:.85,...(high?{bumpMap:asphalt,bumpScale:.007}:{})})
 const patch=canvas(512,1024,c=>{
   c.fillStyle='#fff';c.fillRect(0,0,512,1024)
   for(let i=0;i<1350;i++){
     c.fillStyle='rgba(6,7,10,'+(.012+rand()*.08)+')'
     c.fillRect(rand()*512,rand()*1024,.45+rand()*1.8,rand()*145)
   }
   for(let i=0;i<11;i++){
     const x=rand()*512,y=rand()*1024
     c.beginPath();c.moveTo(x,y)
     for(let k=1;k<19;k++)c.lineTo(x+k*1.8+rand()*2,y+Math.sin(k*.7)*3+rand()*4)
     c.lineWidth=.45+rand();c.strokeStyle='#1c191642';c.stroke()
   }
   for(let i=0;i<3400;i++){
     const edge=rand()**3*80
     c.fillStyle='rgba(26,23,20,'+rand()*.65+')'
     c.fillRect(rand()>.5?edge:512-edge,rand()*1024,.55+rand()*1.1,rand()*2)
   }
 })
 tarmac.customProgramCacheKey=()=> 'rosso-asphalt-v5'
 tarmac.onBeforeCompile=shader=>{
   shader.uniforms.rubberMap={value:patch}
   shader.vertexShader='attribute vec2 lineInfo; varying vec2 vLineInfo;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLineInfo=lineInfo;')
   shader.fragmentShader='uniform sampler2D rubberMap; varying vec2 vLineInfo;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     float metres=(vMapUv.x-1.5)*4.36667;
     float lane=abs(metres-vLineInfo.x);
     float dist=vMapUv.y*4.40;
     float band=abs(lane-.81);
     float wear=.42*(1.-smoothstep(.082,.19,band))+.58*(1.-smoothstep(.09,.77,band));
     float shoulder=smoothstep(4.15,6.44,abs(metres));
     float rubber=(.10+.33*vLineInfo.y)*wear+.13*(1.-smoothstep(.54,2.45,lane));
     float lock=abs(abs(metres-vLineInfo.x*.68+.77*sin(dist*.052)+.53)-.82);
     float braking=smoothstep(.51,.98,sin(dist*.128)*.49+.53)*vLineInfo.y;
     rubber+=.28*braking*(1.-smoothstep(.065,.171,lock));
     vec2 streakUV=vec2(vMapUv.x/3.,vMapUv.y*.156);
     float marks=texture2D(rubberMap,streakUV).r;
     vec3 grain=texture2D(map,vMapUv*vec2(3.7,3.73)).rgb;
     float joint=1.-smoothstep(.015,.061,abs(abs(metres)-2.17+.021*sin(dist*1.02)));
     float drains=texture2D(map,vMapUv*vec2(.51,.11)+vec2(.2,.7)).g;
     float aggregate=clamp((grain.g-.031)*5.1,-.08,.29);
     float zone=sin(dist*.117+.53*sin(dist*.29))*.5+.5;
     diffuseColor.rgb=mix(diffuseColor.rgb,grain,.29)*(1.-rubber)*(1.-.23*joint)*marks;
     diffuseColor.rgb=diffuseColor.rgb*vec3(1.72,2.,2.16)+vec3(.005,.006,.007);
     diffuseColor.rgb*=.83+.104*zone+clamp(drains*2.5,.02,.29)+aggregate*.39;
     diffuseColor.rgb*=1.+shoulder*(vec3(.22,.16,.078)+aggregate);
     // Marbles bank up off the racing line in the outside third of bends.
     float marble=smoothstep(.13,.56,(1.-marks)*1.3+aggregate*.47);
     diffuseColor.rgb*=1.-.41*marble*shoulder;
   `).replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     roughnessFactor=clamp(roughnessFactor-.29*rubber+.06*(marks-.94),.52,.93);
   `)
 }
 const surface=ribbon(-6.55,6.55,0,0,tarmac,4.4,3)
 const lines=[]
 for(let i=0;i<=N;i++){
   const p=points[i%N]
   const bend=(s,w)=>{const a=sample(s-w),b=sample(s+w);return a.nx*b.tx+a.nz*b.tz}
   const apex=bend(p.s,19),approach=bend(p.s+54,24)
   const lateral=3.8*Math.tanh(2.3*apex-1.3*approach)+.24*sin(p.s*.044)
   const force=Math.min(1,Math.abs(apex)*1.55+Math.abs(approach)*.8)
   lines.push(lateral,force,lateral,force)
 }
 surface.setAttribute('lineInfo',new T.Float32BufferAttribute(lines,2))
 const kerb=canvas(128,512,c=>{
   c.fillStyle=woodland?'#f6c148':'#e0dace';c.fillRect(0,0,128,512)
   c.fillStyle=coast?'#126faa':woodland?'#a32e23':alpine?'#12688b':'#b92515';c.fillRect(0,0,128,256)
   for(let i=0;i<512;i+=64){
     c.fillStyle='#20150255';c.fillRect(0,i,128,4)
     c.fillStyle='#fff9e67c';c.fillRect(0,i+4,128,3)
     c.fillStyle='#20150228';c.fillRect(0,i+51,128,13)
   }
   for(let i=0;i<6000;i++){
     c.fillStyle=rand()>.5?'#7669554a':'#f0eee02e'
     c.fillRect(rand()*128,rand()*512,1+rand()*2,.4+rand()*3)
   }
   for(let i=0;i<70;i++){
     c.fillStyle='#26212219';c.fillRect(rand()**2*62,rand()*512,rand()*6,13+rand()*85)
   }
 })
 const wire=canvas(256,256,c=>{
   c.strokeStyle='#414546';c.lineWidth=1.6;c.beginPath()
   for(let i=-256;i<=256;i+=16){c.moveTo(0,i);c.lineTo(256,i+256);c.moveTo(i,256);c.lineTo(i+256,0)}c.stroke()
 })
 const masonry=new T.BoxGeometry(1,1,1),box=new T.BoxGeometry(1,1,1),batches=new Map(),tmp=new T.Object3D()
 function block(x,y,z,w,h,d,color,rot=0,tilt=0,g=box){
   const list=batches.get(g)||[];batches.set(g,list)
   tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(tilt,-rot,0,'YXZ');tmp.updateMatrix()
   list.push([tmp.matrix.clone(),new T.Color(color)])
 }
 function local(s,d){
   const p=sample(s)
   return [p.x+d*p.nx,p.z+d*p.nz,p.heading,p.y+p.bank*d,p]
 }
 function mark(s,d,y,w,h,l,color,g=box){
   const [x,z,r,base,p]=local(s,d)
   block(x,y+base,z,w,h,l,color,r,h<.04?Math.atan(p.grade):0,g)
 }
 // Two extruded W-beams. Shared cross sections keep the face of the steel at
 // exactly ten metres; UVs run along each rolled edge, not across the profile.
 const zinc=canvas(512,128,(c,w,h)=>{
   c.fillStyle='#8c928e';c.fillRect(0,0,w,h)
   for(let j=0;j<h;j++){
     c.fillStyle=rand()>.5?'#22292c13':'#eeeade11';c.fillRect(0,j,w,1)
   }
   for(let j=0;j<1300;j++){
     c.fillStyle=rand()>.5?'#323d3d18':'#ebdfcd1f'
     c.fillRect(rand()*w,rand()*h,.75+rand()*8,1+rand())
   }
   c.fillStyle='#21272788';c.fillRect(0,0,3,h)
   c.fillStyle='#d1cfc872';c.fillRect(3,0,2,h)
   for(const x of [10,35,255])for(const y of [30,64,98]){
     c.fillStyle='#31383a';c.fillRect(x-3,y-3,7,7)
     c.fillStyle='#bbc0bc';c.fillRect(x-2,y-3,5,4)
   }
 })
 zinc.anisotropy=4
 const steel=paint(0xc4ced2,{map:zinc,metalness:.62,roughness:.51})
 function beam(side){
   const xyz=[],uv=[],idx=[]
   const profile=[[10.105,.00],[10,.074],[10,.111],[10.106,.18],[10,.25],[10,.29],[10.115,.37]]
   const n=profile.length,sections=Math.ceil(N/2)
   for(let j=0;j<=sections;j++){
     const p=sample(length*j/sections)
     for(let band=0;band<2;band++)for(let k=0;k<n;k++){
       const [d,y]=profile[k],m=xyz.length/3,b=m-2*n
       xyz.push(p.x+side*p.nx*d,p.y+p.bank*side*d+.121+y+band*.377,p.z+side*p.nz*d)
       uv.push(j/sections*Math.round(length/5.9),y/.37)
       if(j&&k)idx.push(b-1,b,m-1,m-1,b,m)
     }
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   // Only the roll-formed near faces need the full W profile. Backing,
   // cap and the actual collision spline remain continuous all round.
   const stride=12*(n-1),span=Math.ceil((high?255:174)*sections/length)
   g.setIndex(idx.concat(idx.slice(0,span*2*stride)))
   g.computeVertexNormals()
   detailUpdates.push((x,z,s)=>{
     const start=(Math.floor(s*sections/length)-span+sections)%sections
     g.setDrawRange(start*stride,span*2*stride)
   })
   add(g,steel).name=side<0?'Armco · left':'Armco · right'
 }
 for(const side of [-1,1]){
   ribbon(side*6.19,side*6.37,.008,.008,paint(0xfaf8e6))
   ribbon(side*6.48,side*7.45,.008,.066,paint(0xffffff,{map:kerb,roughness:.76}),5,1,1,side)
   ribbon(side*7.45,side*7.7,.065,-.025,paint(coast?0x2a9c96:woodland?0x425856:alpine?0x88acb8:0x33715b),4,1,1,side)
   ribbon(side*6.41,side*11.55,-.041,-.039,grassEdge,3.18,1.62)
   ribbon(side*9.3,side*10.5,-.013,-.013,darken(.32),4,1,1)
   beam(side)
   ribbon(side*10.135,side*10.135,.11,.87,paint(0x373f40),4,1,3)
   ribbon(side*10.1,side*10.31,.867,.872,paint(0x5b6262,{metalness:.59,roughness:.48}),4,1,3)
   if(high)ribbon(side*10.34,side*10.34,.89,2.4,new T.MeshBasicMaterial({map:wire,side:T.DoubleSide,alphaTest:.29}),1.51,1,3)
   for(let i=0;i<length;i+=5.9){
     mark(i,side*10.28,high?1.19:.46,.18,high?2.48:.98,.17,0x535957)
     if(i%29.5<1)mark(i,side*9.985,.705,.09,.16,.45,side===1?0xed6136:0xfff8ed)
   }
 }
 // Painted starting boxes and finish line.
 for(let i=0;i<12;i++){
   const d=i%2?2.45:-2.45,s=-6-i*7
   mark(s,d,.011,2.7,.01,.13,0xfffced)
   for(const side of [-1,1])mark(s-.65,d+1.3*side,.011,.1,.01,1.3,0xfffced)
 }
 for(let i=0;i<32;i++)for(let j=0;j<3;j++)mark(0+j*.375,(i-15.5)*.375,.012,.375,.01,.375,(i+j)%2?0x202226:0xfffdf4)
 // Earthworks. The driveable verge is a continuous swept surface. Outside it
 // the road cuts through an irregular bank, then into the ungraded hillside.
 // The mountain lake stays horizontal, not projected onto the road spline.
 const stone=photo('stone')
 const sea=-2.15
 // The headland follows the left rail, not a rectangle cutting through corners.
 // Keep a dry promontory at the light and a quay at the boat house.
 const headland=s=>1-ramp(1280,1450,s)+ramp(2940,3080,s)
 const quay=coast?[[985,-19,6.2,1.52],[3260,-20,11,.41],[215,23,9,.5],
   [1895,-26,13,.83],[2640,24,10,.81]].map(([s,d,pad,h])=>{
     const [x,z]=local(s,d)
     return {x,z,pad,y:sample(s).y+h}
   }):[]
 function coastHeight(x,z,q,e,y,n,face){
   const d=q.distance
   if(d<=11)return y
   // Wide, placid harbour water gives way to broken strata and near-vertical
   // limestone at the tip of the cape. A low shelf grades into the deep sea.
   const cliffs=ramp(280,530,q.s)*(1-ramp(1235,1450,q.s))
   const edge=21+5*cos(q.s*.019)+3.9*n+3*sin(q.s*.038)+2.3*cliffs
   const far=Math.max(1-ramp(-105,-55,x),1-ramp(-620,-535,z),
     (1-ramp(-474,-361,z))*(1-ramp(39,190,x)),
     ramp(808,929,x)*(1-ramp(-212,-65,z)),ramp(421,532,z)*(1-ramp(127,258,x)))
   // Keep the offshore side open even beyond the end of the pit straight.
   // At long range, blend the inlet into the far water without lifting a
   // spurious grass island where the two sides of the headland meet.
   const side=Math.max(face,far*ramp(62,169,d))
   const drop=ramp(Math.max(14,edge-6),edge+16-7*cliffs,d)
   const beach=e-.26-ramp(10,23,d)*(.62+.25*n)
   const shelf=sea-1.3-ramp(edge+4,edge+105,d)*15.5+1.04*n
   let ground=lerp(y,lerp(beach,shelf,drop),side)
   for(const pad of quay){
     const dx=x-pad.x,dz=z-pad.z
     if(Math.abs(dx)>pad.pad+12||Math.abs(dz)>pad.pad+12)continue
     const apron=ramp(12.8,15,d)*(1-ramp(pad.pad,pad.pad+11,hypot(dx,dz)))
     ground=lerp(ground,pad.y+.055*n,apron)
   }
   return ground
 }
 const noise=(x,z)=>sin(.051*x+.078*z+sin(z*.12))*.5+cos(.101*x-.065*z)*.33+sin(.34*x+.17*z)*.17
 function land(x,z,q=nearest(x,z)){
   const d=q.distance,n=noise(x,z),e=q.y+q.bank*Math.sign(q.signed)*Math.min(d,11)
   const ridge=sin(.023*x+.007*z)*.16+sin(.037*z)*.12+cos(.009*z-.015*x)*.26+.51
   const west=alpine?ramp(-5,-38,x):coast&&q.signed<0?headland(q.s):0
   const farm=(1-ramp(28,41,x))*ramp(0,10,x)*(1-ramp(90,137,Math.abs(z+22)))
   const raw=Math.max(.01,ridge+.11*n)*Math.min(d,180)*(woodland?.29:coast?.216:alpine?.293:.163)+
      (woodland?8:alpine?4:2)+n*(woodland?2.1:alpine?2.6:1.4)
   const rise=unit(.55+sin(.017*q.s+.7)*.29+cos(.048*q.s)*.21+sin(.082*q.s)*.13+.34*n)
   const cut=(woodland?8.16:coast?7.24:alpine?8.95:5.26)*rise*(1-farm)*(1-west)
   // The bed sits below the centre and just under the edge of the swept
   // gravel. Only the slope beyond the Armco may rise above the roadway.
   const margin=.30+.13*Math.abs(q.bank)*d
   // On the new steep cuts, leave room for a whole phone-LOD triangle
   // between the raised bank and the steel, including the lighthouse pad.
   const cutStart=coast||woodland?12.4:10.8
   const fill=e-margin+ramp(9.2,13.7,d)*(.36+.095*n)+cut*ramp(cutStart,woodland?22:alpine?23:27,d)
   let y=lerp(fill,raw,ramp(24,woodland?42:alpine?49:62,d))
   if(coast)return coastHeight(x,z,q,e,y,n,west)
   if(alpine){
     const bank=-36+7*sin(.023*z)+3*sin(.069*z)+1.4*sin(.124*z)
     const border=1-ramp(bank-5,bank+7,x)
     const floor=-.46-Math.min(12,Math.max(0,bank-x)*.1)
     y=lerp(y,floor,border*ramp(13,24,d))
   }
   return y
 }
 // Quadtree patch grid with stitched mid-edges. Fine detail follows the
 // *entire* track rather than spending most triangles in the distant hills.
 const grid=high?1024:512,dx=1760/grid,coords=[],ids=new Map(),uv=[],col=[],idx=[],cells=[]
 const lookup=new Uint32Array(grid*grid)
 const key=(i,j)=>i+(grid+1)*j
 const px=i=>i*dx-580,pz=j=>j*dx-880
 function vertex(i,j){
   const address=key(i,j)
   if(ids.has(address))return ids.get(address)
   const x=px(i),z=pz(j),q=nearest(x,z),y=land(x,z,q)
   const k=coords.length/3
   ids.set(address,k);coords.push(x,y,z);uv.push(x*.103,z*.103)
   const m=.68+.29*noise(x,z)+.16*sin(.015*x+.07*z)+.086*cos(x*.31-z*.7)
   if(coast){
     const tide=1-ramp(sea+.1,sea+2.6,y)
     col.push(m*(1.16+tide),m*(1.26+tide*.34),m*(.76+tide*.22))
   }else if(woodland)col.push(m*.62,m*1.07,m*.69)
   else col.push(m*(alpine?.56:.99),m*(alpine?1.31:1.33),m*(alpine?.96:.72))
   return k
 }
 function split(i,j,w){
   const x=px(i+w/2),z=pz(j+w/2),d=nearest(x,z).distance,h=w/2
   const r=w*dx
   if(w>1&&d<r*.71+(r>26?108:r>13?48:r>6?23:14)){
     split(i,j,h);split(i+h,j,h);split(i,j+h,h);split(i+h,j+h,h)
     return
   }
   vertex(i,j);vertex(i+w,j);vertex(i,j+w);vertex(i+w,j+w)
   for(let v=j;v<j+w;v++)lookup.fill(cells.length,v*grid+i,v*grid+i+w)
   cells.push({i,j,w})
 }
 const baseSize=grid/64
 for(let i=0;i<grid;i+=baseSize)for(let j=0;j<grid;j+=baseSize)split(i,j,baseSize)
 for(const cell of cells){
   const {i,j,w}=cell,ring=[]
   for(const [u,v,di,dj] of [[i,j,0,1],[i,j+w,1,0],[i+w,j+w,0,-1],[i+w,j,-1,0]]){
     for(let a=0;a<w;a++){
       const c=ids.get(key(u+a*di,v+a*dj))
       if(c!==undefined)ring.push(c)
     }
   }
   cell.a=idx.length
   if(ring.length===4)idx.push(ring[0],ring[1],ring[3],ring[1],ring[2],ring[3])
   else {
     const c=vertex(i+w/2,j+w/2)
     for(let n=0;n<ring.length;n++)idx.push(c,ring[n],ring[(n+1)%ring.length])
   }
   cell.b=idx.length
 }
 const ground=new T.BufferGeometry()
 ground.setIndex(idx)
 ground.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 ground.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 ground.setAttribute('color',new T.Float32BufferAttribute(col,3))
 ground.computeVertexNormals()
 // Exact barycentric sampling prevents a hovering root or sunk cliff at a
 // terrain LOD boundary. Also used by the volume-scattered near field.
 function soilAt(x,z){
   const i=Math.floor((x+580)/dx),j=Math.floor((z+880)/dx)
   if(i<0||j<0||i>=grid||j>=grid)return -99
   const c=cells[lookup[i+j*grid]]
   for(let k=c.a;k<c.b;k+=3){
     const a=idx[k]*3,b=idx[k+1]*3,e=idx[k+2]*3
     const u=x-coords[a],v=z-coords[a+2]
     const bx=coords[b]-coords[a],bz=coords[b+2]-coords[a+2],cx=coords[e]-coords[a],cz=coords[e+2]-coords[a+2]
     const den=bx*cz-bz*cx,m=(u*cz-v*cx)/den,n=(v*bx-u*bz)/den
     if(m>=-1e-6&&n>=-1e-6&&m+n<=1.000001)return coords[a+1]*(1-m-n)+coords[b+1]*m+coords[e+1]*n
   }
   return land(x,z)
 }
 // Canopy and contact shadows are baked into one course-local mask at build.
 // The small dynamic shadow camera only covers the area around the vehicle.
 const shadeMask=canvas(1024,1024,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h)})
 const shadeCtx=shadeMask.image.getContext('2d')
 shadeMask.anisotropy=2;shadeMask.colorSpace=T.NoColorSpace
 const blob=document.createElement('canvas');blob.width=64;blob.height=64
 const bc=blob.getContext('2d'),g=bc.createRadialGradient(32,32,0,32,32,32)
 g.addColorStop(0,'#000e');g.addColorStop(.45,'#000a');g.addColorStop(1,'#0000')
 bc.fillStyle=g;bc.fillRect(0,0,64,64)
 const su=coast?.458:woodland?-.531:alpine?-.61:.676,sv=coast?-.446:woodland?-.469:alpine?.66:-.732
 function canopy(x,z,r,h,k){
   const f=1024/1360
   shadeCtx.globalAlpha=k
   shadeCtx.drawImage(blob,(x+380+su*h-r)*f,(z+680+sv*h-r)*f,2*r*f,2*r*f)
 }
 const turf=paint(0xffffff,{map:meadow,vertexColors:true})
 turf.customProgramCacheKey=()=> 'rosso-turf-v5'
 turf.onBeforeCompile=shader=>{
   shader.uniforms.lichen={value:grass}
   shader.uniforms.shale={value:stone}
   shader.uniforms.canopyMap={value:shadeMask}
   shader.vertexShader='varying vec3 soilPos;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsoilPos=position;')
   shader.fragmentShader='varying vec3 soilPos;uniform sampler2D lichen,shale,canopyMap;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec2 p=soilPos.xz;
     vec3 moss=texture2D(lichen,vMapUv*2.41).rgb;
     vec3 rough=texture2D(lichen,vMapUv*.26).rgb;
     float grit=smoothstep(.018,.23,rough.g);
     float light=texture2D(canopyMap,clamp((p*vec2(1.,-1.)+vec2(380.,680.))/1360.,.001,.999)).r;
     vec3 grassy=mix(diffuseColor.rgb,moss,grit*.44+.04);
     float dry=smoothstep(.035,.20,texture2D(map,vMapUv*.204+vec2(.45,.91)).r);
     grassy*=mix(vec3(.76,.98,.84),vec3(1.44,1.17,.82),dry);
     // Project texture along steep faces, transitioning through broken turf.
     vec3 fn=abs(normalize(cross(dFdx(soilPos),dFdy(soilPos))));
     float stony=smoothstep(.11,.33,1.-fn.y+.14*(grit-.43));
     vec2 stoneUV=vec2(.124*(p.x+p.y),.19*soilPos.y+.036*(p.x-p.y));
     vec3 rocks=texture2D(shale,stoneUV).rgb*vec3(.74,.71,.67);
     diffuseColor.rgb=mix(grassy,rocks,stony)*(.26+.74*light);
   `)
 }
 add(ground,turf).name='Earthworks'
 const forestMap=new T.TextureLoader().load(new URL('track-forest.webp',import.meta.url).href)
 forestMap.colorSpace=T.SRGBColorSpace;forestMap.anisotropy=2
 const landmarkAt=addCircuitLandmarks(T,{id,group,sample,length,soilAt,quality,canopy,forestMap})
 {
   // A single photographic horizon supplies both the sky and the lake reflection.
   // The panorama is an upper hemisphere. Offset a few degrees above the source
   // field so the photographed foothills meet our 3D terrain, not a second horizon.
   // Match the visible sun to each course's HDR probe and direct light.
   const skyU=coast?'.9777':woodland?'.5178':alpine?'.482':'.249'
   const skyFile=coast?'track-costa.jpg':woodland?'track-ardennes.jpg':alpine?'track-alps.jpg':'track-hills.jpg'
   const mountainUV=`
     uniform sampler2D panorama;
     vec3 alps(vec3 ray) {
       float azimuth=atan(ray.x,-ray.z)*.1591549431;
       float elevation=asin(clamp(ray.y,-1.,1.));
       float v=clamp(${coast?'.025+elevation*.621':woodland?'.074+elevation*.588':alpine?'.057+elevation*(.551+.031*elevation)':'.012+elevation*(.36+.175*elevation)'},.009,.9995);
       // Unwrap azimuth derivatives. Otherwise the mip chain reads a stripe
       // of average sky colour where the angle flips from +pi to -pi.
       vec2 uv=vec2(${skyU}+azimuth,v);
       vec2 dx=dFdx(uv),dy=dFdy(uv);
       dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
       return textureGrad(panorama,uv,dx,dy).rgb;
     }
   `
   const shared={panorama:{value:null},ready:{value:0}}
   const dome=new T.Mesh(new T.SphereGeometry(900,40,20),new T.ShaderMaterial({
     side:T.BackSide,depthWrite:false,depthTest:false,toneMapped:false,uniforms:shared,
     vertexShader:`
       varying vec3 ray;
       void main(){
         ray=position;
         gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
       }`,
     fragmentShader:mountainUV+`
       varying vec3 ray;
       void main(){
         vec3 viewRay=normalize(ray);
         vec3 rgb=alps(viewRay);
         float haze=.065*(1.-smoothstep(.0,.35,viewRay.y));
         gl_FragColor=vec4(mix(rgb,vec3(.4,.5,.6),haze),1.);
         #include <colorspace_fragment>
       }`
   }))
   dome.visible=false;dome.frustumCulled=false;dome.renderOrder=-18;group.add(dome)
   new T.TextureLoader().load(new URL(skyFile,import.meta.url).href,t=>{
     t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping
     t.anisotropy=4;t.needsUpdate=true;shared.panorama.value=t;shared.ready.value=1;dome.visible=true
   })
   if(coast){
     // Reuse the exact terrain tessellation for the shallows. Extend only
     // the four far edges, rather than filling the sky with a second horizon.
     const verts=[],depth=[],waterIndex=[]
     for(let i=0;i<coords.length;i+=3){
       verts.push(coords[i],sea,coords[i+2]);depth.push(sea-coords[i+1])
     }
     for(let i=0;i<idx.length;i+=3){
       const a=idx[i],b=idx[i+1],c=idx[i+2]
       if(Math.max(depth[a],depth[b],depth[c])>0)waterIndex.push(a,b,c)
     }
     for(const [x0,z0,x1,z1] of [[-1990,-2350,-580,2350],[1180,-2350,2590,2350],[-580,-2350,1180,-880],[-580,880,1180,2350]]){
       const a=verts.length/3
       verts.push(x0,sea,z0,x0,sea,z1,x1,sea,z0,x1,sea,z1)
       depth.push(16,16,16,16);waterIndex.push(a,a+1,a+2,a+1,a+3,a+2)
     }
     const waterGeo=new T.BufferGeometry()
     waterGeo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
     waterGeo.setAttribute('depthMetres',new T.Float32BufferAttribute(depth,1));waterGeo.setIndex(waterIndex)
     // A static, mipmapped wind field breaks up long, parallel sine bands.
     // Its own local seed keeps coast geometry stable when the shader changes.
     const data=new Uint8Array(128*128*4)
     let windSeed=1723
     for(let i=0;i<data.length;i++){
       windSeed=(Math.imul(windSeed,1664525)+1013904223)>>>0
       data[i]=windSeed>>>24
     }
     const windField=new T.DataTexture(data,128,128)
     windField.wrapS=windField.wrapT=T.RepeatWrapping
     windField.generateMipmaps=true;windField.needsUpdate=true
     windField.minFilter=T.LinearMipmapLinearFilter;windField.magFilter=T.LinearFilter
     const tide={value:0}
     const marine=new T.ShaderMaterial({
       uniforms:{...shared,tide,windField:{value:windField}},toneMapped:false,
       vertexShader:`
         attribute float depthMetres;
         varying float depth;
         varying vec3 at;
         void main(){
           depth=depthMetres;at=position;
           gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
         }`,
       fragmentShader:mountainUV+`
         varying float depth;
         varying vec3 at;
         uniform float ready,tide;
         uniform sampler2D windField;
         void main(){
           if(depth<0.)discard;
           vec3 eye=cameraPosition-at;
           float dist=length(eye);
           vec3 V=eye/dist;
           vec2 p=at.xz;
           vec2 wind=vec2(dot(p,vec2(.815,.58)),dot(p,vec2(-.58,.815)));
           vec2 current=vec2(tide*.0008,tide*.0039);
           vec2 swell=texture2D(windField,wind*vec2(.00081,.00413)+current).rg-.5;
           vec2 chop=texture2D(windField,wind*vec2(.0042,.013)-current*1.5+.005*swell).ba-.5;
           vec2 wave=texture2D(windField,p*vec2(.012,.033)+current.yx*.93).gb-.5;
           vec2 slope=vec2(.087,.144)*(swell+chop*.81+wave*.52);
           vec3 N=normalize(vec3(slope.x,1.,slope.y));
           vec3 R=reflect(-V,N);R.y=abs(R.y);
           vec3 reflected=mix(vec3(.24,.5,.66),alps(R),ready);
           vec3 seaColor=mix(vec3(.024,.315,.264),vec3(.006,.092,.165),smoothstep(.25,5.6,depth+.62*swell.y));
           seaColor*=.90+.27*(swell.x+chop.x+wave.x);
           float fresnel=pow(1.-clamp(dot(N,V),0.,1.),4.);
           vec3 color=mix(seaColor,reflected,.025+.26*fresnel);
           float foam=1.-smoothstep(.025,.42,depth+.57*chop.x+.21*swell.y);
           color=mix(color,vec3(.76,.84,.79),foam*.74);
           float glint=pow(max(0.,dot(R,normalize(vec3(-.717,.16,.698)))),65.);
           color+=vec3(.9,.84,.66)*glint*smoothstep(.13,.55,chop.y+wave.x);
           color=mix(color,vec3(.51,.652,.687),.65*smoothstep(170.,2000.,dist));
           gl_FragColor=vec4(color,1.);
           #include <colorspace_fragment>
         }`
     })
     const surf=add(waterGeo,marine);surf.name='Riviera · shoals and open sea'
     surf.onBeforeRender=()=>{tide.value=performance.now()*.001}
     // Wave-worn pale rocks are clustered on the actual sampled waterline,
     // not centred on the race ribbon. Breaks leave room for the little port.
     const faces=[]
     for(let s=0;s<length;s+=high?5:9){
       if(headland(s)<.95||s<116||s>3210)continue
       let x,z,d=12
       for(;d<60;d+=.92){[x,z]=local(s,-d);if(soilAt(x,z)<sea)break}
       if(d>=60)continue
       for(let i=0;i<3;i++){
         const size=.53+rand()**1.85*3.76
         tmp.position.set(x+rand()*6-3,sea-size*.21,z+rand()*6-3)
         tmp.scale.set(size*1.63,size*.78,size*1.19)
         tmp.rotation.set(rand()*.64,rand()*.52,rand()*.45);tmp.updateMatrix();faces.push(tmp.matrix.clone())
       }
     }
     const rocks=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),paint(0xe1d7c2,{map:stone}),faces.length)
     faces.forEach((m,i)=>rocks.setMatrixAt(i,m))
     rocks.name='Riviera · breakwater';rocks.receiveShadow=true;group.add(rocks)
     // Bowed two-sided sails, tapered hulls and glazed coachroofs. One static
     // vertex-colour batch for the whole fleet, no per-boat draw or update.
     const xyz=[],colors=[]
     const face=(a,b,c,tint)=>{
       xyz.push(...a,...b,...c)
       const rgb=new T.Color(tint).toArray()
       colors.push(...rgb,...rgb,...rgb)
     }
     function yacht(s,offset,heading,k,ink){
       const [x,z]=local(s,-offset)
       if(soilAt(x,z)>sea-2)return
       const ax=cos(heading),az=sin(heading)
       const v=(u,h,d)=>[x+k*(u*ax-d*az),sea+k*h,z+k*(u*az+d*ax)]
       const quad=(a,b,c,d,t)=>{face(a,b,c,t);face(a,c,d,t)}
       for(const side of [-1,1]){
         let last
         for(let i=0;i<=8;i++){
           const t=i/8,u=t*12-6,w=side*1.88*(1-t**3)*(.69+.9*t)
           const section=[v(u,-.19,w*.62),v(u,.8,w*.95),v(u,1.21+.53*t**4,w),v(u,1.21+.53*t**4,0)]
           if(last)for(let j=0;j<3;j++)quad(last[j],section[j],section[j+1],last[j+1],j===0?ink:0xeee8d9)
           else quad(...section,0xf2f4ea)
           last=section
         }
         quad(v(-3,1,side),v(1.6,1,side),v(.9,2,side*.68),v(-2.4,2,side*.68),0x284358)
       }
       quad(v(-2.4,2,-.68),v(.9,2,-.68),v(.9,2,.68),v(-2.4,2,.68),0xf8f5eb)
       const rig=(u,h,width,height,reach,bulge)=>{
         const sail=(t,r)=>v(u+width*t*(1-r)+reach*r,h+height*r+.43*t*(1-r),bulge*4*t*(1-t)*(1-r))
         for(let i=0;i<6;i++)for(let j=0;j<5;j++){
           const a=i/6,b=(i+1)/6,r=j/5,q=(j+1)/5
           quad(sail(a,r),sail(a,q),sail(b,q),sail(b,r),j===0&&i>=4?ink:i===5?0xdedac9:0xfff9eb)
         }
       }
       rig(.26,2.68,-5.75,13.62,-.42,.88)
       rig(5.66,1.85,-4.66,12.83,-5.55,-.69)
       block(x+.28*k*ax,sea+8.72*k,z+.28*k*az,.102*k,15.6*k,.102*k,0x716e64)
     }
     for(const a of [[113,94,.75,1.11,0x254365],[186,152,-.6,.92,0xa64c32],[285,89,.38,1.31,0x283645],
       [427,153,1.85,.81,0xc98548],[573,102,1.27,1.19,0x293e5a],[708,221,2.54,1.55,0x847351],
       [847,140,.29,1.26,0x364254],[1116,106,2.91,1.43,0xa9502f],[1246,167,1.05,.89,0x355070],
       [3145,120,2.7,1.12,0x374863],[3324,93,-.48,.93,0x843c24],[3349,183,1.2,1.34,0x405170]])yacht(...a)
     const fleet=new T.BufferGeometry()
     fleet.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
     fleet.setAttribute('color',new T.Float32BufferAttribute(colors,3));fleet.computeVertexNormals()
     add(fleet,paint(0xffffff,{vertexColors:true})).name='Riviera · sailing fleet'
   }
   if(alpine){
   // Lake depth comes from the same triangulation as the terrain. The wet
   // shoreline follows the exact intersection with the plane, even at low LOD.
   const lakeGeometry=ground.clone(),positions=lakeGeometry.attributes.position,depths=[]
   for(let i=0;i<positions.count;i++){
     depths.push(-.48-positions.getY(i));positions.setY(i,-.48)
   }
   lakeGeometry.setAttribute('depthMetres',new T.Float32BufferAttribute(depths,1))
   const cells=[]
   for(let i=0;i<ground.index.count;i+=3){
     const a=ground.index.getX(i),b=ground.index.getX(i+1),c=ground.index.getX(i+2)
     if(positions.getX(a)<-6&&Math.max(depths[a],depths[b],depths[c])>0)cells.push(a,b,c)
   }
   lakeGeometry.setIndex(cells);lakeGeometry.computeBoundingSphere()
   const water=new T.ShaderMaterial({
     uniforms:shared,toneMapped:false,
     vertexShader:`
       attribute float depthMetres;
       varying float depth;
       varying vec3 at;
       void main(){
         depth=depthMetres;at=(modelMatrix*vec4(position,1.)).xyz;
         gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
       }`,
     fragmentShader:mountainUV+`
       varying float depth;
       varying vec3 at;
       uniform float ready;
       void main(){
         if(depth<0.) discard;
         vec3 eye=cameraPosition-at;
         float dist=length(eye);
         vec3 V=eye/dist;
         float chop=sin(dot(at.xz,vec2(.84,1.55)))+.64*sin(dot(at.xz,vec2(-1.78,2.93)));
         float fine=sin(at.x*4.21+at.z*7.75+chop)*.58+sin(at.x*7.13-at.z*11.7)*.5;
         float ripple=(chop*.006+fine*.018*exp(-dist*.009))*smoothstep(0.,.5,depth);
         vec3 N=normalize(vec3(ripple,1.,chop*.008-ripple*.55));
         vec3 R=reflect(-V,N);R.y=abs(R.y);
         vec3 reflection=mix(vec3(.17,.25,.31),alps(R),ready);
         float fresnel=.025+.975*pow(1.-clamp(dot(N,V),0.,1.),5.);
         vec3 water=mix(vec3(.14,.17,.125),vec3(.017,.075,.081),smoothstep(.0,1.55,depth));
         vec3 color=mix(water,reflection,.73*fresnel*mix(.38,1.,smoothstep(0.,.75,depth)));
         color=mix(color,vec3(.22,.3,.35),.42*smoothstep(240.,850.,dist));
         gl_FragColor=vec4(color,1.);
         #include <colorspace_fragment>
       }`
   })
   add(lakeGeometry,water)
   // Place lichen-darkened stones along the actual wet edge of the grid.
   const rock=new T.DodecahedronGeometry(1,0),count=high?270:135
   const shore=new T.InstancedMesh(rock,paint(0x859097,{map:stone,roughness:.97}),count)
   for(let i=0;i<count;i++){
     const z=-377+rand()*756
     let x=-112
     while(x<24&&soilAt(x,z)<-.48)x+=.8
     const r=.15+rand()**2*1.5
     tmp.position.set(x+rand()*5-2.5,-.44,z);tmp.scale.set(r*1.65,r*.51,r*1.14)
     tmp.rotation.set(rand()*.41,rand()*pi,rand()*.45);tmp.updateMatrix();shore.setMatrixAt(i,tmp.matrix)
   }
   shore.receiveShadow=true;group.add(shore)
   }
 }
 // Eleven transparent Cycles bakes of real botanical models, packed into one
 // material. Per-instance atlas offsets also apply during the shadow pass.
 const tiles=[[7,7,259,746],[367,7,316,746],[751,7,326,746],[1137,7,321,503],[1572,7,404,503],[7,787,576,460],[707,787,470,460],[1407,841,239,260],[1717,841,289,260],[1407,1151,154,312],[1687,1151,117,313]]
 const plants=[]
 function plant(x,z,h,tile,light){
   const y=soilAt(x,z)
   if((y<-.48&&alpine&&x<0)||(coast&&y<-.24))return
   const [a,b,w,k]=tiles[tile],width=h*(w/k)*(.88+rand()*.26),mirror=rand()>.5
   const tone=.67+rand()*.52
   const tint=new T.Color(light*tone*(.96+rand()*.23),light*tone*(.97+rand()*.18),light*tone*(.81+rand()*.18))
   const bounds=[(a+(mirror?w:0))/2048,1-(b+k)/1536,(mirror?-w:w)/2048,k/1536]
   tmp.rotation.set(0,0,0);tmp.position.set(x,y+h*.469,z);tmp.scale.set(width,h,width);tmp.updateMatrix()
   if(landmarkAt(x,z))return
   plants.push([tmp.matrix.clone(),bounds,tint])
   if(h<1.05)return
   canopy(x,z,Math.max(.55,width*.51),0,.68)
   if(h>2)canopy(x,z,width*.83,h*.63,.64)
 }
 function grove(x,z,r,count,forceFir=false){
   for(let i=0;i<count;i++){
     const a=rand()*tau,d=Math.sqrt(rand())*r,px=x+d*cos(a),pz=z+d*sin(a)
     if((px>-14&&px<31&&pz>-112&&pz<67)||(alpine&&px<-17))continue
     const nearestRoad=nearest(px,pz),clearance=nearestRoad.distance
     if(coast&&nearestRoad.signed<0&&headland(nearestRoad.s)>.24)continue
     if(clearance<14)continue
     const conifer=forceFir||rand()<(woodland?.77:coast?.04:alpine?.8:.16)
     const tile=conifer?(rand()<.56?0:rand()<.8?1:2):(rand()<.5?3+Math.floor(rand()*2):5+Math.floor(rand()*2))
     const h=(conifer?9+rand()*11:tile<5?4+rand()*6:8+rand()*8)*
       Math.min(1,.58+clearance/58)*(woodland?1.28:coast?.78:1)
     plant(px,pz,h,tile,conifer?1.21:.93)
     if(clearance>75)continue
     // Bushy saplings, weeds and juvenile trees at the forest edge. Avoid
     // giant empty columns beneath the crowns and leave gaps for the view.
     for(let j=0,n=high?5:3;j<n;j++){
       const u=px+rand()*6-3,v=pz+rand()*6-3
       if(j===0||rand()<.31)plant(u,v,1.55+rand()*2.55,rand()>.5?5:6,.68)
       else plant(u,v,.55+rand()*1.12,rand()>.5?7:8,.81)
     }
   }
 }
 for(let i=0;i<(coast?(high?168:118):high?210:155);i++){
   const s=rand()*length,d=(rand()>.5?1:-1)*(25+rand()**1.5*157)
   const [x,z]=local(s,d)
   if(alpine&&x<30&&z<-155)continue
   grove(x,z,13+rand()*37,high?21:16)
 }
 if(coast){
   // Wind-pruned stone pines on the uphill side. Leave the sea wall low.
   for(let i=0;i<7;i++)grove(34+rand()*22,-135-i*27,13,11)
 }else if(woodland){
   // Three staggered belts fill distant bare terrain between large groves.
   // A sinuous clearing follows the valley rather than a rigid tree row.
   for(const side of [-1,1])for(let level=0;level<3;level++){
     for(let s=0;s<length;s+=6.1+rand()*4.9){
       if(sin(s*.012+side*2.3)+.45*sin(s*.029+level*1.5)<-.74&&level<2)continue
       const [x,z]=local(s,side*(31+level*13+rand()*18))
       if((x>-14&&x<32&&z>-113&&z<67)||nearest(x,z).distance<24)continue
       const young=rand()<.21
       const tile=young?3+Math.floor(rand()*2):Math.floor(rand()*3)
       plant(x,z,young?8+rand()*9:15+rand()*12,tile,.73+rand()*.37)
     }
   }
   // The dark spruce cut spans the first climb. Mature trees and saplings
   // share the atlas batch so no extra draw calls are needed on phones.
   for(let i=0;i<15;i++){
     const [x,z]=local(83+i*41,(i%2?1:-1)*(36+rand()*17))
     grove(x,z,17,high?19:11,true)
   }
 }else if(!alpine){
   // A hedgerow alongside the pit lane opposite the start gantry.
   for(let i=0;i<11;i++)grove(-31-rand()*11,55-i*22,18,15)
 }else{
   for(let i=0;i<8;i++)grove(45+rand()*24,-109-i*24,17,12,true)
   // Low clumps on the shoreline, keeping open water visible between them.
   for(let i=0;i<17;i++){
     const x=-22-rand()*8,z=80-i*22+rand()*14
     for(let j=0;j<12;j++){
       const px=x+rand()*8-4,pz=z+rand()*11-5
       if(nearest(px,pz).distance>13)plant(px,pz,.7+rand()*2.55,rand()<.5?5:6,.76)
     }
   }
 }
 // Untended verge just behind the rail. Small enough to keep sight lines clear.
 for(let i=0;i<(high?300:192);i++){
   const s=rand()*length,side=rand()>.5?-1:1
   for(let j=0;j<7;j++){
     const [x,z]=local(s+rand()*12,side*(11.6+rand()*2.65))
     if(x>0&&x<27&&z>-114&&z<65)continue
     plant(x,z,.42+rand()**2*1.02,7+Math.floor(rand()*4),.79)
   }
 }
 // The first 40-60 metres contain real folded branches from a simplified
 // Poly Haven specimen. Farther away the full Cycles canopies take over.
 const twigMap=new T.TextureLoader().load(new URL('track-shrub.webp',import.meta.url).href)
 twigMap.colorSpace=T.SRGBColorSpace;twigMap.anisotropy=2
 const shrub=population('Near-field shrubs',shrubGeometry(T),
   paint(0xffffff,{map:twigMap,alphaTest:.38,roughness:.97}),high?46:24,high?63:46)
 // Vegetation is clustered at the base of the cut or on the lip. Seasonal
 // colour is shared by a family of stems, not random for every leaf.
 for(const side of [-1,1])for(let s=0;s<length;s+=3+rand()*11){
   const density=.53+.27*cos(s*.057)+.24*sin(s*.009+side*1.8)+.14*cos(s*.26)
   const [x,z]=local(s,side*(12.3+rand()*7.9))
   if(coast&&side<0&&headland(s)>.24)continue
   if((x>0&&x<26&&z>-114&&z<65)||(alpine&&x<-22)||rand()>density+.15)continue
   const h0=1.5+rand()*2.3,n=4+Math.floor(rand()*5)
   for(let i=0;i<n;i++){
     const [x,z]=local(s+rand()*8-4,side*(12+rand()**1.65*10))
     const y=soilAt(x,z)
     if(y<-.35)continue
     const h=h0*(.42+rand()*.67),w=h*(.82+rand()*.59)
     // Lower broad crowns knit distant tree trunks to their local terrain.
     if(i<3)plant(x,z,h,rand()<.5?5:6,.71+rand()*.4)
     else if(i===3)plant(x,z,h*.82,7+Math.floor(rand()*2),.76)
     if(i>=4)continue
     const k=.73+rand()*.49
     if(landmarkAt(x,z))continue
     shrub(x,y-.11,z,w,h,w,(rand()-.5)*.19,rand()*tau,(rand()-.5)*.18,new T.Color(k*.83,k*1.12,k*.71))
     canopy(x,z,w*.59,.15,.64)
   }
 }
 // Plant the ridges in blocks, protecting the water and the pit garages.
 // Tuscan cypress avenues are deliberately separated from the deciduous groves.
 for(const side of [-1,1])for(let s=0;s<length;s+=5.5+rand()*6.5){
   const [x,z]=local(s,side*(16+rand()**1.8*17))
   if(coast&&side<0&&headland(s)>.24)continue
   if((x>0&&x<31&&z>-114&&z<65)||(alpine&&x<-15))continue
   const wall=sin(.028*s-1.5*side)+.46*cos(.061*s+.8*side)
   if(wall<(woodland?-.88:-.34))continue
   if(woodland){
     plant(x,z,14+rand()*14,Math.floor(rand()*3),.82+rand()*.34)
     if(wall>.25)plant(x+rand()*4-2,z+rand()*6-3,7+rand()*12,rand()<.22?3:1,.84+rand()*.37)
   }else if(coast){
     plant(x,z,5+rand()*6,rand()<.5?5:6,.82+rand()*.27)
   }else if(alpine){
     plant(x,z,11+rand()**.78*13,Math.floor(rand()*3),.88+rand()*.33)
     if(wall>.3)plant(x+rand()*6-3,z+rand()*7-3,5+rand()*8,Math.floor(rand()*3),.8+rand()*.33)
   }else{
     plant(x,z,7+rand()*11,rand()<.31?3+Math.floor(rand()*2):5+Math.floor(rand()*2),.85+rand()*.34)
   }
 }
 // Two different surveyed rock shapes, seated below the sampled hillside.
 // A shared scan sheet lets the lichen and fracture patterns follow the mesh.
 const lichen=photo('lichen')
 const limestone=paint(coast?0xffebd8:woodland?0xbcbeb2:alpine?0xc9cfd8:0xe4dac0,{map:lichen,roughness:.95})
 const stoneAt=population('Rock cuts',boulderGeometry(T),limestone,high?78:48,high?175:134)
 const screeAt=population('Lichen scree',screeGeometry(T),limestone,high?110:65,high?113:82)
 for(const side of [-1,1])for(let s=0;s<length;s+=5+rand()*8){
   const [x,z]=local(s,side*19)
   if(x>0&&x<34&&z>-114&&z<65||alpine&&x<-19)continue
   const cut=soilAt(x,z)-sample(s).y
   if(cut<(alpine?1.5:1.78)||(!alpine&&!coast&&!woodland&&sin(.036*s+side)<.35))continue
   const n=alpine?8:coast?7:4
   for(let i=0;i<n;i++){
     const [x,z,r]=local(s+rand()*12-6,side*(i<2?16+rand()*4:12.6+rand()**1.7*5))
     const y=soilAt(x,z)
     const size=i<2?1.16+cut*.49*rand()+.65*rand():.24+rand()**2*1.57
     const h=size*(.45+rand()*.48),w=size*(.88+rand()*.38),d=size*(1.25+rand()*.52)
     const lum=.63+rand()*.49
     const scatter=i<2?stoneAt:screeAt
     const gx=(soilAt(x+.7,z)-soilAt(x-.7,z))/1.4,gz=(soilAt(x,z+.7)-soilAt(x,z-.7))/1.4
     const ry=-r+rand()*pi,rx=Math.atan(-sin(ry)*gx-cos(ry)*gz)+(rand()-.5)*.19
     const rz=Math.atan((cos(ry)*gx-sin(ry)*gz)*cos(rx))+(rand()-.5)*.16
     if(landmarkAt(x,z))continue
     scatter(x,y-.33*h,z,w,h,d,rx,ry,rz,new T.Color(lum*.84,lum,lum*1.13))
     if(size>.76)canopy(x,z,size*1.56,.25,.76)
   }
 }
 const treeGeo=new T.PlaneGeometry(1,1),regions=new Float32Array(plants.length*4)
 treeGeo.setAttribute('region',new T.InstancedBufferAttribute(regions,4))
 const leaf=new T.MeshBasicMaterial({map:forestMap,side:T.DoubleSide,alphaTest:.235})
 const depthMat=new T.MeshDepthMaterial({map:forestMap,depthPacking:T.RGBADepthPacking,side:T.DoubleSide,alphaTest:.33})
 for(const mat of [leaf,depthMat]){
   mat.customProgramCacheKey=()=> 'rossocorsa-botanical-v1'
   mat.onBeforeCompile=shader=>{
     shader.vertexShader='attribute vec4 region;\n'+shader.vertexShader
       .replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv=region.xy+vMapUv*region.zw;')
       .replace('#include <begin_vertex>',`
         #include <begin_vertex>
         vec2 eye2=cameraPosition.xz-instanceMatrix[3].xz;
         vec2 across=vec2(eye2.y,-eye2.x)/max(.001,length(eye2));
         transformed.xz=across*position.x;
         if(instanceMatrix[1].y<2.5&&dot(eye2,eye2)>32400.)transformed=vec3(0.);
       `)
   }
 }
 const trees=new T.InstancedMesh(treeGeo,leaf,plants.length)
 plants.forEach(([matrix,bounds,tint],i)=>{
   trees.setMatrixAt(i,matrix);trees.setColorAt(i,tint);regions.set(bounds,4*i)
 })
 trees.castShadow=true;trees.customDepthMaterial=depthMat
 group.add(trees)
 // Paddock: glass viewing gallery, pale fascia, shaded garages, projecting roof.
 // Actual folded-blade geometry with a packed diffuse and cutout map.
 const verge=new T.TextureLoader().load(new URL('track-blade.webp',import.meta.url).href)
 verge.colorSpace=T.SRGBColorSpace;verge.anisotropy=2
 const bladeGeo=grassGeometry(T)
 const blades=population('Verge grasses',bladeGeo,new T.MeshBasicMaterial({map:verge,color:new T.Color(1.89,1.76,1.46),alphaTest:.42,side:T.DoubleSide}),
   high?1200:675,high?75:48)
 for(const side of [-1,1])for(let s=0;s<length;s+=.57+rand()*.39){
   const [x,z,r,y]=local(s,side*(7.82+rand()**2*2.13))
   if(coast&&side<0&&headland(s)>.35&&rand()<.86)continue
   const k=.94+rand()*.73,h=.09+.16*rand()**1.7
   blades(x,y-.061,z,.21+rand()*.48,h,.27,0,-r+pi*.5+(rand()-.5)*1.23,0,new T.Color(k,k,k*.79))
   const [u,v,a,b]=local(s,side*(9.5+rand()*.42))
   blades(u,b-.071,v,.47+rand()*.49,.24+rand()*.37,.54,0,-a+pi*.5+(rand()-.5),0,new T.Color(k,k,k*.76))
   const [e,f,t]=local(s,side*(11.9+rand()**1.16*6.13))
   if(e>0&&e<32&&f>-103&&f<63)continue
   blades(e,soilAt(e,f)-.12,f,.42+rand()*.61,.36+rand()*.52,.64,0,-t+pi*.5+(rand()-.5)*1.33,0,new T.Color(k,k,k*.77))
 }
 // Garage bay shutters, sill, translucent overhead lights, enamel bay plates.
 const frontage=canvas(1024,512,(c,w,h)=>{
   c.fillStyle='#161b21';c.fillRect(0,0,w,h)
   for(let i=0;i<4;i++){
     const x=i*256
     c.fillStyle='#35383a';c.fillRect(x,0,9,h)
     c.fillStyle='#a8acaa';c.fillRect(x,0,2,h)
     c.fillStyle='#fff9d3';c.fillRect(x+41,92,150,4)
     c.fillStyle='#39464d';c.fillRect(x+11,12,239,64)
     c.fillStyle='#59646a';c.fillRect(x+11,15,239,8)
     c.fillStyle='#758084';c.fillRect(x+43,394,89,79)
     c.fillStyle='#af3425';c.fillRect(x+47,397,81,72)
     for(let k=0;k<5;k++){c.fillStyle='#1d2225';c.fillRect(x+50,410+k*13,75,4)}
     c.fillStyle='#080a0a';c.fillRect(x+161,412,69,61)
     for(let k=0;k<3;k++){c.fillStyle='#3a4143';c.fillRect(x+162,415+k*20,65,2)}
   }
   for(let i=0;i<26;i++){
     c.fillStyle='#535b60';c.fillRect(0,i*13,w,12)
     c.fillStyle='#a0a8aa';c.fillRect(0,i*13,w,2)
   }
   c.fillStyle='#1f252a';c.fillRect(0,333,w,10)
   c.fillStyle='#b1ada0';c.fillRect(0,481,w,31)
   c.fillStyle='#f4d34f';c.fillRect(0,488,w,4)
 })
 const facades=new T.InstancedMesh(new T.PlaneGeometry(7.3,3.68),paint(0xffffff,{map:frontage}),19)
 const glass=new T.InstancedMesh(new T.BoxGeometry(.07,2.03,7.88),paint(0x425c70,{metalness:.69,roughness:.15}),19)
 for(let i=0;i<19;i++){
   const s=i*8-53
   for(const [o,d,h] of [[facades,14.8,1.86],[glass,14.195,5.51]]){
     const [x,z,r]=local(s,d)
     tmp.position.set(x,h,z);tmp.scale.set(1,1,1);tmp.rotation.set(0,-r-(o===facades?pi/2:0),0);tmp.updateMatrix();o.setMatrixAt(i,tmp.matrix)
   }
   mark(s,13.16,4.43,.07,.065,7.98,0xbac4c5)
   mark(s,13.16,4.82,.07,.065,7.98,0xbac4c5)
   mark(s,13.16,5.12,.07,.065,7.98,0xbac4c5)
   mark(s-3.74,13.16,4.67,.12,1.07,.12,0xa4abab)
   mark(s,12.03,6.88,.13,.2,7.97,0x777e81)
   if(i%3===0){
     mark(s,19.22,7.59,2.4,.92,4,0x929493)
     for(let j=0;j<4;j++)mark(s,17.99,7.25+j*.2,.08,.09,3.75,0x45494a)
   }
 }
 facades.receiveShadow=true;group.add(facades,glass)
 const accent=coast?0x196997:woodland?0xa13e29:alpine?0x147399:0xa92d1e
 for(let i=0;i<19;i++){
   const s=i*8-53
   mark(s,20,3.5,10,7,8.02,0xfdf9eb,masonry)
   mark(s,14.94,1.9,.2,3.8,7.32,0x353e42)
   mark(s,14.82,3.8,.38,.51,7.97,accent)
   mark(s,14.67,5.51,.86,2.19,7.96,0x354c5a)
   for(let j=0;j<4;j++)mark(s+j*2-3.8,14.14,5.5,.23,2.32,.1,0x8b9494)
   mark(s,18,6.92,11,.4,8.06,0xfffcf5,masonry)
   mark(s,14.7,4.24,3.3,.24,8.05,0xcfcac1)
   mark(s-3.8,13.51,2.01,.24,4.2,.3,0xb8bcb7)
 }
 for(const side of [-1,1]){
   mark(0,side*10.84,3,.54,6,1,0x727a7c)
   mark(0,side*10.84,1,1.12,2,1.4,0xf0ebdf,masonry)
 }
 mark(0,0,6.4,22.4,2.04,.46,0x24272b)
 // Group the warning boards by printed distance. Each legend contributes
 // one draw call per circuit, regardless of the number of corner approaches.
 const signs=new Map()
 function markerFace(text){
   const map=canvas(384,152,(c,w,h)=>{
     c.fillStyle='#f5f3eb';c.fillRect(0,0,w,h)
     c.strokeStyle='#1e2325';c.lineWidth=7;c.strokeRect(7,7,w-14,h-14)
     c.lineWidth=18;c.lineCap='square';c.lineJoin='round'
     // Draw robust, high-contrast numerals without relying on installed fonts.
     for(let i=0;i<text.length;i++){
       const x=w/2+(i-(text.length-1)/2)*86
       c.beginPath()
       if(text[i]==='1'){
         c.moveTo(x-18,48);c.lineTo(x+6,32);c.lineTo(x+6,120)
       }else if(text[i]==='5'){
         c.moveTo(x+24,32);c.lineTo(x-22,32);c.lineTo(x-24,73)
         c.bezierCurveTo(x+42,39,x+43,148,x-25,113)
       }else{
         c.moveTo(x-25,56);c.bezierCurveTo(x-25,21,x+25,21,x+25,56)
         c.lineTo(x+25,96);c.bezierCurveTo(x+25,131,x-25,131,x-25,96)
         c.closePath()
       }
       c.stroke()
     }
     c.fillStyle='#888b86'
     for(const x of [19,w-24])for(const y of [20,h-25])c.fillRect(x,y,5,5)
   })
   return new T.MeshBasicMaterial({map})
 }
 const title=tracks.find(t=>t.id===id)?.name.toUpperCase()??'COLLI ROSSI'
 const board=canvas(768,152,(c,w,h)=>{
   c.fillStyle='#24272b';c.fillRect(0,0,w,h)
   c.textAlign='center';c.textBaseline='middle';c.font='italic 900 111px Arial, sans-serif'
   c.fillStyle='#ffffff';c.strokeStyle='#ffffff';c.lineWidth=4
   c.strokeText(title,w/2,h/2+5,w-28);c.fillText(title,w/2,h/2+5,w-28)
 })
 const gantry=add(new T.PlaneGeometry(10,2),new T.MeshBasicMaterial({map:board}))
 gantry.name='Finish · '+title
 gantry.position.set(0,6.4,.25)
 for(const side of [-1,1])for(let k=0;k<3;k++)mark(-.243,side*(6+k*1.5),6.4,1.51,1.98,.055,(woodland?[0x161616,0xffce25,0xc01c1f]:alpine?[0xca2525,0xffffff,0xca2525]:[0xc01c1f,0xffffff,0x12744e])[k])
 // Braking references precede significant apexes; three printed distances on the approach.
 // Surveyed approach distances keep markers useful on the two broad cape
 // corners whose curvature alone would not trigger a braking reference.
 const references=coast?[360,678,932,1145,1687,2051,2653,3086]:
   woodland?[262,482,710,1106,1334,1567,1881,2099,2445,2759,3217]:null
 let last=-100
 for(let i=0;i<N;i+=6){
   const p=points[i],q=sample(p.s+16),bend=p.nx*q.tx+p.nz*q.tz
   if(references){
     if(!references.length||p.s<references[0])continue
     last=references.shift()
   }else{
     if(Math.abs(bend)<.225||p.s-last<240||p.s<220)continue
     last=p.s
   }
   const side=bend>0?-1:1
   for(const dist of [150,100,50]){
     const s=last-dist
     mark(s,side*10.6,1.38,.12,2.9,.16,0x757c7b)
     const [x,z,r,base]=local(s-.1,side*10.6)
     tmp.rotation.set(0,-r,0);tmp.position.set(x,base+2.97,z);tmp.scale.set(1,1,1);tmp.updateMatrix()
     if(!signs.has(dist))signs.set(dist,[])
     signs.get(dist).push(tmp.matrix.clone())
   }
 }
 for(const [dist,matrices] of signs){
   const obj=new T.InstancedMesh(new T.PlaneGeometry(2.5,.98),markerFace(String(dist)),matrices.length)
   matrices.forEach((m,i)=>obj.setMatrixAt(i,m))
   obj.name='Brake · '+dist+' m';group.add(obj)
 }
 const plain=paint(0xffffff)
 const plaster=repeat(new T.TextureLoader().load(new URL('./paddock/wall-color.webp',import.meta.url).href))
 const wall=paint(0xffffff,{map:plaster,roughness:.91})
 for(const [g,list] of batches){
   const obj=new T.InstancedMesh(g,g===masonry?wall:plain,list.length)
   list.forEach(([m,c],i)=>{obj.setMatrixAt(i,m);obj.setColorAt(i,c)})
   obj.castShadow=true;obj.receiveShadow=true;group.add(obj)
 }
 result.updateScenery(result.spawn.x,result.spawn.z)
 }
}
