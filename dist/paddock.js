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
 const clear=physical(0x829aaa,{roughness:.15,metalness:.45,clearcoat:1,clearcoatRoughness:.08,transparent:true,opacity:.56,depthWrite:false});
 const glassBlur=physical(0x6b7980,{roughness:.24,metalness:.44,clearcoat:.88,transparent:true,opacity:.67,depthWrite:false});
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
 return {group,parts,camera:{position:[-2.95,.665,7.44],target:[0,.596,.55],fov:17.25},
  dispose(){for(const t of used)t.dispose();for(const o of parts)o.geometry.dispose();for(const m of new Set(parts.map(o=>o.material)))m.dispose();}
 };
}
