// Hand lofted bodywork in metres. +Z is the tail, dynamic groups pivot in local space.
export function makeCar(T){
 const root=new T.Group(), wheels=[], pi=Math.PI, V=T.Vector3, sides=[-1,1];
 const mat=(color,roughness=.43,metalness=0,opts={})=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide,...opts});
 const red=new T.MeshPhysicalMaterial({color:0xc71009,roughness:.264,metalness:.025,clearcoat:1,clearcoatRoughness:.083,envMapIntensity:1.1,side:T.DoubleSide});
 const rubber=mat(0x18191b,.69), black=mat(0x09090b,.65), leather=mat(0x212328,.83), steel=mat(0xaaaeb4,.27,.66), rim=mat(0xe4e3dd,.24,.77), gold=mat(0xffbe0e,.32,.25), seat=mat(0x850a07,.88), glass=mat(0x152735,.071,.18,{transparent:true,opacity:.5,depthWrite:false}), dark=mat(0x18232b,.14,.43), amber=mat(0xa43201,.16,.22,{emissive:0xff4b00,emissiveIntensity:.045}), brakeLights=mat(0x980109,.13,.27,{emissive:0xff0500,emissiveIntensity:.25}), lamp=mat(0xdce1e4,.13,.35,{emissive:0xffedd4,emissiveIntensity:.35});
 const add=(g,m,x=0,y=0,z=0,p=root)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
 const box=(m,x,y,z,w,h,d,p)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,p);
 // Rolled corners retain straight panel centres and cast a continuous edge highlight.
 function rolled(m,x,y,z,w,h,d,r,p=root){
   const slices=w+h+d>.55?6:3;
   const g=new T.BoxGeometry(w,h,d,slices,slices,slices),a=g.attributes.position,n=g.attributes.normal;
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
 const ring=(m,x,y,z,r,t,p=root,n=40)=>add(new T.TorusGeometry(r,t,t<.004?4:6,n),m,x,y,z,p);
 const seg=(m,a,b,r,p=root)=>{let v=new V(...a),w=new V(...b),o=add(new T.CylinderGeometry(r,r,v.distanceTo(w),r<.012?5:8,1,r<.012),m,...v.clone().lerp(w,.5).toArray(),p);o.quaternion.setFromUnitVectors(new V(0,1,0),w.sub(v).normalize());return o};
 function line(m,pts,r=.004,p=root){pts.slice(1).forEach((v,i)=>seg(m,pts[i],v,r,p))}
 function sheet(m,rows,p=root,skip=null){
   let g=new T.BufferGeometry(), n=rows[0].length, idx=[], uv=[];
   for(let j=0;j<rows.length;j++)for(let i=0;i<n;i++){let k=j*n+i;uv.push(i/(n-1),j/(rows.length-1));if(i*j&&!skip?.(i,j,n))idx.push(k-n-1,k-n,k,k-n-1,k,k-1)}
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
     // Three diagonal braces and the hot muffler visible through the holes.
     const d=Math.abs(x-768);
     const brace=Math.abs(d-292-y*.83),muffler=Math.max(0,1-((y-174)/41)**2);
     let value=d<447?(brace<17?38+Math.max(0,1-brace/17)*80:8+muffler*(58+27*Math.cos(d*.023))):5;
     value=Math.round(value*Math.min(1,Math.max(0,(447-d)/56))+.5);c.fillStyle='rgb('+value+','+value+','+(value+2)+')';c.beginPath();
     for(let k=0;k<6;k++)c.lineTo(x+3.91*Math.sin(k*pi/3),y+3.91*Math.cos(k*pi/3));
     c.closePath();c.fill();
   }
 },black);
 if(mesh.map){mesh.metalness=.41;mesh.roughness=.42;mesh.bumpMap=mesh.map;mesh.bumpScale=.0009}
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
 cuts.push(-.84,.838,.61,1.891,1.629,1.993);cuts.sort((a,b)=>a-b);
 const shell=[], arches=[], mould=[];
 for(let z of cuts){
   const [,w,h,f]=profile(z), dz=Math.abs(Math.abs(z)-1.225), arch=dz<.369001?.342+Math.sqrt(Math.max(0,.369**2-dz**2)):z>1.58?.167:.122;
   const crown=Math.max(f,arch+.059),lower=Math.min(crown-.053,Math.max(arch+.003,.384));
   let row=[[0,h,z],[w*.32,h-.002,z],[w*.47,h-.005,z],[w*.58,h+.1*(crown-h)-.005,z],[w*.67,h+.35*(crown-h),z],
     [w*.75,crown-.024,z],[w*.81,crown-.008,z],[w*.876,crown,z],[w*.914,crown-.001,z],
     [w*.948,crown-.005,z],[w*.975,crown-.014,z],[w*.991,crown-.027,z],[w*.999,crown-.044,z],
     [w,crown-.052,z],[w-.001,lower+.52*(crown-.052-lower),z],[w-.004,lower,z],[w-.008,arch,z]];
   shell.push([...row.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...row]);arches.push([w-.008,arch,z]);if(arch<.435&&z<2.082)mould.push([w,.411+.025*Math.min(1,Math.max(-1,z/1.17)),z])
 }
 // Open the actual body shell for both side ducts, the tail extractor slots and the engine service aperture.
 // Each new panel uses the same boundary vertices as the hull to prevent silhouette leaks.
 const regions=[[-.84,.838],[1.629,1.993]];
 sheet(red,shell,root,(i,j,n)=>{
   const mid=(cuts[j-1]+cuts[j])*.5;
   return (regions.some(([a,b])=>mid>a&&mid<b)&&(i<=3||i>=n-3))||
     (mid>.61&&mid<1.891&&i>13&&i<=19)
 });
 const ductInterior=mat(0x310604,.45,.1);
 function insetPanel(s,region,openings){
   const [a,b]=regions[region],rows=shell.filter(row=>row[0][2]>=a&&row[0][2]<=b);
   const outer=rows.map(row=>[row[3][2],row[3][1]]).concat(rows.slice().reverse().map(row=>[row[0][2],row[0][1]]));
   const as2=arr=>arr.map(([z,y])=>new T.Vector2(z,y));
   const holes=openings.map(({path})=>as2(path));
   const faces=T.ShapeUtils.triangulateShape(as2(outer),holes);
   const points=outer.concat(...openings.map(o=>o.path));
   const vertex=([z,y],depth=0)=>{
     const [,w,,h]=profile(z),fraction=Math.max(0,Math.min(1,(y-(region?.167:.122))/(h-.052-(region?.167:.122))));
     return [s*(w-.008*(1-fraction)**1.4-depth),y,z]
   };
   // Subdivide the triangulation longitudinally so the door follows the flared rear fender.
   const positions=[],normals=[],uv=[];
   for(const f of faces){
     let poly=f.map(i=>points[i]);
     function emit(p){
       for(let k=2;k<p.length;k++)for(const v of (s>0?[p[0],p[k],p[k-1]]:[p[0],p[k-1],p[k]])){
         const [z,y]=v,x=vertex(v),next=vertex([z+.001,y]);
         const normal=new V(s,-.017,-s*(next[0]-x[0])*1000).normalize();
         positions.push(...x);normals.push(...normal.toArray());uv.push(z,y);
       }
     }
     for(let split=a+.052;split<b&&poly.length;split+=.052){
       const L=[],R=[];
       for(let k=0;k<poly.length;k++){
         const v=poly[k],w=poly[(k+1)%poly.length];
         if(v[0]<=split)L.push(v);
         if(v[0]>=split)R.push(v);
         if((v[0]-split)*(w[0]-split)<0){const edge=[split,v[1]+(w[1]-v[1])*(split-v[0])/(w[0]-v[0])];L.push(edge);R.push(edge)}
       }
       emit(L);poly=R;
     }
     emit(poly)
   }
   const panelGeo=new T.BufferGeometry();
   for(const [name,arr,size] of [['position',positions,3],['normal',normals,3],['uv',uv,2]])panelGeo.setAttribute(name,new T.Float32BufferAttribute(arr,size));
   add(panelGeo,red);
   for(const {path,depth,reverse} of openings){
     const edgeLoop=path.concat([path[0]]),zs=path.map(v=>v[0]),lo=Math.min(...zs),hi=Math.max(...zs);
     const cavity=edgeLoop.map(v=>{
       const t=(v[0]-lo)/(hi-lo),d=depth*(reverse?1-t:t);
       return [vertex(v),vertex(v,.003),vertex(v,.011+.78*d),vertex(v,.016+d)]
     });
     sheet(ductInterior,cavity);
     line(red,cavity.map(q=>q[0]),.003);
     const bg=new T.BufferGeometry(),coords=[];
     for(const tri of T.ShapeUtils.triangulateShape(as2(path),[]))for(const index of tri)coords.push(...cavity[index][3]);
     bg.setAttribute('position',new T.Float32BufferAttribute(coords,3));bg.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(coords.length*2/3),2));bg.computeVertexNormals();add(bg,black)
   }
 }
 box(black,0,.189,-.231,1.32,.095,3.53);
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
   insetPanel(s,0,[
     {path:[[-.819,.433],[-.807,.584],[-.774,.611],[-.72,.63],[-.65,.626],[-.60,.598],[-.69,.438],[-.754,.21],[-.812,.203]],depth:.131,reverse:true},
     {path:[[.098,.54],[.245,.548],[.421,.57],[.531,.625],[.554,.622],[.575,.596],[.572,.482],[.544,.462],[.47,.493],[.268,.518]],depth:.109},
     {path:[[.173,.222],[.338,.248],[.494,.311],[.615,.373],[.652,.367],[.666,.33],[.66,.211],[.633,.192],[.357,.206]],depth:.149}
   ]);
   insetPanel(s,1,Array.from({length:4},(_,i)=>{const z=1.65+i*.076;
     return {path:[[z,.469],[z+.006,.461],[z+.033,.461],[z+.054,.693],[z+.047,.701],[z+.022,.7]],depth:.053}
   }));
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
   quad(glass,a,b,c,d);line(red,[a,b,c,d,a],.018);line(rubber,[[s*.781,.693,-1.014],[s*.601,1.076,-.121],[s*.596,1.083,.524]],.024);line(black,[[s*.734,.715,-.556],[s*.67,.956,-.367]],.012);
   sheet(red,[[c,[s*.672,1.075,.538],[s*.8,.756,.694]],[[s*.62,1.008,.969],[s*.724,.97,.974],[s*.849,.79,1.035]],[[s*.681,.785,1.941],[s*.765,.798,1.934],[s*.875,.799,1.942]]]);
   quad(dark,[s*.682,1.028,.662],[s*.714,.966,.957],[s*.82,.806,1.063],[s*.785,.78,.8]);
   seg(black,[s*.804,.707,-.689],[s*.98,.831,-.647],.021);
   const mirrorBody=rolled(red,s*.985,.84,-.652,.192,.112,.147,.039);
   const mirrorGlass=disk(dark,s*.985,.841,-.581,.081,.014);mirrorGlass.scale.z=.477;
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
 const deck=(f,u)=>[(.611+.07*f)*u,1.102-.297*f+.034*(1-u*u),.533+1.408*f];
 // Twin plenum V8, braced engine bay, ribbed intercoolers and heat shielding.
 // Built into the opened rear deck; visible through the clear panels and the ventilation slots.
 const crinkle=mat(0x901e12,.52,.22),aluminium=mat(0x868480,.37,.61);
 box(black,0,.55,1.25,1.24,.136,1.35);
 box(black,0,.816,.586,1.23,.496,.065);
 box(rubber,0,.678,1.856,1.21,.188,.071);
 box(aluminium,0,.677,1.439,.248,.148,.595);
 for(let i=0;i<9;i++)box(steel,0,.749,1.325+i*.052,.246,.014,.012);
 const pathTube=(m,pts,r)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new V(...v))),14,r,8,false),m);
 for(const side of sides){
   const x=side*.19;
   box(black,side*.553,.727,1.237,.029,.338,1.255);
   rolled(crinkle,x,.792,1.04,.189,.127,.646,.038);
   for(let k=0;k<5;k++)box(aluminium,x+(k-2)*.029,.854,1.036,.009,.011,.498);
   for(let k=0;k<4;k++){
     const z=.839+k*.119;seg(aluminium,[x,.78,z],[side*.063,.731,z],.039);
     disk(steel,side*.266,.849,z,.012,.017,root,8).rotation.x=0
   }
   const cooler=box(aluminium,side*.416,.818,1.09,.225,.087,.582);cooler.rotation.x=.15;
   for(let k=0;k<23;k++)box(rubber,side*.416,.904-k*.00355,.835+k*.023,.198,.009,.012).rotation.x=.15;
   pathTube(steel,[[x,.799,1.309],[x,.794,1.412],[side*.279,.79,1.504],[side*.412,.785,1.485],[side*.421,.778,1.36]],.043);
   pathTube(rubber,[[side*.397,.868,.807],[side*.381,.887,.713],[side*.253,.884,.706],[x,.817,.801]],.041);
   for(const dx of [.174,.413])ring(black,side*dx,.786,1.402,.044,.006);
   seg(aluminium,[side*.495,.958,.705],[side*.033,.741,1.798],.014);
   seg(black,[side*.479,.789,1.789],[side*.025,.758,1.705],.013)
 }
 const hatch=mat(0x536470,.059,.12,{transparent:true,opacity:.32,depthWrite:false,envMapIntensity:1.25});
 hatch.forceSinglePass=true;
 // Leave true openings under the trailing lip of each lifted glass louvre.
 for(let i=0;i<11;i++){
   const f=i/11;
   const lip=(t,u,rise)=>{const p=deck(t,u);p[1]+=rise;return p};
   sheet(hatch,[[.081,.016],[.071,.015],[.023,.002],[0,0]].map(([d,h])=>span.map(u=>lip(f+d,u*.878,h))));
   sheet(dark,[0,.004].map(step=>span.map(u=>lip(f+.081,u*.878,.016-step))));
   sheet(black,[.076,.081].map(d=>span.map(u=>lip(f+d,u*.878,-.009))));
 }
 for(const s of sides){
   sheet(hatch,[0,.5,1].map(f=>[deck(f,s*.878),deck(f,s)]));
   line(rubber,[deck(0,s*.883),deck(1,s*.883)],.007);
   line(red,[deck(0,s),deck(.6,s),deck(1,s)],.013)
 }
 // Leaned-in endplates blend into the shoulder, supporting a full-width aerofoil.
 for(const side of sides){
   const ribs=[
     [.743,.924,1.526,2.119,.044],[.798,.915,1.557,2.118,.047],[.822,.908,1.589,2.117,.045],
     [.856,.9,1.62,2.113,.036],[.94,.872,1.711,2.101,.03],[1.06,.824,1.812,2.091,.028],
     [1.103,.801,1.855,2.084,.029],[1.115,.796,1.87,2.079,.031],[1.123,.79,1.886,2.066,.033]];
   sheet(red,ribs.map(([y,x,a,b,w])=>[[x-w+.011,a],[x+w-.011,a],[x+w,a+.01],[x+w,b-.013],
       [x+w-.007,b-.003],[x+w-.019,b],[x-w+.009,b],[x-w,b-.012],[x-w,a+.013],[x-w+.011,a]]
       .map(([xx,z])=>[side*xx,y,z])));
   sheet(red,ribs.slice(-2).map(([y,x,a,b,w],i)=>[[side*(x-w),1.123,a],[side*(x+w),1.123,a]].map(v=>[v[0],v[1],i?b:a])));
   line(red,[[side*.741,1.096,2.081],[side*.773,1.092,2.08],[side*.798,1.062,2.08]],.013)
 }
 const foil=[[1.866,1.091],[1.88,1.114],[1.961,1.122],[2.065,1.123],[2.081,1.117],[2.081,1.103],[2.063,1.095],[1.969,1.079],[1.89,1.077],[1.866,1.091]];
 sheet(red,[-.794,-.65,0,.65,.794].map(x=>foil.map(([z,y])=>[x,y+.006*(1-x*x/.64),z])));
 // Rounded sill wrapping under the tail; rising centre tunnel reveals the two rear contact patches.
 const fascia=[[-.93,.146],[-.862,.147],[-.691,.148],[-.641,.155],[-.604,.223],[-.577,.239],[-.213,.239],[-.17,.217],[-.145,.184],[0,.184],[.145,.184],[.17,.217],[.213,.239],[.577,.239],[.604,.223],[.641,.155],[.691,.148],[.862,.147],[.93,.146]];
 sheet(red,fascia.map(([x,y])=>{
   const edge=.033*Math.max(0,(Math.abs(x)-.85)/.08);
   return [[1.878,y+.016],[2.059,y],[2.12,y+.003],[2.141,y+.014],[2.149,y+.037],[2.15,.397],[2.149,.419],[2.138,.429],[2.101,.433],[2.08,.424]].map(([z,h])=>[x,h,z-edge])
 }));
 rolled(red,0,.615,2.065,1.844,.37,.111,.025);
 rolled(red,0,.803,2.081,1.811,.066,.11,.016);
 rolled(black,0,.626,2.124,1.771,.303,.022,.009);
 box(mesh,0,.625,2.136,1.739,.279,.004);
 for(const y of [.486,.764])for(const x of [-.846,-.411,0,.411,.846])disk(steel,x,y,2.14,.005,.004,root,8);
 rolled(red,0,.456,2.12,1.828,.043,.042,.006);
 box(black,0,.435,2.14,1.845,.016,.018);
 for(const s of sides){
   const arr=[[.895,2.115],[.92,2.112],[.936,2.104],[.953,2.09],[.97,2.05],[.975,1.991]];
   sheet(red,arr.map(([x,z])=>[[s*x,.44,z],[s*x,.686,z],[s*x*.998,.744,z-.005],[s*x*.98,.791,z-.021]]));
   line(black,arr.slice(0,5).map(([x,z])=>[s*x,.436,z+.003]),.01)
 }
 // Show plate and lamp reflectors, not a road registration.
 const tag=paint(512,122,c=>{c.fillStyle='#f5a623';c.fillRect(0,0,512,122);c.fillStyle='#121416';c.font='900 92px sans-serif';c.textAlign='center';c.fillText('R O S S O',256,94,445)},gold);
 rolled(black,0,.63,2.149,.545,.142,.021,.008);
 box(tag,0,.63,2.163,.522,.123,.009);
 const script=paint(384,52,c=>{c.fillStyle='#be1009';c.fillRect(0,0,384,52);c.fillStyle='#ebebdd';c.textAlign='center';c.font='bold 46px serif';c.fillText('R O S S O',192,44)},steel);
 box(script,0,.797,2.138,.223,.03,.004);
 const reflector=mat(0x900611,.27,.14,{emissive:0x550507,emissiveIntensity:.33});
 for(let s of sides){
   disk(steel,s*.24,.632,2.168,.005,.005,root,8);
   rolled(black,s*.741,.302,2.153,.159,.081,.014,.005);
   box(reflector,s*.741,.302,2.161,.145,.065,.006);
   for(let i=0;i<13;i++)box(reflector,s*(.68+i*.01),.302,2.165,.003,.061,.002);
   box(black,s*.9,.479,2.138,.019,.095,.017);
   disk(steel,s*.9,.481,2.149,.006,.004,root,8)
 }
 rolled(steel,0,.264,2.15,.318,.126,.04,.019);
 rolled(black,0,.264,2.167,.308,.111,.025,.012);
 // Curved concentric Fresnel flutes. The red rings share one animated emissive material.
 const smoked=mat(0x490708,.2,.32),orangeRim=mat(0x722402,.21,.26);
 for(let s of sides){
   for(let j of [0,1]){
     const x=s*(j?.753:.562), lens=j?amber:brakeLights;
     disk(black,x,.628,2.15,.098,.031);ring(rubber,x,.628,2.163,.094,.009);
     disk(j?orangeRim:smoked,x,.628,2.172,.09,.026);
     ring(j?orangeRim:smoked,x,.628,2.186,.086,.005);
     const lensProfile=[[.001,.017],[.022,.017],[.034,.015]];
     for(let k=0;k<6;k++){
       const radius=.035+k*.0081,depth=.014-.009*(k/6)**2;
       lensProfile.push([radius,depth-.002],[radius+.002,depth],[radius+.007,depth-.001])
     }
     lensProfile.push([.086,0],[.086,-.008]);
     const lensMesh=add(new T.LatheGeometry(lensProfile.map(a=>new T.Vector2(...a)),44),lens,x,.628,2.183);
     lensMesh.rotation.x=pi/2;
     disk(j?lamp:brakeLights,x,.628,2.201,.029,.005);
     ring(j?orangeRim:smoked,x,.628,2.201,.0315,.002);
     for(const offset of [-.057,.057])disk(steel,x+offset,.628,2.198,.003,.002,root,8);
   }
   box(black,s*.324,.206,1.735,.123,.018,.46)
 }
 for(let x of [-.092,0,.092]){
   const radius=x?.05:.033;
   const pipe=add(new T.CylinderGeometry(radius,radius-.009,.122,32,1,true),steel,x,.264,2.157);
   pipe.rotation.x=pi/2;
   const bore=add(new T.CylinderGeometry(radius-.006,radius-.01,.093,32,1,true),rubber,x,.264,2.17);
   bore.rotation.x=pi/2;
   disk(black,x,.264,2.149,radius-.006,.008);ring(rim,x,.264,2.218,radius-.003,.003);
 }
 // Fine shoulder sipes on the embedded tread map. The geometric main channels
 // remain legible at chase distance without thousands of extra tread blocks.
 const tread=mat(0x1a1b1d,.77,.01);
 if(typeof document!=='undefined'){
   const treadMap=paint(1024,256,c=>{
     c.fillStyle='#c6c6c6';c.fillRect(0,0,1024,256);c.lineWidth=2.9;c.strokeStyle='#151515';
     for(let i=-1;i<=64;i++)for(let s of sides){
       c.beginPath();c.moveTo(i*16,128+s*13);c.lineTo(i*16+8,128+s*60);c.lineTo(i*16+10,128+s*90);c.stroke()
     }
   },rubber).map;
   if(treadMap){treadMap.colorSpace=T.NoColorSpace;tread.bumpMap=treadMap;tread.bumpScale=.002;tread.roughnessMap=treadMap}
 }
 // Widened rear tyres with a stepped shoulder and deep-dish five-spoke centres.
 for(let front of [true,false])for(let s of sides){
   const steer=new T.Group(),spin=new T.Group(),wheel=new T.Group();
   const r=front?.322:.343,w=front?.239:.348;
   steer.position.set(s*(front?.809:.802),r,front?-1.225:1.225);root.add(steer);steer.add(spin);spin.add(wheel);wheel.rotation.y=s*pi/2;
   wheels.push({steer,spin,front});
   const outline=[[.213,-w/2],[r-.039,-w/2],[r-.009,-w/2+.012],[r,-w/2+.031],[r,w/2-.031],[r-.006,w/2-.016],[r-.016,w/2-.007],[r-.028,w/2-.001],[r-.051,w/2+.004],[.254,w/2+.003],[.224,w/2],[.213,w/2-.012],[.213,-w/2]];
   for(const u of [.26,.09,-.09,-.26])outline.splice(4,0,[r,w*u-.006],[r-.005,w*u-.003],[r-.005,w*u+.003],[r,w*u+.006]);
   let tyre=add(new T.LatheGeometry(outline.map(a=>new T.Vector2(...a)),52),tread,0,0,0,wheel);tyre.rotation.x=pi/2;
   let face=w/2-.008;
   // Rotor stays on the wheel; the fixed caliper belongs to the steering knuckle.
   const caliper=box(crinkle,s*(face-.063),.004,front?.132:-.132,.05,.158,.062,steer);
   caliper.rotation.x=front?.11:-.11;
   for(let radius of [.246,r-.049])ring(rubber,0,0,face+.012,radius,.0017,wheel);
   disk(black,0,0,face-.117,.219,.04,wheel);
   disk(steel,0,0,face-.082,.168,.022,wheel);
   for(let i=0;i<20;i++)disk(black,.142*Math.cos(i*pi/10),.142*Math.sin(i*pi/10),face-.069,.005,.003,wheel,6);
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
 // Driver's binnacle sits forward of the steering column, not coplanar with the rim.
 const dashShape=[[-.825,.632],[-.806,.735],[-.756,.766],[-.675,.778],[-.651,.799],
   [-.633,.841],[-.597,.855],[-.515,.86],[-.358,.863],[-.216,.86],[-.119,.854],[-.087,.84],
   [-.07,.796],[-.048,.771],[.084,.767],[.487,.768],[.699,.756],[.779,.739],[.817,.681]];
 const dashRows=dashShape.map(([x,y])=>{
   const z=-.656-.062*x*x;
   return [[x,.671,-1.047+.147*x*x],[x,.701,-.931+.11*x*x],[x,.716,-.876+.081*x*x],
     [x,y-.016,z-.111],[x,y,z-.067],[x,y+.002,z-.011],[x,y-.004,z],[x,y-.018,z+.001],
     [x,y-.027,z-.012],[x,.626,z-.03],[x,.586,z-.059]]
 });
 sheet(leather,dashRows);
 // Matte inner door caps and footwell hide the exterior shell beneath the instruments.
 sheet(black,[[-.784,.715],[-.652,.711],[-.279,.715],[-.132,.719],[.07,.729]].map(([z,h])=>[[-.746,h,z],[.746,h,z]]));
 for(const s of sides){
   sheet(leather,[[s*.78,.734,-.921],[s*.805,.733,-.613],[s*.829,.755,-.23],[s*.829,.767,.35]].map(([x,y,z])=>[[x,y-.131,z],[x,y,z],[x-s*.04,y,z],[x-s*.07,y-.02,z],[x-s*.07,y-.131,z]]));
 }
 line(rubber,dashRows.map(row=>row[6]),.0043);
 line(steel,dashRows.slice(13).map(row=>row[7]),.0013);
 const cluster=[[-.638,.705],[-.633,.808],[-.609,.831],[-.567,.841],[-.352,.845],[-.126,.839],[-.102,.819],[-.092,.704]];
 sheet(black,cluster.map(([x,y])=>[[x,.656,-.654],[x,y,-.655]]));
 line(rubber,cluster.map(([x,y])=>[x,y,-.651]),.008);
 for(let i=0;i<3;i++){
   const x=-.589+i*.028;box(black,x,.807,-.65,.024,.014,.006);box([amber,smoked,rubber][i],x,.807,-.644,.019,.008,.002)
 }
 // Recessed centre vents with pivoting vanes, bright inner lips and textured thumbwheels.
 for(let i=0;i<3;i++){
   const x=.015+i*.117,z=-.65-.055*x*x;
   disk(black,x,.704,z,.054,.04);ring(leather,x,.704,z+.016,.051,.006);
   ring(steel,x,.704,z+.02,.045,.0015);
   for(let j=-3;j<=3;j++)box(rubber,x,.704+j*.011,z+.023,2*Math.sqrt(.043**2-(j*.011)**2),.004,.012).rotation.x=.38;
   box(leather,x-.012,.704,z+.029,.009,.069,.004);box(steel,x-.012,.704,z+.032,.016,.005,.002)
 }
 const badge=paint(384,72,c=>{c.fillStyle='#1a1b1e';c.fillRect(0,0,384,72);c.fillStyle='#e8e3d6';c.font='italic bold 48px sans-serif';c.fillText('ROSSO CORSA',10,54)},black);
 box(badge,.541,.715,-.672,.212,.038,.009);
 const needles=[];
 for(let i=0;i<4;i++){
   let x=[-.554,-.424,-.264,-.145][i],r=[.045,.073,.066,.034][i];
   let gauge=paint(256,256,c=>{
     c.fillStyle='#090a0b';c.fillRect(0,0,256,256);c.textAlign='center';c.textBaseline='middle';c.font='bold 19px sans-serif';
     for(let k=0;k<=50;k++){
       let a=-2.35+k*.094;c.fillStyle=i===1&&k>37?'#fb431f':'#ffefcf';
       c.save();c.translate(128,128);c.rotate(a);c.fillRect(-1.5,-116,3,k%5?7:13);c.restore();
       if(k%5===0)c.fillText(String(k*(i===2?7:.2)),128+86*Math.sin(a),128-86*Math.cos(a))
     }c.fillStyle='#e6dbcf';c.font='13px sans-serif';c.fillText(['OIL','RPM ×1000','km/h','TEMP'][i],128,169)
   },black);
   add(new T.CircleGeometry(r,36),gauge,x,.758,-.639);ring(leather,x,.758,-.641,r,.005);ring(steel,x,.758,-.637,r-.003,.00085);
   const needle=new T.Group();needle.position.set(x,.758,-.634);root.add(needle);needles.push(needle);box(amber,0,r*.37,0,.002,r*.91,.002,needle);disk(black,0,0,.002,.006,.004,needle);
 }
 const steeringWheel=new T.Group();steeringWheel.position.set(-.36,.754,-.501);root.add(steeringWheel);
 ring(leather,0,0,0,.163,.017,steeringWheel,80);
 for(let j=0;j<88;j++){let a=j*pi/44;seg(rubber,[.153*Math.cos(a),.153*Math.sin(a),.014],[.153*Math.cos(a+.04),.153*Math.sin(a+.04),.014],.0011,steeringWheel)}
 ring(leather,0,0,.01,.152,.0019,steeringWheel,64);
 for(let i=0;i<6;i++)disk(steel,.043*Math.cos(i*pi/3),.043*Math.sin(i*pi/3),.024,.003,.004,steeringWheel,6);
 seg(red,[-.007,.163,0],[.007,.163,0],.0163,steeringWheel);
 for(let a of [-1.44,1.44,0]){const q=box(leather,.081*Math.sin(a),-.081*Math.cos(a),0,.046,.145,.011,steeringWheel);q.rotation.z=a}
 disk(black,0,0,.006,.054,.031,steeringWheel);disk(gold,0,0,.023,.025,.005,steeringWheel);
 for(let s of sides){
   let glove=add(new T.SphereGeometry(1,20,14),leather,s*.159,.014,.014,steeringWheel);glove.scale.set(.041,.058,.04);
   const thumb=add(new T.SphereGeometry(1,12,10),leather,s*.13,.034,.032,steeringWheel);thumb.scale.set(.017,.036,.018);thumb.rotation.z=s*.39;
   for(let j=0;j<4;j++)rolled(rubber,s*.185,.045-j*.02,.002,.04,.021,.055,.01,steeringWheel);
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
