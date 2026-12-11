import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../dist/vendor/three.module.min.js'
import {makeTrack,tracks} from '../dist/tracks.js'
import {addCircuitLandmarks} from '../dist/circuit-landmarks.js'

for(const {id,name} of tracks)for(const quality of ['medium','high']){
 test(name+' · '+quality+' landmark clearance, placement and budget',()=>{
   const track=makeTrack(T,id,'geometry'),group=new T.Group()
   const shade=[]
   const covered=addCircuitLandmarks(T,{...track,id,quality,group,soilAt:track.heightAt,
     canopy:(...args)=>shade.push(args),forestMap:new T.Texture()})
   assert.equal(group.children.length,5)
   assert(shade.length>0&&shade.flat().every(Number.isFinite))
   group.updateMatrixWorld(true)
   let triangles=0
   for(const site of group.children){
     const {station,offset}=site.userData
     const p=track.sample(station)
     assert(covered(site.position.x,site.position.z))
     assert(Math.abs(site.position.x-p.x-p.nx*offset)<1e-5)
     assert(Math.abs(site.position.z-p.z-p.nz*offset)<1e-5)
     const bounds=new T.Box3()
     for(const mesh of site.children){
       const g=mesh.geometry
       triangles+=(g.index?.count??g.attributes.position.count)/3*(mesh.count??1)
       for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite))
       if(mesh.isInstancedMesh){
         assert(mesh.instanceMatrix.array.every(Number.isFinite))
         mesh.computeBoundingBox()
         bounds.union(mesh.boundingBox)
       }else{
         g.computeBoundingBox()
         bounds.union(g.boundingBox)
       }
     }
     // Sample the complete oriented footprint, not just its anchor or the
     // intended bend. Include other legs of a hairpin in the nearest test.
     const pos=new T.Vector3()
     for(let x=bounds.min.x;x<=bounds.max.x+.5;x+=.5)for(let z=bounds.min.z;z<=bounds.max.z+.5;z+=.5){
       pos.set(x,0,z).applyMatrix4(site.matrixWorld)
       assert(track.nearest(pos.x,pos.z).distance>track.barrierHalfWidth+1,site.name+' crowds a barrier')
     }
   }
   assert(triangles>1000&&triangles<12000,'static landmark budget')
 })
}
test('No structures or vegetation exclusions where the terrain grid is invalid',()=>{
 const id='toscana',track=makeTrack(T,id,'geometry')
 for(const invalid of [-99,NaN,Infinity]){
   const group=new T.Group()
   const covered=addCircuitLandmarks(T,{...track,id,group,soilAt:()=>invalid})
   assert.equal(covered(0,0),false)
   assert.equal(group.children.length,0)
 }
})
