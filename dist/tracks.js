// Original circuit layouts. Surface photos: CC0 Poly Haven, see track-credits.txt.
export const tracks=[
 {id:"toscana",name:"Colli Rossi",place:"Tuscany · Italy",description:"A fast main straight, vineyard sweepers and a tightening double apex."},
 {id:"alpi",name:"Lago Bianco",place:"Swiss Alps",description:"Technical hairpins linked by lakeside sprints beneath a glacial ridge."}
]
const pi=Math.PI, tau=2*pi, {sin,cos,hypot}=Math
export function makeTrack(T,id,quality='high'){
 const alpine=id==='alpi',high=quality==='high',group=new T.Group(),roadWidth=13,barrierHalfWidth=10
 let seed=alpine?4937:31007
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const nodes=alpine?
 [[0,0],[0,-220],[45,-320],[170,-350],[240,-410],[320,-421],[358,-360],[309,-287],[150,-230],[103,-148],[166,-100],[327,-155],[469,-137],[515,-72],[460,13],[300,57],[245,120],[271,180],[434,211],[470,267],[428,315],[220,280],[168,333],[75,379],[7,314],[0,170]]:
 [[0,0],[0,-280],[45,-406],[172,-440],[335,-350],[423,-368],[520,-458],[636,-430],[674,-277],[594,-178],[437,-185],[314,-224],[209,-174],[178,-59],[276,28],[535,78],[646,171],[582,287],[425,263],[318,165],[218,191],[132,321],[37,320],[0,230]]
 const spline=new T.CatmullRomCurve3(nodes.map(([x,z])=>new T.Vector3(x,0,z)),true,'centripetal')
 spline.arcLengthDivisions=5000
 const length=spline.getLength(),N=Math.ceil(length/2),step=length/N
 const points=Array.from({length:N},(_,i)=>{
   const p=spline.getPointAt(i/N),t=spline.getTangentAt(i/N)
   return {x:p.x,y:0,z:p.z,tx:t.x,tz:t.z,nx:-t.z,nz:t.x,s:i*step,heading:Math.atan2(t.x,-t.z)}
 })
 const wrap=s=>(s%length+length)%length
 function sample(s){
   s=wrap(s)
   const f=s/step,i=Math.floor(f)%N,a=points[i],b=points[(i+1)%N],u=f-Math.floor(f)
   const dx=a.tx+(b.tx-a.tx)*u,dz=a.tz+(b.tz-a.tz)*u,m=hypot(dx,dz),tx=dx/m,tz=dz/m
   return {x:a.x+(b.x-a.x)*u,y:0,z:a.z+(b.z-a.z)*u,s,tx,tz,nx:-tz,nz:tx,heading:Math.atan2(tx,-tz)}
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
 const result={group,roadWidth,length,points,spawn:sample(0),nearest,heightAt:()=>0,sample,barrierHalfWidth}
 if(typeof document==='undefined'||quality==='geometry')return result
 build()
 return result
 function build(){
 //COURSE
 const add=(g,m)=>{const o=new T.Mesh(g,m);o.receiveShadow=true;group.add(o);return o}
 const paint=(color,opts={})=>new T.MeshStandardMaterial({color,roughness:.82,side:T.DoubleSide,...opts})
 const repeat=t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
 function canvas(w,h,fn){
   const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h)
   return repeat(new T.CanvasTexture(c))
 }
 const photo=name=>repeat(new T.TextureLoader().load(new URL('track-'+name+'.jpg',import.meta.url).href))
 const grass=photo('grass'),asphalt=photo('asphalt')
 const darken=opacity=>new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,color:0x121617,opacity})
 // Ribbons always share the collision spline. Width is measured normal to its tangent.
 function ribbon(a,b,ya,yb,mat,tile=4,across=1,skip=1){
   const xyz=[],uv=[],idx=[]
   for(let j=0;j<=Math.ceil(N/skip);j++){
     const i=Math.min(j*skip,N),p=points[i%N],k=j*2
     for(const [d,h] of [[a,ya],[b,yb]])xyz.push(p.x+p.nx*d,h,p.z+p.nz*d)
     uv.push(0,Math.round(length/tile)*i/N,across,Math.round(length/tile)*i/N)
     if(j)idx.push(k-2,k-1,k,k,k-1,k+1)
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
 tarmac.customProgramCacheKey=()=> 'rosso-asphalt-v2'
 tarmac.onBeforeCompile=shader=>{
   shader.uniforms.rubberMap={value:patch}
   shader.vertexShader='attribute vec2 lineInfo; varying vec2 vLineInfo;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLineInfo=lineInfo;')
   shader.fragmentShader='uniform sampler2D rubberMap; varying vec2 vLineInfo;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     float metres=(vMapUv.x-1.5)*4.36667;
     float lane=abs(metres-vLineInfo.x);
     float wear=1.-smoothstep(.08,.62,abs(lane-.81));
     float rubber=(.16+.27*vLineInfo.y)*wear+.14*(1.-smoothstep(1.0,2.45,lane));
     vec2 streakUV=vec2(vMapUv.x/3.,vMapUv.y*.156);
     float marks=texture2D(rubberMap,streakUV).r;
     vec3 grain=texture2D(map,vMapUv*vec2(3.7,3.73)).rgb;
     float joint=1.-smoothstep(.012,.049,abs(abs(metres)-2.17));
     diffuseColor.rgb=mix(diffuseColor.rgb,grain,.29)*(1.-rubber)*(1.-.23*joint)*marks;
     diffuseColor.rgb=diffuseColor.rgb*vec3(1.58,1.82,1.97)+vec3(.013,.015,.017);
     diffuseColor.rgb*=1.+.15*smoothstep(4.25,6.5,abs(metres));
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
   c.fillStyle='#e0dace';c.fillRect(0,0,128,512)
   c.fillStyle=alpine?'#12688b':'#b92515';c.fillRect(0,0,128,256)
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
   return [p.x+d*p.nx,p.z+d*p.nz,p.heading]
 }
 function mark(s,d,y,w,h,l,color,g=box){
   const [x,z,r]=local(s,d);block(x,y,z,w,h,l,color,r,0,g)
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
   const n=profile.length,sections=Math.ceil(N/3)
   for(let j=0;j<=sections;j++){
     const p=sample(length*j/sections)
     for(let band=0;band<2;band++)for(let k=0;k<n;k++){
       const [d,y]=profile[k],m=xyz.length/3,b=m-2*n
       xyz.push(p.x+side*p.nx*d,.121+y+band*.377,p.z+side*p.nz*d)
       uv.push(j/sections*Math.round(length/5.9),y/.37)
       if(j&&k)idx.push(b-1,b,m-1,m-1,b,m)
     }
   }
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   g.setIndex(idx);g.computeVertexNormals();add(g,steel)
 }
 for(const side of [-1,1]){
   ribbon(side*6.19,side*6.37,.008,.008,paint(0xfaf8e6))
   ribbon(side*6.48,side*7.45,.008,.066,paint(0xffffff,{map:kerb}),5)
   ribbon(side*7.45,side*7.7,.065,-.025,paint(alpine?0x88acb8:0x33715b))
   ribbon(side*9.3,side*10.5,-.013,-.013,darken(.32),4,1,2)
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
 // Terrain has a flat shoulder, then rises to ridgelines behind the trees.
 const land=(x,z,d)=>{
   if(d<32)return -.025
   const h=sin(.023*x+.007*z)*.16+sin(.037*z)*.12+cos(.009*z-.015*x)*.26+.51
   if(alpine){
     const bank=-36+7*sin(.023*z)+3*sin(.069*z)+1.4*sin(.124*z)
     const offshore=Math.min(d-32,bank-x+5)
     if(offshore>0)return -.025-Math.min(11,offshore*.084)
     return -.025+Math.max(0,h)*Math.min(d-32,165)*.143
   }
   return -.025+Math.max(0,h)*Math.min(d-32,152)*.085
 }
 const grid=high?168:118,ground=new T.PlaneGeometry(1760,1760,grid,grid).rotateX(-pi/2).translate(300,0,0)
 const pts=ground.attributes.position,col=[]
 for(let i=0;i<pts.count;i++){
   const x=pts.getX(i),z=pts.getZ(i),d=nearest(x,z).distance
   pts.setY(i,land(x,z,d));ground.attributes.uv.setXY(i,x/10,z/10)
   const a=.72+.17*sin(.064*x+.081*z+.68*cos(x*.092))+.115*sin(z*.119-x*.034)+.14*rand()
   col.push(a*(alpine?.97:1.21),a*(alpine?1.52:1.49),a*(alpine?1.5:1.17))
 }
 ground.setAttribute('color',new T.Float32BufferAttribute(col,3));ground.computeVertexNormals()
 const meadow=photo('meadow'),stone=photo('stone')
 const turf=paint(0xffffff,{map:meadow,vertexColors:true})
 turf.customProgramCacheKey=()=> 'rosso-turf-v2'
 turf.onBeforeCompile=shader=>{
   shader.uniforms.lichen={value:grass}
   shader.fragmentShader='uniform sampler2D lichen;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec3 moss=texture2D(lichen,vMapUv*2.82).rgb;
     float patchiness=texture2D(lichen,vMapUv*.19).g;
     diffuseColor.rgb=mix(diffuseColor.rgb,moss,smoothstep(.02,.23,patchiness)*.68+.15);
     float dried=smoothstep(.025,.24,texture2D(map,vMapUv*.247+vec2(.45,.91)).r);
     diffuseColor.rgb*=mix(vec3(.78,1.,.95),vec3(1.36,1.12,.85),dried);
   `)
 }
 add(ground,turf)
 {
   // A single photographic horizon supplies both the sky and the lake reflection.
   // The panorama is an upper hemisphere. Offset a few degrees above the source
   // field so the photographed foothills meet our 3D terrain, not a second horizon.
   const mountainUV=`
     uniform sampler2D panorama;
     vec3 alps(vec3 ray) {
       float azimuth=atan(ray.x,-ray.z)*.1591549431;
       float elevation=asin(clamp(ray.y,-1.,1.));
       float v=clamp(${alpine?'.057+elevation*(.551+.031*elevation)':'.012+elevation*(.36+.175*elevation)'},.009,.9995);
       return texture2D(panorama,vec2(${alpine?'.482':'.249'}+azimuth,v)).rgb;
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
   new T.TextureLoader().load(new URL(alpine?'track-alps.jpg':'track-hills.jpg',import.meta.url).href,t=>{
     t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping
     t.anisotropy=4;t.needsUpdate=true;shared.panorama.value=t;shared.ready.value=1;dome.visible=true
   })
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
     if(Math.max(depths[a],depths[b],depths[c])>0)cells.push(a,b,c)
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
     while(x<24&&land(x,z,nearest(x,z).distance)<-.48)x+=.8
     const r=.15+rand()**2*1.5
     tmp.position.set(x+rand()*5-2.5,-.44,z);tmp.scale.set(r*1.65,r*.51,r*1.14)
     tmp.rotation.set(rand()*.41,rand()*pi,rand()*.45);tmp.updateMatrix();shore.setMatrixAt(i,tmp.matrix)
   }
   shore.receiveShadow=true;group.add(shore)
   }
 }
 // Eleven transparent Cycles bakes of real botanical models, packed into one
 // material. Per-instance atlas offsets also apply during the shadow pass.
 const forestMap=new T.TextureLoader().load(new URL('track-forest.webp',import.meta.url).href)
 forestMap.colorSpace=T.SRGBColorSpace;forestMap.anisotropy=2
 const tiles=[[7,7,259,746],[367,7,316,746],[751,7,326,746],[1137,7,321,503],[1572,7,404,503],[7,787,576,460],[707,787,470,460],[1407,841,239,260],[1717,841,289,260],[1407,1151,154,312],[1687,1151,117,313]]
 const plants=[],soilShade=ground.attributes.color
 // Match Three's exact triangle diagonal. Sampling the analytic hill function
 // leaves cutouts hovering on slopes because the terrain grid interpolates it.
 function soilAt(x,z){
   const u=(x+580)*grid/1760,v=(z+880)*grid/1760,i=Math.floor(u),j=Math.floor(v)
   const a=u-i,b=v-j,k=i+j*(grid+1),p=pts.getY(k),q=pts.getY(k+1),r=pts.getY(k+grid+1),t=pts.getY(k+grid+2)
   return a+b<1?p*(1-a-b)+q*a+r*b:t*(a+b-1)+q*(1-b)+r*(1-a)
 }
 function plant(x,z,h,tile,light){
   const y=soilAt(x,z)
   if(y<-.09)return
   const [a,b,w,k]=tiles[tile],width=h*(w/k)*(.88+rand()*.26),mirror=rand()>.5
   const tone=.67+rand()*.52
   const tint=new T.Color(light*tone*(.96+rand()*.23),light*tone*(.97+rand()*.18),light*tone*(.81+rand()*.18))
   const bounds=[(a+(mirror?w:0))/2048,1-(b+k)/1536,(mirror?-w:w)/2048,k/1536]
   tmp.rotation.set(0,0,0);tmp.position.set(x,y+h*.469,z);tmp.scale.set(width,h,width);tmp.updateMatrix()
   plants.push([tmp.matrix.clone(),bounds,tint])
   if(h<3.5)return
   // Accumulate contact darkening once on the terrain, at the tree roots.
   const i=Math.round((x+580)*grid/1760),j=Math.round((z+880)*grid/1760),idx=i+j*(grid+1)
   const shade=Math.max(.36,soilShade.getX(idx)*.82)
   soilShade.setXYZ(idx,shade,Math.max(.44,soilShade.getY(idx)*.84),Math.max(.29,soilShade.getZ(idx)*.85))
 }
 function grove(x,z,r,count,forceFir=false){
   for(let i=0;i<count;i++){
     const a=rand()*tau,d=Math.sqrt(rand())*r,px=x+d*cos(a),pz=z+d*sin(a)
     if((px>-14&&px<31&&pz>-112&&pz<67)||(alpine&&px<-17))continue
     const clearance=nearest(px,pz).distance
     if(clearance<14)continue
     const conifer=forceFir||rand()<(alpine?.8:.16)
     const tile=conifer?(rand()<.56?0:rand()<.8?1:2):(rand()<.5?3+Math.floor(rand()*2):5+Math.floor(rand()*2))
     const h=(conifer?9+rand()*11:tile<5?4+rand()*6:8+rand()*8)*Math.min(1,.58+clearance/58)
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
 for(let i=0;i<(high?210:155);i++){
   const s=rand()*length,d=(rand()>.5?1:-1)*(25+rand()**1.5*157)
   const [x,z]=local(s,d)
   if(alpine&&x<30&&z<-155)continue
   grove(x,z,13+rand()*37,high?21:16)
 }
 if(!alpine){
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
 // Tufts along the gravel seam. Single alpha-tested batch; no per-frame billboarding.
 const verge=canvas(256,128,c=>{
   for(let i=0;i<600;i++){
     const x=rand()*256,h=8+rand()**2*105
     c.strokeStyle='hsl('+(53+rand()*32)+',30%,'+(14+rand()*27)+'%)'
     c.lineWidth=1+rand()*2;c.beginPath();c.moveTo(x,128);c.lineTo(x+rand()*32-16,128-h);c.stroke()
   }
 })
 const count=high?2900:1230
 const blades=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:verge,alphaTest:.42,side:T.DoubleSide}),count)
 for(let i=0;i<count;i++){
   const s=rand()*length,d=(rand()>.5?1:-1)*(7.84+rand()*1.91)
   const [x,z,r]=local(s,d),h=.043+rand()*.109
   tmp.position.set(x,h*.5-.04,z);tmp.rotation.set(0,-r+rand()*pi,0);tmp.scale.set(rand()*.50+.15,h,1);tmp.updateMatrix()
   blades.setMatrixAt(i,tmp.matrix)
 }
 group.add(blades)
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
 const accent=alpine?0x147399:0xa92d1e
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
 const plaqueCache=new Map()
 function board(s,d,y,w,h,text,bg='#f7f5ed',fg='#151920'){
   const map=plaqueCache.get(text)??canvas(512,128,(c,W,H)=>{
     c.fillStyle=bg;c.fillRect(0,0,W,H);c.textAlign='center';c.textBaseline='middle';c.font='italic 900 104px Arial, sans-serif'
     c.fillStyle=fg;c.fillText(text,W/2,H/2+7,W-28)
   })
   plaqueCache.set(text,map)
   const obj=add(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
   const [x,z,r]=local(s,d);obj.rotation.y=-r;obj.position.set(x,y,z)
 }
 board(-.25,0,6.4,10,2,alpine?'LAGO BIANCO':'COLLI ROSSI','#24272b','#ffffff')
 for(const side of [-1,1])for(let k=0;k<3;k++)mark(-.243,side*(6+k*1.5),6.4,1.51,1.98,.055,(alpine?[0xca2525,0xffffff,0xca2525]:[0xc01c1f,0xffffff,0x12744e])[k])
 // Braking references precede significant apexes; three printed distances on the approach.
 let last=-100
 for(let i=0;i<N;i+=6){
   const p=points[i],q=sample(p.s+16),bend=p.nx*q.tx+p.nz*q.tz
   if(Math.abs(bend)<.225||p.s-last<240||p.s<220)continue
   last=p.s
   const side=bend>0?-1:1
   for(const dist of [150,100,50]){
     const s=p.s-dist
     mark(s,side*10.6,1.38,.12,2.9,.16,0x757c7b)
     board(s-.1,side*10.6,2.97,2.5,.98,String(dist))
   }
 }
 const plain=paint(0xffffff)
 const plaster=repeat(new T.TextureLoader().load(new URL('./paddock/wall-color.webp',import.meta.url).href))
 const wall=paint(0xffffff,{map:plaster,roughness:.91})
 for(const [g,list] of batches){
   const obj=new T.InstancedMesh(g,g===masonry?wall:plain,list.length)
   list.forEach(([m,c],i)=>{obj.setMatrixAt(i,m);obj.setColorAt(i,c)})
   obj.castShadow=true;obj.receiveShadow=true;group.add(obj)
 }
 }
}
