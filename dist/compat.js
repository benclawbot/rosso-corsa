// Project the same closed road and car state in Canvas 2D when WebGL 2 is unavailable.
export class CanvasRaceView {
  constructor(canvas){
    this.c=canvas;this.g=canvas.getContext('2d',{alpha:false});
    if(!this.g)throw Error('No graphics context');
    this.hero=new Image();this.hero.src=new URL('./garage.webp',import.meta.url).href;
    this.sprite=new Image();this.sprite.src=new URL('./chase.webp',import.meta.url).href;
  }
  resize(w,h){let d=Math.min(devicePixelRatio||1,1.3);this.c.width=w*d;this.c.height=h*d;}
  paint(track,state,{menu,camera,id}){
    const ctx=this.g,w=this.c.width,h=this.c.height;
    const a=id==='alpi',coast=id==='costa',forest=id==='ardennes', near=track.nearest(state.x,state.z);
    const horizon=h*(camera===1?.48:.40),head=state.heading,ca=Math.cos(head),sa=Math.sin(head),f=w*.79;
    const rideHeight=camera===1?1.09:camera===2?.62:2.61;
    const ground=track.heightAt?.(state.x,state.z)??near.y??0;
    const grade=track.slopeAt?.(state.x,state.z,state.heading);
    const incline=Math.tan(Math.max(-.2,Math.min(.2,grade?.pitch??0)));
    const tx=state.x-(camera===0?5.7:0)*sa,tz=state.z+(camera===0?5.7:0)*ca;
    const project=(x,y,z)=>{
      const lateral=(x-tx)*ca+(z-tz)*sa;
      const depth=(x-tx)*sa-(z-tz)*ca;
      if(depth<2.0)return null;
      return [w*.5+f*lateral/depth,horizon+f*((ground+rideHeight-y)/depth+incline*.70)];
    };
    const polygon=(pts,color)=>{if(pts.some(p=>!p))return;ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)ctx.lineTo(...pts[i]);ctx.closePath();ctx.fill();};
    if(menu&&this.hero.naturalWidth){
      const r=Math.max(w/this.hero.naturalWidth,h/this.hero.naturalHeight), bw=this.hero.naturalWidth*r,bh=this.hero.naturalHeight*r;
      ctx.drawImage(this.hero,(w-bw)*(w<h?.66:.50),(h-bh)/2,bw,bh);return;
    }
    const sky=ctx.createLinearGradient(0,0,0,horizon);sky.addColorStop(0,a?'#507da8':coast?'#5a96c0':forest?'#688997':'#558eaf');sky.addColorStop(1,coast?'#d4dfe2':forest?'#d4ddcf':'#e9e2cd');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    const camOffset=(near.x||0)*.045+(near.z||0)*.028;
    for(let row=0;row<4;row++){
      const front=horizon+h*(.006+.022*row),height=h*((a?.147:coast?.026:forest?.09:.063)-.006*row);
      let pts=[[0,horizon+h*.08]];
      for(let i=0;i<=32;i++){
        const t=i/32,v=t*11+camOffset*.045+head*1.7+row*18.7;
        const pattern=(Math.sin(v*2.49)*.45+Math.sin(v*1.39+3)*.38+Math.cos(v*3.17+2)*.17);
        pts.push([t*w,front-height*Math.pow(Math.abs(pattern),a?.74:1.4)]);
      }
      pts.push([w,horizon+h*.08]);polygon(pts,(a?['#a4b8c7','#87969d','#718a8b','#627968']:['#b8bcb0','#a1a585','#838d63','#6a7951'])[row]);
    }
    const grd=ctx.createLinearGradient(0,horizon,0,h);grd.addColorStop(0,a?'#647a59':coast?'#6a9d9c':forest?'#56664b':'#727747');grd.addColorStop(1,a?'#435844':coast?'#65746a':forest?'#394737':'#515a33');ctx.fillStyle=grd;ctx.fillRect(0,horizon,w,h-horizon);
    const list=[];
    for(let j=-8;j<=153;j++){const q=track.sample(near.s+j*3.3),depth=(q.x-tx)*sa-(q.z-tz)*ca;list.push({q,depth});}
    const half=track.roadWidth*.5, wall=track.barrierHalfWidth??10;
    const v=(q,d,y=0)=>project(q.x+q.nx*d,(q.y??0)+d*(q.bank??0)+y,q.z+q.nz*d);
    const strip=(a,b,l,r,c,y=0)=>polygon([v(a,l,y),v(a,r,y),v(b,r,y),v(b,l,y)],c);
    const wallFace=(a,b,d,y1,y2,c)=>polygon([v(a,d,y1),v(b,d,y1),v(b,d,y2),v(a,d,y2)],c);
    for(let i=list.length-1;i>0;i--){
      const q=list[i].q,p=list[i-1].q;
      if(list[i].depth<2||list[i-1].depth<2)continue;
      const mark=Math.floor(q.s/4), mix=mark%2;
      strip(p,q,-wall,wall,mix?'#969477':'#85856b');
      strip(p,q,-half,half,mix?'#4f5250':'#4c504e');
      for(const side of [-1,1]){
        strip(p,q,side*(half-.18),side*(half-.04),'#efefdc');
        strip(p,q,side*half,side*(half+.74),mix?'#c44d3d':'#e2dcc8');
        wallFace(p,q,side*wall,.15,.87,mix?'#b9babc':'#a2a5a7');
        wallFace(p,q,side*wall,.84,1.02,'#ded9cb');
        if(i%(forest?4:coast?9:6)===0){
          const base=v(q,side*(wall+5),0),top=v(q,side*(wall+5),a?8:6);
          if(base&&top&&list[i].depth>13&&base[0]>-100&&base[0]<w+100){
            let r=(base[1]-top[1])*(a?.24:.46);
            polygon([[base[0]-r*.12,base[1]], [base[0]+r*.12,base[1]], [base[0]+r*.05,top[1]], [base[0]-r*.05,top[1]]],'#544638');
            if(a){for(let j=2;j>=0;j--){const sy=top[1]+r*.62*j;polygon([[top[0],sy-r*.4],[top[0]-r*(.7+.13*j),sy+r*1.4],[top[0]+r*(.7+.13*j),sy+r*1.4]],['#31473b','#3e5441','#4b614d'][j]);}}
            else {ctx.fillStyle='#344a36';ctx.beginPath();ctx.ellipse(top[0],top[1]+r*.52,r,r*.54,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#465f42';ctx.beginPath();ctx.ellipse(top[0]-r*.12,top[1]+r*.34,r*.84,r*.41,0,0,Math.PI*2);ctx.fill();}
          }
        }
      }
      if(p.s>q.s)for(let z=0;z<12;z++){const d=-half+z*half/6;strip(p,q,d,d+half/6,z%2?'#272b29':'#f3ecda',.05);}
    }
    if(camera===1&&!menu){
      const k=h*.19;
      const dash=ctx.createLinearGradient(0,h-k,0,h);dash.addColorStop(0,'#454641');dash.addColorStop(.3,'#242725');dash.addColorStop(1,'#111411');
      polygon([[0,h],[0,h-.70*k],[w*.25,h-.96*k],[w*.53,h-k],[w,h-.63*k],[w,h]],dash);
      const x=w*.33,y=h*.98,r=Math.min(w*.21,h*.16);ctx.beginPath();ctx.lineWidth=r*.13;ctx.strokeStyle='#111';ctx.arc(x,y,r,0,2*Math.PI);ctx.stroke();
      polygon([[x-r*.85,y-r*.25],[x+r*.85,y-r*.25],[x+r*.59,y+r*.13],[x-r*.59,y+r*.13]],'#151816');
      ctx.fillStyle='#eab043';ctx.beginPath();ctx.arc(x,y,r*.10,0,Math.PI*2);ctx.fill();
    }else if(camera===0||menu){
      const cw=Math.min(w*.39,h*.62),ch=cw*.43,x=menu?w*(w<h?.65:.7):w*.5,y=h*.77, Q=(u,v)=>[x+cw*u,y+ch*v];
      if(this.sprite.naturalWidth){const ih=cw*this.sprite.naturalHeight/this.sprite.naturalWidth;ctx.drawImage(this.sprite,x-cw*.5,y-ih*.67,cw,ih);}
      else {
        ctx.fillStyle='#0006';ctx.beginPath();ctx.ellipse(x,y+ch*.37,cw*.55,ch*.23,0,0,Math.PI*2);ctx.fill();
        const red=ctx.createLinearGradient(x,y-ch*.42,x,y+ch*.4);red.addColorStop(0,'#ff6d4c');red.addColorStop(.37,'#c42318');red.addColorStop(1,'#790f0b');
        polygon([Q(-.43,.40),Q(-.46,.05),Q(-.35,-.43),Q(.35,-.43),Q(.46,.05),Q(.43,.40)],red);
        polygon([Q(-.31,-.29),Q(-.25,-.61),Q(.25,-.61),Q(.31,-.29)],'#282f2e');
        polygon([Q(-.48,-.31),Q(-.49,-.40),Q(.49,-.40),Q(.48,-.31)],'#ee4730');
        polygon([Q(-.48,-.34),Q(-.40,-.32),Q(-.36,.17),Q(-.46,.17)],red);
        polygon([Q(.48,-.34),Q(.40,-.32),Q(.36,.17),Q(.46,.17)],red);
        polygon([Q(-.40,-.03),Q(.40,-.03),Q(.40,.23),Q(-.40,.23)],'#242321');
        for(const x of [-.34,-.23,.23,.34]){const p=Q(x,.105);ctx.beginPath();ctx.arc(...p,ch*.09,0,2*Math.PI);ctx.fillStyle=state.brake>.2?'#ff6749':Math.abs(x)>.3?'#e48a38':'#b61f17';ctx.fill();}
      }
    }
  }
}
