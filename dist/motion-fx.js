// Purely visual effects. No writes to the physics state or the track.
// Two fixed pools: one indexed strip batch for rubber, one point cloud for dust.
const sat = x => Math.min(1, Math.max(0, x));
function mask(T, dust) {
  const data = new Uint8Array(32*32*4);
  for(let i=0;i<1024;i++) {
    const x=(i%32-15.5)/16, y=((i>>5)-15.5)/16;
    const a=dust ? sat(1-x*x-y*y)**2 : sat((1-Math.abs(x))*5) *
      (.84+.16*Math.cos(13*x)) * (.82+.18*Math.sin(37*i));
    data[4*i+1]=Math.round(255*a);
  }
  const texture=new T.DataTexture(data,32,32);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

function batch(T,scene,count,dust) {
  const n=dust?count:count*4;
  const geometry=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage);
  const col=new T.BufferAttribute(new Float32Array(4*n),4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',pos);
  geometry.setAttribute('color',col);
  if(!dust) {
    const uv=[],idx=[];
    for(let i=0;i<n;i+=4){
      uv.push(0,0,1,0,0,1,1,1);
      idx.push(i,i+1,i+2,i+2,i+1,i+3);
    }
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(idx);
  }
  const opts={transparent:true,depthWrite:false,vertexColors:true,alphaMap:mask(T,dust)};
  const obj=dust ?
    new T.Points(geometry,new T.PointsMaterial({...opts,size:1.25})) :
    new T.Mesh(geometry,new T.MeshBasicMaterial({...opts,side:T.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  obj.material.forceSinglePass=true;
  obj.visible=obj.frustumCulled=false;
  obj.renderOrder=dust?3:1;
  scene.add(obj);
  return {pos,col,obj,clear(){
    col.array.fill(0); col.needsUpdate=true; obj.visible=false;
  },dispose(){
    scene.remove(obj);geometry.dispose();obj.material.alphaMap.dispose();obj.material.dispose();
  }};
}

export function makeMotionFX(T,scene,coarse=false){
  const count=coarse?96:320, marks=batch(T,scene,count,false);
  const dust=coarse?null:batch(T,scene,44,true);
  const life=new Float32Array(count), ink=new Float32Array(count);
  const cloud=Array.from({length:dust?44:0},()=>({age:1}));
  const signals={pitch:0,roll:0};
  let cursor=0,puff=0,delay=0,prev=null;
  function reset(){
    signals.pitch=signals.roll=cursor=puff=delay=0;
    prev=null;life.fill(0);marks.clear();dust?.clear();
    for(const p of cloud)p.age=1;
  }
  function update(dt,s,track,surface='asphalt'){
    if(!(dt>0))return signals;
    dt=Math.min(.1,dt);
    // Local +Z is the tail. Keep wheel displacement under ~3 cm under load.
    signals.pitch+=(.011*Math.tanh(s.ax*.12)-signals.pitch)*(1-Math.exp(-dt*11));
    signals.roll+=(.017*Math.tanh(s.ay*.13)-signals.roll)*(1-Math.exp(-dt*8));

    const loose=surface==='gravel'||surface==='grass'||surface==='dirt'||surface==='sand';
    const sliding=surface==='asphalt' && s.slip>.48 && s.speed>5;
    const braking=s.brake>.55;
    const sh=Math.sin(s.heading),ch=Math.cos(s.heading);
    const axle=braking && sliding?-1.225:1.225;
    const x=s.x-sh*axle, z=s.z+ch*axle;
    const h=track.heightAt(x,z)+.013;
    if(sliding){
      const distance=prev?Math.hypot(x-prev.x,z-prev.z):Infinity;
      if(prev && prev.axle===axle && distance>.19 && distance<7){
        for(const side of [-1,1]){
          const i=cursor++%count;
          const w=braking?.102:.139;
          for(let j=0;j<2;j++){
            const d=.811*side+(j?1:-1)*w;
            marks.pos.setXYZ(i*4+j,prev.x+prev.ch*d,prev.h,prev.z+prev.sh*d);
            marks.pos.setXYZ(i*4+j+2,x+ch*d,h,z+sh*d);
          }
          life[i]=coarse?3:7;
          ink[i]=.39*sat((s.slip-.48)*2);
        }
        marks.pos.needsUpdate=true;
      }
      if(distance>.19 || prev?.axle!==axle)prev={x,z,h,ch,sh,axle};
    }else prev=null;
    let active=false;
    for(let i=0;i<count;i++)if(life[i]>0){
      life[i]-=dt;
      const alpha=ink[i]*sat(life[i]);
      for(let j=0;j<4;j++)marks.col.setXYZW(i*4+j,.009,.008,.007,alpha);
      active=true;
    }
    marks.obj.visible=active;
    if(active)marks.col.needsUpdate=true;
    if(dust){
      delay-=dt;
      if(loose && s.speed>4 && delay<=0){
        delay=.042;
        for(const side of [-1,1]){
          const i=puff++%cloud.length,p=cloud[i];
          p.age=0;p.x=x+side*ch*.81;p.z=z+side*sh*.81;p.y=h+.13;
          p.dx=side*ch*.4-sh*1.2;p.dz=side*sh*.4+ch*1.2;
          p.weight=.31*sat((s.speed-4)/15);
          p.rise=.43+.17*Math.sin(i*87);
          dust.col.setXYZW(i,.48,surface==='grass'?.38:.34,.21,0);
        }
      }
      let visible=false;
      for(let i=0;i<cloud.length;i++){
        const p=cloud[i];
        if(p.age>=1)continue;
        p.age+=dt/.78;
        dust.pos.setXYZ(i,p.x+p.age*p.dx,p.y+p.age*p.rise,p.z+p.age*p.dz);
        dust.col.setW(i,p.weight*sat(p.age*8)*sat(1-p.age)**2);
        visible=true;
      }
      dust.obj.visible=visible;
      if(visible)dust.pos.needsUpdate=dust.col.needsUpdate=true;
    }
    return signals;
  }
  return {update,reset,dispose(){marks.dispose();dust?.dispose();}};
}
