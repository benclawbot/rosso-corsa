// A separate high-resolution solar depth map in *car coordinates*. Translating
// the vehicle changes only worldToShadow, not the depth texture. The scenery's
// much larger map can therefore update on a coarser grid without leaving the
// vehicle's shadow behind. No second directional light or screen-space decal.
export function makeVehicleSun(T, renderer, mobile) {
  const size = mobile ? 512 : 768;
  const depth = new T.DepthTexture(size, size, T.UnsignedIntType);
  depth.compareFunction = T.LessEqualCompare;
  depth.magFilter = depth.minFilter = T.LinearFilter;
  const target = new T.WebGLRenderTarget(size, size, {
    depthTexture: depth, generateMipmaps: false, depthBuffer: true,
    minFilter: T.NearestFilter, magFilter: T.NearestFilter,
  });
  const near = new T.Scene();
  const camera = new T.OrthographicCamera(-2.65, 2.65, 2.65, -2.65, .1, 10.1);
  const focus = new T.Vector3(0, .55, 0);
  const depthOnly = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
  const uvBias = new T.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1);
  const objectToShadow = new T.Matrix4();
  const worldToShadow = new T.Matrix4();
  const inverse = new T.Matrix4();
  const incoming = new T.Vector3(), previous = new T.Vector3();
  const used = new WeakSet(), groups = new WeakSet();
  let vehicle, wheels, lastSteer = 99;
  const shadowCode = T.ShaderChunk.lights_fragment_begin.replace(
    'directionalLightShadow = directionalLightShadows[ i ];',
    'directionalLightShadow = directionalLightShadows[ i ];\n' +
    'if ( receiveShadow ) directLight.color *= rcVisibility(dot(geometryNormal, directLight.direction));'
  );
  const sun = `
    varying vec3 rcSunPos;
    uniform highp sampler2DShadow rcSun;
    float rcVisibility(float NoL){
      vec3 p=rcSunPos;
      if (NoL <= 0. || any(greaterThan(abs(p-.5), vec3(.499)))) return 1.;
      // Receiver slope in a 10 m deep light volume; no detached cm-wide
      // bias around the wheel wells or horizontal body panels.
      float texel = ${(1/size).toFixed(9)};
      float slope = sqrt(max(0.,1.-NoL*NoL))/max(.12,NoL);
      p.z -= .00024 + (.53*texel)*min(6.,slope*1.43);
      vec2 a = vec2(.66,.28)*texel;
      vec2 b = vec2(-a.y,a.x);
      return .25*(texture(rcSun,p+vec3(a,0.))+texture(rcSun,p-vec3(a,0.))
                 +texture(rcSun,p+vec3(b,0.))+texture(rcSun,p-vec3(b,0.)));
    }
  `;
  function bind(o,car=false) {
    const mat = o.material;
    if (!o.receiveShadow || !mat?.isMeshStandardMaterial || used.has(mat)) return;
    used.add(mat);
    const setup = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    // Three substitutes scene.environmentIntensity for material.envMapIntensity
    // on implicit environment maps. Preserve each body's specular setting
    // without overexposing the diffuse component or the asphalt.
    const spec = car && (mat.clearcoat || mat.metalness>.35 || mat.transparent)
      ? Math.min(1.55, mat.envMapIntensity * (mat.clearcoat ? 1.02 : .92)) : 1;
    mat.customProgramCacheKey = () => key + ':rc-sun-' + size + ':' + spec;
    mat.onBeforeCompile = function(shader, r) {
      setup.call(this, shader, r);
      if (spec!==1) {
        const radiance = T.ShaderChunk.envmap_physical_pars_fragment.replace(
          'return envMapColor.rgb * envMapIntensity;',
          'return envMapColor.rgb * envMapIntensity * ' + spec.toFixed(3) + ';'
        );
        shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',radiance);
      }
      shader.uniforms.rcSun = {value: depth};
      shader.uniforms.rcProjection = {value: worldToShadow};
      shader.vertexShader = 'uniform mat4 rcProjection; varying vec3 rcSunPos;\n' +
        shader.vertexShader.replace('#include <worldpos_vertex>', `
          #include <worldpos_vertex>
          rcSunPos = (rcProjection * worldPosition).xyz;
        `);
      shader.fragmentShader = sun + shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',shadowCode);
    };
    mat.needsUpdate = true;
  }
  function prepare(model) {
    const {root} = model;
    root.updateMatrixWorld(true);
    inverse.copy(root.matrixWorld).invert();
    const body = [];
    root.traverse(o=>{
      bind(o,true);
      if (!o.castShadow || !o.isMesh) return;
      o.castShadow = false; // Never bake the car into the static world map.
      // Wheels cast from their actual footprint, not the thousands of tiny
      // spokes, brake details and tread facets hidden inside the tire.
      if (o.parent !== root) return;
      const pos = o.geometry.getAttribute('position').clone();
      pos.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
      const indices = o.geometry.index?.array;
      if (!indices) body.push(pos.array);
      else {
        const p = new Float32Array(3*indices.length);
        for (let i=0; i<indices.length; ++i) {
          const j=indices[i];p[i*3]=pos.getX(j);p[i*3+1]=pos.getY(j);p[i*3+2]=pos.getZ(j);
        }
        body.push(p);
      }
    });
    const positions = new Float32Array(body.reduce((n,p)=>n+p.length, 0));
    let at=0;
    for (const p of body) { positions.set(p,at); at+=p.length; }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(positions,3));
    near.add(new T.Mesh(g,depthOnly));
    // The tire envelope is rotationally symmetric. Spinning the wheels does
    // not require redrawing this texture when driving down a straight.
    const cylinder = new T.CylinderGeometry(1,1,1,28).rotateZ(Math.PI/2);
    wheels = model.wheels.map(w=>{
      const o=new T.Mesh(cylinder,depthOnly);
      const radius=w.radius??w.steer.position.y;
      o.scale.set(w.front?.23:.34,radius*.98,radius*.98);
      near.add(o);
      return o;
    });
    vehicle = model;
  }
  return {
    update(model, world, direction, force) {
      if (!vehicle) prepare(model);
      if (!groups.has(world)) { world.traverse(bind); groups.add(world); }
      inverse.copy(model.root.matrixWorld).invert();
      incoming.copy(direction).transformDirection(inverse);
      const steer=model.wheels[0]?.steer.rotation.y??0;
      const moved = incoming.distanceToSquared(previous) > .000005 ||
                    Math.abs(steer-lastSteer) > .025 ||
                    wheels.some((o,i)=>Math.abs(o.position.y-model.wheels[i].steer.position.y)>.006);
      if (force || moved) {
        previous.copy(incoming); lastSteer=steer;
        for (let i=0;i<wheels.length;i++) {
          wheels[i].position.copy(model.wheels[i].steer.position);
          wheels[i].quaternion.copy(model.wheels[i].steer.quaternion);
        }
        camera.position.copy(focus).addScaledVector(incoming,5.1);
        camera.lookAt(focus);camera.updateMatrixWorld();
        objectToShadow.copy(uvBias).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
        const prior=renderer.getRenderTarget();
        try {renderer.setRenderTarget(target); renderer.render(near,camera);}
        finally {renderer.setRenderTarget(prior);}
      }
      worldToShadow.multiplyMatrices(objectToShadow, inverse);
    }
  };
}
