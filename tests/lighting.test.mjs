import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRGBE} from '../dist/lighting.js';
test('RGBE maps preserve extended luminance, flip texture coordinates and reject short files',()=>{
 const rgba=Uint8Array.of(255,0,0,130, 0,128,0,129);
 const d=decodeRGBE(rgba,1,2);
 assert(d[1]>1&&d[1]<1.01);assert.equal(d[4],4);
 assert.throws(()=>decodeRGBE(rgba,4,4));
});
for (const name of ['tuscany','alpine','costa','ardennes']){
 test(name+' exposure map has finite sky, distinct ground and unclipped ambient values',()=>{
  const d=decodeRGBE(readFileSync(new URL('../dist/light/'+name+'.rgbe',import.meta.url)));
  let peak=0,sky=0,ground=0;
  for(let i=0;i<d.length;i+=4){assert(Number.isFinite(d[i]));peak=Math.max(peak,d[i],d[i+1],d[i+2]);if(i<d.length/2)ground+=d[i+1];else sky+=d[i+1];}
  assert(peak>8&&peak<=110.001);assert(sky>ground*1.12);
 });
}
