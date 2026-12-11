// Trackside architecture, built once in the local frame of each site. No
// update callback, sprite, additional download or solid inside the guardrail.
const {sin,cos,abs,hypot,PI}=Math
const PLAIN=0, STONE=1, TIMBER=2, TILE=3, LIME=4
let mask
function surfaceMask(T){
 if(mask)return mask
 // Four repeating 4 m material swatches packed into a single linear texture:
 // recessed masonry joints, sawn boards, fired pantiles and worn limewash.
 const n=256,bytes=new Uint8Array(n*n*4)
 const noise=(i,j)=>{let k=Math.imul(i+317,1973)^Math.imul(j+109,9277);k=Math.imul(k^(k>>>13),15485863);return (k&65535)/65536}
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const i=4*(y*n+x),dust=noise(x,y),row=y>>4,shifted=x+(row%2)*16,bay=(shifted>>5)%8
   const rock=126+noise(bay,row)*71+39*dust
   bytes[i]=(shifted%32<1||y%16<2)?94+38*dust:(y%16===2?245:rock)
   bytes[i+1]=y%16<2?78:143+noise(row,4)*48+26*noise(y,(x>>4))+22*dust
   bytes[i+2]=(y%16===0?112:168+41*cos(PI*x/4))+26*dust-16*(y%16)/16
   bytes[i+3]=198+36*dust+18*noise(x>>4,y>>4)
 }
 mask=new T.DataTexture(bytes,n,n,T.RGBAFormat)
 mask.wrapS=mask.wrapT=T.RepeatWrapping
 mask.minFilter=T.LinearMipmapLinearFilter;mask.magFilter=T.LinearFilter
 mask.generateMipmaps=true;mask.anisotropy=2;mask.needsUpdate=true
 return mask
}
function architecture(T,formed=false){
 const mat=new T.MeshStandardMaterial({roughness:.87,...(formed?{side:T.DoubleSide,vertexColors:true}:{})})
 mat.customProgramCacheKey=()=> 'rosso-landmark-swatches-v2-'+formed
 mat.onBeforeCompile=s=>{
   s.uniforms.swatches={value:surfaceMask(T)}
   s.vertexShader='attribute float swatch; varying vec3 finishUV;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vec3 metres=position;
     #ifdef USE_INSTANCING
       metres*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
     #endif
     vec2 face=abs(normal.x)>.5?metres.zy:abs(normal.y)>.5?metres.zx:metres.xy;
     finishUV=vec3(face*.25,swatch);
   `)
   s.fragmentShader='uniform sampler2D swatches; varying vec3 finishUV;\n'+s.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec4 sample4=texture2D(swatches,finishUV.xy);
     float k=finishUV.z;
     float value=k<.5?1.:k<1.5?sample4.r:k<2.5?sample4.g:k<3.5?sample4.b:sample4.a;
     diffuseColor.rgb*=value;
   `)
 }
 return mat
}

export function addCircuitLandmarks(T,{id,group,sample,length,soilAt,quality,canopy,forestMap}){
 const clearings=[],high=quality==='high'
 const wall=architecture(T),detail=architecture(T,true)
 const baseBox=new T.BoxGeometry(),tmp=new T.Object3D(),up=new T.Vector3(0,1,0)
 // Reuse one Cycles crown from the circuit tree sheet. The trellis, planter
 // and wild verge cards are static crossed planes, not camera-facing trees.
 const crown=new T.PlaneGeometry(1,1),uv=crown.getAttribute('uv')
 for(let i=0;i<uv.count;i++)uv.setXY(i,(11+uv.getX(i)*564)/2048,1-(1143-uv.getY(i)*354)/1536)
 const leaves=forestMap?new T.MeshBasicMaterial({map:forestMap,side:T.DoubleSide,alphaTest:.25}):null
 // A site has its own frustum bounds. All framed pieces in a site share one
 // instanced draw, with a second only for bespoke curved or folded surfaces.
 function site(name,s,d,width,depth,turn,build){
   if(s<=0||s>=length)return
   const p=sample(s),cx=p.x+d*p.nx,cz=p.z+d*p.nz
   const side=Math.sign(d),fx=-side*p.nx*cos(turn)-p.tx*sin(turn),fz=-side*p.nz*cos(turn)-p.tz*sin(turn)
   const world=(x,z)=>[cx+fz*x+fx*z,cz-fx*x+fz*z]
   const ground=(x,z)=>soilAt(...world(x,z))
   const levels=[]
   for(const x of [-width/2,0,width/2])for(const z of [-depth/2,0,depth/2])levels.push(ground(x,z))
   if(levels.some(y=>!Number.isFinite(y)||y< -40))return
   const y0=levels[4],floor=Math.min(...levels)-y0-.64
   const root=new T.Group()
   root.name='Landmark · '+name
   root.position.set(cx,y0,cz);root.rotation.y=Math.atan2(fx,fz)
   root.userData={station:s,offset:d,course:id}
   const parts=[],swatches=[],pos=[],color=[],finishes=[],sprigs=[]
   function instance(c,f){
     tmp.updateMatrix()
     parts.push([tmp.matrix.clone(),new T.Color(c)])
     swatches.push(f)
   }
   function box(x,y,z,w,h,t,c,f=PLAIN,rz=0,rx=0,ry=0){
     tmp.position.set(x,y,z);tmp.scale.set(w,h,t);tmp.rotation.set(rx,ry,rz,'YXZ')
     instance(c,f)
   }
   function beam(a,b,w,c,t=w){
     const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2])
     tmp.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
     tmp.scale.set(w,axis.length(),t)
     tmp.quaternion.setFromUnitVectors(up,axis.normalize())
     instance(c,PLAIN)
   }
   function tri(a,b,c,tint,f=PLAIN){
     finishes.push(f,f,f)
     const {r,g,b:blue}=new T.Color(tint)
     pos.push(...a,...b,...c);color.push(r,g,blue,r,g,blue,r,g,blue)
   }
   function quad(a,b,c,d,tint,f=PLAIN){tri(a,b,c,tint,f);tri(c,d,a,tint,f)}
   const relative=(x,z)=>{
     const h=ground(x,z)-y0
     return Number.isFinite(h)&&h> -40?h:0
   }
   function shade(x,z,r,h=0,opacity=.76){canopy?.(...world(x,z),r,h,opacity)}
   function shrub(x,y,z,w,h,angle=0,k=1){
     if(!leaves)return
     const tint=new T.Color(k*1.28,k*1.19,k*.83)
     for(const a of [angle,angle+1.34]){
       tmp.position.set(x,y+h*.5,z);tmp.scale.set(w,h,1)
       tmp.rotation.set(-.04,a,.07*cos(x*2.16),'YXZ');tmp.updateMatrix()
       sprigs.push([tmp.matrix.clone(),tint])
     }
   }
   build({box,beam,tri,quad,ground:relative,floor,shade,high,shrub:leaves?shrub:null})
   if(!parts.length)return
   const g=baseBox.clone()
   g.setAttribute('swatch',new T.InstancedBufferAttribute(new Uint8Array(swatches),1))
   const frame=new T.InstancedMesh(g,wall,parts.length)
   parts.forEach(([m,c],i)=>{frame.setMatrixAt(i,m);frame.setColorAt(i,c)})
   frame.name='Framing & masonry';frame.castShadow=true;frame.receiveShadow=true;root.add(frame)
   if(pos.length){
     const geo=new T.BufferGeometry()
     geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
     geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
     geo.setAttribute('swatch',new T.Uint8BufferAttribute(finishes,1))
     geo.computeVertexNormals()
     const shaped=new T.Mesh(geo,detail)
     shaped.name='Formed surfaces';shaped.castShadow=true;shaped.receiveShadow=true;root.add(shaped)
   }
   if(sprigs.length){
     const plant=new T.InstancedMesh(crown,leaves,sprigs.length)
     sprigs.forEach(([m,c],i)=>{plant.setMatrixAt(i,m);plant.setColorAt(i,c)})
     plant.name='Trained foliage';root.add(plant)
   }
   group.add(root)
   // Keep trunks / shrubs out of the building itself and its access strip.
   const approach=sample(s-62),ax=approach.x-cx,az=approach.z-cz
   clearings.push({cx,cz,fx,fz,ax,az,inv:1/(ax*ax+az*az),
     w:width*.5+2.2,back:-depth*.5-1.6,front:Math.max(depth*.5+2,abs(d)-11)})
 }
 if(id==='toscana'){
   site('Villa del Poggio',535,-26,20,9,.35,villa)
   site('Vigna Alta',955,-20,39,9,0,vineyard)
   site('Podere · gatehouse',1665,22,23,7,.16,estateGate)
   site('Vigna Bassa',2435,-20,39,9,0,vineyard)
   site('Casa del custode',2900,25,11,8,.46,keeper)
 }else if(id==='alpi'){
   site('Lakeside boathouse',222,-22,10,7,.22,boathouse)
   site('Chalet des Cimes',875,-25,15,10,.46,chalet)
   site('Snow gallery',1655,-23,29,7,.1,gallery)
   site('Chapelle du col',2375,-24,12,8,.32,chapel)
   site('Hillside lodge',2660,-23,10,7,.22,boathouse)
 }else if(id==='costa'){
   site('Port office',215,23,11,7,.35,keeper)
   site('Faro del Capo',985,-19,9,8,.4,lighthouse)
   site('Case del Borgo',1895,-26,22,9,.3,harbor)
   site('Terrazza',2640,24,24,7,.18,terrace)
   site('Boat club',3260,-20,10,7,.26,boathouse)
 }else if(id==='ardennes'){
   site('Poste de la forêt',215,-19,9,6,.35,marshal)
   site('Viaduc des Bois',1245,-25,26,8,.18,viaduct)
   site('Tribune du vallon',1775,-24,23,9,.22,stand)
   site('Tour de guet',2300,-23,12,8,.46,tower)
   site('Poste des pins',3085,19,9,6,.3,marshal)
 }
 return (x,z)=>{
   for(let i=0;i<clearings.length;i++){
     const {cx,cz,fx,fz,w,back,front,ax,az,inv}=clearings[i]
     const dx=x-cx,dz=z-cz
     if(abs(dx)>105||abs(dz)>105)continue
     // Reserve the approach sightline as well as the footprint. A tree just
     // outside the parcel may otherwise obscure the roof through a hairpin.
     const k=(ax*dx+az*dz)*inv
     if(k>0&&k<.81&&(ax*dz-az*dx)**2*inv<(Math.min(w,12)*(1-k)+2.8)**2)return true
     if(abs(fz*dx-fx*dz)>w)continue
     const frontDistance=dx*fx+dz*fz
     if(frontDistance>back&&frontDistance<front)return true
   }
   return false
 }
}

const chalk=0xe0d4b8,ashlar=0xac9980,iron=0x30373a,pane=0x293c43,tile=0x9e4930,slate=0x525961,oak=0x784c31
function plinth({box,floor,shade},x,z,w,d,y,c=ashlar){
 box(x,(floor+y)/2,z,w,y-floor,d,c,STONE)
 box(x,y,z,w+.14,.19,d+.14,0x98866a,STONE)
 shade(x,z,Math.max(w,d)*.69);shade(x,z,Math.max(w,d)*.66,3.2,.59)
}
// Short stair runs finish in the actual ground, never in empty air, including
// when the coarse terrain differs from the high detail mesh on the same bend.
function steps({box,ground,shade},x,y,z,w,limit=3.1){
 let last=y
 for(let t=.2;t<limit;t+=.33){
   const base=Math.min(ground(x-w*.5,z+t),ground(x+w*.5,z+t))
   if(last<=base+.02)break
   box(x,(last+base-.5)*.5,z+t,w,last-base+.5,.343,0xafa592,STONE)
   shade(x,z+t,w*.63,.06,.46)
   last-=.205
 }
}
function sideWindows({box},x,y,z,w=1.09,h=1.55){
 const dir=Math.sign(x)
 box(x,y,z,.11,h+.28,w+.22,0x6b5743)
 box(x+dir*.07,y,z,.12,h,w,pane)
 box(x+dir*.15,y,z,.06,h,.085,0xb7ad92)
 box(x+dir*.15,y+.25,z,.06,.077,w,0xb7ad92)
 box(x+dir*.07,y-h/2-.13,z,.32,.16,w+.39,chalk,STONE)
}
function windows({box,high},x,y,z,w,h,shutter){
 box(x,y,z,w+.23,h+.19,.12,0x493d31)
 box(x,y,z+.067,w,h,.095,pane)
 box(x,y-h/2-.12,z+.056,w+.38,.13,.34,chalk,STONE)
 box(x,y,z+.14,.071,h,.06,0xcdc3a9)
 if(high)box(x,y+.17,z+.14,w,.065,.06,0xaaa088)
 if(shutter)for(const side of [-1,1]){
   const dx=x+side*(w*.75+.17)
   box(dx,y,z+.06,w*.49,h+.16,.12,shutter,TIMBER)
   if(high)for(const t of [-1,1])box(dx,y+t*h*.35,z+.14,w*.45,.079,.05,0x403e31)
 }
}
// A pair of roof planes projecting beyond an enclosed gable, with solid
// soffits and a separate ridge. Not two intersecting slabs over an empty attic.
function gable({box,tri},x,z,w,d,y,rise,surface,clad,over=.69){
 const m=rise*2/w,a=Math.atan(m),half=w*.5+over
 for(const side of [-1,1]){
   const v=z+side*d/2
   tri([x-w*.5,y,v],[x+w*.5,y,v],[x,y+rise,v],clad,clad===0xcbbd9e?LIME:TIMBER)
   box(x+side*half/2,y+rise-m*half/2,z,hypot(half,m*half)+.05,.24,d+over*2,surface,TILE,-side*a)
   box(x+side*half,y-over*m-.05,z,.11,.23,d+over*2,0x362d25)
 }
 box(x,y+rise+.09,z,.28,.21,d+over*2+.18,surface)
}
function hip({tri,quad,box},x,z,w,d,y,rise,c){
 const r=Math.max(0,(w-d)/2)
 const a=[x-r,y+rise,z],b=[x+r,y+rise,z]
 for(const sign of [-1,1]){
   const v=z+sign*d/2,u=x+sign*w/2
   quad([x-w/2,y,v],[x+w/2,y,v],b,a,c,TILE)
   tri([u,y,z-d/2],[u,y,z+d/2],sign===1?b:a,c,TILE)
 }
 box(x,y-.09,z,w,.19,d,0x4b3228)
 box(x,y+rise,z,2*r+.17,.16,.21,c)
}
// A true opening: each voussoir wraps around the underside of the arch.
// There is no billboard or painted black ellipse between the columns.
function arches({box,quad},x,z,n,span,base,spring,depth,c){
 const radius=span*.405,top=spring+radius+.21,segments=10
 for(let i=0;i<=n;i++){
   const u=x+(i-n/2)*span
   box(u,(spring+base)*.5,z,span-2*radius,spring-base,depth,c,STONE)
   box(u,spring,z,span-2*radius+.17,.23,depth+.16,chalk,STONE)
   if(i===n)continue
   const m=u+span/2
   for(let j=0;j<segments;j++){
     const a=j*PI/segments,b=(j+1)*PI/segments
     const px=m+radius*cos(a),py=spring+radius*sin(a),qx=m+radius*cos(b),qy=spring+radius*sin(b)
     const front=z+depth/2,rear=z-depth/2
     quad([px,py,front],[qx,qy,front],[qx,qy,rear],[px,py,rear],0x605045)
     for(const v of [front,rear]){
       quad([px,py,v],[qx,qy,v],[qx,top,v],[px,top,v],j%2?c:0xad997e,STONE)
     }
   }
 }
 for(let i=0;i<=n;i++){
   const u=x+(i-n/2)*span
   box(u,(top+spring)/2,z,span-2*radius+.012,top-spring,depth,c,STONE)
 }
 box(x,top+.1,z,n*span+span*.25,.21,depth+.22,chalk,STONE)
 return top+.21
}
function villa(s){
 const {box,high}=s
 plinth(s,0,0,17.2,7.8,.44)
 box(-1.9,3.67,-.75,13.2,6.54,6.2,0xe7bd7c,LIME)
 arches(s,-1.9,3.54,4,3.1,.39,2.52,.72,0xb2976d)
 box(-1.9,5.51,3.05,13.2,2.71,1.49,0xeac589,LIME)
 hip(s,-1.9,0,14.3,8.5,6.96,1.91,tile)
 for(let i=0;i<4;i++){
   const x=-6.55+i*3.1
   windows(s,x,5.52,3.84,1.1,1.58,0x344937)
   box(x,1.93,2.4,1.53,2.94,.16,0x463124,TIMBER)
 }
 for(const side of [-1,1]){
   const x=side===1?4.78:-8.55
   box(x,3.53,3.44,.39,6.42,.55,ashlar,STONE)
   if(high)for(let j=0;j<3;j++)box(x,j*1.82+1.35,3.45,.57,.32,.64,chalk,STONE)
 }
 // Square belvedere with through openings and a low pyramidal tiled cap.
 box(6.39,4.66,0,4.26,8.55,5.12,0xdcb77d,LIME)
 for(const y of [2.5,6.12])windows(s,6.39,y,2.61,1.21,1.89,0x48513a)
 box(6.39,8.96,0,4.62,.42,5.38,chalk,STONE)
 for(const a of [-1,1])for(const b of [-1,1])box(6.39+1.81*a,10.5,2.23*b,.62,2.85,.62,0xcd9c60,STONE)
 hip(s,6.39,0,5.7,5.7,11.98,1.96,0x904933)
 box(-5.3,8.41,-1.4,.98,2.6,.78,ashlar,STONE)
 box(-5.3,9.8,-1.4,1.25,.22,1.06,tile)
 steps(s,-1.9,.49,4.02,6.9)
 for(const z of [-2,1.26])sideWindows(s,-8.57,5.49,z)
 for(const x of [-8.8,-7.4,4.1,7.7])s.shrub?.(x,s.ground(x,4.96),4.96,2.34,1.45+.32*sin(x),.28,.84)
 for(const y of [2.5,6.12])sideWindows(s,8.55,y,0)
}
function vineyard(s){
 const {ground,box,beam,quad,shade,high,shrub}=s
 // Contour-following trellises: each planted row is a crimped canopy on its
 // own tension wires; no duplicated flat green hedge through the hillside.
 const rows=high?5:4
 for(let j=0;j<rows;j++){
   const z=3.25-j*1.86
   let prev
   for(let i=0;i<=24;i++){
     const x=-18+i*1.5,y=ground(x,z),top=y+1.78+.16*sin(x*2.43+j*5)
     if(i%3===0){
       box(x,y+.88,z,.12,2.09,.12,0x78664b,TIMBER)
       shade(x,z,2.2,.15,.54)
     }
     if(shrub){
       shrub(x,y+.39,z,2.58+.34*sin(i*5.2),top-y-.03,.22*cos(j+i),.91+.12*sin(i*1.79+j))
       if(i%3===0&&prev&&(high||j===0)){
         beam(prev,[x,y+.65,z],.036,iron)
         if(high)beam([prev[0],prev[1]+.85,z],[x,y+1.5,z],.023,iron)
       }
       if(i%3===0)prev=[x,y+.65,z]
       continue
     }
     const k=.62+.07*cos(i+j*2)
     const crown=[[x,y+.58,z+.17],[x,top-.34,z+k*.6],[x,top,z-.06],[x,top-.38,z-k*.6],[x,y+.58,z-.14]]
     if(prev){
       const light=(i+j)%3===0
       const colors=[light?0x617132:0x505d2a,light?0x98a444:0x86913d,0x758439,0x4f5b2a]
       for(let m=0;m<4;m++)quad(prev[m],prev[m+1],crown[m+1],crown[m],colors[m])
       if(high||j===0)beam(prev[0],crown[0],.035,iron)
     }
     prev=crown
   }
 }
 for(let i=-9;i<=9;i++){
   const x=i*2,y=ground(x,4.4)
   box(x,y-.25,4.4,2.01,2.02,.54,ashlar,STONE)
   box(x,y+.81,4.4,2.04,.14,.72,chalk,STONE)
   if(i%3===0)box(x,y+.49,4.4,.73,1.38,.74,0xb69a73,STONE)
 }
}
function estateGate(s){
 const {box,ground}=s
 const top=arches(s,0,0,1,5.35,s.floor,3.12,1.41,0xbf9f75)
 hip(s,0,0,6.95,2.15,top+.1,.65,tile)
 for(const side of [-1,1]){
   for(let i=0;i<4;i++){
     const x=side*(4.49+i*2.08),y=ground(x,0)
     box(x,y+.46,0,2.13,2.8,.64,0xa89172,STONE)
     box(x,y+1.96,0,2.13,.23,.83,tile,TILE)
     s.shade(x,0,1.85)
   }
   for(let i=0;i<7;i++)box(side*(i+.5)*.29,1.48,0,.083,3.45,.12,iron)
 }
 for(const y of [.34,2.59,2.94])box(0,y,0,4.49,.085,.16,iron)
 for(const x of [-11.4,-10,-8.5,5.6,11.4])s.shrub?.(x,s.ground(x,1.12),1.12,2.65,1.98+.47*cos(x),.48,.84)
}
function keeper(s){
 const {box}=s
 plinth(s,0,0,9.4,6.2,.78)
 box(0,3.19,0,9.3,4.86,6.13,0xeac99c,LIME)
 hip(s,0,0,10.35,7.14,5.72,1.94,tile)
 for(const x of [-3,3])windows(s,x,3.24,3.09,1.45,1.99,0x3c665f)
 box(0,2.45,3.13,1.72,3.22,.18,0x655039,TIMBER)
 box(0,4.35,3.52,2.3,.15,1.47,tile,TILE,0,.18)
 box(-3.64,6.48,-1.32,.76,2.25,.79,ashlar,STONE)
 box(-3.64,7.63,-1.32,.99,.2,1.05,0x75412e)
 steps(s,0,.81,3.19,2.85)
 for(const x of [-4.67,4.67])for(const z of [-1.38,1.38])sideWindows(s,x,3.19,z)
 for(const x of [-4.49,-2.93,4.17])s.shrub?.(x,s.ground(x,4.26),4.26,2.36,1.56,.23,.82)
}

function balcony({box,beam},x,y,z,w,c){
 box(x,y,z,w,.28,1.38,c,TIMBER)
 const n=Math.ceil(w/.22)
 for(let i=0;i<=n;i++){
   const u=x+w*(i/n-.5)
   box(u,y+.61,z+.62,i%6?.109:.158,1.05,.12,c)
   if(i%6===0)beam([u,y-1.01,z-.69],[u,y-.08,z+.58],.16,c)
 }
 box(x,y+1.13,z+.63,w+.22,.13,.2,c)
 for(const sign of [-1,1]){
   const u=x+sign*(w*.5-.07)
   box(u,y+1.13,z,.16,.13,1.38,c)
   box(u,y+.59,z-.04,.12,.1,1.32,c)
 }
}
function chalet(s){
 const {box,beam,high}=s
 plinth(s,0,0,12.61,8.54,.38)
 box(0,2.03,0,12.47,3.38,8.31,0xf0e0bc,LIME)
 box(0,5.41,0,12.69,3.49,8.54,0x75432b,TIMBER)
 gable(s,0,0,12.74,8.57,7.14,3.37,slate,0x663e26,1.19)
 box(-3.22,9.36,-1.78,1.24,4.44,1.14,0xaf9f8e,STONE)
 box(-3.22,11.66,-1.78,1.56,.22,1.41,0x45443e)
 for(let i=-2;i<=2;i++){
   const x=i*2.52
   windows(s,x,5.37,4.3,1.11,1.78,0x413022)
   if(i)windows(s,x,2.17,4.18,1.1,1.65,0x484c39)
   else box(x,1.89,4.22,1.7,3.01,.17,0x573924,TIMBER)
   // Ridge and purlins project under the eave past the boarded gable.
   box(x,10.18-abs(x)*.526,0,.28,.33,11.04,0x493020)
 }
 for(const side of [-1,1]){
   beam([side*6.24,6.24,4.46],[0,9.52,4.46],.24,0x402618)
   box(side*6.18,5.35,4.31,.31,3.59,.3,0x472c1b)
 }
 balcony(s,0,3.79,4.91,12.97,0x5e3a23)
 for(let i=-2;i<=2;i++){
   const x=i*2.48
   box(x,4.71,5.72,1.71,.29,.48,0x995436,TIMBER)
   box(x,4.92,5.72,1.81,.22,.49,0x415326)
   for(let j=-2;j<=2;j++)box(x+j*.33,5.05+cos(i+j)*.06,5.88,.24,.17,.2,j%2?0x9c2722:0xc02d24)
 }
 box(0,7.87,4.37,1.88,1.88,.19,0xb8231c)
 for(const w of [.46,1.21])box(0,7.87,4.49,w,1.67-w,.083,0xfff9e8)
 if(high)for(let i=-3;i<=3;i++)box(i*1.62,7.1,4.32,.14,.27,.32,0x442b1b)
 steps(s,0,.49,4.33,3.07)
 for(const x of [-6.39,6.39])for(const z of [-2.3,.06,2.42])sideWindows(s,x,5.31,z)
 for(const x of [-6.26,6.26])for(const z of [-2.12,1.83])sideWindows(s,x,2.01,z)
 for(const x of [-6.45,6.45])box(x,3.73,0,.31,.25,9.17,0x493020)
 for(const x of [-6.77,-5.12,4.14,5.36,6.88])s.shrub?.(x,s.ground(x,5.55),5.55,2.29,1.53+sin(x)*.46,.24,.93)
}
function boathouse(s){
 const {box,beam}=s
 plinth(s,0,0,8.4,5.8,.47)
 box(0,2.51,0,8.31,4.08,5.68,0x76523b,TIMBER)
 gable(s,0,0,8.33,5.71,4.53,2.91,0x485054,0x745032,.71)
 box(0,2.04,2.91,5.18,3.37,.17,0x485854,TIMBER)
 for(const side of [-1,1]){
   for(const x of [0,side*2.53])box(x,2.1,3.04,.14,3.39,.17,0xc5b798)
   beam([0,3.69,3.03],[side*2.47,.49,3.03],.14,0xbeb092)
   beam([side*4.24,4.34,2.96],[0,7.29,2.96],.25,0x452a1b)
 }
 windows(s,0,5.67,2.89,1.31,1.16,0x52402b)
 box(0,4.37,2.98,8.6,.29,.34,0x4a3326)
 box(0,.34,3.21,5.7,.32,.95,0x817869,STONE)
 for(const x of [-4.18,4.18])for(const z of [-1.34,1.34])sideWindows(s,x,2.52,z,.96,.89)
 steps(s,0,.37,3.69,5.63,2.25)
}
function gallery(s){
 const {box,beam,floor,shade}=s,base=1.01
 plinth(s,0,0,26.58,5.73,base,0x848480)
 box(0,3.4,-2.63,26.58,5.18,.58,0x564f48,STONE)
 for(let i=-3;i<=3;i++){
   const x=i*4.25
   box(x,3.02,2.22,.73,4.44,.69,0x9f9d92,LIME)
   box(x,1.32,2.22,1.03,.69,.99,0x776e65,STONE)
   box(x,5.54,0,.53,.59,6.83,0x898983,LIME,0,.15)
   for(const side of [-1,1]){
     if(abs(i+side)>3)continue
     beam([x,3.71,2.22],[x+side*1.62,5.07,2.22],.34,0x7a827e,.43)
   }
   shade(x,1.8,2.46,1.26)
 }
 box(0,5.96,0,27.45,.49,6.91,0xb2b2a6,LIME,0,.15)
 box(0,5.59,3.42,27.72,.64,.31,0x828c88,LIME)
 box(0,6.36,0,27.31,.39,6.71,0x4a532c,LIME,0,.15)
 for(const x of [-13.13,13.13])box(x,(floor+5.65)/2,0,.48,5.65-floor,5.6,0x908c81,STONE)
}
function chapel(s){
 const {box,beam}=s
 plinth(s,0,0,10,6.55,.39)
 box(-1.52,3.14,0,6.94,5.52,6.48,0xeee3c8,LIME)
 gable(s,-1.52,0,6.94,6.5,5.85,4.04,0x50545c,0xcbbd9e,.43)
 box(-1.52,2.04,3.31,1.97,3.32,.16,0x553321,TIMBER)
 box(-1.52,3.85,3.82,2.57,.24,1.65,slate,TILE,0,.26)
 windows(s,-1.52,6.29,3.28,1.09,1.37)
 box(3.42,4.47,.77,3.21,8.19,3.55,0xd6c7a8,STONE)
 for(const a of [-1,1])for(const b of [-1,1])box(3.42+a*1.31,9.76,.77+b*1.49,.54,2.59,.54,0xd4cebc,STONE)
 box(3.42,8.53,.77,3.61,.32,3.95,0x897563)
 hip(s,3.42,.77,4.36,4.36,11.13,5.42,0x42504f)
 beam([3.42,16.25,.77],[3.42,18.09,.77],.135,iron)
 beam([2.87,17.53,.77],[3.97,17.53,.77],.13,iron)
 box(3.42,5.71,2.58,.69,1.97,.12,pane)
 for(const z of [-1.81,0,1.81])sideWindows(s,-5.02,3.47,z,.74,2.67)
 steps(s,-1.52,.45,3.39,3.11)
}

// The cape tower is turned as a sequence of annular courses. A separate
// polygonal gallery, lantern cage, glazing and finial break up its skyline.
function lighthouse(s){
 const {box,beam,quad,floor,shade,high}=s
 const n=high?48:32,ivory=0xf3e8d0,red=0xb12d20
 const polar=(i,r,h,count=n)=>[r*sin(i*PI*2/count),h,r*cos(i*PI*2/count)]
 function shell(y0,y1,r0,r1,col,count=n){
   for(let i=0;i<count;i++)
     quad(polar(i,r0,y0,count),polar(i+1,r0,y0,count),polar(i+1,r1,y1,count),polar(i,r1,y1,count),col,count===12?PLAIN:LIME)
 }
 shell(floor,.48,4,3.99,0x877662)
 shell(.48,.68,4,3.92,0xc3b698)
 shell(.68,.7,3.92,2.7,0xc3b698)
 shell(.7,1.47,2.91,2.78,0x9b8b7b)
 shell(1.47,1.76,2.84,2.48,0xc9baa8)
 for(let i=0;i<5;i++)shell(1.76+i*2.39,1.76+(i+1)*2.39,2.48-i*.18,2.30-i*.18,i%2?red:ivory)
 shell(13.71,14.44,1.58,2.31,0xcbbfa9)
 shell(14.44,14.73,2.35,2.35,iron)
 shell(14.73,14.74,2.35,1.24,0x6d736e)
 shell(14.74,15.54,1.33,1.29,red)
 shell(15.54,17.36,1.21,1.21,0x58747e,12)
 shell(17.36,17.57,1.54,1.54,iron)
 shell(17.57,18.46,1.54,.37,0x903826)
 shell(18.46,18.71,.37,.03,iron)
 for(let i=0;i<12;i++){
   const at=(k,r,h)=>polar(k,r,h,12)
   beam(at(i,2.23,14.61),at(i,2.23,15.83),.074,iron)
   beam(at(i,1.24,15.51),at(i,1.24,17.43),.103,iron)
   beam(at(i,1.49,17.58),at(i,.34,18.45),.057,0x5c3021)
   for(const h of [15.22,15.83])beam(at(i,2.23,h),at(i+1,2.23,h),.065,iron)
   if(high)beam(at(i,1.25,16.36),at(i+1,1.25,16.36),.062,iron)
 }
 box(0,19.04,0,.099,1.33,.099,iron)
 box(0,1.99,2.58,1.19,2.63,.71,0x463c36,TIMBER)
 box(0,3.35,2.52,1.56,.23,1.23,0xd8cfbd)
 for(const y of [5.96,8.43,10.82,13.03]){
   const r=2.48-(y-1.76)*.18/2.39
   box(0,y,r,.49,1.13,.24,0x33444b)
   box(0,y+.59,r,.66,.12,.32,0xb8ad9c)
   box(0,y-.59,r,.66,.12,.32,0xc7b193)
 }
 for(let i=0;i<3;i++)box(0,.57-i*.22,3.15+i*.32,1.64,.22,.42,0x948879,STONE)
 shade(0,0,5.5)
 for(let i=0;i<5;i++)shade(0,0,3.81,2.74*i,.54)
 for(const a of [-1.76,-1.43,-.83,.64,.96,1.15]){
   const x=4.44*sin(a),z=4.44*cos(a)
   s.shrub?.(x,s.ground(x,z),z,1.53,.66+.33*cos(3*a),a,.89)
 }
}
function harbor(s){
 const {box,beam}=s
 for(let i=-1;i<=1;i++){
   const x=i*6.35,h=i===0?11.41:i===-1?8.74:9.89,z=i===-1?-.52:i===1?-1.08:0
   plinth(s,x,z,6.45,6.4,.47)
   box(x,(h+.43)/2,z,6.33,h-.43,6.28,[0xb87956,0xf1c279,0xdda389][i+1],LIME)
   hip(s,x,z,6.8,6.8,h+.13,1.69,i===-1?tile:0xa55335)
   for(const a of [-1,1]){
     const u=x+a*1.44
     for(const y of [h-1.71,h-4.41])windows(s,u,y,z+3.17,1.07,1.46,i===1?0x375a56:0x2b4935)
     box(u,1.94,z+3.18,2.32,2.92,.17,pane)
     box(u,1.94,z+3.32,.093,2.96,.11,iron)
   }
   if(i===0)balcony(s,x,h-5.53,z+3.71,5.62,0x354649)
   const color=i===0?0x265b7d:0xa43625
   for(let j=-6;j<=6;j++){
     const c=j%2?color:0xffedca
     box(x+j*.43,3.62,z+3.91,.432,.084,1.76,c,PLAIN,0,.26)
     box(x+j*.43,3.24,z+4.76,.431,.33,.065,c)
   }
   for(const a of [-1,1]){
     beam([x+a*2.69,2.43,z+3.19],[x+a*2.69,3.45,z+4.64],.062,iron)
     box(x+a*3.09,h*.5,z+3.21,.09,h,.099,0x705b43)
   }
   box(x-1.84,h+1.26,z-.93,.71,1.94,.84,0xbd957d,STONE)
   if(i)for(const dz of [-1.39,1.39])for(const y of [h-1.71,h-4.41])sideWindows(s,x+i*3.18,y,z+dz)
   steps(s,x,.51,z+3.37,5.79)
   box(x-2.63,.61,z+4.24,.79,.91,.79,0xa8583d,LIME)
   s.shrub?.(x-2.63,1,z+4.24,1.22,1.38,.24,.9)
 }
}
function terrace(s){
 const {box,beam,shade}=s
 const top=arches(s,0,1.02,5,4.27,s.floor,1.52,3.94,0xb1a388)
 box(0,(top+s.floor)/2,-1.4,22,top-s.floor,1.18,0x68645a,STONE)
 for(let i=-6;i<=6;i++){
   box(i*1.79,top+.61,2.77,.127,1.24,.127,0x4b5553)
   shade(i*1.79,2,2.23,.61)
 }
 for(const y of [.48,1.19])box(0,top+y,2.77,21.61,.09,.09,iron)
 for(let i=-2;i<=2;i++){
   const x=i*4.94
   box(x,top+1.99,.02,.17,3.99,.16,0x756042)
   box(x,top+1.99,2.07,.17,3.99,.16,0x756042)
   box(x,top+4.09,.86,.18,.19,4.95,0x71543b)
   beam([x,top+3,2.07],[x+1.01,top+3.97,2.07],.11,0x725238)
 }
 for(let i=0;i<6;i++)box(0,top+4.21,-1.08+i*.77,22,.16,.25,0x66492f)
}

function tricolor({beam,quad},x,y,z,scale=1){
 beam([x,y,z],[x,y+5.22*scale,z],.079*scale,0xaba99e)
 const edge=(i,h)=>[x+i*.25*scale,y+(h-.17*i/12+.09*sin(i*.92))*scale,z+(.26*sin(i*.88)+.047*i)*scale]
 for(let i=0;i<12;i++)quad(edge(i,3.11),edge(i+1,3.11),edge(i+1,5.08),edge(i,5.08),[0x17191b,0xf2bd18,0xd22e19][i>>2])
}
function platform(s,w,d,base,h,wood){
 const {box,beam,shade}=s
 for(const side of [-1,1]){
   for(const facing of [-1,1]){
     const x=w*.43*side,z=d*.42*facing
     box(x,(base+h)/2,z,.31,h-base,.31,wood,TIMBER)
     box(x,base+.49,z,.63,1,.62,0x8f8d84,STONE)
     shade(x,z,1.23)
   }
   for(let m=0,k=Math.ceil((h-base)/3.2);m<k;m++){
     const y=base+m*(h-base)/k,t=y+(h-base)/k
     beam([-w*.43,y,d*.42*side],[w*.43,t,d*.42*side],.18,wood)
     beam([w*.43,y,d*.42*side],[-w*.43,t,d*.42*side],.18,wood)
     beam([w*.43*side,y,-d*.42],[w*.43*side,t,d*.42],.16,wood)
     box(0,t,d*.42*side,w,.21,.28,wood)
   }
 }
 box(0,h,0,w+.68,.34,d+.65,wood,TIMBER)
 shade(0,0,w*.85)
}
function railings({box},w,d,h,c){
 for(const sign of [-1,1]){
   for(let i=-3;i<=3;i++)box(w*i/6,h+.61,sign*d*.5,.086,1.24,.087,c)
   for(const y of [.57,1.21]){
     box(0,h+y,sign*d*.5,w+.1,.112,.092,c)
     box(sign*w*.5,h+y,0,.092,.112,d+.11,c)
   }
 }
}
function marshal(s){
 const {box,beam,ground}=s
 const h=2.78
 platform(s,5.39,4.09,s.floor,h,0x53483f)
 railings(s,5.86,4.52,h,0x989b91)
 box(0,h+.67,-.37,4.67,1.1,3.15,0xb44d23,TIMBER)
 box(0,h+1.93,-.37,4.52,1.64,3.04,pane)
 box(0,h+1.18,-.37,4.79,.16,3.31,0xe9d6ad)
 for(let i=-2;i<=2;i++)for(const z of [-1.92,1.18])box(i*1.14,h+1.87,z,.102,1.75,.11,iron)
 box(0,h+2.86,-.22,5.77,.26,4.42,0x52585a,TILE,0,-.09)
 box(0,h+3.07,1.98,5.82,.39,.1,0xdb4e1b)
 tricolor(s,-1.96,h+2.82,-.63,.89)
 const x=3.42,y=ground(x,2.18),steps=11
 for(let i=0;i<=steps;i++)box(x,y+(h-y)*i/steps,2.18-3.76*i/steps,1.13,.12,.37,0x918372,TIMBER)
 for(const side of [-1,1])for(const dy of [-.17,.93]){
   const u=x+.51*side
   beam([u,y+dy,2.18],[u,h+dy,-1.58],.088,iron)
   if(dy>0)for(const i of [0,.5,1])box(u,y+(h-y)*i+.41,2.18-i*3.76,.07,1.08,.07,iron)
 }
}
function tower(s){
 const {box,beam}=s
 const h=8.2
 platform(s,6.2,5.4,s.floor,h,0x62452e)
 railings(s,6.72,5.88,h,0xa07d52)
 box(0,h+.69,0,4.89,1.25,4.32,0x936a46,TIMBER)
 box(0,h+2.11,0,4.69,1.62,4.11,0x47616a)
 for(const side of [-1,1]){
   for(let i=-2;i<=2;i++){
     box(i*1.19,h+2.11,side*2.1,.17,1.69,.18,0x50321e)
     box(side*2.39,h+2.11,i*1.01,.15,1.69,.14,0x50321e)
   }
   beam([side*2.62,h-1.71,2.21],[side*2.62,h-.14,2.93],.19,0x50321e)
 }
 hip(s,0,0,6.78,6.21,h+3.05,2.23,0x575b51)
 tricolor(s,0,h+4.89,0,1.14)
}
function viaduct(s){
 const {box,shade}=s
 const top=arches(s,0,0,4,5.48,s.floor,3.31,5.35,0x917f68)
 for(const side of [-1,1]){
   box(side*11.69,(s.floor+top)/2,0,2.27,top-s.floor,6.27,0x91836f,STONE)
   box(side*11.69,top+.13,0,2.69,.32,6.72,0xb7afa0,STONE)
   box(0,top+.32,side*2.43,25.41,.68,.46,0x8a8174,STONE)
   box(0,top+.72,side*2.43,25.54,.14,.62,0xc4b9a4)
   for(let j=-4;j<=4;j++)box(j*2.92,top+.94,side*2.46,.083,.61,.095,iron)
   box(0,top+1.25,side*2.46,24.38,.116,.12,iron)
 }
 for(let i=-2;i<=2;i++){
   const x=i*5.48
   shade(x,0,3.71,.31)
   box(x,(s.floor+top)/2,2.84,1.39,top-s.floor,.54,0x92816c,STONE)
   box(x,top,2.88,1.59,.24,.71,0xb6ae9b)
   s.shrub?.(x,s.ground(x,3.57),3.57,2.64,2.52+cos(x),.46,.84)
 }
}
function stand(s){
 const {box,beam,quad,shade}=s
 for(let i=0;i<7;i++){
   const y=1.21+i*.52,z=3.6-i*1.11
   box(0,(y+s.floor)/2,z,20.14,y-s.floor,1.13,0x99998f,STONE)
   for(let j=-1;j<=1;j++){
     const c=[0x3f484d,0xe1af24,0xb4361d][j+1]
     box(j*6.54,y+.28,z,5.74,.16,.57,c)
     box(j*6.54,y+.49,z-.26,5.74,.47,.12,c,PLAIN,0,-.16)
   }
 }
 for(let i=-2;i<=2;i++){
   const x=i*5.05
   box(x,4.43,-3.91,.31,9.09,.35,0x727778)
   beam([x,8.89,-3.91],[x,6.28,4.51],.16,iron)
   beam([x,8.89,-3.91],[x,6.91,-4.72],.13,iron)
   beam([x,6.78,-4.66],[x,6.28,4.51],.21,0xafb1a7)
   shade(x,0,4.41,.21)
   if(i===2)continue
   for(let j=0;j<2;j++){
     const a=x+j*2.525,b=a+2.525
     const top=j===0?6.04:6.29,bottom=j===0?6.29:6.04
     quad([a,bottom,4.47],[b,top,4.47],[b,top+.55,-4.52],[a,bottom+.55,-4.52],0xd2d1c6)
   }
 }
 box(0,6.17,4.51,20.74,.45,.18,0x383b3b)
 for(const x of [-9.95,0,9.95])tricolor(s,x,8.53,-3.93,.8)
}
