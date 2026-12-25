// Builds the visible world for a track: sky, terrain, road, barriers, scenery and lamps.
{
  const U = AO.U, V3 = THREE.Vector3;
  const col = c => new THREE.Color(c);

  const SKY_FRAG = `
    varying vec3 vDir; uniform vec3 top,mid,hor,sun,cloudCol,ground,ridge,sunDir; uniform float sunPow,stars,cloud,ridgeH,city,envMode,photo,off; uniform sampler2D pic;
    float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+7.;a*=.5;}return s;}
    void main(){
      vec3 d=normalize(vDir); float y=d.y;
      vec3 c=mix(hor,mid,smoothstep(0.,.22,y)); c=mix(c,top,smoothstep(.15,.75,y));
      float sd=max(dot(d,sunDir),0.);
      c+=sun*(pow(sd,sunPow)*6.+pow(sd,24.)*.22+pow(sd,5.)*.14);
      if(photo>.5){ float az=atan(d.x,d.z); c=pow(texture2D(pic,vec2(az/6.2831853+off,.012+max(y>=1.?1.5708:asin(clamp(y,0.,1.)),0.)/1.5708*.988)).rgb,vec3(2.2))*4.; c+=sun*(pow(sd,sunPow*3.)*(envMode>.5?0.:26.)+pow(sd,90.)*.35+pow(sd,14.)*.10); c=mix(hor,c,smoothstep(-.02,.075,y)); }
      if(y>0.&&photo<.5){
        vec2 q=d.xz/(y+.12);
        float n=fbm(q*1.1+3.); float cl=smoothstep(.48,.85,n+cloud*.18)*smoothstep(0.02,.2,y)*cloud;
        float lit=.75+.6*pow(sd,3.)+.35*(fbm(q*1.1+sunDir.xz*.35+3.)-n);
        c=mix(c,cloudCol*lit,cl);
        vec2 g=floor(d.xz/(y+.4)*160.); float st=step(.9965,h1(g)); c+=st*stars*h1(g+3.)*smoothstep(.1,.4,y)*(1.-cl);
      }
      float a=atan(d.x,d.z);
      float r=ridgeH*(.25+1.3*fbm(vec2(a*3.+20.,4.)))*min(1.,1.);
      if(ridgeH>0.&&city<.5&&y<r&&y>-.02){ c=mix(c,mix(ridge,hor,.45+.5*smoothstep(r,-.01,y)),smoothstep(r,r-.004,y)); }
      if(city>.5&&y>-.02){ float b=floor(a*38.); float hgt=.03+.13*h1(vec2(b,1.))*(.4+.6*h1(vec2(floor(a*7.),5.)));
        if(y<hgt){ c=mix(ridge,hor,.25*smoothstep(hgt,0.,y)); vec2 w=vec2(floor(a*300.),floor(y*260.)); if(h1(w)>.8) c+=mix(vec3(1.,.7,.35),vec3(.5,.7,1.),h1(w+9.))*.35; } }
      if(y<0.) c=mix(hor,ground,smoothstep(0.,-.12,y));
      if(envMode>.5&&city>.5){ // coloured light boxes so wet paint has something to reflect
        float k=smoothstep(.62,1.,sin(a*5.))*smoothstep(.05,.16,y)*smoothstep(.55,.3,y);
        c+=k*(mix(vec3(3.,.9,.35),vec3(.3,1.3,2.6),step(0.,sin(a*2.5+1.))))*1.1; c+=vec3(1.8,1.6,1.3)*smoothstep(.93,.99,sin(a*9.+1.))*smoothstep(.45,.6,y); }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  AO.makeSky = (def, env) => {
    const s = def.sky, u = {}; const c = k => ({ value: col(s[k]) });
    for (const k of ['top', 'mid', 'hor', 'sun', 'cloudCol', 'ground', 'ridge']) u[k] = c(k);
    for (const k of ['sunPow', 'stars', 'cloud', 'ridgeH', 'city']) u[k] = { value: s[k] };
    u.sunDir = { value: new V3(...def.light.dir).normalize() }; u.envMode = { value: env ? 1 : 0 };
    const pic = s.photo && AO.tex[s.photo[0]]; u.photo = { value: pic ? 1 : 0 }; u.pic = { value: pic || null }; u.off = { value: pic ? s.photo[1] / 360 - Math.atan2(def.light.dir[0], def.light.dir[2]) / 6.2831853 : 0 }; if (pic) u.hor.value.setRGB(...s.haze);
    const m = new THREE.Mesh(new THREE.SphereGeometry(env ? 50 : 2600, 48, 32), new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vDir; void main(){vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY_FRAG }));
    m.frustumCulled = false; m.renderOrder = -10; return m;
  };

  // --- textures -------------------------------------------------------------
  const speckle = (g, w, h, n, cols, max = 2) => { const r = U.rng(7); for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; const s = r() * max; g.fillRect(r() * w, r() * h, s, s); } };
  function roadTexture(def, id) {
    const day = def.night < .3, w = 1024, h = 1024, base = { docks: '#24262b', coast: '#4a4748', pass: '#46484a', mesa: '#605b58' }[id];
    return U.texture(w, h, g => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 60000, ['rgba(255,255,255,.05)', 'rgba(0,0,0,.08)'], 1.8);
      { const r = U.rng(6); for (let i = 0; i < 5; i++) { g.fillStyle = r() < .5 ? 'rgba(0,0,0,.2)' : 'rgba(255,255,255,.05)'; g.fillRect(w * (r() < .5 ? .05 : .55) + r() * 60, r() * h * .8, w * .2 + r() * 180, 60 + r() * 160); } } // repaired patches
      // Worn wheel tracks and tar seams
      for (const x of [.14, .27, .39, .61, .73, .86]) { const l = g.createLinearGradient((x - .05) * w, 0, (x + .05) * w, 0); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(.5, 'rgba(0,0,0,.17)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect((x - .05) * w, 0, .1 * w, h); }
      g.strokeStyle = 'rgba(8,8,10,.55)'; g.lineWidth = 3; const r = U.rng(3);
      for (let i = 0; i < 7; i++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - .5) * 60; y += r() * 40; g.lineTo(x, y); } g.stroke(); }
      const white = day ? '#d9d8d0' : '#c9ccd2', yellow = '#e0a81c';
      g.fillStyle = white; g.fillRect(w * .03, 0, 11, h); g.fillRect(w * .97 - 11, 0, 11, h);
      g.fillStyle = yellow; g.fillRect(w * .5 - 15, 0, 9, h); g.fillRect(w * .5 + 6, 0, 9, h);
      if (def.hw > 7.5) { g.fillStyle = white; for (const x of [.265, .735]) for (const y of [0, .5]) g.fillRect(w * x - 5, h * y, 10, h * .2); }
      speckle(g, w, h, 26000, [base], 2.2); // wear on the paint
    });
  }
  const SIGNS = ['NOODLES', 'HOTEL', 'ARCADE', 'TIRES', 'KARAOKE', 'GARAGE', 'PAWN', 'OPEN 24H', 'DINER', 'CLUB 9', 'BILLIARDS', 'TATTOO', 'BAR', 'RECORDS', 'PIZZA', 'MOTEL'];
  const signTexture = () => U.texture(1024, 1024, g => {
    const cs = ['#ff3b5c', '#28d7ff', '#ffc233', '#ff7a1a', '#5dff9b', '#d86bff'];
    g.textAlign = 'center'; g.textBaseline = 'middle';
    SIGNS.forEach((t, i) => {
      const c = cs[i % 6], x = (i % 2) * 512, y = (i >> 1) * 128; g.save(); g.translate(x + 256, y + 64);
      g.fillStyle = '#07070a'; g.fillRect(-256, -64, 512, 128); g.strokeStyle = c; g.lineWidth = 7; g.shadowColor = c; g.shadowBlur = 16; g.strokeRect(-240, -50, 480, 100);
      g.font = '700 70px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillStyle = c; g.fillText(t, 0, 5, 440); g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.55)'; g.fillText(t, 0, 5, 440); g.restore();
    });
  }, { clamp: true });
  // Four lit shopfronts side by side.
  const shopTexture = () => U.texture(2048, 256, g => { const r = U.rng(12); [['#ffcf8a', '#b3231b'], ['#9fe3ff', '#1c5f7a'], ['#ffd9b0', '#2f6b45'], ['#ff9fc4', '#5b2a6e']].forEach(([glow, awn], i) => {
    const x = i * 512; g.fillStyle = '#17171b'; g.fillRect(x, 0, 512, 256); for (const [a, w] of [[18, 190], [222, 84], [320, 174]]) { const l = g.createLinearGradient(0, 70, 0, 240); l.addColorStop(0, glow); l.addColorStop(1, '#4a3a30'); g.fillStyle = l; g.fillRect(x + a, 70, w, w === 84 ? 186 : 160); g.fillStyle = 'rgba(20,16,18,.75)'; for (let k = 0; k < w / 16; k++) { const h = 14 + r() * 60; g.fillRect(x + a + 4 + k * 16, 230 - h, 6 + r() * 7, h); } g.fillStyle = '#0c0c0e'; g.fillRect(x + a + w / 2 - 2, 70, 4, 186); }
    for (let k = 0; k < 16; k++) { g.fillStyle = k % 2 ? awn : '#d9d3c6'; g.fillRect(x + k * 32, 26, 32, 40); } g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 54, 512, 12);
  }); });
  const BRANDS = [['VOLTA', 'race fuel', '#e4312b', '#fff'], ['KITE', 'tyres', '#f2c200', '#141414'], ['NORDHAVN', 'coffee', '#0c5c4c', '#f3ead6'], ['APEX OUTLAWS', 'run the list', '#141414', '#f2c200']];
  const boardTexture = () => U.texture(1024, 1024, g => BRANDS.forEach(([a, b, bg, fg], i) => {
    g.fillStyle = bg; g.fillRect(0, i * 256, 1024, 256); g.fillStyle = fg; g.font = 'italic 800 170px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textBaseline = 'alphabetic'; g.fillText(a, 40, i * 256 + 160, 940); g.font = '600 56px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(b, 46, i * 256 + 225);
  }), { clamp: true });
  const chevronTex = () => U.texture(256, 256, (g, w) => { g.fillStyle = '#f2c200'; g.fillRect(0, 0, w, w); g.fillStyle = '#111'; g.beginPath(); g.moveTo(60, 20); g.lineTo(130, 20); g.lineTo(206, 128); g.lineTo(130, 236); g.lineTo(60, 236); g.lineTo(136, 128); g.fill(); }, { clamp: true });

  // Sweep a cross-section [[offset, height], ...] along samples i0..i1.
  function sweep(T, prof, o = {}) {
    const i0 = o.i0 || 0, i1 = o.i1 === undefined ? T.N : o.i1, m = prof.length, pos = [], uv = [], idx = [];
    let run = 0; const us = prof.map((p, j) => j ? (run += Math.hypot(p[0] - prof[j - 1][0], p[1] - prof[j - 1][1])) : 0);
    for (let n = i0; n <= i1; n++) {
      const i = U.mod(n, T.N);
      prof.forEach((p, j) => { const lat = p[0], b = T.bank[i] * U.clamp(lat, -T.wall, T.wall); pos.push(T.px[i] + T.rx[i] * lat, T.py[i] + b + p[1], T.pz[i] + T.rz[i] * lat); uv.push(o.fit ? us[j] / run : us[j] / (o.us || 4), n * T.ds / (o.vs || 4)); });
      if (n < i1) for (let j = 0; j < m - 1; j++) { const a = (n - i0) * m + j; idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  // --- the world -------------------------------------------------------------
  AO.buildWorld = (T, id, renderer, quality) => {
    AO.lite = quality < 1; // cheaper ground shader on Low
    const def = T.def, rand = U.rng(def.seed), scene = new THREE.Scene(), W = { scene, T, id, signs: [], update() { } };
    const L = def.light, wallO = T.wall, night = def.night;
    scene.fog = new THREE.FogExp2(L.fog, L.dens); if (def.sky.haze) scene.fog.color.setRGB(...def.sky.haze);
    const sky = AO.makeSky(def); scene.add(sky); W.sky = sky;
    const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(AO.makeSky(def, true));
    W.env = pm.fromScene(es, 0, .1, 100); scene.environment = W.env.texture; scene.environmentIntensity = L.env || .75; pm.dispose();
    scene.add(new THREE.HemisphereLight(L.hemi[0], L.hemi[1], L.hemi[2]));
    const sun = new THREE.DirectionalLight(L.sun[0], L.sun[1]); sun.userData.dir = new V3(...L.dir).normalize(); scene.add(sun, sun.target); W.sun = sun;
    if (quality > 0 && night < .8) { sun.castShadow = true; const c = sun.shadow.camera; c.left = c.bottom = -75; c.right = c.top = 75; c.near = 1; c.far = 260; sun.shadow.mapSize.setScalar(quality > 1 ? 4096 : 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; }
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, ...o });
    const put = (g, m, o = {}) => { const q = new THREE.Mesh(g, m); q.receiveShadow = o.recv !== false; q.castShadow = !!o.cast; if (o.ground) ground.add(q); else scene.add(q); return q; };
    const ground = new THREE.Group(); scene.add(ground); W.ground = ground;
    const vcol = std({ vertexColors: true });

    // Road
    if (def.wet) W.reflect = { tex: { value: null }, mat: { value: new THREE.Matrix4() }, on: { value: 0 }, time: { value: 0 } };
    const roadMat = AO.roadMat(roadTexture(def, id), !!def.wet, W.reflect);
    put(sweep(T, [-1, -.5, 0, .5, 1].map(f => [f * T.hw, 0]), { fit: true, vs: 24 }), roadMat, { ground: true });
    // Shoulders
    const shCol = { docks: 0x4a4b50, coast: 0x8f8062, pass: 0x6f6a58, mesa: 0xb98a5e }[id], shMat = AO.groundMat({ set: id, grass: id === 'pass' || id === 'coast' ? .3 : 0, scale: 1.3, side: THREE.DoubleSide });
    const lip = id === 'docks' ? .02 : -.03;
    for (const s of [1, -1]) { const o = [[T.hw, 0], [T.hw + .02, lip], [wallO + .3, lip], [wallO + 7, id === 'docks' ? lip : -1.2]].map(p => [p[0] * s, p[1]]); put(U.tint(sweep(T, s > 0 ? o : o.reverse(), { us: 5, vs: 5 }), shCol), shMat, { ground: true }); }
    // Kerbs on the inside of real corners
    const kerb = std({ map: U.texture(256, 512, (g, w, h) => { const r = U.rng(4); g.fillStyle = '#b9b5a9'; g.fillRect(0, 0, w, h); g.fillStyle = '#8f2a22'; g.fillRect(0, 0, w, h / 2); for (let i = 0; i < 2600; i++) { g.fillStyle = r() < .72 ? `rgba(38,34,30,${r() * .2})` : `rgba(210,200,185,${r() * .14})`; const q = 2 + r() * 16; g.fillRect(r() * w, r() * h, q * (.3 + r()), q * 2.4); } for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(14,13,13,${.08 + r() * .2})`; g.fillRect(r() * w, 0, 4 + r() * 14, h); } }), normalMap: AO.tex.concN, roughness: .8 });
    const runs = (test, min) => { const r = []; let a = -1; for (let i = 0; i <= T.N; i++) { const on = i < T.N && test(i); if (on && a < 0) a = i; if (!on && a >= 0) { if (i - a >= min) r.push([a, i - 1]); a = -1; } } return r; };
    for (const s of [1, -1]) for (const [a, b] of runs(i => -T.k[i] * s > 1 / 130, 5)) { const o = [[T.hw - .25, .015], [T.hw + .15, .07], [T.hw + .85, .05]].map(p => [p[0] * s, p[1]]); put(sweep(T, s > 0 ? o : o.reverse(), { i0: a - 2, i1: b + 2, us: 1.2, vs: 3 }), kerb, { ground: true }); }

    // Barriers
    const both = f => { for (const s of [1, -1]) f(s); };
    if (id === 'docks') {
      const c = std({ map: AO.tex.conc, normalMap: AO.tex.concN, color: 0xb9b6b0, side: THREE.DoubleSide, roughness: .8 });
      both(s => put(sweep(T, [[wallO, .1], [wallO + .12, .35], [wallO + .24, .95], [wallO + .5, .95], [wallO + .5, .1]].map(p => [p[0] * s, p[1]]), { us: 2, vs: 4 }), c, { cast: true }));
      const strip = new THREE.MeshBasicMaterial({ color: col(0xff7a1c).multiplyScalar(1.8), side: THREE.DoubleSide });
      both(s => put(sweep(T, [[wallO + .19, .74], [wallO + .2, .8]].map(p => [p[0] * s, p[1]])), strip, { recv: false }));
    } else {
      const steel = std({ color: id === 'mesa' ? 0xb9a48c : 0xb8bcc0, roughness: .45, metalness: .65, side: THREE.DoubleSide });
      both(s => put(sweep(T, [[wallO + .05, .4], [wallO, .5], [wallO + .07, .58], [wallO, .66], [wallO + .05, .78]].map(p => [p[0] * s, p[1]])), steel, { cast: true }));
      const post = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, 1.2, .12).translate(0, .15, 0), std({ color: 0x7d7a74 }), T.N * 2), M = new THREE.Matrix4(); let n = 0;
      for (let i = 0; i < T.N; i++) both(s => { const p = T.at(i * T.ds, s * (wallO + .18)); post.setMatrixAt(n++, M.makeTranslation(p.x, p.y, p.z)); }); post.frustumCulled = false; scene.add(post);
    }

    // Terrain
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    for (let i = 0; i < T.N; i++) { minx = Math.min(minx, T.px[i]); maxx = Math.max(maxx, T.px[i]); minz = Math.min(minz, T.pz[i]); maxz = Math.max(maxz, T.pz[i]); }
    W.bounds = [minx, maxx, minz, maxz];
    const M0 = id === 'docks' ? 300 : 520, GX = 270, GZ = 270, x0 = minx - M0, z0 = minz - M0, sx = (maxx - minx + 2 * M0) / GX, sz = (maxz - minz + 2 * M0) / GZ;
    const coast = def.coast && U.curve(def.coast);
    const base = (x, z) => {
      if (id === 'docks') return 0;
      if (id === 'coast') { const d = coast(z) + 42 - x; return d < 0 ? U.lerp(-4, -30, U.smooth(0, -120, d)) + U.fbm(x * .03, z * .03) * 7 : 4 + U.smooth(0, 90, d) * 14 + U.smooth(60, 620, d) * 120 * (.4 + U.fbm(x * .006, z * .006)) + U.fbm(x * .02, z * .02) * 22 + (1 - Math.abs(U.fbm(x * .012, z * .012 + 9) * 2.1 - 1)) ** 2 * 34 * U.smooth(20, 120, d); }
      if (id === 'pass') { const rg = 1 - Math.abs(U.fbm(x * .009 + 40, z * .009) * 2.1 - 1); return -14 + U.fbm(x * .0045 + 5, z * .0045) * 130 + rg * rg * 46 + U.fbm(x * .03, z * .03) * 16; }
      const m = U.fbm(x * .006 + 3, z * .006 + 1); return 8 + U.fbm(x * .015, z * .015) * 14 + U.smooth(.53, .57, m) * 34 + U.smooth(.61, .64, m) * 30;
    };
    const H = new Float32Array((GX + 1) * (GZ + 1));
    const hAt = (x, z) => {
      if (id === 'docks') return -.12;
      let w = 0, y = 0, m = 1e12; for (let i = 0; i < T.N; i += 4) { const dx = T.px[i] - x, dz = T.pz[i] - z, q = dx * dx + dz * dz + 20, k = 1 / (q * q * q); w += k; y += k * T.py[i]; if (q < m) m = q; }
      const d = Math.sqrt(m), far = id === 'mesa' ? 110 : 75; return U.lerp(y / w - 1.6, base(x, z), U.smooth(wallO + 8, wallO + far, d));
    };
    for (let j = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++) H[j * (GX + 1) + i] = hAt(x0 + i * sx, z0 + j * sz);
    const height = W.height = (x, z) => { const u = U.clamp((x - x0) / sx, 0, GX - .001), v = U.clamp((z - z0) / sz, 0, GZ - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, g = (p, q) => H[q * (GX + 1) + p]; return a + b < 1 ? g(i, j) + a * (g(i + 1, j) - g(i, j)) + b * (g(i, j + 1) - g(i, j)) : g(i + 1, j + 1) + (1 - a) * (g(i, j + 1) - g(i + 1, j + 1)) + (1 - b) * (g(i + 1, j) - g(i + 1, j + 1)); };
    {
      const pos = [], c = [], uv = [], idx = [], P = { docks: [0x2c2c32, 0x2c2c32, 0x2c2c32], coast: [0x7e8150, 0x8a7a52, 0x9a8468], pass: [0x77733c, 0x5b5a38, 0x85837c], mesa: [0xc48d60, 0xb0714a, 0xa9583a] }[id].map(col), t = new THREE.Color();
      for (let j = 0; j <= GZ; j++) for (let i = 0; i <= GX; i++) {
        const x = x0 + i * sx, z = z0 + j * sz, y = H[j * (GX + 1) + i], e = 6, sl = Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
        t.copy(P[0]).lerp(P[1], U.clamp(U.fbm(x * .02, z * .02) * 1.7 - .35, 0, 1)); t.lerp(P[2], U.smooth(.45, .95, sl));
        if (id === 'mesa') { const b = Math.sin(y * .55) * .5 + .5; t.lerp(col(0xd9a06c), U.smooth(.3, .8, sl) * b * .6); }
        if (id === 'pass' && y > 95) t.lerp(col(0xf2f5f8), U.smooth(95, 112, y) * (1 - U.smooth(.8, 1.4, sl)));
        if (id === 'coast' && y < 3) t.set(0xc9b083);
        pos.push(x, y, z); c.push(t.r, t.g, t.b); uv.push(x / 9, z / 9);
        if (i < GX && j < GZ) { const a = j * (GX + 1) + i, d = a + GX + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      put(g, AO.groundMat({ set: id, grass: { pass: 1, coast: .7 }[id] || 0 }), { ground: true });
    }

    // Instanced scatter. place() returns false when the spot is too near the road.
    const dummy = new THREE.Object3D();
    const clear = (x, z, r) => T.dist2(x, z) > r * r;
    const scatter = (geo, mat, list, cast = true) => {
      // Split by area so off-screen trees are culled.
      const cells = {}; for (const p of list) (cells[Math.floor(p.x / 260) + '_' + Math.floor(p.z / 260)] ||= []).push(p);
      for (const k in cells) { const l = cells[k], m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx || 0, p.r || 0, p.rz || 0); dummy.scale.set(p.sx || p.s || 1, p.sy || p.s || 1, p.sz || p.s || 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (p.c) m.setColorAt(i, col(p.c)); }); m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }
    };
    const beside = (n, min, max, f) => { for (let k = 0; k < n; k++) { const s = rand() * T.len, side = rand() < .5 ? -1 : 1, lat = side * (wallO + min + rand() ** 1.6 * (max - min)), p = T.at(s, lat); if (clear(p.x, p.z, wallO + min * .8) && !T.inTunnel(p.i)) f(p, side, Math.abs(lat)); } };
    const rock = (seed, flat = 1, detail = 2) => { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new V3().fromBufferAttribute(p, i), k = .7 + .6 * U.noise(v.x * 1.7 + seed, v.y * 1.7 + v.z * 1.3 + seed); p.setXYZ(i, v.x * k, v.y * k * flat, v.z * k); } g.computeVertexNormals(); return U.tint(g, 0xffffff); };

    if (id === 'pass' || id === 'coast') {
      if (id === 'pass') {
        const leaf = W.leaf = AO.leafMat(AO.tex.trees), sets = [[], [], [], [], [], [], [], []];
        beside(1700, 3.5, 150, p => { const h = 13 + rand() * 13; sets[rand() * 3 | 0].push({ x: p.x, y: height(p.x, p.z) - h * .07, z: p.z, r: rand() * 6, sx: h * 1.12, sy: h, sz: h * 1.12, c: [0xffffff, 0xd4dcc8, 0xb9c8b0][rand() * 3 | 0] }); });
        beside(560, 3, 60, p => { const h = 8 + rand() * 6; sets[3 + (rand() * 3 | 0)].push({ x: p.x, y: height(p.x, p.z) - .3, z: p.z, r: rand() * 6, s: h, c: [0xffffff, 0xffe2b8, 0xffc9a0][rand() * 3 | 0] }); });
        beside(700, 1.2, 40, p => { const h = 1.1 + rand() * 1.7; sets[7].push({ x: p.x, y: height(p.x, p.z) - h * .22, z: p.z, r: rand() * 6, sx: h * 1.5, sy: h, sz: h * 1.5, c: [0xb8a860, 0xd08a4a, 0x9aa860][rand() * 3 | 0] }); });
        sets.forEach((l, i) => { if (l.length) scatter(AO.treeCards(i), leaf, l); });
      } else {
        const parts = []; for (let i = 0; i < 6; i++) parts.push(U.tint(new THREE.CylinderGeometry(.17 - i * .012, .19 - i * .012, 1.5, 6).rotateZ(-.03 * i).translate(.03 * i * i, .7 + i * 1.4, 0), 0x7a6248));
        const fr = []; for (let i = 0; i < 17; i++) { const a = i / 17 * 6.283 * 2 + i * .4, up = .15 + (i % 3) * .42, L = 3.5 + (i % 4) * .3, g = new THREE.PlaneGeometry(1, 1.15, 7, 2), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getX(k) + .5, v = p.getY(k); p.setXYZ(k, u * L * (1 - u * .16), up * Math.sin(u * 2.2) * 1.7 - u * u * (2.3 - up) - Math.abs(v) * .42, v); } g.computeVertexNormals(); fr.push(U.tint(g.rotateY(a).translate(.9, 8.45, 0), i % 3 ? 0xffffff : 0xc9b878)); }
        const palms = [], sets = [[], [], []];
        for (let s = 8; s < T.len; s += 17) { const side = (s / 17 | 0) % 2 ? 1 : -1, p = T.at(s, side * (wallO + 2.6)); if (!T.inTunnel(p.i) && clear(p.x, p.z, wallO + 1.5)) palms.push({ x: p.x, y: p.y - .6, z: p.z, r: rand() * 6, s: .85 + rand() * .45 }); }
        beside(1500, 2, 130, p => { const y = height(p.x, p.z); if (y < 4) return; const big = rand() < .16, h = big ? 5 + rand() * 4 : 1 + rand() * 1.9; sets[big ? 1 : 0].push({ x: p.x, y: y - h * (big ? .04 : .22), z: p.z, r: rand() * 6, sx: h * 1.45, sy: h, sz: h * 1.45, c: [0xb9b070, 0xa8b078, 0xd0bc84][rand() * 3 | 0] }); });
        const leaf = W.leaf = AO.leafMat(AO.tex.trees); scatter(AO.treeCards(7), leaf, sets[0]); scatter(AO.treeCards(6), leaf, sets[1]);
        const fm = AO.leafMat(AO.frondTexture(), .01, .4); fm.vertexColors = true; W.leaf2 = fm; scatter(U.merge(parts), vcol, palms); scatter(U.merge(fr), fm, palms);
        // Hillside villas with lit windows
        const villas = []; beside(70, 14, 90, (p, side) => { const y = height(p.x, p.z); const rim = [0, 1, 2, 3, 4, 5, 6, 7].map(a => height(p.x + Math.cos(a * .785) * 9, p.z + Math.sin(a * .785) * 9)), lo = Math.min(...rim); if (y > 9 && Math.max(...rim) - lo < 7) villas.push({ x: p.x, y: lo - .5, z: p.z, r: p.h, sx: 9 + rand() * 7, sy: 5 + rand() * 4, sz: 8 + rand() * 5, c: [0xf1e4cf, 0xe5b99a, 0xf4ece0, 0xd9a487][rand() * 4 | 0] }); });
        const vb = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0); const vu = vb.attributes.uv; for (let i = 0; i < vu.count; i++) vu.setXY(i, vu.getX(i) * 4, vu.getY(i) * 2);
        scatter(U.tint(vb, 0xffffff), AO.wallMat({ glow: 1.1, lit: .5, street: .12, style: 0 }), villas); scatter(U.tint(new THREE.ConeGeometry(.78, 1, 4).rotateY(Math.PI / 4).translate(0, .5, 0), 0xa3492c), vcol, villas.map(v => ({ ...v, y: v.y + v.sy, sy: 2.2, c: 0 })));
      }
    }
    if (id !== 'docks') { const c = { coast: [0x9a7b5e, 0x7d6552], pass: [0x8a8a86, 0x6c6d6b], mesa: [0xb5653f, 0xc98456, 0x9a4e30] }[id], rocks = []; beside(id === 'mesa' ? 520 : 320, 3, 120, p => { const s = .4 + rand() ** 3 * 4.5; if (clear(p.x, p.z, wallO + 2 + s * 1.4)) rocks.push({ x: p.x, y: Math.min(height(p.x, p.z), height(p.x + s * .8, p.z), height(p.x - s * .8, p.z), height(p.x, p.z + s * .8), height(p.x, p.z - s * .8)) + s * .12, z: p.z, r: rand() * 6, rx: rand(), s, c: c[rand() * c.length | 0] }); }); scatter(rock(1, .8), AO.groundMat({ set: id, scale: 2.4, rock: 1 }), rocks); }
    if (id === 'mesa') {
      const arm = (x, y, h, s) => [U.tint(new THREE.CapsuleGeometry(.17, .7, 3, 7).rotateZ(Math.PI / 2).translate(x * .5, y, 0), 0x4f7040), U.tint(new THREE.CapsuleGeometry(.17, h, 3, 7).translate(x, y + h / 2, 0), 0x587a47)];
      const cactus = U.merge([U.tint((() => { const g = new THREE.CapsuleGeometry(.3, 3.6, 5, 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .13 * Math.cos(Math.atan2(p.getX(i), p.getZ(i)) * 14); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return g.translate(0, 1.8, 0); })(), 0x55774a), ...arm(.85, 1.7, 1.2), ...arm(-.8, 2.2, .9)]), cs = [], sage = [];
      beside(420, 2.5, 130, p => cs.push({ x: p.x, y: height(p.x, p.z) - .2, z: p.z, r: rand() * 6, s: .7 + rand() * .9 })); beside(1100, 1.5, 90, p => { const h = .8 + rand() * 1.1; sage.push({ x: p.x, y: height(p.x, p.z) - h * .22, z: p.z, r: rand() * 6, sx: h * 1.6, sy: h, sz: h * 1.6, c: [0xc9b98a, 0xe0c890, 0xb0a880][rand() * 3 | 0] }); });
      const cm = std({ vertexColors: true, roughness: .8, map: AO.tex.conc, color: new THREE.Color(3.2, 3.2, 2.7), normalMap: AO.tex.concN }); scatter(cactus, cm, cs); W.leaf = AO.leafMat(AO.tex.trees); scatter(AO.treeCards(7, 2), W.leaf, sage, false);
      // Buttes standing on the plain
      const strata = [0xb85c38, 0xcf7d4e, 0xa34d30, 0xdb9566, 0xb4603d];
      for (let k = 0, made = 0; k < 400 && made < 16; k++) {
        const x = U.lerp(x0 + 60, x0 + GX * sx - 60, rand()), z = U.lerp(z0 + 60, z0 + GZ * sz - 60, rand()), R = 26 + rand() * 46, h = 45 + rand() * 75; if (!clear(x, z, R * 1.7 + 45)) continue; made++;
        const prof = [[1.75, 0], [1.3, .22], [1.05, .3], [1, .55], [.94, .57], [.93, .92], [.86, 1], [0, 1.01]].map(p => new THREE.Vector2(p[0] * R, p[1] * h)), g = new THREE.LatheGeometry(prof, 26), p = g.attributes.position, c = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), q = .78 + .5 * U.noise(Math.cos(a) * 2.2 + made * 7, Math.sin(a) * 2.2 + 5); p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); const t = col(strata[(p.getY(i) / 11 + made | 0) % 5]); c.set([t.r, t.g, t.b], i * 3); }
        g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); put(g.translate(x, Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map(a => height(x + Math.cos(a * .785) * R * 1.7, z + Math.sin(a * .785) * R * 1.7))) - 3, z), AO.groundMat({ set: id, rock: .0 }));
      }
    }
    if (def.sea) {
      const nt = U.texture(256, 256, (g, w) => { const im = g.createImageData(w, w), f = (x, y) => { let s = 0; for (const [a, b, p, k] of [[1, 2, 0, 1], [3, -1, 1, .7], [-2, 5, 2, .5], [6, 3, 4, .35], [-7, 4, 1, .3], [9, -8, 3, .2]]) s += k * Math.sin((x * a + y * b) / w * 6.2832 + p); return s; }; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4, dx = f(x + 1, y) - f(x - 1, y), dy = f(x, y + 1) - f(x, y - 1); im.data[o] = 128 + dx * 330; im.data[o + 1] = 128 + dy * 330; im.data[o + 2] = 255; im.data[o + 3] = 255; } g.putImageData(im, 0, 0); }, { linear: true });
      nt.repeat.set(130, 130);
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), std({ color: 0x1d3f55, roughness: .16, metalness: .25, normalMap: nt, normalScale: new THREE.Vector2(.5, .5), envMapIntensity: 1.6 })); sea.position.set(1000, 0, 0); scene.add(sea);
      const foam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), vcol); foam.visible = false;
      W.seaTick = t => nt.offset.set(t * .012, t * .02);
      const boat = U.merge([U.box(3, 1.4, 11, 0, .5, 0, 0xf4efe6), U.box(2.2, 1.4, 4, 0, 1.8, -1, 0xdedbd2), U.box(.12, 12, .12, 0, 7, .5, 0x9c8f80)]), sail = U.tint(new THREE.ConeGeometry(3.2, 10, 3, 1).scale(.08, 1, 1).translate(0, 7.5, 1.6), 0xfff4e2), bs = [];
      for (let i = 0; i < 14; i++) { const z = -700 + i * 100 + rand() * 60; bs.push({ x: coast(z) + 170 + rand() * 420, y: 0, z, r: rand() * 6, s: 1 + rand() }); } scatter(U.merge([boat, sail]), std({ vertexColors: true, side: THREE.DoubleSide }), bs);
    }

    if (id !== 'docks') {
      const tuft = AO.leafMat(AO.tuftTexture(...{ pass: ['#4c4a22', '#a99a4e'], coast: ['#5b5a2c', '#c2b06a'], mesa: ['#8a6a3c', '#dcbf82'] }[id]), .05, .5), g = U.merge([0, 1].map(k => new THREE.PlaneGeometry(1.2, .8).translate(0, .4, 0).rotateY(k * 1.57 + .3))), n = g.attributes.normal, l = []; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
      const N = { pass: 9000, coast: 7500, mesa: 3200 }[id]; for (let k = 0; k < N; k++) { const s = rand() * T.len, side = rand() < .5 ? -1 : 1, o = -.9 + rand() ** 2 * 20, p = T.at(s, side * (wallO + o)); if (o < -.4 && rand() < .7 || T.inTunnel(p.i) || !clear(p.x, p.z, wallO - 1.2)) continue; const y = o < 7 ? p.y - .03 - Math.max(0, (o - .3) / 6.7) * 1.17 : height(p.x, p.z); if (id === 'coast' && y < 4) continue; l.push({ x: p.x, y: y - .06, z: p.z, r: rand() * 6, s: .45 + rand() * .75, c: [0xffffff, 0xd8cfa8, 0xb8c090][rand() * 3 | 0] }); }
      scatter(g, tuft, l, false); W.tuft = tuft;
    }
    // City
    if (id === 'docks') {
      const byMat = [{}, {}, {}], plots = [], signs = [], details = [], shops = [];
      const canPlace = (x, z, r) => { if (!clear(x, z, wallO + 4 + r)) return false; for (const p of plots) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < (p[2] + r) ** 2 * .72) return false; return true; };
      const tower = (x, z, w, d, h, rot, st) => {
        plots.push([x, z, Math.max(w, d) / 2]);
        const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal, u0 = Math.floor(rand() * 8) / 8, v0 = Math.floor(rand() * 16) / 16;
        for (let i = 0; i < uv.count; i++) { const roof = Math.abs(n.getY(i)) > .5, len = Math.abs(n.getX(i)) > .5 ? d : w; uv.setXY(i, roof ? .002 : u0 * 80 + uv.getX(i) * Math.max(1, Math.round(len / 2.6)), roof ? .002 : v0 * 160 + uv.getY(i) * Math.max(1, Math.round(h / 3.2))); }
        g.rotateY(rot).translate(x, h / 2, z); const shade = [0x8890a6, 0xa79a94, 0x7c8494, 0xb09c8c, 0x6e7482][rand() * 5 | 0];
        (byMat[st][Math.floor(x / 200) + '_' + Math.floor(z / 200)] ||= []).push(U.tint(g, shade));
        const bit = (bw, bh, bd, ox, oy, oz, c) => details.push(U.tint(new THREE.BoxGeometry(bw, bh, bd).translate(ox, oy, oz).rotateY(rot).translate(x, 0, z), c));
        bit(w * .4, 3, d * .35, 0, h + 1.5, 0, 0x4a4d57); bit(w + .5, .7, d + .5, 0, h + .1, 0, 0x5a5c66); bit(w + .3, .35, d + .3, 0, 4.1, 0, 0x5a5650); for (let k = 0; k < 3; k++) bit(1.6, 1.3, 1.6, (rand() - .5) * w * .7, h + .8, (rand() - .5) * d * .7, 0x6a6d75);
        if (st === 0) for (const sx of [1, -1]) for (const sz of [1, -1]) bit(.7, h, .7, sx * w / 2, h / 2, sz * d / 2, 0x4d4f59);
        if (h > 55) { details.push(U.tint(new THREE.CylinderGeometry(.15, .3, 14, 5).translate(x, h + 9, z), 0x44464e)); W.beacons.push(x, h + 16, z); }
      };
      W.beacons = [];
      for (const s of [1, -1]) for (let d = 0; d < T.len; d += 14) {
        const w = 14 + rand() * 12, dp = 13 + rand() * 9, p = T.at(d, s * (wallO + 6 + dp / 2)); if (!canPlace(p.x, p.z, Math.max(w, dp) / 2 - 2)) continue;
        const h = rand() < .25 ? 40 + rand() * 45 : 11 + rand() * 24; tower(p.x, p.z, dp, w, h, p.h, rand() * 3 | 0);
        { const q = T.at(d, s * (wallO + 5.72)), g = new THREE.PlaneGeometry(w * .94, 3.7), uv = g.attributes.uv, k = rand() * 4 | 0; for (let i = 0; i < 4; i++) uv.setX(i, (k + uv.getX(i) * Math.round(w / 9)) / 4); if (Math.abs(T.k[p.i]) < .004) shops.push(g.rotateY(q.h + (s > 0 ? Math.PI / 2 : -Math.PI / 2)).translate(q.x, 1.95, q.z)); }
        if (rand() < .85) { // shop sign facing the road
          const q = T.at(d, s * (wallO + 5.75)), k = rand() * 16 | 0, sc = 6 + rand() * 5; signs.push({ x: q.x, y: 4.5 + rand() * Math.min(9, h - 9), z: q.z, r: q.h + (s > 0 ? Math.PI / 2 : -Math.PI / 2), w: sc, h: sc / 4, k });
          if (rand() < .6) { const e = T.at(d + w * .35, s * (wallO + 4.4)); signs.push({ x: e.x, y: 8 + rand() * 6, z: e.z, r: e.h + Math.PI, w: 3.6, h: .9, k: rand() * 16 | 0, blade: 1 }, { x: e.x, y: 0, z: e.z, r: e.h, w: 3.6, h: .9, k: -1, blade: 1 }); }
        }
      }
      for (let x = minx - 260; x < maxx + 260; x += 38) for (let z = minz - 260; z < maxz + 260; z += 38) { const X = x + rand() * 8, Z = z + rand() * 8, w = 20 + rand() * 10; if (canPlace(X, Z, w / 2)) tower(X, Z, w, 20 + rand() * 10, 24 + rand() ** 2.2 * 120, 0, rand() * 3 | 0); }
      byMat.forEach((cells, i) => { const m = AO.wallMat({ style: i, lit: [.24, .32, .24][i] }); for (const k in cells) put(U.merge(cells[k]), m, { recv: false }); });
      put(U.merge(details), vcol, { recv: false });
      const st = signTexture(), sg = []; let lastBlade = null;
      for (const s of signs) { const k = s.k < 0 ? lastBlade.k : s.k, y = s.k < 0 ? lastBlade.y : s.y; if (s.blade) lastBlade = s; const g = new THREE.PlaneGeometry(s.w, s.h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, ((k % 2) + uv.getX(i)) / 2, 1 - ((k >> 1) + 1 - uv.getY(i)) / 8); sg.push(g.rotateY(s.r).translate(s.x, y, s.z)); if (s.blade && s.k >= 0) lastBlade = { ...s, k, y }; }
      put(U.merge(sg), new THREE.MeshBasicMaterial({ map: st, color: col(0xffffff).multiplyScalar(2.6) }), { recv: false });
      const sht = shopTexture(); if (shops.length) put(U.merge(shops), std({ map: sht, emissiveMap: sht, emissive: 0xffffff, emissiveIntensity: 1.25, roughness: .5 }), { recv: false });
      // Red aircraft beacons
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(W.beacons, 3)); const bm = new THREE.PointsMaterial({ color: col(0xff2a18).multiplyScalar(4), size: 2.4 }); scene.add(new THREE.Points(bg, bm)); W.blink = t => bm.color.setRGB(Math.sin(t * 2.6) > .3 ? 5 : .4, .1, .05);
      // Containers and gantry cranes
      const box = U.merge([U.box(2.5, 2.6, 12, 0, 1.3, 0, 0xffffff), ...Array.from({ length: 13 }, (_, i) => U.box(2.56, 2.3, .16, 0, 1.3, -5.6 + i * .93, 0xc8c8c8))]), bl = []; for (let k = 0; k < 700 && bl.length < 260; k++) { const p = T.at(rand() * T.len, (rand() < .5 ? 1 : -1) * (wallO + 9 + rand() * 26)); if (!canPlace(p.x, p.z, 6)) continue; plots.push([p.x, p.z, 6]); const n = 1 + rand() * 3 | 0; for (let i = 0; i < n; i++) bl.push({ x: p.x, y: i * 2.6, z: p.z, r: p.h, c: [0xb5402c, 0x2f6d8f, 0xd08a2a, 0x3e7a55, 0x8a8f96][rand() * 5 | 0] }); }
      scatter(box, vcol, bl, false);
    }

    // Tunnels: a lined tube, with rock heaped over it outside the city.
    for (const [a, b] of T.tunnels) {
      const r = wallO + .5, arc = (R, n, y = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * i / n; return [-R * Math.cos(t), y + Math.sin(t) * R * .72]; });
      put(sweep(T, arc(r, 16, .2), { i0: a, i1: b, us: 6, vs: 6 }), std({ color: 0x6d6762, side: THREE.DoubleSide, roughness: .8, emissive: 0xff9a4a, emissiveIntensity: .10 }));
      const outer = sweep(T, arc(r + 7, 12, -3), { i0: a, i1: b }), p = outer.attributes.position; for (let i = 0; i < p.count; i++) { const k = U.noise(p.getX(i) * .15, p.getZ(i) * .15 + p.getY(i) * .2) * 5; p.setY(i, p.getY(i) + k - 1.5); } outer.computeVertexNormals(); put(outer, std({ color: id === 'pass' ? 0x6f6f62 : 0x86694f, flatShading: true, side: THREE.DoubleSide }), { cast: true });
      const lamp = new THREE.MeshBasicMaterial({ color: col(0xffb469).multiplyScalar(3.2), side: THREE.DoubleSide });
      for (const s of [1, -1]) for (let i = a + 2; i < b - 2; i += 6) put(sweep(T, [[s * (r * .62), r * .565 + .1], [s * (r * .62 - .5), r * .565 + .3]], { i0: i, i1: i + 2 }), lamp, { recv: false });
      for (const i of [a, b]) { // portal ring
        const R0 = arc(r, 16, .2), R1 = arc(r + 8.5, 16, -2.5), pos = [], idx = []; R0.forEach((q, j) => { for (const w of [q, R1[j]]) pos.push(T.px[i] + T.rx[i] * w[0], T.py[i] + w[1], T.pz[i] + T.rz[i] * w[0]); if (j < 16) { const k = j * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); put(g, std({ color: 0x9d948a, side: THREE.DoubleSide }), { cast: true });
      }
    }

    // Street lamps, their light pools on the road, and corner chevrons
    if (T.lamps.length) {
      const lampG = U.merge([U.tint(new THREE.CylinderGeometry(.08, .13, 8, 7).translate(0, 4, 0), 0x3b3d44), U.box(3.2, .1, .12, -1.6, 7.95, 0, 0x3b3d44)]), bulb = new THREE.BoxGeometry(1.1, .1, .34).translate(-3, 7.87, 0), warm = id === 'docks' ? 0xffb066 : 0xffd29a;
      const ps = T.lamps.map(l => ({ x: l.x, y: l.y - .1, z: l.z, r: l.h + (l.side > 0 ? Math.PI : 0) })); scatter(lampG, vcol, ps); scatter(bulb, new THREE.MeshBasicMaterial({ color: col(warm).multiplyScalar(4.5) }), ps, false);
      if (id === 'docks') {
        const pool = U.texture(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(.4, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }, { clamp: true });
        const pg = new THREE.PlaneGeometry(19, 24).rotateX(-Math.PI / 2), pmat = new THREE.MeshBasicMaterial({ map: pool, color: warm, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        const im = new THREE.InstancedMesh(pg, pmat, T.lamps.length); T.lamps.forEach((l, i) => { dummy.position.set(l.hx, l.y + .025, l.hz); dummy.rotation.set(0, l.h, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); }); im.frustumCulled = false; im.renderOrder = 1; ground.add(im);
      }
    }
    {
      const L1 = [], R1 = []; for (let i = 0; i < T.N; i += 4) if (Math.abs(T.k[i]) > 1 / 85 && !T.inTunnel(i)) { const s = Math.sign(T.k[i]), p = T.at(i * T.ds, s * (wallO + .55)); (s > 0 ? L1 : R1).push({ x: p.x, y: p.y, z: p.z, r: T.at(i * T.ds - 34).h + Math.PI }); }
      const g = new THREE.PlaneGeometry(1.15, 1.15).translate(0, 1.6, .05), ct = chevronTex(), m = std({ map: ct, emissive: 0xffffff, emissiveMap: ct, emissiveIntensity: night > .3 ? .8 : .12, side: THREE.DoubleSide });
      const g2 = g.clone(); { const u = g2.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, 1 - u.getX(i)); }
      if (L1.length) scatter(g2, m, L1); if (R1.length) scatter(g, m, R1); // chevrons point into the corner
      const all = [...L1, ...R1]; if (all.length) scatter(U.box(.1, 1.7, .1, 0, .85, 0, 0x55585c), vcol, all);
    }
    // Billboards
    {
      const bt = boardTexture(), m = std({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: night > .3 ? .9 : .1, roughness: .6 }), gs = [], legs = []; let made = 0;
      for (let k = 0; k < 90 && made < 12; k++) { const side = rand() < .5 ? 1 : -1, s = rand() * T.len, p = T.at(s, side * (wallO + 9)); if (!clear(p.x, p.z, wallO + 7) || T.inTunnel(p.i) || Math.abs(T.k[p.i]) > .004) continue; const y = Math.max(height(p.x, p.z), p.y - 4), r = p.h + Math.PI + side * .32, b = made++ % 4, g = new THREE.PlaneGeometry(12, 3), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, 1 - (b + 1 - uv.getY(i)) / 4); const top = p.y + (id === 'docks' ? 7 : 6); gs.push(g.rotateY(r).translate(p.x, top, p.z)); const q = new THREE.BoxGeometry(12.4, 3.4, .3).translate(0, 0, -.2).rotateY(r).translate(p.x, top, p.z); legs.push(U.tint(q, 0x2b2c30)); for (const o of [-4, 4]) legs.push(U.tint(new THREE.BoxGeometry(.3, top - y + 1, .3).translate(o, -(top - y + 1) / 2, -.3).rotateY(r).translate(p.x, top, p.z), 0x46474b)); }
      if (gs.length) { put(U.merge(gs), m, { cast: false }); put(U.merge(legs), vcol, { cast: true }); }
    }
    // Start gantry and painted grid line
    {
      const p = T.at(0), span = 2 * wallO + 1.4, tx = U.texture(1024, 128, (g, w, h) => { g.fillStyle = '#121315'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2c200'; g.font = 'italic 800 92px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('START  /  ' + def.name.toUpperCase(), w / 2, h / 2 + 5, w - 230); for (let x = 0; x < 3; x++) for (let y = 0; y < 4; y++) for (const o of [0, w - 96]) { g.fillStyle = (x + y) % 2 ? '#eee' : '#121315'; g.fillRect(o + x * 32, y * 32, 32, 32); } }, { clamp: true });
      const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = p.h; const m = std({ color: 0x2a2c30, metalness: .5, roughness: .5 });
      for (const s of [1, -1]) { const q = new THREE.Mesh(new THREE.BoxGeometry(.5, 8, .5), m); q.position.set(s * span / 2, 3.4, 0); q.castShadow = true; g.add(q); }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(span, 1.9, .5), m); bar.position.y = 7; bar.castShadow = true; g.add(bar);
      for (const s of [1, -1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(span - 1, 1.7), new THREE.MeshBasicMaterial({ map: tx, color: col(0xffffff).multiplyScalar(night > .3 ? 1.5 : 1) })); q.position.set(0, 7, s * .27); if (s < 0) q.rotation.y = Math.PI; g.add(q); }
      scene.add(g);
      const chk = U.texture(512, 64, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#e6e6e0' : '#17181a'; g.fillRect(x * 32, y * 32, 32, 32); } }, { clamp: true });
      const line = put(sweep(T, [[-T.hw, .012], [T.hw, .012]], { fit: true, i0: 0, i1: 1, vs: T.ds }), std({ map: chk, polygonOffset: true, polygonOffsetFactor: -2 }), { ground: true });
    }
    // Two real lights that hop between the nearest lamps
    W.near = [0, 1].map(() => { const l = new THREE.PointLight(id === 'docks' ? 0xffb066 : 0xffc890, 0, 34, 1.6); if (T.lamps.length || T.tunnels.length) scene.add(l); return l; });

    W.tick = (t, focus, cam) => {
      sky.position.copy(cam); if (W.seaTick) W.seaTick(t); if (W.blink) W.blink(t); for (const k of ['leaf', 'leaf2', 'tuft']) if (W[k]) W[k].userData.time.value = t; if (W.reflect) W.reflect.time.value = t;
      const u = sun.userData.dir; const q = 4; sun.target.position.set(Math.round(focus.x / q) * q, focus.y, Math.round(focus.z / q) * q); sun.position.copy(sun.target.position).addScaledVector(u, 130);
      if (T.lamps.length) { const s = focus.s || 0; let a = T.lamps[0], b = a, da = 1e9, db = 1e9; for (const l of T.lamps) { const d = Math.abs(U.mod(l.s - s + T.len / 2, T.len) - T.len / 2); if (d < da) { b = a; db = da; a = l; da = d; } else if (d < db) { b = l; db = d; } } [a, b].forEach((l, i) => { const d = i ? db : da; W.near[i].position.set(l.hx, l.y + 7, l.hz); W.near[i].intensity = (id === 'docks' ? 95 : 45) * U.clamp(1.4 - d / 40, 0, 1); }); }
    };
    W.dispose = () => { scene.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material || [])) { if (m.userData.keep) continue; for (const k of ['map', 'emissiveMap', 'normalMap']) if (m[k] && !(m[k].userData && m[k].userData.keep)) m[k].dispose(); m.dispose(); } }); W.env.dispose(); if (sun.shadow.map) sun.shadow.map.dispose(); };
    return W;
  };
}
