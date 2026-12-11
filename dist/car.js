// Hand lofted bodywork in metres. +Z is the tail, dynamic groups pivot in local space.
export function makeCar(T){
 const root=new T.Group(), wheels=[], pi=Math.PI, V=T.Vector3, sides=[-1,1];
 const mat=(color,roughness=.43,metalness=0,opts={})=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide,...opts});
 const red=new T.MeshPhysicalMaterial({color:0xc00408,roughness:.292,metalness:.012,clearcoat:.96,clearcoatRoughness:.081,envMapIntensity:1.12,side:T.DoubleSide});
 const rubber=mat(0x18191b,.69), black=mat(0x09090b,.65), leather=mat(0x353536,.8), steel=mat(0xaaaeb4,.27,.66), rim=mat(0xe9e9e7,.202,.82), gold=mat(0xffbe0e,.32,.25), seat=mat(0x850a07,.88), glass=mat(0x41586c,.05,.59,{transparent:true,opacity:.32,depthWrite:false,envMapIntensity:1.26}), dark=mat(0x18232b,.14,.43), amber=mat(0xa43201,.16,.22,{emissive:0xff4b00,emissiveIntensity:.045}), brakeLights=mat(0x980109,.13,.27,{emissive:0xff0500,emissiveIntensity:.25}), lamp=mat(0xdce1e4,.13,.35,{emissive:0xffedd4,emissiveIntensity:.35});
 const add=(g,m,x=0,y=0,z=0,p=root)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
 const box=(m,x,y,z,w,h,d,p)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,p);
 // Rolled corners retain straight panel centres and cast a continuous edge highlight.
 function rolled(m,x,y,z,w,h,d,r,p=root){
   r=Math.min(r,.499*Math.min(w,h,d));
   const slices=w+h+d>.5?5:3;
   const g=new T.BoxGeometry(w,h,d,slices,slices,slices),a=g.attributes.position,n=g.attributes.normal;
   const limits=[w,h,d].map(k=>k/2-r);
   for(let i=0;i<a.count;i++){
     // Concentrate segments at the corner radius rather than bowing a large flat face.
     const v=new V(...new V().fromBufferAttribute(a,i).toArray().map((q,j)=>{
       const half=limits[j]+r;
       const k=Math.round((1-Math.abs(q)/half)*slices*.5);
       return Math.sign(q)*(k===0?half:k===1&&slices===5?limits[j]+r*.64:limits[j]);
     }));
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
 function sheet(m,rows,p=root,skip=null,reverse=false){
   let g=new T.BufferGeometry(), n=rows[0].length, idx=[], uv=[];
   for(let j=0;j<rows.length;j++)for(let i=0;i<n;i++){let k=j*n+i;uv.push(i/(n-1),j/(rows.length-1));if(i*j&&!skip?.(i,j,n))idx.push(k-n-1,k-n,k,k-n-1,k,k-1)}
   g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(reverse)idx.reverse();g.setIndex(idx);g.computeVertexNormals();return add(g,m,0,0,0,p)
 }
 const quad=(m,a,b,c,d)=>sheet(m,[[a,b],[d,c]]);
 // Canvas maps stay embedded; no network texture dependencies.
 function paint(w,h,fn,m){
   if(typeof document==='undefined')return m;
   const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');if(!ctx)return m;fn(ctx);
   const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return mat(0xffffff,.48,.14,{map})
 }
 // Real punched grille, with a shallow hot silencer and engine braces behind it.
 // Minified texture alpha integrates the open area instead of aliasing geometric wire.
 const mesh=paint(1024,256,c=>{
   c.fillStyle='#1a1c20';c.fillRect(0,0,1024,256);
   c.globalCompositeOperation='destination-out';c.globalAlpha=.48;
   c.fillStyle='#000';for(let j=-1;j<39;j++)for(let i=-1;i<130;i++){
     const x=i*8+(j&1)*4,y=j*7;
     c.beginPath();
     for(let k=0;k<6;k++)c.lineTo(x+3.44*Math.sin(k*pi/3),y+3.44*Math.cos(k*pi/3));
     c.closePath();c.fill();
   }
   c.globalCompositeOperation='source-atop';c.globalAlpha=1;
   c.fillStyle='#66676c';
   for(let j=0;j<38;j++)for(let i=0;i<129;i++)c.fillRect(i*8+(j&1)*4-2,j*7+3.2,4,.75);
 },black);
 if(mesh.map){
   mesh.transparent=true;mesh.depthWrite=false;mesh.side=T.FrontSide;
   mesh.metalness=.58;mesh.roughness=.39;
   mesh.map.repeat.set(1.67,1.08);mesh.map.wrapS=mesh.map.wrapT=T.RepeatWrapping;
 }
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
     m.bumpMap=map;m.bumpScale=amount;
     if(m===leather){
       // Directionless textile albedo prevents perfectly smooth, plastic-looking grain.
       const dye=paint(128,128,c=>{
         let a=c.createImageData(128,128);for(let i=0;i<a.data.length;i+=4){
           seed=(1664525*seed+1013904223)>>>0;
           a.data[i]=a.data[i+1]=a.data[i+2]=165+Math.round((seed>>>24)*.35);a.data[i+3]=255
         }c.putImageData(a,0,0)
       },m).map;
       if(dye){dye.colorSpace=T.NoColorSpace;dye.repeat.set(11,6);dye.wrapS=dye.wrapT=T.RepeatWrapping;m.map=dye}
     }
   };
   grain(leather,7,.00134);grain(rubber,11,.00041);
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
 // Keep adjacent arc stations distinct but avoid coincident vertices with undefined tangents.
 for(let i=cuts.length-1;i>0;i--)if(cuts[i]-cuts[i-1]<1e-7)cuts.splice(i,1);
 // The door rolls in below the waist and swells across the rear fenders.
 // Use one cross-section for the loft, re-triangulated vents, rub strip and panel gaps.
 function flank(z,y){
   const [,w,,h]=profile(z), waist=.411+.025*Math.max(-1,Math.min(1,z/1.17));
   const end=z>1.58?.167:.122;
   const t=Math.min(1,Math.max(0,(h-.052-y)/(h-.052-end)));
   const cove=Math.exp(-((y-waist)**2)/.0022);
   return w-.025*t*t+.008*Math.sin(pi*t)-.0036*cove;
 }
 const shell=[], arches=[], mould=[];
 for(let z of cuts){
   const [,w,h,f]=profile(z), dz=Math.abs(Math.abs(z)-1.225), arch=dz<.369001?.342+Math.sqrt(Math.max(0,.369**2-dz**2)):z>1.58?.167:.122;
   const crown=Math.max(f,arch+.059),lower=z>=1.993?.435:Math.min(crown-.053,Math.max(arch+.003,.384));
   let row=[[0,h,z],[w*.32,h-.002,z],[w*.47,h-.005,z],[w*.58,h+.1*(crown-h)-.005,z],[w*.67,h+.35*(crown-h),z],
     [w*.75,crown-.024,z],[w*.81,crown-.008,z],[w*.876,crown,z],[w*.914,crown-.001,z],
     [w*.948,crown-.005,z],[w*.975,crown-.014,z],[w*.991,crown-.027,z],[w*.999,crown-.044,z],
     [w,crown-.052,z],[w-.001,lower+.52*(crown-.052-lower),z],[w-.004,lower,z],[w-.008,arch,z]];
   for(let i=13;i<=16;i++)row[i][0]=flank(z,row[i][1]);
   shell.push([...row.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...row]);
   arches.push([flank(z,arch),arch,z]);
   const waist=.411+.025*Math.min(1,Math.max(-1,z/1.17));
   if(arch<waist+.006&&z<=1.993)mould.push([flank(z,waist)+.003,waist,z]);
 }
 // Open the actual body shell for both side ducts, the tail extractor slots and the engine service aperture.
 // Each new panel uses the same boundary vertices as the hull to prevent silhouette leaks.
 const regions=[[-.84,.838],[1.629,1.993]];
 const hull=sheet(red,shell,root,(i,j,n)=>{
   const mid=(cuts[j-1]+cuts[j])*.5;
   return (mid>1.993&&(i===1||i===n-1||i>4&&i<n-4))||
     (regions.some(([a,b])=>mid>a&&mid<b)&&(i<=3||i>=n-3))||
     (mid>.61&&mid<1.891&&i>13&&i<=19)
 },true);
 // Smooth normals parametrically over the crown, independent of the nonuniform spacing at arches.
 // No interpolated shadow ripples from alternating long/short triangles near a ventilated panel.
 const axis=(p,q)=>new V(...q).sub(new V(...p)).normalize();
 function tangent(rows,j,i,di,dj){
   const p=rows[j][i],a=rows[j-dj]?.[i-di],b=rows[j+dj]?.[i+di];
   return (a?axis(a,p):new V()).add(b?axis(p,b):new V()).normalize()
 }
 function flankNormal(s,z,y){
   return new V(s,-(flank(z,y+.001)-flank(z,y-.001))*500,-(flank(z+.001,y)-flank(z-.001,y))*500).normalize()
 }
 for(let j=0;j<shell.length;j++)for(let i=0;i<shell[j].length;i++){
   const [x,y,z]=shell[j][i],edge=Math.min(i,shell[j].length-1-i);
   const normal=edge<=3?flankNormal(Math.sign(x),z,y):tangent(shell,j,i,0,1).cross(tangent(shell,j,i,1,0)).normalize();
   hull.geometry.attributes.normal.setXYZ(j*shell[j].length+i,normal.x,normal.y,normal.z);
 }
 const ductInterior=mat(0x310604,.45,.1);
 function insetPanel(s,region,openings){
   const [a,b]=regions[region],rows=shell.filter(row=>row[0][2]>=a&&row[0][2]<=b);
   const outer=rows.map(row=>[row[3][2],row[3][1]]).concat(rows.slice().reverse().map(row=>[row[0][2],row[0][1]]));
   const as2=arr=>arr.map(([z,y])=>new T.Vector2(z,y));
   const holes=openings.map(({path})=>as2(path));
   const faces=T.ShapeUtils.triangulateShape(as2(outer),holes);
   const points=outer.concat(...openings.map(o=>o.path));
   const vertex=([z,y],depth=0)=>{
     return [s*(flank(z,y)-depth),y,z]
   };
   // Subdivide the triangulation longitudinally so the door follows the flared rear fender.
   const positions=[],normals=[],uv=[];
   for(const f of faces){
     let poly=f.map(i=>points[i]);
     function emit(p){
       for(let k=2;k<p.length;k++)for(const v of (s>0?[p[0],p[k],p[k-1]]:[p[0],p[k-1],p[k]])){
         const [z,y]=v,x=vertex(v),normal=flankNormal(s,z,y);
         positions.push(...x);normals.push(...normal.toArray());uv.push(z,y);
       }
     }
     // Clip across both dimensions so the curved door does not flatten between cutouts.
     function splitAt(p,axis,split){
       const L=[],R=[];
       for(let k=0;k<p.length;k++){
         const v=p[k],w=p[(k+1)%p.length],a=v[axis]-split,b=w[axis]-split;
         if(a<=0)L.push(v);
         if(a>=0)R.push(v);
         if(a*b<0){const edge=[...v];edge[axis]=split;edge[1-axis]+=(w[1-axis]-v[1-axis])*a/(a-b);L.push(edge);R.push(edge)}
       }
       return [L,R]
     }
     function strip(q){
       if(q.length<3)return;
       for(let h=.205;h<.75&&q.length;h+=.065){
         const [bottom,top]=splitAt(q,1,h);emit(bottom);q=top;
       }
       emit(q)
     }
     for(let split=a+.053;split<b&&poly.length;split+=.053){
       const [left,right]=splitAt(poly,0,split);strip(left);poly=right;
     }
     strip(poly)
   }
   const panelGeo=new T.BufferGeometry();
   for(const [name,arr,size] of [['position',positions,3],['normal',normals,3],['uv',uv,2]])panelGeo.setAttribute(name,new T.Float32BufferAttribute(arr,size));
   add(panelGeo,red);
   // Thin return flanges seal the sub-millimetre gap where curved inset triangulation
   // meets larger, less subdivided faces beside the wheel arch.
   for(let z of [a,b]){
     const loft=shell[cuts.indexOf(z)].slice(0,4).reverse();
     const boundary=[];
     for(let i=1;i<loft.length;i++)for(let k=0;k<=8;k++){
       const [x0,y0]=loft[i-1],[x1,y1]=loft[i],t=k/8,y=y0+(y1-y0)*t;
       boundary.push([[s*Math.abs(x0+(x1-x0)*t),y,z],vertex([z,y])]);
     }
     sheet(red,boundary)
   }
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
   sheet(black,arches.filter(r=>r[2]<=1.993).map(([x,y,z])=>[[s*x,y,z],[s*.646,y-.007,z]]));
   sheet(black,arches.filter(r=>r[2]<=1.993).map(([x,y,z])=>[[s*.64,.132,z],[s*.64,y,z]]));
   for(let i=1;i<mould.length;i++)if(Math.abs(mould[i-1][2]-mould[i][2])<.7)line(black,[mould[i-1],mould[i]].map(mirror),.012);
   for(const axle of sides){
     const lip=[]; for(let i=0;i<=28;i++){const a=i*pi/28,z=1.225*axle+.369*Math.cos(a);const y=.342+.369*Math.sin(a);lip.push([s*flank(z,y),y,z])}
     line(red,lip,.007);line(rubber,lip.map(([x,y,z])=>[x-s*.013,y-.007,z]),.006);
     for(let j of sides){
       const z=axle*1.225+j*.369;
       line(red,[.164,.228,.28,.342].map(y=>[s*flank(z,y),y,z]),.006);
     }
   }
   sheet(red,[-.856,-.795,-.605,-.21,.24,.58,.796,.856].map(z=>{
     const w=flank(z,.187);
     return [[w-.047,.109],[w+.005,.109],[w+.012,.116],[w+.013,.164],[w+.008,.177],[w,.188],[w-.02,.19]].map(([x,y])=>[s*x,y,z])
   }),root,null,s<0);
   box(black,s*.861,.104,0,.128,.018,1.709);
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
      seam.push([s*(flank(z,y)+.001),y,z])
   }
   line(black,seam,.0021);
   const shut=cuts.filter(z=>z>=1.58&&z<2.12).map(z=>[s*profile(z)[1]*.887,profile(z)[3]+.001,z]);
   line(black,shut,.0023);
   const hoodSeam=cuts.filter(z=>z<=-1.029&&z>=-2.075).map(z=>{let [,w,h,f]=profile(z);return [s*.67*w,h+.35*(f-h)+.001,z]});
   line(black,hoodSeam,.002);
   disk(steel,s*.907,.765,2.139,.009,.004,root,8);
   rolled(black,s*flank(.226,.637),.637,.226,.018,.021,.104,.005);
   // Rear quarter fastener and operating button in a recessed base.
   const pin=disk(steel,s*(flank(.174,.638)+.012),.638,.174,.006,.004,root,12);pin.rotation.y=pi/2;pin.rotation.x=0;
   // Glasshouse sill, door glazing, sloping buttresses and pillars.
   const a=[s*.797,.687,-1.018],b=[s*.62,1.086,-.127],c=[s*.611,1.102,.533],d=[s*.794,.758,.751];
   quad(glass,a,b,c,d);line(red,[a,b,c,d,a],.018);line(rubber,[[s*.781,.693,-1.014],[s*.601,1.076,-.121],[s*.596,1.083,.524]],.024);line(black,[[s*.734,.715,-.556],[s*.67,.956,-.367]],.012);
   const buttress=[[.49,.611,1.1,.632,1.1,.752,.773],[.544,.612,1.099,.675,1.078,.781,.77],[.674,.617,1.074,.712,1.027,.812,.77],[.849,.627,1.035,.748,.98,.833,.784],[1.03,.635,.999,.768,.932,.853,.801],[1.3,.647,.942,.798,.886,.866,.813],[1.59,.665,.884,.838,.838,.887,.806],[1.94,.681,.804,.853,.802,.885,.793]];
   sheet(red,buttress.map(([z,x,y,mx,my,tx,ty])=>[[x,y-.014],[x+.003,y],[x+.017,y+.003],[mx,my],[tx-.022,ty+.027],[tx,ty-.006],[tx,ty-.032]].map(([u,v])=>[s*u,v,z])),root,null,s>0);
   quad(dark,[s*.682,1.028,.662],[s*.714,.966,.957],[s*.82,.806,1.063],[s*.785,.78,.8]);
   seg(red,[s*.796,.706,-.687],[s*.955,.836,-.649],.023);
   seg(black,[s*.792,.702,-.691],[s*.815,.722,-.686],.03);
   const mirrorBody=rolled(red,s*.985,.84,-.652,.192,.112,.147,.039);
   const mirrorGlass=rolled(dark,s*.985,.841,-.582,.163,.082,.012,.006);
 }
 // Deep front air exit, recessed driving lamps and two paneled pop-up headlight doors.
 rolled(red,0,.266,-2.151,1.622,.25,.122,.022);
 rolled(black,0,.12,-2.108,1.713,.046,.244,.016);
 rolled(black,0,.257,-2.206,1.035,.169,.025,.012);
 for(let i=-14;i<=14;i++)box(rubber,i*.034,.254,-2.221,.003,.149,.009);
 for(let i=-3;i<=3;i++)box(rubber,0,.252+i*.022,-2.225,1.008,.003,.005);
 const mouth=add(new T.PlaneGeometry(1.015,.159),mesh,0,.253,-2.229);mouth.rotation.y=pi;
 line(black,[[-.858,.388,-2.172],[-.785,.386,-2.209],[-.69,.384,-2.215],[0,.382,-2.218],[.69,.384,-2.215],[.785,.386,-2.209],[.858,.388,-2.172]],.01);
 const lampLens=paint(256,144,c=>{
   const grad=c.createLinearGradient(0,0,0,144);grad.addColorStop(0,'#273238');grad.addColorStop(.24,'#93a1af');
   grad.addColorStop(.51,'#44494b');grad.addColorStop(.71,'#f0f4ed');grad.addColorStop(1,'#7c7972');
   c.fillStyle=grad;c.fillRect(0,0,256,144);
   for(const x of [63,191]){
     const orb=c.createRadialGradient(x,72,0,x,72,62);orb.addColorStop(0,'#eee3bf');orb.addColorStop(.22,'#504e48');
     orb.addColorStop(.5,'#c6cccc');orb.addColorStop(.82,'#949da1');orb.addColorStop(1,'#292c30');
     c.fillStyle=orb;c.beginPath();c.arc(x,72,62,0,pi*2);c.fill();
   }
   for(let i=0;i<42;i++){c.fillStyle='rgba(38,42,46,.41)';c.fillRect(i*6,0,1.6,144);c.fillStyle='rgba(235,235,226,.49)';c.fillRect(i*6+3,0,1,144)}
   for(let i=0;i<12;i++){c.fillStyle='rgba(27,32,37,.51)';c.fillRect(0,i*12,256,1)}
 },lamp);
 lampLens.roughness=.14;lampLens.metalness=.32;
 // Interpolate directly on the fender loft instead of hovering a flat quad above it.
 function hoodPoint(s,z,u,rise){
   let j=1;while(j<shell.length-1&&cuts[j]<z)j++;
   function at(row){
     const x=profile(z)[1]*u;
     let i=17;while(i<32&&row[i][0]<x)i++;
     const a=row[i-1],b=row[i];
     return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
   }
   const y=at(shell[j-1]),t=(z-cuts[j-1])/(cuts[j]-cuts[j-1]);
   return [s*profile(z)[1]*u,y+t*(at(shell[j])-y)+rise,z]
 }
 for(let s of sides){
   rolled(black,s*.655,.258,-2.209,.244,.125,.023,.011);
   const cover=add(new T.PlaneGeometry(.184,.098),lampLens,s*.633,.258,-2.223);
   cover.rotation.y=pi;
   box(amber,s*.748,.257,-2.221,.036,.096,.008);
   for(let j=0;j<4;j++)box(rubber,s*(.733+j*.008),.257,-2.226,.002,.091,.002);
   for(let [z0,z1,lo,hi,m] of [[-2.067,-1.884,.655,.93,lampLens],[-1.842,-1.58,.665,.921,red],[-1.705,-1.504,.225,.376,black]]){
     const patch=(inset,height)=>Array.from({length:6},(_,j)=>{
       const z=z0+inset+j*(z1-z0-inset*2)/5;
       return Array.from({length:8},(_,i)=>hoodPoint(s,z,lo+inset+i*(hi-lo-inset*2)/7,height))
     });
     sheet(black,patch(0,.0022),root,null,s>0);
     if(m!==black)sheet(m,patch(.006,.0038),root,null,s>0)
   }
 }
 // Green-black laminated windshield with curved upper edge.
 const span=Array.from({length:19},(_,i)=>i/9-1), wind=(f,u)=>[(.797-.177*f)*u,.687+.399*f+.031*(1-u*u),-1.018+.891*f-.073*(1-u*u)];
 const windscreen=glass.clone();windscreen.side=T.FrontSide;windscreen.opacity=.41;
 sheet(windscreen,[1,.68,.32,0].map(f=>span.map(u=>wind(f,u))));
 line(black,span.map(u=>wind(.014,u)),.014);
 // Parallel blades following the curved windscreen, pivot and offset linkage.
 const blade=Array.from({length:15},(_,i)=>wind(.031+.025*i/14,-.662+i*.063));
 line(rubber,blade,.0054);line(black,blade.map(([x,y,z])=>[x,y+.005,z-.006]),.0025);
 seg(black,wind(.008,.362),wind(.046,-.17),.005);
 seg(rubber,wind(.012,.351),wind(.035,-.037),.003);
 disk(steel,...wind(.038,-.15),.006,.004,root,10);
 sheet(red,[[-.127,1.086],[-.056,1.111],[.078,1.119],[.416,1.121],[.533,1.102]].map(([z,y])=>span.map(u=>[u*.62,y+.029*(1-u*u),z-(z<0?.073:0)*(1-u*u)])),root,null,true);
 const deck=(f,u)=>[(.611+.07*f)*u,1.102-.297*f+.034*(1-u*u),.533+1.408*f-.014*(1-u*u)*Math.sin(pi*f)];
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
   sheet(black,[.624,1.162,1.58,1.88].map(z=>[[side*.558,.58,z],[side*.558,.972-(z-.624)*.16,z],[side*.595,.972-(z-.624)*.16,z]]));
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
 const hatch=mat(0x384b5b,.048,.56,{transparent:true,opacity:.32,depthWrite:false,envMapIntensity:1.39});
 // Grazing viewing angles carry more reflected environment light on the clear polycarbonate.
 for(const m of [glass,hatch,windscreen]){
   m.forceSinglePass=true;
   m.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
       float grazing=pow(1.0-clamp(abs(dot(normalize(vViewPosition),normal)),0.0,1.0),4.0);
       diffuseColor.a=mix(diffuseColor.a,.91,grazing);
       #include <opaque_fragment>`)
   }
 }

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
     [.743,.924,1.526,2.119,.044],[.792,.896,1.548,2.118,.065],[.806,.897,1.571,2.117,.056],
     [.818,.903,1.587,2.117,.048],[.828,.907,1.607,2.116,.04],
     [.856,.9,1.633,2.113,.034],[.94,.879,1.725,2.103,.028],[1.016,.852,1.793,2.094,.026],[1.06,.83,1.826,2.09,.027],
     [1.084,.817,1.843,2.087,.03],[1.099,.803,1.855,2.084,.033],[1.113,.790,1.87,2.079,.035],[1.121,.779,1.886,2.066,.035]];
   sheet(red,ribs.map(([y,x,a,b,w])=>[[x-w+.011,a],[x+w-.011,a],[x+w,a+.01],[x+w,b-.013],
       [x+w-.007,b-.003],[x+w-.019,b],[x-w+.009,b],[x-w,b-.012],[x-w,a+.013],[x-w+.011,a]]
       .map(([xx,z])=>[side*xx,y,z])),root,null,side<0);
   sheet(red,ribs.slice(-2).map(([y,x,a,b,w],i)=>[[side*(x-w),1.123,a],[side*(x+w),1.123,a]].map(v=>[v[0],v[1],i?b:a])));

 }
 const foil=[[1.864,1.093],[1.869,1.104],[1.883,1.113],[1.961,1.12],[2.06,1.121],[2.079,1.117],[2.081,1.108],[2.073,1.101],[2.057,1.096],[1.972,1.086],[1.895,1.083],[1.873,1.086],[1.864,1.093]];
 sheet(red,[-.794,-.750,-.58,-.28,0,.28,.58,.75,.794].map(x=>foil.map(([z,y])=>[x,y+.006*(1-x*x/.64),z])),root,null,true);
 // A pressed lower valance with real curvature along both axes. The lower return
 // meets a continuous floor, not an open slot through which the road can be seen.
 const rearBow=x=>-.016*x*x;
 const centreStations=[[0,.19],[.111,.19],[.144,.195],[.164,.211],[.175,.242],[.199,.259],[.27,.261],
   [.441,.259],[.569,.255],[.592,.248],[.606,.224],[.619,.183],[.637,.167],[.666,.163],[.813,.166]];
 const returnStations=[[.862,.167,2.141],[.886,.167,2.137],[.911,.167,2.13],[.935,.167,2.119],[.953,.167,2.101],
   [.965,.167,2.078],[.972,.167,2.048],[.974,.167,2.021],[flank(1.993,.413),.167,1.993]];
 const fascia=[...centreStations.map(([x,h])=>[x,h,2.153+rearBow(x)]),...returnStations];
 const sill=[...fascia.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...fascia];
 sheet(red,sill.map(([x,y,z],i)=>{
   const a=sill[Math.max(0,i-1)],b=sill[Math.min(i+1,sill.length-1)];
   const len=Math.hypot(b[0]-a[0],b[2]-a[2]),nx=(a[2]-b[2])/len,nz=(b[0]-a[0])/len;
   const turn=T.MathUtils.smoothstep(Math.abs(x),.89,.978);
   return [[.103,y+.028],[.056,y+.003],[.033,y+.003],[.017,y+.009],[.009,y+.016],[.004,y+.026],
     [.001,y+.043],[0,.324],[.002,.37],[.006,.396],[.01,.413],[.017,.422],[.029,.426],[.056,.428],[.077,.418]]
   .map(([d,h])=>{
     const correction=turn*(flank(1.993,h)-flank(1.993,.413));
     const roll=d*(1-turn*.68);
     return [x+Math.sign(x)*correction-nx*roll,h,z-nz*roll]
   })
 }),root,null,true);
 for(const s of sides){
   sheet(black,[[1.12,.112],[1.533,.117],[1.726,.137],[1.941,.172],[2.046,.212]].map(([z,h])=>
    [[s*.002,h,z],[s*.171,h-.012,z],[s*.404,h+.004,z],[s*.63,h+.009,z]]));
   for(const x of [.204,.546])sheet(black,[[1.457,.123],[1.742,.14],[2.025,.21]].map(([z,h])=>
    [[s*x,h,z],[s*x,h-.027,z],[s*(x+.008),h-.026,z],[s*(x+.008),h+.009,z]]));
   // Return the moulding around the soft corners of the tail.
   const knots=[[.887,2.134],[.913,2.127],[.944,2.115],[.962,2.082],[.974,2.042],[flank(1.993,.435),1.993]];
   sheet(red,knots.map(([x,z])=>[[s*x,.435,z],[s*x,.52,z-.002],[s*x,.66,z-.01],[s*x*.997,.744,z-.019],[s*x*.97,.787,z-.03]]),root,null,s<0);
   line(black,knots.map(([x,z])=>[s*x,.435,z+.006]),.009);
   sheet(red,[[.873,2.107],[.936,2.076],[.965,2.039],[.979,1.995]].map(([x,z])=>
    [[s*x,.436,z],[s*(x-.008),.408,z-.006],[s*(x-.018),.39,z-.022]]),root,null,s>0);
   // Close the lower diffuser tunnel behind the shadowed fascia return.
   sheet(black,[[1.947,.134],[2.023,.143],[2.054,.17]].map(([z,h])=>[[s*.632,h,z],[s*.91,h+.022,z]]));
 }
 // Round the corners of a stamped fascia flange/insert in the XY plane.
 function surround(x,y,z,sections,m){
   const loops=sections.map(([w,h,r,depth])=>{
     const path=[];
     for(let i=0;i<4;i++){
       const sx=i===0||i===3?1:-1,sy=i<2?1:-1;
       for(let j=0;j<=4;j++){
         const a=(i+j*.25)*pi*.5;
         path.push([x+sx*(w/2-r)+Math.cos(a)*r,y+sy*(h/2-r)+Math.sin(a)*r,z+depth]);
       }
     }
     return path.concat([path[0]])
   });
   sheet(m,loops)
 }
 // The tail grille is open over the actual crossmembers, muffler and engine framework.
 box(black,0,.62,1.972,1.815,.314,.022);
 box(black,0,.483,2.043,1.81,.02,.144);
 box(black,0,.757,2.043,1.81,.018,.144);
 for(const s of sides){
   box(black,s*.71,.618,2.032,.431,.283,.081);
   seg(aluminium,[s*.532,.743,2.051],[s*.295,.47,2.071],.019);
   seg(steel,[s*.491,.715,2.032],[s*.168,.498,1.989],.009);
   seg(black,[s*.34,.742,2.049],[s*.107,.509,2.042],.016);
 }
 const silencer=add(new T.CylinderGeometry(.062,.062,.879,28),steel,0,.505,2.036);
 silencer.rotation.z=pi/2;
 for(const x of [-.358,-.191,.191,.358])ring(steel,x,.505,2.036,.063,.003,root,22).rotation.y=pi/2;
 surround(0,.618,2.12,[[1.835,.35,.046,-.058],[1.834,.345,.045,-.012],[1.82,.338,.041,.012],[1.804,.325,.038,.018],
   [1.785,.308,.034,.018],[1.771,.294,.032,.013],[1.757,.286,.032,.007],[1.751,.285,.032,-.012]],red);
 surround(0,.618,2.118,[[1.768,.299,.034,.008],[1.755,.284,.033,.01],[1.747,.274,.031,.006],[1.739,.272,.03,-.007]],rubber);
 add(new T.PlaneGeometry(1.746,.28),mesh,0,.618,2.119);
 for(const y of [.487,.748])for(const x of [-.837,-.405,0,.405,.837])disk(steel,x,y,2.125,.0044,.004,root,8);
 rolled(red,0,.449,2.095,1.829,.043,.079,.008);
 rolled(black,0,.434,2.138,1.813,.017,.02,.006);
 // The stamped strip and alloy badge sit above the grille, on a thin curved horizontal rail.
 sheet(red,[-.919,-.894,-.782,-.567,-.302,0,.302,.567,.782,.894,.919].map(x=>{
   const k=Math.abs(x),d=.017*Math.min(1,k*k)+Math.max(0,k-.846)*.28;
   return [[1.937,.785],[1.978,.797],[2.068,.804],[2.113,.801],[2.127,.796],[2.135,.787],[2.137,.771],[2.132,.763],
     [2.106,.758],[2.03,.758]].map(([z,y])=>[x,y+.009*k*k,z-d])
 }));
 // Generic show plate; no road registration or private marking.
 const tag=paint(640,150,c=>{
   const grad=c.createLinearGradient(0,0,22,150);grad.addColorStop(0,'#ffc14a');grad.addColorStop(.54,'#ffb420');grad.addColorStop(1,'#e4951a');
   c.fillStyle=grad;c.fillRect(0,0,640,150);c.lineWidth=3;c.strokeStyle='#64380a';c.strokeRect(5,5,630,140);
   // A condensed, stamped display alphabet so the plate is identical across browsers.
   c.lineJoin='round';c.lineCap='square';c.lineWidth=15;
   for(const [off,color] of [[3,'#ffd278'],[0,'#141213']]){
     c.strokeStyle=color;
     for(const [i,glyph] of [...'R40 RSS'].entries()){
       c.save();c.translate(56+80*i+off,30+off);c.beginPath();
       if(glyph==='R'){
         c.moveTo(0,90);c.lineTo(0,0);c.lineTo(32,0);c.bezierCurveTo(56,0,56,45,32,45);
         c.lineTo(0,45);c.moveTo(22,45);c.lineTo(51,90)
       }else if(glyph==='4'){
         c.moveTo(43,90);c.lineTo(43,0);c.lineTo(0,61);c.lineTo(55,61)
       }else if(glyph==='0'){
         c.moveTo(0,18);c.bezierCurveTo(0,-6,51,-6,51,18);c.lineTo(51,72);
         c.bezierCurveTo(51,96,0,96,0,72);c.closePath()
       }else if(glyph==='S'){
         c.moveTo(47,8);c.bezierCurveTo(27,-9,0,0,0,21);c.bezierCurveTo(0,49,51,39,51,68);
         c.bezierCurveTo(51,93,23,98,1,81)
       }
       c.stroke();c.restore()
     }
   }
 },gold);
 rolled(black,0,.614,2.132,.549,.145,.036,.009);
 box(tag,0,.614,2.153,.525,.124,.005);
 const script=paint(384,52,c=>{c.fillStyle='#780609';c.fillRect(0,0,384,52);c.fillStyle='#ebebdd';c.textAlign='center';c.font='bold 44px serif';c.fillText('R O S S O',192,43)},steel);
 box(script,0,.782,2.14,.219,.028,.004);
 const reflector=paint(256,96,c=>{
   c.fillStyle='#53010a';c.fillRect(0,0,256,96);
   for(let j=0;j<12;j++)for(let i=0;i<32;i++){
     const x=i*8,y=j*8;
     c.fillStyle=i%3?'#b20710':'#ec2b26';c.fillRect(x+1,y+1,6,6);
     c.fillStyle='#fa674f';c.fillRect(x+1,y+1,3,1)
   }
 },mat(0x8a060c,.215,.2));
 reflector.roughness=.195;reflector.metalness=.24;
 for(let s of sides){
   disk(steel,s*.24,.617,2.157,.005,.005,root,8);
   const x=s*.749,z=2.154+rearBow(x);
   rolled(black,x,.308,z,.159,.076,.013,.006);
   box(reflector,x,.308,z+.009,.139,.057,.007);
   rolled(black,s*.901,.484,2.139,.023,.102,.017,.004);
   disk(steel,s*.901,.474,2.151,.006,.004,root,8)
 }
 // Textured reflector facets under the smooth curved outer lens. The original
 // brakeLights material remains the emissive surface driven by the race state.
 const smoked=mat(0x300609,.19,.36),orangeRim=mat(0x562203,.2,.33);
 function opticalMap(m,tint){
   const lens=paint(256,256,c=>{
     const image=c.createImageData(256,256),p=image.data;
     for(let y=0;y<256;y++)for(let x=0;x<256;x++){
       const i=(y*256+x)*4,u=(x-127.5)/128,v=(y-127.5)/128,d=Math.hypot(u,v);
       const phase=(Math.atan2(v,u)+pi)*32,flute=.5+.5*Math.cos(d*129);
       const facet=(.67+.33*Math.abs(Math.cos(phase)))*(.52+.48*flute);
       const glint=Math.max(0,1-((u+.31)**2/.65+(v-.47)**2/.18))**2;
       const centre=1-Math.min(1,d/.37),rim=1-Math.min(1,Math.max(0,(d-.84)*6));
       const brightness=(.27+.62*facet+.29*glint+.29*centre+.17*v)*(.31+.69*rim);
       for(let k=0;k<3;k++)p[i+k]=tint[k]*brightness+24*glint*facet;
       p[i+3]=255
     }
     c.putImageData(image,0,0)
   },m);
   if(lens.map){
     m.map=lens.map;m.color.setHex(0xffffff);m.emissiveMap=lens.map;
     m.bumpMap=lens.map;m.bumpScale=.0011;
   }
   m.roughness=.28;m.metalness=.08;
 }
 opticalMap(brakeLights,[204,7,14]);opticalMap(amber,[235,93,14]);
 const cap=mat(0x607992,.075,.044,{transparent:true,opacity:.09,envMapIntensity:1.07,side:T.FrontSide,depthWrite:false});
 // Clear lens: use a transparent dielectric interface, not a white plate.
 // Fresnel and light glints remain additive above the coloured inner reflector.
 cap.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     float fresnel=pow(1.0-clamp(dot(normalize(vViewPosition),normal),0.0,1.0),3.);
     diffuseColor.a=clamp(.044+.34*fresnel+max(max(totalSpecular.r,totalSpecular.g),totalSpecular.b)*.78,.044,.84);
     outgoingLight=totalSpecular/max(.16,diffuseColor.a)+totalDiffuse*.13;
     #include <opaque_fragment>`)
 };
 const reverseLight=paint(128,128,c=>{
   const gradient=c.createLinearGradient(0,0,25,128);gradient.addColorStop(0,'#988d7f');gradient.addColorStop(1,'#d2c6b4');
   c.fillStyle=gradient;c.fillRect(0,0,128,128);
   for(let i=0;i<16;i++){
     c.fillStyle='#f1e3cf';c.fillRect(i*8,0,2,128);c.fillStyle='#9d9081';c.fillRect(i*8+5,0,2,128)
   }
 },steel);
 for(let s of sides){
   for(let j of [0,1]){
     const x=s*(j?.743:.551), y=.62,lens=j?amber:brakeLights,bezel=j?orangeRim:smoked;
     disk(black,x,y,2.124,.103,.042);ring(rubber,x,y,2.145,.096,.008,root,36);
     disk(bezel,x,y,2.158,.089,.026);ring(bezel,x,y,2.172,.084,.005,root,36);
     const profile=[[.0001,.018],[.026,.017],[.034,.014],[.039,.017],[.045,.015],[.071,.012],[.078,.009],[.084,.002],[.084,-.004]];
     const lensGeo=new T.LatheGeometry(profile.map(a=>new T.Vector2(...a)),40);
     const attrs=lensGeo.attributes;
     for(let i=0;i<attrs.position.count;i++)attrs.uv.setXY(i,attrs.position.getX(i)/.168+.5,.5-attrs.position.getZ(i)/.168);
     const lensMesh=add(lensGeo,lens,x,y,2.172);lensMesh.rotation.x=pi/2;
     if(j)add(new T.CircleGeometry(.033,28),reverseLight,x,y,2.191);
     ring(bezel,x,y,2.19,.033,.0016,root,32);
     for(const offset of [-.06,.06])disk(rim,x+offset,y,2.187,.0026,.0028,root,8);
     const cover=add(new T.SphereGeometry(1,24,8,0,pi*2,0,pi/2),cap,x,y,2.173);
     cover.rotation.x=pi*.5;cover.scale.set(.086,.021,.086)
   }
 }
 // Oval heat shield, soot-dark barrels and bright thin rolled exhaust tips.
 surround(0,.25,2.151,[[.319,.144,.067,-.016],[.316,.139,.064,.004],[.303,.129,.061,.006],[.295,.118,.054,-.003]],aluminium);
 const throat=mat(0x030406,.8,.1);
 add(new T.PlaneGeometry(.203,.11),throat,0,.25,2.161);
 for(let side of sides)disk(throat,side*.095,.25,2.16,.057,.006,root,24);
 for(let x of [-.089,0,.089]){
   const radius=x?.046:.032;
   const pipe=add(new T.CylinderGeometry(radius,radius-.009,.131,28,1,true),steel,x,.25,2.14);
   pipe.rotation.x=pi/2;
   const bore=add(new T.CylinderGeometry(radius-.003,radius-.008,.074,28,1,true),throat,x,.25,2.166);
   bore.rotation.x=pi/2;
   disk(throat,x,.25,2.17,radius-.004,.005);ring(steel,x,.25,2.205,radius-.002,.0019,root,32);
 }
 // Fine shoulder sipes on the embedded tread map. The geometric main channels
 // remain legible at chase distance without thousands of extra tread blocks.
 const tread=mat(0x15171a,.81,.009),machined=mat(0xc7cbd0,.146,.83,{envMapIntensity:1.42});
 const sidewall=paint(1024,128,c=>{
   c.fillStyle='#22242a';c.fillRect(0,0,1024,128);
   for(let i=0;i<211;i++){
     c.fillStyle=i%6?'#303136':'#27282d';c.fillRect(i*4.88,6,1.4,26)
   }
   c.fillStyle='#33353a';c.fillRect(0,34,1024,2);c.fillRect(0,91,1024,2);
   c.textAlign='center';c.font='bold 35px sans-serif';c.fillStyle='#393b40';c.fillText('C O R S A',222,77);c.fillText('Z R  1 7',731,77);
   c.fillStyle='#17181b';c.fillRect(0,100,1024,3);c.fillRect(0,110,1024,2);
   for(let i=0;i<122;i++){c.fillStyle='#393939';c.fillRect(i*8.4,105,2.2,4.6)}
 },rubber);
 if(sidewall.map){sidewall.bumpMap=sidewall.map;sidewall.bumpScale=.0013;sidewall.roughness=.79;sidewall.metalness=0}
 if(typeof document!=='undefined'){
   const treadMap=paint(1024,256,c=>{
     c.fillStyle='#c6c6c6';c.fillRect(0,0,1024,256);c.lineWidth=2.9;c.strokeStyle='#151515';
     for(let i=-1;i<=64;i++)for(let s of sides){
       c.beginPath();c.moveTo(i*16,128+s*13);c.lineTo(i*16+8,128+s*60);c.lineTo(i*16+10,128+s*90);c.stroke()
     }
   },rubber).map;
   if(treadMap){treadMap.colorSpace=T.NoColorSpace;tread.bumpMap=treadMap;tread.bumpScale=.0026}
 }
 // Widened rear tyres with a stepped shoulder and deep-dish five-spoke centres.
 for(let front of [true,false])for(let s of sides){
   const steer=new T.Group(),spin=new T.Group(),wheel=new T.Group();
   const r=front?.323:.345,w=front?.244:.348;
   steer.position.set(s*(front?.81:.804),r,front?-1.225:1.225);root.add(steer);steer.add(spin);spin.add(wheel);wheel.rotation.y=s*pi/2;
   wheels.push({steer,spin,front,radius:r});
   const outline=[[.213,-w/2],[r-.039,-w/2],[r-.009,-w/2+.012],[r,-w/2+.031],[r,w/2-.031],[r-.006,w/2-.016],[r-.016,w/2-.007],[r-.028,w/2-.001],[r-.051,w/2+.004],[.254,w/2+.003],[.224,w/2],[.213,w/2-.012],[.213,-w/2]];
   for(const u of [.26,.09,-.09,-.26])outline.splice(4,0,[r,w*u-.006],[r-.005,w*u-.003],[r-.005,w*u+.003],[r,w*u+.006]);
   let tyre=add(new T.LatheGeometry(outline.map(a=>new T.Vector2(...a)),44),tread,0,0,0,wheel);tyre.rotation.x=pi/2;
   let face=w/2-.008;
   const moulded=[[r-.026,w/2+.002],[r-.041,w/2+.006],[r-.068,w/2+.008],[.248,w/2+.005],[.227,w/2+.002],[.215,w/2-.003]];
   // Reverse because UVs run from the shoulder towards the bead.
   const lettering=add(new T.LatheGeometry(moulded.map(a=>new T.Vector2(...a)),44),sidewall,0,0,0,wheel);
   lettering.rotation.x=pi/2;
   // Rotor stays on the wheel; the fixed caliper belongs to the steering knuckle.
   const caliper=box(crinkle,s*(face-.063),.004,front?.132:-.132,.05,.158,.062,steer);
   caliper.rotation.x=front?.11:-.11;
   for(let radius of [.236,r-.042])ring(rubber,0,0,face+.014,radius,.0018,wheel,36);
   disk(black,0,0,face-.117,.219,.04,wheel);
   disk(steel,0,0,face-.082,.168,.022,wheel);
   for(let i=0;i<20;i++)add(new T.CircleGeometry(.005,6),black,.142*Math.cos(i*pi/10),.142*Math.sin(i*pi/10),face-.0675,wheel);
   const flange=[[.211,face-.053],[.216,face-.033],[.221,face+.001],[.225,face+.008],[.223,face+.011],[.216,face+.012],[.211,face+.006],[.207,face-.007],[.199,face-.027],[.198,face-.029]];
   const lip=add(new T.LatheGeometry(flange.map(a=>new T.Vector2(...a)),44),machined,0,0,0,wheel);lip.rotation.x=pi/2;
   ring(rim,0,0,face-.026,.196,.006,wheel,36);
   let barrel=add(new T.CylinderGeometry(.213,.213,.101,40,1,true),rim,0,0,face-.052,wheel);barrel.rotation.x=pi/2;
   for(let i=0;i<5;i++){
     let a=i*pi*.4;
     const spokeProfile=[[.036,.038,-.004],[.057,.036,-.003],[.09,.027,-.005],[.144,.024,-.015],[.178,.028,-.025],[.201,.042,-.036]];
     let spoke=sheet(rim,spokeProfile.map(([v,w,z])=>[[-w,v,face+z-.022],[-w,v,face+z-.004],[-w+.004,v,face+z],[w-.004,v,face+z],[w,v,face+z-.004],[w,v,face+z-.022],[-w,v,face+z-.022]]),wheel);
     spoke.rotation.z=-a;
     for(let k=0;k<4;k++)disk(machined,.195*Math.sin(a+k*pi/10),.195*Math.cos(a+k*pi/10),face-.02,.0043,.008,wheel,6);
     disk(steel,.046*Math.sin(a),.046*Math.cos(a),face+.004,.007,.013,wheel,6);
   }
   disk(rim,0,0,face-.022,.064,.045,wheel);disk(steel,0,0,face+.003,.036,.015,wheel,6);
   disk(black,0,0,face+.012,.023,.005,wheel,24);disk(gold,0,0,face+.015,.018,.003,wheel,24)
 }
 // Black woven dash, bucket seats and analogue instrumentation.
 for(let s of sides){
   rolled(seat,s*.365,.598,.33,.438,.654,.117,.047).rotation.x=.2;
   rolled(seat,s*.365,.917,.403,.287,.222,.101,.046).rotation.x=.2;
   for(let side of sides){
     rolled(seat,s*.365+side*.192,.588,.279,.084,.438,.185,.035).rotation.x=.202;
     rolled(black,s*.365+side*.077,.828,.32,.077,.034,.063,.014).rotation.x=.2;
   }
   for(let i of sides)box(black,s*.365+i*.105,.67,.28,.055,.498,.032).rotation.x=.2
 }
 // Driver's binnacle sits forward of the steering column, not coplanar with the rim.
 const dashShape=[[-.825,.632],[-.806,.735],[-.756,.766],[-.675,.778],[-.651,.799],
   [-.633,.841],[-.597,.855],[-.515,.86],[-.358,.863],[-.216,.86],[-.119,.854],[-.087,.84],
   [-.07,.796],[-.048,.771],[.084,.767],[.487,.768],[.699,.756],[.779,.739],[.817,.681]];
 const arc=new T.CatmullRomCurve3(dashShape.map(([x,y])=>new V(x,y,0)));
 const dashRows=arc.getPoints(64).map(({x,y})=>{
   const z=-.656-.062*x*x;
   return [[x,.671,-1.047+.147*x*x],[x,.701,-.931+.11*x*x],[x,.716,-.876+.081*x*x],
     [x,y-.016,z-.111],[x,y,z-.067],[x,y+.002,z-.011],[x,y-.004,z],[x,y-.018,z+.001],
     [x,y-.027,z-.012],[x,.626,z-.03],[x,.586,z-.059]]
 });
 sheet(leather,dashRows);
 // Continuous dash top across the base of the windshield, a pair of demister
 // grilles and the stitched fascia lip follow the same sweep as the shroud.
 sheet(leather,span.map(u=>[[.799*u,.707+.014*(1-u*u),-1.075+.122*u*u],
    [.811*u,.736+.009*(1-u*u),-.952+.088*u*u],[.802*u,.742,-.827+.05*u*u],
    [.801*u,.729,-.779+.055*u*u]]));
 for(const s of sides)for(let j=0;j<4;j++){
   const z=-.92+j*.011;
   line(black,[.124,.232,.402,.501,.596].map(x=>[s*x,.748,z+.127*x*x]),.0027)
 }
 const piping=mat(0x817b70,.88);
 const lip=new T.CatmullRomCurve3(dashRows.map(row=>new V(...row[6]).add(new V(0,.006,.0017))));
 for(let i=0;i<164;i++)seg(piping,lip.getPointAt(i/164).toArray(),lip.getPointAt((i+.61)/164).toArray(),.0006);

 // Matte inner door caps and footwell hide the exterior shell beneath the instruments.
 sheet(black,[[-.784,.715],[-.652,.711],[-.279,.715],[-.132,.719],[.07,.729]].map(([z,h])=>[[-.746,h,z],[.746,h,z]]));
 for(const s of sides){
   sheet(leather,[[s*.78,.734,-.921],[s*.805,.733,-.613],[s*.829,.755,-.23],[s*.829,.767,.35]].map(([x,y,z])=>[[x,y-.131,z],[x,y,z],[x-s*.04,y,z],[x-s*.07,y-.02,z],[x-s*.07,y-.131,z]]));
 }
 line(rubber,dashRows.map(row=>row[6]),.0043);
 line(steel,dashRows.filter(row=>row[7][0]>.04).map(row=>row[7]),.00115);
 const cluster=[[-.638,.705],[-.633,.808],[-.609,.831],[-.567,.841],[-.352,.845],[-.126,.839],[-.102,.819],[-.092,.704]];
 const pocket=mat(0x101012,.69,.11);
 sheet(pocket,cluster.map(([x,y])=>[[x,.652,-.654],[x,y,-.655]]));
 for(let x of [-.615,-.113])for(let y of [.689,.799]){
   disk(steel,x,y,-.646,.004,.004,root,8);box(black,x,y,-.642,.006,.001,.002)
 }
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
 const needleFinish=mat(0xfe6a1c,.32,.16,{emissive:0xd44010,emissiveIntensity:.53});
 const rimDark=mat(0x292b2d,.255,.52);
 const legends=['bar','rpm × 1000','km/h','°C'];
 const ranges=[10,10,360,140], divisions=[5,10,9,7];
 for(let i=0;i<4;i++){
   const x=[-.554,-.424,-.264,-.145][i],r=[.044,.073,.066,.034][i];
   const gauge=paint(384,384,c=>{
     const radial=c.createRadialGradient(184,212,9,192,192,192);
     radial.addColorStop(0,'#252527');radial.addColorStop(.79,'#111215');radial.addColorStop(1,'#030405');
     c.fillStyle=radial;c.fillRect(0,0,384,384);
     c.textAlign='center';c.textBaseline='middle';c.font=i===2?'bold 23px sans-serif':'bold 31px sans-serif';
     const count=divisions[i]*5;
     for(let k=0;k<=count;k++){
       const a=-2.35+k*4.7/count;
       const warning=i===1&&k>=39||i===3&&k>=29||i===0&&k<3;
       c.fillStyle=warning?'#ff4a27':'#f9ecd2';
       const long=k%5===0;
       c.save();c.translate(192,192);c.rotate(a);c.fillRect(long?-2.6:-1.5,-174,long?5.2:3,long?19:9);c.restore();
       if(long)c.fillText(String(Math.round(k*ranges[i]/count)),192+128*Math.sin(a),192-128*Math.cos(a))
     }
     c.fillStyle='#e7cfad';c.font='bold 18px sans-serif';c.fillText(legends[i],192,260);
     if(i===1){
       c.strokeStyle='#bc2215';c.lineWidth=5;c.beginPath();c.arc(192,192,179,1.27-pi*.5,2.35-pi*.5);c.stroke()
     }
   },black);
   if(gauge.map){
     gauge.emissiveMap=gauge.map;gauge.emissive.setHex(0xffecd4);gauge.emissiveIntensity=.42;
     gauge.roughness=.68;gauge.metalness=.04
   }
   disk(rimDark,x,.758,-.65,r+.006,.019,root,40);
   add(new T.CircleGeometry(r,40),gauge,x,.758,-.638);
   ring(rimDark,x,.758,-.638,r+.001,.0048,root,48);ring(steel,x,.758,-.635,r-.003,.0009,root,48);
   const needle=new T.Group();needle.position.set(x,.758,-.633);root.add(needle);needles.push(needle);
   sheet(needleFinish,[[[-.002,-r*.16,0],[.002,-r*.16,0]],[[-.001,r*.83,0],[.001,r*.83,0]]],needle);
   disk(black,0,0,.001,.0067,.004,needle,18);
   disk(steel,0,0,.003,.0024,.002,needle,12);
   const cover=add(new T.SphereGeometry(1,24,6,0,pi*2,0,pi/2),cap,x,.758,-.628);
   cover.rotation.x=pi/2;cover.scale.set(r,.0028,r)
 }
 const steeringWheel=new T.Group();steeringWheel.position.set(-.36,.773,-.51);root.add(steeringWheel);
 // Moulded leather rim with a real wrap-around centre stripe and waxed cross-stitch.
 const grip=leather.clone();grip.color.setHex(0x252528);grip.roughness=.67;grip.bumpScale=.0011;
 const garnet=leather.clone(),cloth=mat(0xb9b7ac,.78);
 garnet.color.setHex(0x8b151b);garnet.roughness=.76;
 const knuckle=leather.clone();knuckle.color.setHex(0x4c2625);knuckle.roughness=.86;
 const hoop=(m,r,t,n,arc=2*pi,start=0)=>{
   const torus=add(new T.TorusGeometry(r,t,14,n,arc),m,0,0,0,steeringWheel);
   torus.rotation.z=start;
   return torus
 };
 hoop(grip,.16,.0168,96);
 hoop(garnet,.16,.01735,5,.135,pi/2-.0675);
 for(let j=0;j<134;j++){
   let a=j*2*pi/134;
   seg(garnet,[.148*Math.cos(a),.148*Math.sin(a),.0122],[.152*Math.cos(a+.029),.152*Math.sin(a+.029),.015],.00084,steeringWheel)
 }
 const spoke=mat(0x242729,.42,.58);
 for(let a of [-1.46,1.46,0]){
   const web=sheet(spoke,[[.03,.034,.015],[.069,.021,.011],[.12,.016,.007],[.154,.021,.003]].map(([v,w,z])=>
    [[-w,-v,z-.006],[-w,-v,z],[-w+.003,-v,z+.002],[w-.003,-v,z+.002],[w,-v,z],[w,-v,z-.006],[-w,-v,z-.006]]),steeringWheel);
   web.rotation.z=a;
   for(const d of [.083,.104])disk(black,d*Math.sin(a),-d*Math.cos(a),.012,.005,.003,steeringWheel,12)
 }
 disk(black,0,0,.011,.052,.022,steeringWheel);disk(spoke,0,0,.022,.047,.004,steeringWheel);
 ring(rimDark,0,0,.025,.031,.0037,steeringWheel,36);
 for(let i=0;i<6;i++){
   const x=.040*Math.cos(i*pi/3),y=.040*Math.sin(i*pi/3);
   disk(steel,x,y,.026,.0039,.004,steeringWheel,8);disk(black,x,y,.028,.0018,.001,steeringWheel,6)
 }
 disk(gold,0,0,.027,.025,.006,steeringWheel,40);
 const crest=paint(128,128,c=>{
   c.fillStyle='#f7ae17';c.fillRect(0,0,128,128);c.strokeStyle='#1c1310';c.lineWidth=9;
   c.beginPath();c.moveTo(36,97);c.lineTo(53,30);c.lineTo(82,30);c.bezierCurveTo(107,30,94,64,72,64);
   c.lineTo(46,64);c.moveTo(62,64);c.lineTo(79,97);c.stroke()
 },gold);
 add(new T.CircleGeometry(.0248,36),crest,0,0,.0303,steeringWheel);
 // The glove is sewn around each curled finger. The outer knuckles and soft
 // thumb pads remain attached to the spinning rim as the steering input changes.
 for(let s of sides){
   const oval=(m,x,y,z,w,h,d,a=0)=>{
     const o=add(new T.SphereGeometry(1,12,8),m,s*x,y,z,steeringWheel);
     o.scale.set(w,h,d);o.rotation.z=s*a;return o
   };
   oval(grip,.158,.016,.009,.038,.057,.038,.12);
   oval(garnet,.166,.021,.026,.034,.055,.025,.13);
   oval(grip,.131,.038,.031,.018,.038,.018,.44);
   oval(garnet,.137,.04,.04,.011,.028,.012,.44);
   for(let j=0;j<4;j++){
     const y=.058-j*.022,x=.173+.006*Math.sin(j*.93);
     oval(rubber,x,y,-.005,.023,.013,.029,-.076);
     oval(garnet,x+.004,y,.015,.018,.012,.016,-.09)
   }
   // Ribbed, reinforced knuckle pad, sewn directly on the glove surface.
   const palm=(u,v,lift)=>{
     const h=.025*Math.sqrt(Math.max(.002,1-(u/.034)**2-(v/.055)**2));
     return [s*(.166+u*Math.cos(.13)-v*Math.sin(.13)),.021+u*Math.sin(.13)+v*Math.cos(.13),.026+h+lift]
   };
   const palmRows=Array.from({length:12},(_,j)=>{
     const v=-.023+j*.0055,w=.023-.003*Math.abs(j-5)/6;
     return Array.from({length:17},(_,i)=>{
       const u=w*(i/8-1);return palm(u,v,.0009+.0013*Math.sin(i*pi/4)**2);
     })
   });
   sheet(knuckle,palmRows,steeringWheel,null,s<0);
   for(let s2 of sides)line(cloth,Array.from({length:15},(_,j)=>palm(s2*.022,(j-6)*.0041,.0025)),.00094,steeringWheel);
   for(let j of [-.011,-.003,.005]){
     line(cloth,Array.from({length:14},(_,i)=>palm((i-6)*.00255,j+.003*Math.cos(i*.44),.003)),.0011,steeringWheel)
   }
 }
 const setDials=(rpm,kmh)=>[.57,rpm/10000,kmh/360,.49].forEach((v,i)=>needles[i].rotation.z=2.35-4.7*Math.min(1,Math.max(0,v)));
 setDials(950,0);
 // Collapse static draw calls per material while preserving movable parts.
 function batch(parent){
   const buckets=new Map();
   for(let o of [...parent.children])if(o.isMesh){
     o.updateMatrix();const g=o.geometry;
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
     // Keep the per-piece topology and authored split normals. A non-indexed
     // copy would transform the same fender, tread and dash vertices up to six times.
     const vertices=geo.attributes.position.count;
     const count=geos.reduce((n,g)=>n+(g.index?.count??g.attributes.position.count),0);
     const indices=vertices>65534?new Uint32Array(count):new Uint16Array(count);
     let offset=0,cursor=0;
     for(const g of geos){
       const n=g.attributes.position.count;
       if(g.index){
         for(const local of g.index.array)indices[cursor++]=offset+local;
       }else{
         for(let j=0;j<n;j++)indices[cursor++]=offset+j;
       }
       offset+=n
     }
     geo.setIndex(new T.BufferAttribute(indices,1));
     if(m===red){
       // Subtle ambient falloff in lower returns and creases is baked once. The clear coat
       // remains lit independently by the environment and current sun direction.
       m.vertexColors=true;
       const pos=geo.attributes.position,nrm=geo.attributes.normal;
       const colors=new Float32Array(pos.count*3);
       for(let i=0;i<pos.count;i++){
         const y=pos.getY(i),z=pos.getZ(i);
         const elevation=T.MathUtils.smoothstep(y,.10,.74);
         const recess=Math.exp(-((y-.434)**2)/.0018)*T.MathUtils.smoothstep(z,1.64,2.08);
         const under=Math.max(0,-nrm.getY(i));
         const occlusion=(.54+.46*elevation)*(1-.29*recess)*(1-.26*under);
         colors[3*i]=occlusion;colors[3*i+1]=occlusion;colors[3*i+2]=occlusion;
       }
       geo.setAttribute('color',new T.BufferAttribute(colors,3));
     }
     let o=add(geo,m,0,0,0,parent);o.castShadow=!m.transparent;o.receiveShadow=true;
     if(parent===steeringWheel&&m===rubber)o.name='driver-fingers';
   }
 }
 batch(root);batch(steeringWheel);for(let w of wheels)batch(w.spin.children[0]);
 const poseDriver=makeSleeves(T,root,steeringWheel,leather);
 poseDriver();
 return {root,wheels,steeringWheel,brakeLights,setDials,poseDriver};
}

// One watertight surface from inside the glove to the elbow. Changing the
// knitted cuff, piping and suit colours on shared rings avoids interpenetrating
// cylinders. Both arms share the same buffers and material, even while moving.
function makeSleeves(T,root,wheel,leather){
 const seam=0xb9b7ac,red=0x8b151b,fold=0x551118,suit=0x24252a;
 const forearm=.31,upperArm=.276;
 // distance from the palm, radius, fabric
 const rings=[
   [.006,.015,red],[.015,.026,red],[.028,.032,red],[.046,.034,red],
   [.061,.036,red],[.066,.035,fold],[.069,.036,red],[.074,.038,red],
   [.083,.040,red],[.084,.0405,seam],[.089,.041,seam],[.090,.041,red],
   [.095,.0415,red],[.098,.040,fold],[.099,.037,fold],[.101,.037,suit],
   [.107,.041,suit],[.113,.042,suit],[.117,.041,suit],[.124,.044,suit],
   [.141,.046,suit],[.165,.049,suit],[.21,.052,suit],[.255,.051,suit],
   [.275,.048,suit],[.294,.039,suit],[.305,.022,suit]
 ];
 const segments=24,vertices=[],colors=[],uv=[],indices=[];
 const color=new T.Color();
 for(let i=0;i<rings.length;i++){
   const [z,r,tint]=rings[i];
   color.setHex(tint);
   for(let j=0;j<segments;j++){
     const angle=j*2*Math.PI/segments;
     const x=Math.cos(angle)*r,y=Math.sin(angle)*r*.94;
     vertices.push(x,y,z);
     colors.push(color.r,color.g,color.b);
     uv.push(.5+3*x+z,.5+3*y-z);
     const a=i*segments+j,b=i*segments+(j+1)%segments;
     if(i)indices.push(a-segments,b-segments,a,b-segments,b,a);
   }
 }
 const wrist=vertices.length/3,elbow=wrist+1,last=wrist-segments;
 vertices.push(0,0,0,0,0,forearm);
 colors.push(...color.setHex(red).toArray(),...color.setHex(suit).toArray());
 uv.push(.5,.5,.5+forearm,.5-forearm);
 for(let j=0;j<segments;j++){
   const next=(j+1)%segments;
   indices.push(wrist,next,j,elbow,last+j,last+next);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 const fabric=leather.clone();
 fabric.vertexColors=true;
 fabric.color.setHex(0xffffff);
 fabric.side=T.FrontSide;
 fabric.bumpScale=.00065;
 const arms=[-1,1].map(side=>{
   const sleeve=new T.Mesh(geometry,fabric);
   sleeve.name=side<0?'driver-left':'driver-right';
   sleeve.receiveShadow=true;
   root.add(sleeve);
   return {
     sleeve,
     palm:new T.Vector3(side*.163,-.012,.021),
     shoulder:new T.Vector3(side*.193,.032,.455).add(wheel.position),
     down:new T.Vector3(side*.4,-1,0)
   };
 });
 // Two-link IK: the wrists ride the rim, the shoulders stay in the seat.
 // Pick the elbow on the down/outward side of the two-sphere intersection.
 // Work entirely in cabin coordinates; no per-frame vertex edits or allocations.
 const axis=new T.Vector3(0,0,1),toSeat=new T.Vector3(),bend=new T.Vector3();
 let lastAngle;
 return function poseDriver(){
   if(lastAngle===wheel.rotation.z)return;
   lastAngle=wheel.rotation.z;
   for(const {sleeve,palm,shoulder,down} of arms){
     sleeve.position.copy(palm).applyQuaternion(wheel.quaternion).add(wheel.position);
     toSeat.subVectors(shoulder,sleeve.position);
     const d=toSeat.length();
     toSeat.divideScalar(d);
     const reach=(forearm*forearm-upperArm*upperArm+d*d)/(2*d);
     const height=Math.sqrt(Math.max(0,forearm*forearm-reach*reach));
     bend.copy(down).addScaledVector(toSeat,-down.dot(toSeat)).normalize();
     bend.multiplyScalar(height).addScaledVector(toSeat,reach).normalize();
     sleeve.quaternion.setFromUnitVectors(axis,bend);
   }
 };
}
