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
   g.setIndex(idx);g.computeVertexNormals();add(g,mat)
 }
 ribbon(-6.55,6.55,0,0,paint(0xc4d2e0,{map:asphalt,bumpMap:asphalt,bumpScale:.016,roughness:.79}),4.4,3)
 const rub=canvas(512,512,c=>{
   for(let i=0;i<512;i++){
     const d=Math.abs(i-256)
     c.fillStyle='rgba(4,6,9,'+((.09+.21*Math.exp(-(((d-36)/21)**2))+.1*Math.exp(-(((d-140)/55)**2)))*(.76+rand()*.45))+')'
     c.fillRect(i,0,1,512)
   }
   for(let i=0;i<100;i++){c.fillStyle='rgba(10,12,15,.052)';c.fillRect(rand()*512,rand()*512,rand()*3,rand()*150)}
 })
 ribbon(-6.5,6.5,.003,.003,new T.MeshBasicMaterial({map:rub,transparent:true,depthWrite:false}),24)
 const kerb=canvas(64,256,c=>{
   c.fillStyle='#f4eee0';c.fillRect(0,0,64,256)
   c.fillStyle=alpine?'#1579a1':'#cc2a1f';c.fillRect(0,0,64,128)
   for(let i=0;i<256;i+=32){c.fillStyle='#20150240';c.fillRect(0,i,64,2);c.fillStyle='#ffffff51';c.fillRect(0,i+2,64,2)}
   for(let i=0;i<500;i++){c.fillStyle='#33170435';c.fillRect(rand()*64,rand()*256,1,1)}
 })
 const wire=canvas(256,256,c=>{
   c.strokeStyle='#414546';c.lineWidth=1.6;c.beginPath()
   for(let i=-256;i<=256;i+=16){c.moveTo(0,i);c.lineTo(256,i+256);c.moveTo(i,256);c.lineTo(i+256,0)}c.stroke()
 })
 const box=new T.BoxGeometry(1,1,1),batches=new Map(),tmp=new T.Object3D()
 function block(x,y,z,w,h,d,color,rot=0,tilt=0,g=box){
   const list=batches.get(g)||[];batches.set(g,list)
   tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(tilt,-rot,0,'YXZ');tmp.updateMatrix()
   list.push([tmp.matrix.clone(),new T.Color(color)])
 }
 function local(s,d){
   const p=sample(s)
   return [p.x+d*p.nx,p.z+d*p.nz,p.heading]
 }
 function mark(s,d,y,w,h,l,color){
   const [x,z,r]=local(s,d);block(x,y,z,w,h,l,color,r)
 }
 for(const side of [-1,1]){
   ribbon(side*6.19,side*6.37,.008,.008,paint(0xfaf8e6))
   ribbon(side*6.48,side*7.45,.008,.066,paint(0xffffff,{map:kerb}),5)
   ribbon(side*7.45,side*7.7,.065,-.025,paint(alpine?0x88acb8:0x33715b))
   ribbon(side*9.3,side*10.5,-.013,-.013,darken(.32),4,1,2)
   const rail=paint(0xaab2b4,{metalness:.36,roughness:.41})
   ribbon(side*10.10,side*10.10,.06,.88,paint(0x52585b),4,1,2)
   for(const y of [.19,.56]){
     ribbon(side*10.07,side*10,y,y+.15,rail,4,1,2)
     ribbon(side*10,side*10.07,y+.15,y+.28,rail,4,1,2)
   }
   ribbon(side*10.1,side*10.64,.87,.89,rail,4,1,2)
   if(high)ribbon(side*10.34,side*10.34,.89,2.4,new T.MeshBasicMaterial({map:wire,side:T.DoubleSide,alphaTest:.29}),1.51,1,3)
   for(let i=0;i<length;i+=5.9){
     mark(i,side*10.34,1.19,.125,2.48,.13,0x626967)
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
   if(alpine&&x<-23)return -Math.min(13,(d-32)*.4)
   return -.025+Math.max(0,h)*Math.min(d-32,350)*(alpine?.71:.31)
 }
 const grid=high?168:118,ground=new T.PlaneGeometry(1760,1760,grid,grid).rotateX(-pi/2).translate(300,0,0)
 const pts=ground.attributes.position,col=[]
 for(let i=0;i<pts.count;i++){
   const x=pts.getX(i),z=pts.getZ(i),d=nearest(x,z).distance
   pts.setY(i,land(x,z,d));ground.attributes.uv.setXY(i,x/10,z/10)
   const a=.8+.15*sin(.084*x+.09*z)+.07*sin(z*.47)+.06*rand()
   col.push(a*(alpine?.97:1.4),a*(alpine?1.52:1.33),a*(alpine?1.5:1.1))
 }
 ground.setAttribute('color',new T.Float32BufferAttribute(col,3));ground.computeVertexNormals()
 add(ground,paint(0xffffff,{map:grass,vertexColors:true}))
 if(alpine)add(new T.PlaneGeometry(950,1950).rotateX(-pi/2).translate(-500,-1,0),paint(0x398999,{roughness:.23,metalness:.23}))
 const ridges=new T.PlaneGeometry(1,1,384,18),ridgeCol=[]
 for(let j=0;j<=18;j++)for(let i=0;i<=384;i++){
   const a=i/384*tau,h=j/18
   const r=625+480*h+sin(a*27+h*6)*39+sin(a*63-h*8)*17
   const y=-25+h*(alpine?460:208)*(.75+.22*sin(a*7)+.14*sin(a*18)+.065*sin(a*53)+.035*cos(a*121)+.021*sin(a*173+h*12))
   ridges.attributes.position.setXYZ(j*385+i,300+r*sin(a),y,r*cos(a))
   const c=new T.Color(alpine?(y>291+36*sin(a*41+h*18)?0xf4f9ff:y>130?0x77818a:0x455950):y>110?0x787a64:0x4c694c)
   c.multiplyScalar(.96+.07*rand());ridgeCol.push(c.r,c.g,c.b)
 }
 ridges.setAttribute('color',new T.Float32BufferAttribute(ridgeCol,3));ridges.computeVertexNormals()
 add(ridges,paint(0xffffff,{vertexColors:true}))
 // Foliage is rendered on crossed alpha-cutout cards with painted needles and twigs.
 function treeMap(kind){
   return canvas(384,512,(c,w,h)=>{
     c.fillStyle='#453b2e';c.beginPath();c.moveTo(186,h);c.lineTo(192,25);c.lineTo(198,h);c.fill()
     for(let j=0;j<218;j++){
       const a=j*2.39,v=rand(),b=(kind===0?.87:kind===1?.79:.45)
       const y=14+v*512*b
       const r=(kind===0?Math.pow(v,.77):kind===1?Math.pow(sin(v*pi*.95),.62):Math.pow(sin(v*pi),.53))*(.58+.40*rand())*176
       const dx=cos(a)*r,dy=kind===0?r*.23:-r*.07
       c.strokeStyle='#372e21';c.lineWidth=2.4;c.beginPath();c.moveTo(192,y+13);c.lineTo(192+dx,y+dy);c.stroke()
       for(let l=0;l<78;l++){
         const f=rand(),light=rand()*9+(sin(a)+1)*4+(1-v)*6-4*f
         c.fillStyle='hsl('+(kind===0?141:87+18*rand())+', '+(kind===0?23:34)+'%, '+(9+light)+'%)'
         const u=192+dx*f+(rand()-.5)*26,V=y+dy*f+(rand()-.5)*25
         c.beginPath();c.ellipse(u,V,2+rand()*4,5+rand()*6,(rand()-.5)*2,0,tau);c.fill()
       }
     }
   })
 }
 for(const kind of alpine?[0]:[1,2]){
   const map=treeMap(kind),geometry=new T.PlaneGeometry(1,1),foliage=new T.MeshBasicMaterial({map,alphaTest:.46,side:T.DoubleSide})
   const instances=[]
   for(let i=0;i<(high?1950:1150)/(alpine?1:2);i++){
     const s=rand()*length,d=(rand()>.5?-1:1)*(14+rand()**2*205)
     const [x,z]=local(s,d)
     if((x<33&&x>-33&&z>-164&&z<108)||(alpine&&x<-18))continue
     const dist=nearest(x,z).distance
     if(dist<13)continue
     const y=land(x,z,dist)-.5,h=kind===0?10+rand()*16:7+rand()*10,w=h*(kind===1?.23:kind===0?.56:.94)
     const angle=rand()*pi,shade=.62+rand()*.59
     for(let k=0;k<2;k++){
       tmp.rotation.set(0,angle+k*pi/2,0);tmp.scale.set(w,h,1);tmp.position.set(x,y+h*.5,z);tmp.updateMatrix()
       instances.push([tmp.matrix.clone(),new T.Color(shade,shade,shade)])
     }
   }
   const forest=new T.InstancedMesh(geometry,foliage,instances.length)
   instances.forEach(([m,c],i)=>{forest.setMatrixAt(i,m);forest.setColorAt(i,c)})
   forest.castShadow=true;group.add(forest)
 }
 // Paddock: glass viewing gallery, pale fascia, shaded garages, projecting roof.
 const accent=alpine?0x147399:0xa92d1e
 for(let i=0;i<19;i++){
   const s=i*8-53
   mark(s,20,3.5,10,7,8.02,alpine?0xb3a697:0xc7bfb0)
   mark(s,14.94,1.9,.2,3.8,7.32,0x353e42)
   mark(s,14.82,3.8,.38,.51,7.97,accent)
   mark(s,14.67,5.51,.86,2.19,7.96,0x354c5a)
   for(let j=0;j<4;j++)mark(s+j*2-3.8,14.14,5.5,.23,2.32,.1,0x8b9494)
   mark(s,18,6.92,11,.4,8.06,0xf5f0e4)
   mark(s,14.7,4.24,3.3,.24,8.05,0xcfcac1)
   mark(s-3.8,13.51,2.01,.24,4.2,.3,0xb8bcb7)
 }
 for(const side of [-1,1]){
   mark(0,side*10.84,3,.54,6,1,0x727a7c)
   mark(0,side*10.84,1,1.12,2,1.4,0xbdbbb2)
 }
 mark(0,0,6.4,22.4,2.04,.46,0x24272b)
 function board(s,d,y,w,h,text,bg='#f7f5ed',fg='#151920'){
   const map=canvas(512,128,(c,W,H)=>{
     c.fillStyle=bg;c.fillRect(0,0,W,H);c.textAlign='center';c.textBaseline='middle';c.font='italic 900 104px Arial, sans-serif'
     c.fillStyle=fg;c.fillText(text,W/2,H/2+7,W-28)
   })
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
 for(const [g,list] of batches){
   const obj=new T.InstancedMesh(g,plain,list.length)
   list.forEach(([m,c],i)=>{obj.setMatrixAt(i,m);obj.setColorAt(i,c)})
   obj.castShadow=true;obj.receiveShadow=true;group.add(obj)
 }
 }
}
