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
 if(d>=.99985||useAO<.5)return 1.;
 vec3 p=fromDepth(uv,d);
 float z=-p.z;
 if(z>57.||z<.15)return 1.;
 vec3 vx=dFdx(p),vy=dFdy(p);
 vec3 nor=normalize(cross(vx,vy));
 if(max(length(vx),length(vy))>.26*z)return 1.;
 float falloff=1.-smoothstep(14.,51.,z);
 float rPx=clamp(.43/(-p.z)*.83/pixel.y,2.,15.);
 float angle=2.39996323*(mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y)*3.,5.)/5.);
 float occ=0.;
 for(int i=0;i<8;i++){
  float j=float(i);
  float k=angle+j*.7853982;
  vec2 duv=vec2(cos(k),sin(k))*pixel*rPx*(i<4?.58:1.);
  vec2 qUv=uv+duv;float dq=depthAt(qUv);
  if(dq<.9999){
   vec3 off=fromDepth(qUv,dq)-p;
   float dd=length(off);
   float signal=max(0.,dot(nor,off)-.020)/max(dd,.025);
   occ+=signal*(1.-smoothstep(.15,.67,dd));
  }
 }
 return 1.-min(.34,occ*.164)*falloff;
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
 here*=cavity(vUv,depthAt(vUv));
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
