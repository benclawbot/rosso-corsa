// Location-independent capture lighting. Sources and transformations are recorded in light/credits.txt.
const W=512,H=256;
const mapFiles={toscana:'tuscany.rgbe',alpi:'alpine.rgbe',costa:'costa.rgbe',ardennes:'ardennes.rgbe'};
export function decodeRGBE(bytes,width=W,height=H){
 if(!(bytes instanceof Uint8Array)||bytes.length!==width*height*4)throw Error('Invalid environment map');
 const linear=new Float32Array(bytes.length);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4,j=((height-y-1)*width+x)*4,e=bytes[i+3];
  const f=e?2**(e-128)/255:0;
  const max=Math.max(bytes[i],bytes[i+1],bytes[i+2])*f,peak=max>110?110/max:1;
  linear[j]=bytes[i]*f*peak;linear[j+1]=bytes[i+1]*f*peak;linear[j+2]=bytes[i+2]*f*peak;linear[j+3]=1;
 }
 return linear;
}
export function makeLightProbes(THREE,renderer){
 const cache=new Map();
 const pmrem=new THREE.PMREMGenerator(renderer);
 function load(id){
  const file=mapFiles[id]??mapFiles.toscana;
  if(cache.has(file))return cache.get(file);
  const pending=fetch(new URL('./light/'+file,import.meta.url)).then(async r=>{
   if(!r.ok)throw Error('Environment map unavailable');
   const linear=decodeRGBE(new Uint8Array(await r.arrayBuffer()));
   const rgb=Uint16Array.from(linear,v=>THREE.DataUtils.toHalfFloat(v));
   const tex=new THREE.DataTexture(rgb,W,H,THREE.RGBAFormat,THREE.HalfFloatType);
   tex.colorSpace=THREE.LinearSRGBColorSpace;tex.mapping=THREE.EquirectangularReflectionMapping;
   tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;
   const probe=pmrem.fromEquirectangular(tex);
   return {tex,probe};
  }).catch(e=>{cache.delete(file);throw e;});
  cache.set(file,pending);return pending;
 }
 return {load};
}
