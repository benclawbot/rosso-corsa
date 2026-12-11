// A trailing camera is tied to this frame's car position. Smooth orientation
// relative to the car, not world position: a world-space spring adds metres
// of unintended following distance at speed.
const clamp=(x,low,high)=>Math.min(high,Math.max(low,x));
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
const rad=Math.PI/180;

export class ChaseCamera {
 constructor(){this.reset();}
 reset(){this.view=null;this.aspect=null;this.yaw=0;}
 update(view,heading,speed,aspect,dt){
   const cut=this.view!==view||this.aspect===null||Math.abs(this.aspect-aspect)>.06;
   this.aspect=aspect;
   if(this.view!==view){this.view=view;this.yaw=heading;}
   else this.yaw+=angle(heading-this.yaw)*-Math.expm1(-11*clamp(dt,0,.1));
   const yaw=heading+clamp(angle(this.yaw-heading),-.20,.20);
   const velocity=clamp(Math.abs(speed)/70,0,1),wide=view===3;
   const portrait=Math.min(2.2,Math.max(1,1.17/Math.max(.45,aspect)));
   const wideTrim=clamp((aspect-2.12)*2.6,-.20,1.80);
   return {
     yaw,cut,
     // Close chase halves the usual gap to the rear bumper, not to the car origin.
     // Rear ¾ keeps the wider view, and portrait widens both for clearance.
     back:(wide?6.62:4.21)*portrait+(wide?.14:.07)*velocity,
     side:wide?-1.86:0,
     height:(wide?1.72:1.47)+.1*velocity,
     fov:(wide?56.8:56)+.55*velocity-wideTrim,
     lead:wide?2.65:.44,
     centreY:wide?.708:.540,
   };
 }
}

// Vertical aim is composed around the car in screen space. Ahead of the car
// remains visible, and adding browser chrome cannot silently change the crop.
export function chaseAimY(eyeY,anchorY,carDepth,aimDepth,fov,centreY){
 const carPitch=Math.atan2(anchorY-eyeY,Math.max(.35,carDepth));
 const bias=Math.atan((2*centreY-1)*Math.tan(fov*rad/2));
 return eyeY+Math.tan(carPitch+bias)*Math.max(.35,aimDepth);
}
