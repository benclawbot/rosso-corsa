// A conservative plan-view footprint includes the nose, rear wing and
// mirrors. The 120 Hz step moves at most 0.8 m at terminal speed.
const halfWidth=1.09,halfLength=2.25,skin=.035;
const radius=Math.hypot(halfWidth,halfLength)+skin;
const probes=[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1],[0,-1],[0,1]];
export function resolveGuardrails(car,track,near){
  const width=track.barrierHalfWidth??track.roadWidth/2+4;
  if(near.distance<width-radius)return 0;
  const s=Math.sin(car.heading),c=Math.cos(car.heading);
  let impact=0;
  // Re-evaluate the hull in tight bends where the local rail normals vary.
  for(let pass=0;pass<3;pass++){
    let deepest=width-skin,normal=null;
    for(const [i,j] of probes){
      const x=car.x+i*halfWidth*c+j*halfLength*s;
      const z=car.z+i*halfWidth*s-j*halfLength*c;
      const p=track.nearest(x,z);
      if(p.distance>deepest){deepest=p.distance;normal=p}
    }
    if(!normal)break;
    const closing=car.collide(-normal.nx,-normal.nz,deepest-width+skin+.002);
    impact=Math.max(impact,closing);
  }
  return impact;
}
