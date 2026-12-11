// Photographic surface maps and modeled geometry; no source photographs used as scenery.
export function makePaddock(T){
 const group=new T.Group();
 group.name='F40 paddock · live geometry';
 const physical=(color,params={})=>new T.MeshPhysicalMaterial({color,roughness:.62,...params});
 const parts=[];
 function add(g,m,x,y,z,cast=true){
  const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=true;group.add(o);parts.push(o);return o;
 }
 const box=(w,h,d,m,x,y,z,cast)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,cast);
 const walls=physical(0xe5decc,{roughness:.76});
 const siding=physical(0x9da2a4,{roughness:.73});
 const aluminum=physical(0xc0c4c8,{roughness:.35,metalness:.67});
 const edge=physical(0x565b59,{roughness:.38,metalness:.43});
 const rubber=physical(0x242626,{roughness:.86});
 const cave=physical(0x2a2c2c,{roughness:.97});
 const clear=physical(0x526678,{roughness:.108,metalness:.72,clearcoat:1,clearcoatRoughness:.056,transparent:true,opacity:.78,depthWrite:false});
 const glassBlur=physical(0x829199,{roughness:.14,metalness:.78,clearcoat:.88,transparent:true,opacity:.70,depthWrite:false});
 const lamp=new T.MeshBasicMaterial({color:0xd2cdbc});
 const concrete=physical(0xd4d3cf,{roughness:.84});
 concrete.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nfloat cementLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(cementLuma),.69);');};
 const loading=typeof document!=='undefined';
 const loader=loading?new T.TextureLoader():null, used=[];
 function tex(name,repeat,color){
  if(!loader)return null;
  const t=loader.load(new URL('./paddock/'+name,import.meta.url).href);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...repeat);t.anisotropy=8;
  if(color)t.colorSpace=T.SRGBColorSpace;
  used.push(t);
  return t;
 }
 if(loading){
  concrete.map=tex('floor-color.webp',[32,32],true);concrete.normalMap=tex('floor-normal.webp',[32,32],false);
  concrete.normalScale.set(.83,.83);
  concrete.roughnessMap=tex('floor-arm.webp',[32,32],false);
  walls.map=tex('wall-color.webp',[1,1],true);walls.normalMap=tex('wall-normal.webp',[1,1],false);
  walls.normalScale.set(.36,.36);
 }
 add(new T.PlaneGeometry(80,80).rotateX(-Math.PI/2),concrete,0,-.012,0,false);
 const masonry=physical(0xb5ab95,{roughness:.91});
 const jamb=physical(0x8e918a,{roughness:.45,metalness:.32});
 const slab=physical(0x6c7069,{roughness:.94});
 const deepJoint=physical(0x4d483d,{roughness:.97});
 // Real 5.6 m service bays, fitted to portal framing and recessed masonry, not coplanar quads.
 const stationZ=-7.25, bay=5.64;
 box(49,.30,7.1,slab,1,.13,stationZ-3.35,false);
 box(49,.33,8.4,masonry,1,.14,stationZ-4.01,false);
 box(49,.29,1.0,masonry,1,.13,stationZ+.21,false);
 box(49,.014,.024,deepJoint,1,.012,stationZ+.76,false);
 box(48,.33,11.1,aluminum,0,6.02,stationZ-5.1);
 box(48,1.38,.72,walls,0,5.43,stationZ-.29);
 box(48,.041,.81,edge,0,5.66,stationZ-.26);
 box(47,5.8,.18,cave,0,2.89,stationZ-5.15);
 box(.20,5.8,5.46,cave,-22,2.89,stationZ-2.44);
 box(.20,5.8,5.46,cave,22,2.89,stationZ-2.44);
 for(let i=-4;i<=4;i++){
  const cx=i*bay+.2,x=cx-bay*.5;
  box(.33,5.0,.85,walls,x,2.49,stationZ-.28);
  box(.12,4.65,4.8,cave,x+.14,2.32,stationZ-2.76);
  box(.046,4.22,.28,jamb,cx-bay*.44,2.43,stationZ-.075);
  box(.046,4.22,.28,jamb,cx+bay*.44,2.43,stationZ-.075);
  box(bay*.87,.081,.29,jamb,cx,4.60,stationZ-.045);
  const closed=i!==2;
  if(closed){
   for(let r=0;r<5;r++){
    const y=.71+r*.83,z=stationZ-.27;
    for(let j=0;j<4;j++){
     const w=(bay*.865)/4,xx=cx+(j-1.5)*w;
     const pane=box(w-.065,.754,.026,r<1?siding:((i+j+r)%4===0?glassBlur:clear),xx,y,z-.037,false);
     if(r>=1)pane.renderOrder=4+j;
     box(.049,.84,.058,rubber,xx+w/2,y,z-.008,false);
     box(.020,.80,.026,aluminum,xx+w/2,y,z+.027,false);
    }
    box(bay*.87,.075,.081,aluminum,cx,y-.403,z+.018,false);
    box(bay*.87,.024,.021,edge,cx,y-.365,z+.062,false);
   }
   box(bay*.86,.057,.13,rubber,cx,.301,stationZ-.20,false);
   box(.11,.17,.055,edge,cx-.13,.58,stationZ-.154,false);
  }else{
   for(let r=0;r<6;r++) box(bay*.87,.055,.11,aluminum,cx,4.31+r*.07,stationZ-.14);
   box(4.49,.027,4.0,slab,cx,.284,stationZ-2.25,false);
   const plaster=physical(0xb6b1a0,{roughness:.88,emissive:0x4b4a42,emissiveIntensity:.12});
   box(4.4,4.05,.12,plaster,cx,2.33,stationZ-4.66,false);
   const toolChest=physical(0x7c2e27,{roughness:.52,metalness:.38});
   box(1.25,.81,.49,toolChest,cx+.93,.73,stationZ-4.27);
   for(let k=0;k<4;k++)box(1.17,.025,.012,aluminum,cx+.93,.48+k*.17,stationZ-4.02,false);
   box(.025,.055,1.6,lamp,cx-.75,3.52,stationZ-3.45,false);
  }
  box(2.3,.04,.13,lamp,cx+.14,4.2,stationZ-2.88,false);
  box(.145,.35,.088,edge,x+.37,1.27,stationZ+.14,false);
  box(.058,.037,.010,lamp,x+.37,1.34,stationZ+.194,false);
  box(bay*.91,.006,.065,deepJoint,cx,.293,stationZ+.60,false);
 }
 // Subtle expansion joints and secondary parking marks near the building.
 for(let i=-13;i<=13;i++){
  box(.019,.003,20,deepJoint,i*2.98+.43,-.008,-2,false);
  box(2.98,.003,.018,deepJoint,i*2.98,-.007,2.6+(i%3)*.85,false);
 }
 const marker=physical(0xc49b47,{roughness:.82});
 box(.066,.006,8.8,marker,4.54,-.006,-1.7,false);
 box(.066,.006,8.8,marker,-4.63,-.006,-1.7,false);
 // An open-sided service canopy, diffusers and the opposite pit wall. Keep
 // every fixture inside a single instanced draw. Camera may orbit anywhere
 // inside the eight-metre apron; its supports are outside that envelope.
 const panels=[],proxy=[];
 const emit=(list,x,y,z,w,h,d,r,g,b)=>list.push([x,y,z,w,h,d,r,g,b]);
 function fixture(x,y,z,w,h,d,r,g,b) { emit(panels,x,y,z,w,h,d,r,g,b); }
 const steel=[.095,.105,.115],white=[.46,.49,.51],diffuser=[5.2,5.35,5.6];
 for(const side of [-1,1]){
  const x=side*9.6;
  for(const z of [-6.9,1.5,8.8]){
   fixture(x,.285,z,.55,.57,.55,.22,.215,.19);
   fixture(x,3.19,z,.19,5.58,.22,...steel);
   fixture(x,2.5,z,.231,.04,.25,...white);
   fixture(x,5.63,z,.47,.32,.33,...steel);
  }
  fixture(x,5.91,.75,.26,.39,16.85,...steel);
  // Open louvres and long, narrow overhead diffusers: the bright/dark
  // geometry appears both in the glass and on the rounded car shoulders.
  for (let j=0;j<4;j++){
   const a=side*(1.49+j*2.03);
   fixture(a,6.06,.79,1.72,.076,16.24,.19,.213,.232);
   fixture(a,5.97,.79,.88,.074,15.49,...steel);
   for(let i=0;i<4;i++){
    fixture(a,5.92,-5.04+3.89*i,.61,.027,3.65,...diffuser);
   }
  }
 }
 for (let i=0;i<6;i++){
  const z=-6.95+3.19*i;
  fixture(0,6.21,z,19.4,.30,.15,...steel);
  fixture(0,6.07,z,19.4,.035,.23,...white);
 }
 // Bright pavilion mullions on a recessed, shaded gallery opposite the bays.
 fixture(0,2.32,16.38,52,4.64,.34,.041,.05,.06);
 fixture(0,4.66,15.44,52,.31,2.56,.26,.27,.28);
 fixture(0,4.45,14.25,52,.18,.11,.045,.052,.064);
 fixture(0,4.13,14.4,52,.135,.19,.54,.55,.56);
 fixture(0,1.22,15.8,52,2.44,.71,.212,.207,.195);
 fixture(0,1.68,15.4,52,.25,.26,.061,.064,.073);
 fixture(0,.23,15.08,52,.46,.31,.122,.122,.117);
 for (let i=-16;i<=16;i++){
  const x=i*1.51;
  fixture(x,3.4,15.44,.061,2.2,.07,...white);
  fixture(x+.74,3.17,15.68,1.43,1.98,.14,.068,.099,.126);
  fixture(x+.74,3.81,15.57,1.43,.31,.12,.35,.4,.46);
  fixture(x+.74,3.31,15.54,1.44,.047,.08,...steel);
  if(i%2===0){
   fixture(x,2.29,14.59,.23,4.58,.24,...steel);
   fixture(x,.46,14.51,.44,.92,.52,.262,.264,.269);
   fixture(x,1.1,14.44,.31,.24,.32,.91,.33,.036);
  }
 }
 // Skylight spill along the two open ends of the canopy.
 for(const side of [-1,1]) {
  fixture(17*side,.45,1,.45,.90,32,.272,.26,.238);
  fixture(17*side,.92,1,.55,.055,32,...white);
  fixture(17*side,1.34,1,.09,.07,32,...steel);
  for (let z=-12;z<=16;z+=2)fixture(17*side,1.12,z,.064,.49,.064,...steel);
 }
 function assembly(list){
  const geometry=new T.BoxGeometry(1,1,1),material=new T.MeshBasicMaterial({color:0xffffff});
  const batch=new T.InstancedMesh(geometry,material,list.length);
  const m=new T.Matrix4(),c=new T.Color();
  list.forEach(([x,y,z,w,h,d,r,g,b],i)=>{
   batch.setMatrixAt(i,m.makeScale(w,h,d).setPosition(x,y,z));
   batch.setColorAt(i,c.setRGB(r,g,b));
  });
  batch.computeBoundingSphere();return batch;
 }
 const canopy=assembly(panels);group.add(canopy);parts.push(canopy);
 // The garage is static. Convolve an analytic radiance proxy once, instead
 // of re-rendering hundreds of garage pieces for each cube face each frame.
 emit(proxy,0,-.155,0,75,.3,75,.159,.149,.135);
 emit(proxy,0,2.3,stationZ-.44,49,4.6,.43,.042,.056,.064);
 emit(proxy,0,5.42,stationZ-.29,48,1.38,.72,.45,.445,.41);
 for(let i=-4;i<=4;i++){
   const x=i*bay+.2;
   emit(proxy,x-bay/2,2.5,stationZ-.28,.33,5,.85,.48,.46,.43);
   emit(proxy,x,4.17,stationZ-.092,4.92,.095,.08,2.61,2.52,2.27);
   for(let j=0;j<5;j++)emit(proxy,x,.31+.83*j,stationZ-.16,4.88,.062,.04,...steel);
   for(let j=0;j<4;j++)emit(proxy,x-2.38+j*1.21,2.46,stationZ-.107,.05,4.4,.06,...white);
 }
 const probeParts=assembly(panels.concat(proxy));
 return {group,parts,probeParts,camera:{position:[-2.95,.665,7.44],target:[0,.596,.55],fov:17.25},
  dispose(){probeParts.dispose();probeParts.material.dispose();probeParts.geometry.dispose();canopy.dispose();for(const t of used)t.dispose();for(const o of parts)o.geometry.dispose();for(const m of new Set(parts.map(o=>o.material)))m.dispose();}
 };
}
