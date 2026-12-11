import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as T from '../dist/vendor/three.module.min.js';
import { tracks, makeTrack } from '../dist/tracks.js';

const variants = {
  costa: { name:'Porto Azzurro', metres:3514.13, radius:38, zones:8, grade:.060 },
  ardennes: { name:'Forêt de Spa', metres:3788.58, radius:30, zones:11, grade:.084 },
};

test('four independent courses; the original two still line up with saved ghosts', () => {
  assert.deepEqual(tracks.map(t => t.id), ['toscana','alpi','costa','ardennes']);
  for (const [id, metres, midpoint] of [
    ['toscana', 3602.36, [202.4,5.2,-165.2]],
    ['alpi', 3088.78, [514.0,4.7,-80.4]],
  ]) {
    const track = makeTrack(T,id,'geometry');
    assert.equal(track.id,id);
    assert(Math.abs(track.length - metres) < .01);
    const p = track.sample(track.length / 2);
    assert([p.x,p.y,p.z].every((n,i) => Math.abs(n-midpoint[i]) < .055));
  }
});

for (const [id, profile] of Object.entries(variants)) {
  test(profile.name+' · both rail boundaries and finish seam project back to the right sector', () => {
    const c = makeTrack(T,id,'geometry');
    assert.equal(c.id,id);
    assert.equal(tracks.find(t => t.id === id).name,profile.name);
    assert(Math.abs(c.length-profile.metres) < .01);
    assert.equal(c.barrierHalfWidth,10);
    assert(c.sample(-.01).z > 0 && c.sample(.01).z < 0);
    assert(Math.abs(c.sample(-.01).heading-c.sample(.01).heading) < .0001);
    let maxGrade = 0;
    for (let i=0; i<1200; ++i) {
      const p = c.sample(i*c.length/1200);
      maxGrade = Math.max(maxGrade,Math.abs(p.grade));
      assert(Math.abs(p.curvature) < 1/profile.radius);
      for (const d of [-c.barrierHalfWidth,c.barrierHalfWidth]) {
        const x=p.x+p.nx*d, z=p.z+p.nz*d, near=c.nearest(x,z);
        const ds = Math.abs(near.s-p.s);
        assert(Math.min(ds,c.length-ds) < .4,'nearest projection jumped between turns');
        assert(Math.abs(near.signed-d) < .006,'edge of the rail must match the physical boundary');
        assert(Math.abs(c.heightAt(x,z)-p.y-p.bank*d) < .001,'shoulder and camber diverged');
      }
    }
    assert(Math.abs(maxGrade-profile.grade) < .001);
  });

  test(profile.name+' · mobile scene geometry, braking markers and water exposure', () => {
    // No GPU needed: real Three geometry with inert image and 2D paint operations.
    // Native rendering and pixel tests are handled by tests/visual/render.mjs.
    const ctx = new Proxy({createRadialGradient:()=>({addColorStop(){}})}, {
      get:(target,key) => target[key] ?? (()=>{}),
    });
    const prior=globalThis.document;
    globalThis.document={createElement:()=>({getContext:()=>ctx})};
    const assets=[];
    const loader=class {
      load(url,onLoad) {
        assets.push(url);
        const t=new T.Texture();
        onLoad?.(t);
        return t;
      }
    };
    let c;
    try { c=makeTrack({...T,TextureLoader:loader},id,'medium'); }
    finally {
      if (prior === undefined) delete globalThis.document;
      else globalThis.document=prior;
    }
    assert(assets.some(url => url.endsWith('/track-'+id+'.jpg')));
    assert(assets.every(url => existsSync(new URL(url))));
    assert(c.group.getObjectByName('Finish · '+profile.name.toUpperCase()));
    for (const m of [150,100,50]) {
      const boards=c.group.getObjectByName('Brake · '+m+' m');
      assert.equal(boards.count,profile.zones);
      const v=new T.Vector3(), mat=new T.Matrix4();
      for(let i=0;i<boards.count;i++){
        boards.getMatrixAt(i,mat);v.setFromMatrixPosition(mat);
        assert(c.nearest(v.x,v.z).distance>c.barrierHalfWidth);
      }
    }
    for(const side of ['left','right']){
      const rail=c.group.getObjectByName('Armco · '+side).geometry;
      const pos=rail.attributes.position;
      // Both W-beams have seven vertices per section. The inner steel edge
      // of each 4 m section sits on the same swept normal used by physics.
      for(let i=1; i<pos.count; i+=14){
        const q=c.nearest(pos.getX(i),pos.getZ(i));
        assert.equal(Math.sign(q.signed),side==='left'?-1:1);
        assert(Math.abs(q.distance-c.barrierHalfWidth)<.006);
      }
      for(const s of [0,c.length*.5,c.length-1]){
        const p=c.sample(s);
        c.updateScenery(p.x,p.z);
        const {start,count}=rail.drawRange;
        assert(count>0 && start+count<=rail.index.count,'missing steel at wraparound');
      }
    }
    // Check the actual coarse triangulation where the new headland and
    // steep woodland banks come nearest the swept shoulder.
    const soil=c.group.getObjectByName('Earthworks');
    const down=new T.Vector3(0,-1,0);
    for(const [station,d] of (id==='costa'?[[990,-10],[2429,10]]:[[389,-10],[1944,-10]])){
      const p=c.sample(station), y=p.y+d*p.bank;
      const origin=new T.Vector3(p.x+d*p.nx,y+1,p.z+d*p.nz);
      const hit=new T.Raycaster(origin,down,0,3).intersectObject(soil,false)[0];
      assert(hit && hit.point.y < y-.04,'earth must not push through the verge');
    }
    const sea=c.group.getObjectByName('Riviera · shoals and open sea');
    if(id==='costa'){
      const fleet=c.group.getObjectByName('Riviera · sailing fleet');
      assert(fleet.geometry.attributes.position.count>300);
      const water=sea.geometry.attributes.position;
      assert(water.getY(0)<-1 && water.array.every(Number.isFinite));
      assert(sea.geometry.index.count>100);
    } else assert.equal(sea,undefined);
  });
}
