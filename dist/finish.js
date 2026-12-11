// Linear-light finishing pass for a real-time scene. Keeps the model detail;
// only high-contrast subpixel edges are blended. Contact occlusion uses actual
// scene depths, not a vignette or an illustration composited over gameplay.
export const finishVertex=`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
export const finishFragment=`
uniform sampler2D sceneColor, sceneDepth;
uniform vec2 pixel;
uniform mat4 invProjection;
uniform float useAO;
varying vec2 vUv;
vec3 fromDepth(vec2 xy,float d){
 vec4 p=invProjection*vec4(xy*2.-1.,d*2.-1.,1.);
 return p.xyz/p.w;
}
float depthAt(vec2 uv){return texture2D(sceneDepth,clamp(uv,vec2(.0001),vec2(.9999))).r;}
float contrastValue(vec3 c){return sqrt(max(0.,dot(c,vec3(.2126,.7152,.0722))));}
float cavity(vec2 uv,float d){
 // Take derivatives before any depth-dependent early-out. Forming a gradient
 // on only part of a quad causes broken silhouettes on mobile GPU drivers.
 vec3 p=fromDepth(uv,d);
 vec3 vx=dFdx(p),vy=dFdy(p);
 float z=-p.z;
 if(d>=.99999||z>51.||z<.15||max(length(vx),length(vy))>.26*z)return 1.;
 vec3 rawNormal=cross(vx,vy);
 vec3 nor=rawNormal*inversesqrt(max(1.e-20,dot(rawNormal,rawNormal)));
 float falloff=1.-smoothstep(14.,51.,z);
 // Reproject a world-space radius with the actual cockpit/chase lens.
 float rPx=clamp(.43/(2.*z*pixel.y*invProjection[1].y),2.,16.);
 // Fixed, diametrically opposed contacts on alternating radial rings.
 // No per-sample trigonometry or animated noise to crawl as the car moves.
 vec2 dir=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<.5
   ? vec2(1.,0.) : vec2(.92387953,.38268343);
 mat2 step45=mat2(.70710678,.70710678,-.70710678,.70710678);
 float occ=0.;
 for(int i=0;i<8;i++){
  // Nearest depth taps must be unprojected at pixel centres, not at a
  // filtered coordinate, or even a flat inclined road appears occluded.
  vec2 tap=floor(dir*rPx*((i%2==0)?.57:1.)+.5);
  vec2 qUv=clamp(uv+tap*pixel,pixel*.5,1.-pixel*.5);
  dir=step45*dir;
  float dq=depthAt(qUv);
  if(dq<.99999){
   vec3 off=fromDepth(qUv,dq)-p;
   float dd=length(off);
   float signal=max(0.,dot(nor,off)-.010)/max(dd,.025);
   occ+=signal*(1.-smoothstep(.15,.67,dd));
  }
 }
 return 1.-min(.36,occ*.17)*falloff;
}
void main(){
 vec3 here=texture2D(sceneColor,vUv).rgb;
 vec3 a=texture2D(sceneColor,vUv+pixel*vec2(-1.,-1.)).rgb;
 vec3 b=texture2D(sceneColor,vUv+pixel*vec2(1.,-1.)).rgb;
 vec3 c=texture2D(sceneColor,vUv+pixel*vec2(-1.,1.)).rgb;
 vec3 d=texture2D(sceneColor,vUv+pixel*vec2(1.,1.)).rgb;
 float l0=contrastValue(here),l1=contrastValue(a),l2=contrastValue(b),l3=contrastValue(c),l4=contrastValue(d);
 float lo=min(l0,min(min(l1,l2),min(l3,l4))),hi=max(l0,max(max(l1,l2),max(l3,l4)));
 if(hi-lo>max(.039,hi*.095)){
  vec2 dir=vec2(-((l1+l2)-(l3+l4)),(l1+l3)-(l2+l4));
  float reduction=max((l1+l2+l3+l4)*.022,.012);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduction),vec2(-6.0),vec2(6.0))*pixel;
  vec3 smoothA=.5*(texture2D(sceneColor,vUv-dir/6.).rgb+texture2D(sceneColor,vUv+dir/6.).rgb);
  vec3 smoothB=smoothA*.5+.25*(texture2D(sceneColor,vUv-.5*dir).rgb+texture2D(sceneColor,vUv+.5*dir).rgb);
  float q=contrastValue(smoothB);
  here=mix(here,q>=lo&&q<=hi?smoothB:smoothA,.88);
 }
 if(useAO>.5)here*=cavity(vUv,depthAt(vUv));
 gl_FragColor=vec4(here,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
export function makeFinish(T,renderer){
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,stencilBuffer:false});
 target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
 target.depthTexture.minFilter=target.depthTexture.magFilter=T.NearestFilter;
 const post=new T.Scene(), ortho=new T.Camera();
 const options={sceneColor:{value:target.texture},sceneDepth:{value:target.depthTexture},pixel:{value:new T.Vector2(1,1)},invProjection:{value:new T.Matrix4()},useAO:{value:1}};
 const material=new T.ShaderMaterial({uniforms:options,vertexShader:finishVertex,fragmentShader:finishFragment,depthWrite:false,depthTest:false});
 const screen=new T.Mesh(new T.PlaneGeometry(2,2),material);screen.frustumCulled=false;post.add(screen);
 const size=new T.Vector2();let disabled=false;
 return {
  render(scene,camera,ao=true){
    if(disabled){renderer.render(scene,camera);return;}
    try{
      renderer.getDrawingBufferSize(size);
      if(size.x<2||size.y<2){renderer.render(scene,camera);return;}
      if(target.width!==size.x||target.height!==size.y){
        target.setSize(size.x,size.y);options.pixel.value.set(1/size.x,1/size.y);
      }
      options.useAO.value=ao?1:0;options.invProjection.value.copy(camera.projectionMatrixInverse);
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      renderer.setRenderTarget(null);renderer.render(post,ortho);
    }catch(e){
      console.warn('Scene finish unavailable:',e);disabled=true;renderer.setRenderTarget(null);renderer.render(scene,camera);
    }
  },
  dispose(){target.dispose();screen.geometry.dispose();material.dispose();}
 };
}
