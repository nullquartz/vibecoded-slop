// Smoke, sparks, skid marks, rain, and the post-processing chain.
{
  const U = AO.U;
  const VS = `attribute vec4 aCol; attribute float aSize; varying vec4 vC; uniform float uH; void main(){ vC=aCol; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(aSize*uH/-p.z,420.); }`;
  class Particles {
    constructor(scene, n, add) {
      this.n = n; this.k = 0; this.d = Array.from({ length: n }, () => ({ life: 0 })); const g = this.g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
      this.m = new THREE.ShaderMaterial({ uniforms: { uH: { value: 600 } }, vertexShader: VS, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
        fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=${add ? 'pow(max(0.,1.-d),1.6)' : 'smoothstep(1.,.1,d)'}; if(a<.01) discard; gl_FragColor=vec4(vC.rgb,vC.a*a); }` });
      const p = this.p = new THREE.Points(g, this.m); p.frustumCulled = false; p.renderOrder = 5; scene.add(p);
    }
    add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 0) { Object.assign(this.d[this.k = (this.k + 1) % this.n], { x, y, z, vx, vy, vz, life, max: life, s0, s1, r, g, b, a, grav, drag }); }
    tick(dt, h) {
      const P = this.g.attributes.position.array, C = this.g.attributes.aCol.array, S = this.g.attributes.aSize.array; this.m.uniforms.uH.value = h;
      this.d.forEach((q, i) => {
        if (q.life <= 0) { S[i] = 0; C[i * 4 + 3] = 0; P[i * 3 + 1] = -999; return; }
        q.life -= dt; const k = Math.exp(-q.drag * dt); q.vx *= k; q.vz *= k; q.vy = q.vy * k - q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const t = 1 - Math.max(0, q.life) / q.max;
        P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; C[i * 4] = q.r; C[i * 4 + 1] = q.g; C[i * 4 + 2] = q.b; C[i * 4 + 3] = q.a * (1 - t) * Math.min(1, t * 8 + .2); S[i] = U.lerp(q.s0, q.s1, Math.sqrt(t));
      });
      for (const k of ['position', 'aCol', 'aSize']) this.g.attributes[k].needsUpdate = true;
    }
  }
  class Skids {
    constructor(scene, n = 1400) {
      this.n = n; this.k = 0; this.last = {}; this.pos = new Float32Array(n * 12); this.a = new Float32Array(n * 16); const g = this.g = new THREE.BufferGeometry(), idx = [];
      for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.a, 4)); g.setIndex(idx);
      this.m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.m.frustumCulled = false; this.m.renderOrder = 1; scene.add(this.m);
    }
    mark(key, x, y, z, nx, nz, w, a) {
      const l = this.last[key], c = { x1: x - nx * w, z1: z - nz * w, x2: x + nx * w, z2: z + nz * w, y: y + .03, a, x, z }; 
      if (!l || a <= 0) { this.last[key] = a > 0 ? c : null; return; }
      const d = (l.x - x) ** 2 + (l.z - z) ** 2; if (d < .16) return; this.last[key] = c; if (d > 36) return;
      const i = this.k = (this.k + 1) % this.n; this.pos.set([l.x1, l.y, l.z1, l.x2, l.y, l.z2, c.x1, c.y, c.z1, c.x2, c.y, c.z2], i * 12); this.a.set([0, 0, 0, l.a, 0, 0, 0, l.a, 0, 0, 0, a, 0, 0, 0, a], i * 16); this.dirty = true;
    }
    tick() { if (this.dirty) { this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true; this.dirty = false; } }
  }
  class Rain {
    constructor(scene, n = 1400) {
      const p = new Float32Array(n * 6), e = new Float32Array(n * 2), r = U.rng(1); for (let i = 0; i < n; i++) { const x = r() * 50, y = r() * 24, z = r() * 50; p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
      this.u = { t: { value: 0 }, c: { value: new THREE.Vector3() }, v: { value: new THREE.Vector3() } };
      this.m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute float e; uniform float t; uniform vec3 c,v; varying float a; void main(){ vec3 s=vec3(50.,24.,50.); vec3 q=position+vec3(1.5,-22.,0.)*t; q=mod(q-c+s*.5,s)-s*.5+c; q+=e*(vec3(1.5,-22.,0.)-v)*.03; a=e*.42+.10; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`, fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(.7,.78,.95,a); }' })); this.m.frustumCulled = false; this.m.renderOrder = 6; scene.add(this.m);
    }
    tick(t, cam, v) { this.u.t.value = t; this.u.c.value.copy(cam); this.u.v.value.copy(v).multiplyScalar(.6); }
  }

  const FINAL = {
    uniforms: { tDiffuse: { value: null }, blur: { value: 0 }, ab: { value: 0 }, vig: { value: .32 }, expo: { value: 1 }, sat: { value: 1 }, tint: { value: new THREE.Vector3(1, 1, 1) }, time: { value: 0 }, flash: { value: new THREE.Vector4(0, 0, 0, 0) }, ctr: { value: new THREE.Vector2(.5, .52) } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float blur,ab,vig,expo,sat,time; uniform vec3 tint; uniform vec4 flash; uniform vec2 ctr;
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453);}
      void main(){
        vec2 d=vUv-ctr; float r=length(d*vec2(1.25,1.)); float m=smoothstep(.16,.75,r); vec3 c=vec3(0.);
        if(blur>.004){ float j=h(gl_FragCoord.xy)*.5; for(int i=0;i<9;i++){ float k=(float(i)+j)/9.; vec2 q=vUv-d*blur*m*k; float s=ab*m*.012; c+=vec3(texture2D(tDiffuse,q-d*s).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q+d*s).b); } c/=9.; }
        else c=texture2D(tDiffuse,vUv).rgb;
        c=aces(c*expo*tint*1.35); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,sat); c*=1.-vig*smoothstep(.35,.95,r);
        c=mix(c,flash.rgb,flash.a*(.25+.75*m)); c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));
        gl_FragColor=vec4(c+(h(gl_FragCoord.xy)-.5)*.014,1.); }`,
  };
  AO.makePost = (renderer, scene, camera, grade, quality) => {
    if (quality < 1) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = grade.exposure * 1.2; return { u: THREE.UniformsUtils.clone(FINAL.uniforms), render: () => renderer.render(scene, camera), resize() { }, dispose() { } }; }
    renderer.toneMapping = THREE.NoToneMapping;
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2()), rt = new THREE.WebGLRenderTarget(sz.x, sz.y, { type: THREE.HalfFloatType, samples: quality > 1 ? 4 : 2 });
    const c = new THREE.EffectComposer(renderer, rt); c.setPixelRatio(1); c.setSize(sz.x, sz.y); let ao = null;
    if (quality > 1) { ao = new THREE.N8AOPass(scene, camera, sz.x, sz.y); Object.assign(ao.configuration, { aoRadius: 2.2, distanceFalloff: 1, intensity: 3.2, gammaCorrection: false, halfRes: true, aoSamples: 12, denoiseSamples: 6, denoiseRadius: 10 }); ao.beautyRenderTarget.samples = 4; c.addPass(ao); }
    else c.addPass(new THREE.RenderPass(scene, camera));
    const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(sz.x / 2, sz.y / 2), grade.bloom, .55, 1.0); c.addPass(bloom);
    const f = new THREE.ShaderPass(FINAL); f.uniforms.expo.value = grade.exposure; f.uniforms.sat.value = grade.sat; f.uniforms.tint.value.set(...grade.tint); c.addPass(f);
    return { u: f.uniforms, render: () => c.render(), resize() { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); c.setSize(s.x, s.y); }, dispose() { bloom.dispose(); if (ao && ao.dispose) ao.dispose(); f.dispose(); c.dispose(); rt.dispose(); } };
  };

  // Planar mirror of the flat city street, used by the wet road shader.
  AO.makeMirror = (renderer, W, w, h) => {
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.PerspectiveCamera(), dir = new THREE.Vector3(), t = new THREE.Vector3(); W.reflect.tex.value = rt.texture; W.reflect.on.value = 1;
    const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    return {
      render(camera, hide) {
        camera.updateMatrixWorld(); camera.getWorldDirection(dir); cam.position.set(camera.position.x, -camera.position.y, camera.position.z); t.copy(cam.position).add(new THREE.Vector3(dir.x, -dir.y, dir.z)); cam.up.set(0, 1, 0); cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = camera.near; cam.far = 700; cam.updateProjectionMatrix(); cam.lookAt(t); cam.updateMatrixWorld(); 
        W.reflect.mat.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
        hide.forEach(o => { o._v = o.visible; o.visible = false; }); const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(W.scene, cam); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = sh; hide.forEach(o => { o.visible = o._v; });
      }, dispose() { rt.dispose(); },
    };
  };
  // One cube face per frame around the player's car, for reflections in its paint.
  AO.makeLive = (renderer, scene, car) => {
    const rt = new THREE.WebGLCubeRenderTarget(192, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(.4, 450, rt); let n = 0; car.live.value = rt.texture;
    const face = i => { const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt, i); renderer.clear(); renderer.render(scene, cc.children[i]); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = sh; };
    return { render(p) { car.root.visible = false; cc.position.set(p.x, p.y + .9, p.z); cc.updateMatrixWorld(); if (!n) { cc.coordinateSystem = renderer.coordinateSystem; cc.updateCoordinateSystem(); for (let i = 0; i < 6; i++) face(i); car.liveOn.value = 1; } else face(n % 6); n++; car.root.visible = true; }, dispose() { rt.dispose(); } };
  };
  Object.assign(AO, { Particles, Skids, Rain });
}
