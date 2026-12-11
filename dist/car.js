// Hand lofted bodywork in metres. +Z is the tail, dynamic groups pivot in local space.
export function makeCar(T){
 const root=new T.Group(), wheels=[], pi=Math.PI, V=T.Vector3, sides=[-1,1];
 const mat=(color,roughness=.43,metalness=0,opts={})=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide,...opts});
 const red=new T.MeshPhysicalMaterial({color:0xcd0e06,roughness:.234,metalness:.13,clearcoat:1,clearcoatRoughness:.095,envMapIntensity:1.27,side:T.DoubleSide});
 const rubber=mat(0x18191b,.69), black=mat(0x09090b,.65), leather=mat(0x212328,.83), steel=mat(0xaaaeb4,.27,.66), rim=mat(0xe4e3dd,.24,.77), gold=mat(0xffbe0e,.32,.25), seat=mat(0x850a07,.88), glass=mat(0x13202a,.085,.37,{transparent:true,opacity:.57,depthWrite:false}), dark=mat(0x18232b,.14,.43), amber=mat(0xa43201,.16,.22,{emissive:0xff4b00,emissiveIntensity:.14}), brakeLights=mat(0x980109,.13,.27,{emissive:0xff0500,emissiveIntensity:.25}), lamp=mat(0xdce1e4,.13,.35,{emissive:0xffedd4,emissiveIntensity:.35});
 const add=(g,m,x=0,y=0,z=0,p=root)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
 const box=(m,x,y,z,w,h,d,p)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,p);
 // Rolled corners retain straight panel centres and cast a continuous edge highlight.
 function rolled(m,x,y,z,w,h,d,r,p=root){
   const g=new T.BoxGeometry(w,h,d,6,6,6),a=g.attributes.position,n=g.attributes.normal;
   const limits=[w,h,d].map(k=>k/2-r);
   for(let i=0;i<a.count;i++){
     const v=new V().fromBufferAttribute(a,i);
     const centre=new V(...v.toArray().map((q,j)=>Math.sign(q)*Math.min(Math.abs(q),limits[j])));
     const normal=v.sub(centre).normalize();
     const pt=centre.addScaledVector(normal,r);
     a.setXYZ(i,pt.x,pt.y,pt.z);n.setXYZ(i,normal.x,normal.y,normal.z)
   }
   return add(g,m,x,y,z,p)
 }
 const disk=(m,x,y,z,r,d,p=root,n=32)=>{let o=add(new T.CylinderGeometry(r,r,d,n),m,x,y,z,p);o.rotation.x=pi/2;return o};
 const ring=(m,x,y,z,r,t,p=root,n=40)=>add(new T.TorusGeometry(r,t,6,n),m,x,y,z,p);
 const seg=(m,a,b,r,p=root)=>{let v=new V(...a),w=new V(...b),o=add(new T.CylinderGeometry(r,r,v.distanceTo(w),8),m,...v.clone().lerp(w,.5).toArray(),p);o.quaternion.setFromUnitVectors(new V(0,1,0),w.sub(v).normalize());return o};
 function line(m,pts,r=.004,p=root){pts.slice(1).forEach((v,i)=>seg(m,pts[i],v,r,p))}
 function sheet(m,rows,p=root){
   let g=new T.BufferGeometry(), n=rows[0].length, idx=[], uv=[];
   for(let j=0;j<rows.length;j++)for(let i=0;i<n;i++){let k=j*n+i;uv.push(i/(n-1),j/(rows.length-1));if(i*j)idx.push(k-n-1,k-n,k,k-n-1,k,k-1)}
   g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return add(g,m,0,0,0,p)
 }
 const quad=(m,a,b,c,d)=>sheet(m,[[a,b],[d,c]]);
 // Canvas maps stay embedded; no network texture dependencies.
 function paint(w,h,fn,m){
   if(typeof document==='undefined')return m;
   const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');if(!ctx)return m;fn(ctx);
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return mat(0xffffff,.48,.14,{map})
 }
 // Pressed hexagonal screens: lit lower rim and dark cavity baked into the same mip chain.
 const mesh=paint(1536,192,c=>{
   c.fillStyle='#36383b';c.fillRect(0,0,1536,192);
   for(let j=-1;j<29;j++)for(let i=-1;i<194;i++){
     const x=i*8+(j&1)*4,y=j*7;
     c.fillStyle='#71757a';c.fillRect(x-2,y+3,4,.87);
     c.fillStyle='#030405';c.beginPath();
     for(let k=0;k<6;k++)c.lineTo(x+3.91*Math.sin(k*pi/3),y+3.91*Math.cos(k*pi/3));
     c.closePath();c.fill();
   }
 },black);
 // Seeded micrograin breaks the uniform specular on the wheel, gloves and fascia.
 if(typeof document!=='undefined'){
   const grain=(m,freq,amount)=>{
     let seed=137;
     const field=paint(128,128,c=>{let a=c.createImageData(128,128);for(let i=0;i<a.data.length;i+=4){
       seed=(1664525*seed+1013904223)>>>0;
       a.data[i]=a.data[i+1]=a.data[i+2]=seed>>>24;a.data[i+3]=255
     }c.putImageData(a,0,0)},m);
     if(!field.map)return;
     const map=field.map;map.colorSpace=T.NoColorSpace;map.repeat.set(freq,2);map.wrapS=map.wrapT=T.RepeatWrapping;
     m.bumpMap=map;m.bumpScale=amount
   };
   grain(leather,7,.00041);grain(rubber,11,.00031);
 }
 // Stations: longitudinal position, half-beam, hood, fender crown.
 const stations=[[-2.21,.75,.395,.406],[-2.17,.858,.427,.44],[-2.04,.909,.491,.52],[-1.78,.937,.555,.623],[-1.51,.95,.605,.714],[-1.23,.955,.633,.758],[-.95,.946,.651,.731],[-.72,.93,.675,.704],[-.31,.921,.69,.704],[.25,.926,.717,.735],[.67,.97,.743,.79],[1.14,.99,.768,.818],[1.53,.99,.778,.811],[1.96,.981,.777,.797],[2.095,.956,.774,.787],[2.13,.896,.765,.775]];
 // Monotone Hermite interpolation: tangents stay continuous without overshooting the arches.
 function profile(z){
   let i=1;while(i<stations.length-1&&stations[i][0]<z)i++;
   const a=stations[i-1],b=stations[i],d=b[0]-a[0],t=(z-a[0])/d;
   const derivative=(k,n)=>{
     const q=stations[n],l=stations[n-1],r=stations[n+1];
     const left=l?(q[k]-l[k])/(q[0]-l[0]):null,right=r?(r[k]-q[k])/(r[0]-q[0]):null;
     return l&&r?(left*right<=0?0:2*left*right/(left+right)):left??right
   };
   return a.map((v,k)=>!k?z:v+(b[k]-v)*t*t*(3-2*t)+d*t*(1-t)*((1-t)*derivative(k,i-1)-t*derivative(k,i)))
 }
 const cuts=stations.map(s=>s[0]);for(const a of sides)for(const b of sides)cuts.push(1.225*a+.3691*b);
 for(let k of sides)for(let i=0;i<=32;i++)cuts.push(k*1.225+.369*Math.cos(i*pi/32));
 for(let i=1;i<stations.length;i++)for(let k=1;k<5;k++)cuts.push(stations[i-1][0]+(stations[i][0]-stations[i-1][0])*k*.2);
 cuts.sort((a,b)=>a-b);
 const shell=[], arches=[], mould=[];
 for(let z of cuts){
   const [,w,h,f]=profile(z), dz=Math.abs(Math.abs(z)-1.225), arch=dz<.369001?.342+Math.sqrt(Math.max(0,.369**2-dz**2)):.134;
   const crown=Math.max(f,arch+.059),lower=Math.min(crown-.053,Math.max(arch+.003,.384));
   let row=[[0,h,z],[w*.32,h-.002,z],[w*.47,h-.005,z],[w*.58,h+.1*(crown-h)-.005,z],[w*.67,h+.35*(crown-h),z],
     [w*.75,crown-.024,z],[w*.81,crown-.008,z],[w*.876,crown,z],[w*.914,crown-.001,z],
     [w*.948,crown-.005,z],[w*.975,crown-.014,z],[w*.991,crown-.027,z],[w*.999,crown-.044,z],
     [w,crown-.052,z],[w-.001,lower+.52*(crown-.052-lower),z],[w-.004,lower,z],[w-.008,arch,z]];
   shell.push([...row.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...row]);arches.push([w-.008,arch,z]);if(arch<.387)mould.push([w,.383,z])
 }
 sheet(red,shell.reverse());
 box(black,0,.16,0,1.32,.115,4.15);
 for(const s of sides){
   const mirror=([x,y,z])=>[s*x,y,z];
   sheet(black,arches.map(([x,y,z])=>[[s*x,y,z],[s*.646,y-.007,z]]));
   sheet(black,arches.map(([x,y,z])=>[[s*.64,.132,z],[s*.64,y,z]]));
   for(let i=1;i<mould.length;i++)if(Math.abs(mould[i-1][2]-mould[i][2])<.7)line(black,[mould[i-1],mould[i]].map(mirror),.012);
   for(const axle of sides){
     const lip=[]; for(let i=0;i<=28;i++){const a=i*pi/28,z=1.225*axle+.369*Math.cos(a);lip.push([s*(profile(z)[1]-.006),.342+.369*Math.sin(a),z])}
     line(red,lip,.007);line(rubber,lip.map(([x,y,z])=>[x-s*.013,y-.007,z]),.006);
     for(let j of sides){let z=axle*1.225+j*.369;sheet(red,[[[s*profile(z)[1],.135,z],[s*profile(z)[1],.344,z]],[ [s*(profile(z+j*.04)[1]-.008),.135,z+j*.04],[s*profile(z+j*.04)[1],.346,z+j*.04] ]])}
   }
   box(red,s*.881,.151,0,.117,.095,1.705);box(black,s*.88,.109,0,.125,.017,1.715);
   // Upper NACA intake, broad lower side inlet, door shut lines.
   const panel=(m,pts)=>{
     const rows=pts.map(([z,y,h])=>[[s*(profile(z)[1]+.002),y,z],[s*(profile(z)[1]+.002),h,z]]);
     sheet(m,rows);
     for(let k of [0,1])line(red,rows.map(pair=>pair[k]),.0037);
     const [a,b]=rows[rows.length-1];quad(red,a,b,[b[0]+s*.008,b[1],b[2]+.008],[a[0]+s*.008,a[1],a[2]+.008])
   };
   panel(black,[[-.07,.226,.234],[.25,.214,.277],[.53,.195,.354],[.694,.195,.355],[.718,.226,.315]]);
   panel(black,[[.01,.552,.56],[.32,.51,.606],[.49,.48,.658],[.55,.501,.63]]);
   panel(black,[[-.829,.421,.568],[-.747,.42,.617],[-.615,.419,.552],[-.58,.428,.506]]);
   for(let i=0;i<5;i++){let z=1.64+i*.073;panel(black,[[z,.465,.72],[z+.037,.477,.715]])}
   const outline=[[-.57,.654],[-.65,.401],[-.565,.198],[.717,.198],[.692,.701]];
   const seam=[];
   for(let i=1;i<outline.length;i++)for(let j=0;j<10;j++){
      const [z,y]=outline[i-1].map((a,k)=>a+(outline[i][k]-a)*j/10);
      seam.push([s*(profile(z)[1]-(y<.38?.004:.001)),y,z])
   }
   line(black,seam,.0021);
   const shut=cuts.filter(z=>z>=1.58&&z<2.12).map(z=>[s*profile(z)[1]*.887,profile(z)[3]+.001,z]);
   line(black,shut,.0023);
   const hoodSeam=cuts.filter(z=>z<=-1.029&&z>=-2.075).map(z=>{let [,w,h,f]=profile(z);return [s*.67*w,h+.35*(f-h)+.001,z]});
   line(black,hoodSeam,.002);
   disk(steel,s*.907,.765,2.139,.009,.004,root,8);
   box(black,s*.935,.633,.22,.017,.024,.114);
   // Glasshouse sill, door glazing, sloping buttresses and pillars.
   const a=[s*.797,.687,-1.018],b=[s*.62,1.086,-.127],c=[s*.611,1.102,.533],d=[s*.794,.758,.751];
   quad(glass,a,b,c,d);line(red,[a,b,c,d,a],.027);line(black,[[s*.734,.715,-.556],[s*.67,.956,-.367]],.012);
   sheet(red,[[c,[s*.672,1.075,.538],[s*.8,.756,.694]],[[s*.62,1.008,.969],[s*.724,.97,.974],[s*.849,.79,1.035]],[[s*.681,.785,1.941],[s*.765,.798,1.934],[s*.875,.799,1.942]]]);
   quad(dark,[s*.682,1.028,.662],[s*.714,.966,.957],[s*.82,.806,1.063],[s*.785,.78,.8]);
   seg(black,[s*.804,.707,-.689],[s*.98,.831,-.647],.021);
   const mirrorBody=add(new T.SphereGeometry(1,14,10),red,s*.985,.84,-.652);mirrorBody.scale.set(.113,.053,.091);
   const mirrorGlass=disk(steel,s*.985,.841,-.601,.087,.014);mirrorGlass.scale.z=.477;
 }
 // Hood, nose ducts, closed pop-up headlight doors.
 box(red,0,.274,-2.16,1.62,.242,.1);box(black,0,.119,-2.114,1.75,.043,.228);
 box(mesh,0,.25,-2.212,1.02,.155,.008);box(black,0,.381,-2.214,1.56,.021,.009);
 for(let s of sides){
   box(black,s*.666,.25,-2.213,.251,.135,.011);box(lamp,s*.66,.246,-2.222,.205,.095,.012);
   box(amber,s*.749,.248,-2.23,.036,.095,.01);
   const top=(z,rise=0)=>{const [,w,h,f]=profile(z);return [s*w*.806,f+rise,z]};
   for(let [z,d,h] of [[-2.055,.211,.02],[-1.78,.245,.007]]){
     let corners=[];for(let p of [z,z+d]){let [x,y,t]=top(p,h);corners.push([[x-s*.138,y-.016,t],[x+s*.125,y,t]])}sheet(black,corners);sheet(z<-2?lamp:red,corners.map(row=>row.map(([x,y,z],i)=>[x+(i?-s:s)*.009,y+.004,z+i*.002])))
   }
   quad(black,[s*.211,.566,-1.753],[s*.329,.566,-1.753],[s*.389,.613,-1.494],[s*.177,.613,-1.494]);
 }
 // Green-black laminated windshield with curved upper edge.
 const span=Array.from({length:19},(_,i)=>i/9-1), wind=(f,u)=>[(.797-.177*f)*u,.687+.399*f+.031*(1-u*u),-1.018+.891*f-.073*(1-u*u)];
 const windscreen=glass.clone();windscreen.side=T.FrontSide;
 sheet(windscreen,[1,.68,.32,0].map(f=>span.map(u=>wind(f,u))));
 line(black,span.map(u=>wind(.014,u)),.018);line(black,[wind(.018,.18),wind(.08,-.71)],.009);
 sheet(red,[[-.127,1.086],[-.056,1.111],[.078,1.119],[.416,1.121],[.533,1.102]].map(([z,y])=>span.map(u=>[u*.62,y+.029*(1-u*u),z-(z<0?.073:0)*(1-u*u)])));
 const deck=(f,u)=>[(.611+.07*f)*u,1.102-.317*f+.018*(1-u*u),.533+1.408*f];
 sheet(dark,[0,.5,1].map(f=>span.map(u=>deck(f,u))));
 for(let i=1;i<=11;i++){
   let f=i/12;
   sheet(black,[f-.025,f+.008].map(t=>span.map(u=>{let [x,y,z]=deck(t,u*.905);return [x,y+.005,z]})));
   sheet(dark,[0,1].map(step=>span.map(u=>{let [x,y,z]=deck(f+.008,u*.905);return [x,y+.005+step*.009,z-step*.013]})))
 }

 // Wing uprights are continuous, tapered outer extensions of the haunches.
 for(let s of sides){
   let pts=[[1.451,.792],[1.67,.88],[1.903,1.063],[1.969,1.092],[2.126,1.087],[2.116,.724],[1.829,.735]];
   let g=new T.Shape();pts.forEach(([z,y],i)=>i?g.lineTo(-z,y):g.moveTo(-z,y));g.closePath();
   let support=add(new T.ExtrudeGeometry(g,{depth:.055,bevelSize:.012,bevelThickness:.009,bevelSegments:3}),red,s*.919-.0275);support.rotation.y=pi/2;
 }
 const foil=[[1.854,1.058],[1.877,1.079],[1.96,1.084],[2.128,1.096],[2.138,1.087],[2.122,1.07],[1.962,1.043],[1.881,1.044],[1.854,1.058]];
 sheet(red,[-.916,.916].map(x=>foil.map(([z,y])=>[x,y,z])));
 rolled(red,0,.444,2.073,1.829,.61,.109,.018);
 rolled(red,0,.752,2.105,1.838,.055,.081,.012);
 rolled(black,0,.596,2.126,1.809,.269,.019,.008);
 for(const y of [.465,.73])box(red,0,y,2.138,1.8,.011,.018);
 for(const y of [.478,.718])for(const x of [-.861,-.424,0,.424,.861])disk(steel,x,y,2.143,.005,.004,root,8);
 box(mesh,0,.602,2.131,1.808,.247,.018);box(black,0,.39,2.135,1.824,.022,.03);
 box(black,0,.15,2.06,1.803,.042,.207);
 box(mesh,0,.24,2.135,.62,.166,.016);
 const tag=paint(384,82,c=>{c.fillStyle='#0b0b0b';c.fillRect(0,0,384,82);c.fillStyle='#e6e6e3';c.font='italic bold 50px sans-serif';c.textAlign='center';c.fillText('ROSSO',192,59)},black);
 box(tag,0,.405,2.154,.418,.092,.014);
 for(let s of sides){
   disk(steel,s*.19,.405,2.163,.005,.005,root,8);
   box(black,s*.625,.261,2.129,.488,.17,.013);
   for(let j=0;j<3;j++)box(rubber,s*.625,.21+j*.052,2.141,.467,.006,.009);
 }
 // Curved concentric Fresnel flutes. The red rings share one animated emissive material.
 const smoked=mat(0x490708,.2,.32),orangeRim=mat(0x722402,.21,.26);
 for(let s of sides){
   box(mesh,s*.627,.263,2.132,.471,.151,.015);
   for(let j of [0,1]){
     const x=s*(j?.754:.538), lens=j?amber:brakeLights;
     disk(black,x,.603,2.15,.104,.031);ring(rubber,x,.603,2.163,.094,.009);
     disk(j?orangeRim:smoked,x,.603,2.172,.09,.026);
     ring(j?orangeRim:smoked,x,.603,2.186,.086,.005);
     const lensProfile=[[.001,.017],[.022,.017],[.034,.015]];
     for(let k=0;k<6;k++){
       const radius=.035+k*.0081,depth=.014-.009*(k/6)**2;
       lensProfile.push([radius,depth-.002],[radius+.002,depth],[radius+.007,depth-.001])
     }
     lensProfile.push([.086,0],[.086,-.008]);
     const lensMesh=add(new T.LatheGeometry(lensProfile.map(a=>new T.Vector2(...a)),44),lens,x,.603,2.183);
     lensMesh.rotation.x=pi/2;
     disk(j?lamp:brakeLights,x,.603,2.201,.029,.005);
     ring(j?orangeRim:smoked,x,.603,2.201,.0315,.002);
     for(const offset of [-.057,.057])disk(steel,x+offset,.603,2.198,.003,.002,root,8);
   }
   for(let j=0;j<4;j++)box(black,s*(.29+j*.175),.116,1.974,.012,.083,.341)
 }
 for(let x of [-.119,0,.119]){
   const radius=x?.056:.046;
   const pipe=add(new T.CylinderGeometry(radius,radius-.009,.122,32,1,true),steel,x,.232,2.157);
   pipe.rotation.x=pi/2;
   const bore=add(new T.CylinderGeometry(radius-.006,radius-.01,.093,32,1,true),rubber,x,.232,2.17);
   bore.rotation.x=pi/2;
   disk(black,x,.232,2.149,radius-.006,.008);ring(rim,x,.232,2.218,radius-.003,.003);
 }
 // Widened rear tyres with a stepped shoulder and deep-dish five-spoke centres.
 for(let front of [true,false])for(let s of sides){
   const steer=new T.Group(),spin=new T.Group(),wheel=new T.Group();
   const r=front?.318:.337,w=front?.231:.321;
   steer.position.set(s*(front?.809:.813),r,front?-1.225:1.225);root.add(steer);steer.add(spin);spin.add(wheel);wheel.rotation.y=s*pi/2;
   wheels.push({steer,spin,front});
   const outline=[[.213,-w/2],[r-.039,-w/2],[r-.009,-w/2+.012],[r,-w/2+.031],[r,w/2-.031],[r-.009,w/2-.012],[r-.036,w/2],[.22,w/2],[.213,w/2-.012],[.213,-w/2]];
   for(const u of [.26,.09,-.09,-.26])outline.splice(4,0,[r,w*u-.006],[r-.005,w*u-.003],[r-.005,w*u+.003],[r,w*u+.006]);
   let tyre=add(new T.LatheGeometry(outline.map(a=>new T.Vector2(...a)),48),rubber,0,0,0,wheel);tyre.rotation.x=pi/2;
   let face=w/2-.008;
   for(let radius of [.246,r-.049])ring(rubber,0,0,face+.007,radius,.0028,wheel);
   disk(black,0,0,face-.117,.219,.04,wheel);
   disk(steel,0,0,face-.082,.168,.022,wheel);
   for(let i=0;i<20;i++)disk(black,.142*Math.cos(i*pi/10),.142*Math.sin(i*pi/10),face-.069,.006,.003,wheel,6);
   ring(rim,0,0,face,.208,.012,wheel);ring(steel,0,0,face-.019,.209,.009,wheel);
   let barrel=add(new T.CylinderGeometry(.213,.213,.101,40,1,true),rim,0,0,face-.052,wheel);barrel.rotation.x=pi/2;
   for(let i=0;i<5;i++){
     let a=i*pi*.4;
     const spokeProfile=[[.036,.032,-.004],[.057,.028,-.003],[.137,.021,-.015],[.18,.024,-.022],[.208,.036,-.029]];
     let spoke=sheet(rim,spokeProfile.map(([v,w,z])=>[[-w,v,face+z-.022],[-w,v,face+z-.004],[-w+.004,v,face+z],[w-.004,v,face+z],[w,v,face+z-.004],[w,v,face+z-.022],[-w,v,face+z-.022]]),wheel);
     spoke.rotation.z=-a;
     for(let k=0;k<4;k++)disk(steel,.195*Math.sin(a+k*pi/10),.195*Math.cos(a+k*pi/10),face-.006,.0043,.008,wheel,6);
     disk(steel,.046*Math.sin(a),.046*Math.cos(a),face+.004,.007,.013,wheel,6);
   }
   disk(rim,0,0,face-.022,.064,.045,wheel);disk(black,0,0,face+.003,.031,.01,wheel);disk(gold,0,0,face+.009,.024,.006,wheel)
 }
 // Black woven dash, bucket seats and analogue instrumentation.
 for(let s of sides){
   box(seat,s*.365,.598,.33,.438,.654,.117).rotation.x=.2;
   box(seat,s*.365,.917,.403,.287,.222,.101).rotation.x=.2;
   for(let i of sides)box(black,s*.365+i*.105,.67,.28,.055,.498,.032).rotation.x=.2
 }
 rolled(leather,0,.694,-.683,1.587,.172,.314,.026);
 box(black,-.36,.754,-.597,.546,.156,.202);
 rolled(leather,-.36,.828,-.595,.568,.023,.222,.009);
 for(let i=0;i<3;i++){
   const x=-.598+i*.041;box(black,x,.805,-.488,.034,.013,.003);
   box([amber,smoked,rubber][i],x,.805,-.485,.026,.009,.002)
 }
 const badge=paint(384,72,c=>{c.fillStyle='#1a1b1e';c.fillRect(0,0,384,72);c.fillStyle='#e8e3d6';c.font='italic bold 48px sans-serif';c.fillText('ROSSO CORSA',10,54)},black);
 box(badge,.541,.727,-.525,.232,.043,.009);
 for(let i=0;i<3;i++){let x=.023+i*.124;ring(rubber,x,.73,-.527,.047,.01);disk(black,x,.73,-.527,.047,.009);for(let j=-2;j<=2;j++)box(leather,x,.73+j*.013,-.518,.076,.006,.011)}
 const needles=[];
 for(let i=0;i<4;i++){
   let x=[-.544,-.403,-.245,-.138][i],r=[.048,.073,.058,.032][i];
   let gauge=paint(256,256,c=>{
     c.fillStyle='#090a0b';c.fillRect(0,0,256,256);c.textAlign='center';c.textBaseline='middle';c.font='bold 19px sans-serif';
     for(let k=0;k<=50;k++){
       let a=-2.35+k*.094;c.fillStyle=i===1&&k>37?'#fb431f':'#ffefcf';
       c.save();c.translate(128,128);c.rotate(a);c.fillRect(-1.5,-116,3,k%5?7:13);c.restore();
       if(k%5===0)c.fillText(String(k*(i===2?7:.2)),128+86*Math.sin(a),128-86*Math.cos(a))
     }c.fillStyle='#e6dbcf';c.font='13px sans-serif';c.fillText(['OIL','RPM ×1000','km/h','TEMP'][i],128,169)
   },black);
   add(new T.CircleGeometry(r,36),gauge,x,.749,-.4845);ring(leather,x,.749,-.485,r,.005);ring(steel,x,.749,-.483,r-.003,.00085);
   const needle=new T.Group();needle.position.set(x,.749,-.48);root.add(needle);needles.push(needle);box(amber,0,r*.37,0,.002,r*.91,.002,needle);disk(black,0,0,.002,.006,.004,needle);
 }
 const steeringWheel=new T.Group();steeringWheel.position.set(-.36,.697,-.397);root.add(steeringWheel);
 ring(rubber,0,0,0,.163,.016,steeringWheel,56);
 ring(leather,0,0,.01,.152,.0019,steeringWheel,64);
 for(let i=0;i<6;i++)disk(steel,.043*Math.cos(i*pi/3),.043*Math.sin(i*pi/3),.024,.003,.004,steeringWheel,6);
 seg(red,[-.007,.163,0],[.007,.163,0],.0163,steeringWheel);
 for(let a of [-1.44,1.44,0]){const q=box(leather,.081*Math.sin(a),-.081*Math.cos(a),0,.046,.145,.011,steeringWheel);q.rotation.z=a}
 disk(black,0,0,.006,.054,.031,steeringWheel);disk(gold,0,0,.023,.025,.005,steeringWheel);
 for(let s of sides){
   let glove=add(new T.SphereGeometry(1,14,10),leather,s*.159,.014,.014,steeringWheel);glove.scale.set(.041,.058,.044);
   for(let k=0;k<3;k++)box(red,s*.162,-.002+.013*k,.056,.035,.004,.004,steeringWheel);
   seg(leather,[s*.162,0,.022],[s*.19,-.108,.155],.042,steeringWheel);
   seg(red,[s*.17,-.057,.09],[s*.172,-.068,.103],.045,steeringWheel)
 }
 const setDials=(rpm,kmh)=>[.57,rpm/10000,kmh/350,.49].forEach((v,i)=>needles[i].rotation.z=2.35-4.7*Math.min(1,Math.max(0,v)));
 setDials(950,0);
 // Collapse static draw calls per material while preserving movable parts.
 function batch(parent){
   const buckets=new Map();
   for(let o of [...parent.children])if(o.isMesh){
     o.updateMatrix();let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry;
     g.applyMatrix4(o.matrix);
     if(!buckets.has(o.material))buckets.set(o.material,[]);
     buckets.get(o.material).push(g);parent.remove(o)
   }
   for(let [m,geos] of buckets){
     let geo=new T.BufferGeometry();
     for(let attr of ['position','normal','uv']){
       let size=attr==='uv'?2:3,arrays=geos.map(g=>g.attributes[attr].array),a=new Float32Array(arrays.reduce((v,b)=>v+b.length,0)),k=0;
       for(let arr of arrays){a.set(arr,k);k+=arr.length}
       geo.setAttribute(attr,new T.BufferAttribute(a,size))
     }
     let o=add(geo,m,0,0,0,parent);o.castShadow=!m.transparent;o.receiveShadow=true
   }
 }
 batch(root);batch(steeringWheel);for(let w of wheels)batch(w.spin.children[0]);
 return {root,wheels,steeringWheel,brakeLights,setDials};
}
