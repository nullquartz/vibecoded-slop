// Cars: artist-made bodies from lib/cars.js, repainted through a mask, with wheels and lights added here.
{
  const U = AO.U, cache = {};
  // Which body each car uses, and how it is scaled (length, height, width).
  const BODY = { kestrel: 'spirit', mako: 'z35', hammer: 'conejo', vesper: 'boxer', stiletto: 'cavallo', monarch: 'kongei', cop: 'conejo', sedan: 'nsx', van: 'z35' };
  const RIM = { spirit: [5, 0xb4b7bb, 1], z35: [6, 0x8d9196, 0], conejo: [5, 0xc3c6ca, 1], boxer: [5, 0xc9ccd0, 1], cavallo: [5, 0xbfc2c6, 0], kongei: [7, 0x3a3c41, 0], nsx: [6, 0x9a9da1, 0] };

  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  function unpack(d) {
    const g = new THREE.BufferGeometry(), P = new Int16Array(bytes(d.p)), N = new Int8Array(bytes(d.n)), f = new Float32Array(P.length), n = new Float32Array(P.length);
    for (let i = 0; i < P.length; i++) { f[i] = P[i] / 8000; n[i] = N[i] / 127; }
    g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d.i)), 1));
    if (d.u) { const u = new Int16Array(bytes(d.u)), t = new Float32Array(u.length); for (let i = 0; i < u.length; i++) t[i] = u[i] / 10000; g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); }
    if (d.l) g.setAttribute('lamp', new THREE.BufferAttribute(Float32Array.from(new Uint8Array(bytes(d.l))), 1));
    if (d.c) g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(new Uint8Array(bytes(d.c)), v => (v / 255) ** 2.2), 3));
    g.userData.keep = true; return g;
  }

  AO.loadCars = () => Promise.all(Object.entries(AO.CAR_MODELS).flatMap(([k, m]) => [['col', true], ['mask', false]].map(([q, srgb]) => new Promise((ok, no) => {
    const im = new Image(); im.onload = () => { const t = m[q + 'T'] = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; t.userData = { keep: true }; ok(); }; im.onerror = no; im.src = m[q];
  }))));

  const plain = (geo, color) => U.tint(geo, color);

  // Tyre, rim, drilled disc and caliper. The outer face points to +x.
  function wheelGeo(r, w, spokes, tone, twin) {
    const parts = [], rr = r * .735, lathe = (p, c, n = 48) => parts.push(plain(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), n), c));
    lathe([[rr, -w / 2], [r * .93, -w * .5], [r * .985, -w * .44], [r, -w * .36], [r, w * .36], [r * .985, w * .44], [r * .93, w * .5], [r * .85, w * .515], [rr * 1.02, w * .48]], 0x111113);
    for (const y of [-.24, -.08, .08, .24]) lathe([[r * 1.001, w * (y - .012)], [r * 1.0015, w * (y + .012)]], 0x050506);
    lathe([[rr * 1.03, w * .49], [rr * 1.02, w * .505], [rr * .985, w * .5], [rr * .965, w * .45], [rr * .94, w * .3], [rr * .92, -w * .42]], tone);
    parts.push(plain(new THREE.CylinderGeometry(rr * .8, rr * .8, .026, 40).translate(0, w * .02, 0), 0x6d7074), plain(new THREE.CylinderGeometry(rr * .42, rr * .42, .034, 28).translate(0, w * .03, 0), 0x26272a), plain(new THREE.CylinderGeometry(rr * .94, rr * .94, .02, 28).translate(0, -w * .3, 0), 0x040405));
    for (let i = 0; i < 30; i++) { const a = i / 30 * 6.2832, q = rr * (i % 3 === 0 ? .74 : i % 3 === 1 ? .63 : .53); parts.push(plain(new THREE.CylinderGeometry(.0055, .0055, .03, 6).translate(Math.cos(a) * q, w * .02, Math.sin(a) * q), 0x151618)); }
    lathe([[0, w * .39], [rr * .13, w * .39], [rr * .15, w * .37], [rr * .2, w * .36], [rr * .24, w * .3], [rr * .25, w * .1]], tone, 28); parts.push(plain(new THREE.CylinderGeometry(rr * .1, rr * .1, .01, 18).translate(0, w * .395, 0), 0x1a1b1e));
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + .3; parts.push(plain(new THREE.CylinderGeometry(rr * .022, rr * .022, .012, 6).translate(Math.cos(a) * rr * .17, w * .372, Math.sin(a) * rr * .17), 0x2a2b2e)); }
    for (let i = 0; i < spokes; i++) for (const o of twin ? [0] : [-1, 1]) {
      const wide = twin ? .2 : .085, g = new THREE.BoxGeometry(1, 1, 1, 10, 2, 4), p = g.attributes.position, a = i / spokes * 6.2832;
      for (let k = 0; k < p.count; k++) {
        const u = p.getX(k) + .5, y = p.getY(k), z = p.getZ(k) * 2, neck = twin ? U.lerp(1, .62, Math.sin(u * Math.PI) ** .8) + u * u * .35 : 1.15 - u * .3;
        const crown = w * (.33 + .13 * u ** 1.6) - Math.abs(z) ** 2.4 * .014 * (y > 0 ? 1 : 0);
        p.setXYZ(k, rr * U.lerp(.16, .985, u), crown + (y - .5) * .034, z * rr * wide * neck + o * rr * (.05 + u * .085));
      }
      g.computeVertexNormals(); parts.push(plain(g.rotateY(a), tone));
    }
    const cal = [plain(new THREE.CylinderGeometry(rr * .87, rr * .87, .07, 14, 1, false, 0, .95).translate(0, w * .02, 0), 0xb3231a)];
    const g = U.merge(parts), h = U.merge(cal); g.rotateZ(-Math.PI / 2); h.rotateZ(-Math.PI / 2); g.userData.keep = h.userData.keep = true; return [g, h];
  }

  function build(id) {
    if (cache[id]) return cache[id];
    const key = BODY[id], m = AO.CAR_MODELS[key], s = AO.CARS[id].shape; if (m.geo) return cache[id] = { ...m.built, s };
    m.geo = { body: unpack(m.b), glass: unpack(m.g), lens: m.l && unpack(m.l), inner: m.i && unpack(m.i) };
    const [n, tone, solid] = RIM[key]; [m.geo.wf, m.geo.cf] = wheelGeo(m.wf[0], m.wf[1], n, tone, solid);[m.geo.wr, m.geo.cr] = wheelGeo(m.wr[0], m.wr[1], n, tone, solid);
    // Roof height at the middle of the car, for the police light bar.
    const p = m.geo.body.attributes.position; let roof = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) + .3) < .4) roof = Math.max(roof, p.getY(i));
    m.built = { m, geo: m.geo, exhaust: [{ spirit: .09, z35: .47, conejo: .52, boxer: .09, cavallo: .62, kongei: .12, nsx: .6 }[key], { spirit: .36, z35: .24, conejo: .3, boxer: .23, cavallo: .34, kongei: .28, nsx: .34 }[key], p.array.reduce((a, v, i) => i % 3 === 2 && v < a ? v : a, 0) - .02], roofY: roof };
    return cache[id] = { ...m.built, s };
  }

  const shared = {};
  const mats = () => shared.lens ? shared : Object.assign(shared, {
    lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .03, metalness: 0, transparent: true, opacity: .16, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
    inner: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide }),
    wheel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .5, side: THREE.DoubleSide }),
    red: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, .15, .1) }), blue: new THREE.MeshBasicMaterial({ color: new THREE.Color(.15, .5, 7) }), off: new THREE.MeshBasicMaterial({ color: 0x101216 }),
  });
  let glowTex, shadowTex, flameTex;

  // opts: color, stripe, neon, fancy (live reflections for the player), night (0..1)
  AO.makeCar = (id, opts = {}) => {
    const b = build(id), M = mats(), mod = b.m, root = new THREE.Group(), body = new THREE.Group(), s = b.s; root.add(body);
    for (const k in shared) shared[k].userData.keep = true;
    glowTex = glowTex || U.texture(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }, { clamp: true });
    shadowTex = shadowTex || U.texture(128, 256, (g, w, h) => { g.filter = 'blur(13px)'; g.fillStyle = '#000'; g.fillRect(28, 32, w - 56, h - 64); g.fillRect(28, 32, w - 56, h - 64); }, { clamp: true });
    flameTex = flameTex || U.texture(64, 128, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(60,110,255,0)'); l.addColorStop(.5, 'rgba(70,150,255,.8)'); l.addColorStop(1, '#fff'); g.fillStyle = l; g.beginPath(); g.moveTo(w / 2, 0); g.quadraticCurveTo(w, h * .7, w * .75, h); g.lineTo(w * .25, h); g.quadraticCurveTo(0, h * .7, w / 2, 0); g.fill(); }, { clamp: true });
    [glowTex, shadowTex, flameTex].forEach(t => t.userData = { keep: true });

    const live = { value: null }, liveOn = { value: 0 }, tail = { emissiveIntensity: .5 }, uP = { value: new THREE.Color(opts.color) }, uS = { value: opts.stripe ? 1 : 0 }, uTail = { value: 1 }, uHead = { value: opts.garage ? .6 : opts.night > .2 ? 7 : .5 }, uCop = { value: s.cop ? 1 : 0 };
    const LIVE = `uniform samplerCube uLive; uniform float uLiveOn;
      vec3 liveRef(vec3 n,vec3 vp){ vec3 vv=normalize(vp), rr=inverseTransformDirection(reflect(-vv,n),viewMatrix); float ff=.04+.96*pow(1.-clamp(dot(vv,n),0.,1.),5.); return min(textureCube(uLive,rr).rgb,vec3(7.))*ff; }`;
    // Paint, trim and lamps share one texture. The mask says which texels take the paint colour.
    const paint = new THREE.MeshPhysicalMaterial({ map: mod.colT, roughness: .5, metalness: 0, clearcoat: 1, clearcoatRoughness: .035, side: THREE.DoubleSide });
    paint.onBeforeCompile = q => {
      Object.assign(q.uniforms, { uMask: { value: mod.maskT }, uP, uS, uTail, uHead, uCop, uLive: live, uLiveOn: liveOn });
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float lamp; varying float vLamp; varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp=lamp; vObj=position;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vLamp; varying vec3 vObj; uniform sampler2D uMask; uniform vec3 uP; uniform float uS,uTail,uHead,uCop; float gM; vec3 gT;
        float ch(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}\n${opts.fancy ? LIVE : ''}`)
        .replace('#include <map_fragment>', `gT=texture2D(map,vMapUv).rgb; gM=texture2D(uMask,vMapUv).r; float shade=gT.g/.264; vec3 pc=uP;
          float up=smoothstep(.35,.6,abs(normalize(cross(dFdx(vObj),dFdy(vObj))).y));
          pc=mix(pc,vec3(.86),uS*up*step(.09,abs(vObj.x))*step(abs(vObj.x),.27)); pc=mix(pc,vec3(.80),uCop*step(abs(vObj.z+.25),.92)*(1.-up)*step(.3,vObj.y));
          diffuseColor.rgb=mix(gT,pc*shade,gM); if(vLamp>.5&&vLamp<1.5) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.02,.015)*(.25+dot(gT,vec3(.8))),.85*(1.-gM));`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat flake=ch(floor(vMapUv*2600.)); roughnessFactor=mix(.42,.40,gM);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(.1,.40+.12*flake*(1.-smoothstep(4.,14.,length(vViewPosition))),gM);')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat=mix(.25,1.,max(gM,step(.5,vLamp)));')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if(vLamp>1.5) totalEmissiveRadiance+=vec3(1.,.97,.9)*uHead*pow(max(gT.g,0.),1.6)*(1.-gM); else if(vLamp>.5) totalEmissiveRadiance+=(vec3(1.,.02,.01)*gT.r*1.6+vec3(.10,0.,0.))*uTail*(1.-gM);`)
        .replace('#include <opaque_fragment>', opts.fancy ? 'if(uLiveOn>.5) outgoingLight+=liveRef(normal,vViewPosition)*mix(.12,1.,gM);\n#include <opaque_fragment>' : '#include <opaque_fragment>');
    };
    paint.customProgramCacheKey = () => 'carpaint' + (opts.fancy ? 1 : 0);
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x06080a, roughness: .04, metalness: 0, clearcoat: 1, clearcoatRoughness: .02, transparent: true, opacity: opts.garage ? .74 : .88, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false });
    if (opts.fancy) { glass.onBeforeCompile = q => { q.uniforms.uLive = live; q.uniforms.uLiveOn = liveOn; q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\n' + LIVE).replace('#include <opaque_fragment>', 'if(uLiveOn>.5){ vec3 lr=liveRef(normal,vViewPosition); outgoingLight+=lr*1.3; diffuseColor.a=min(1.,diffuseColor.a+dot(lr,vec3(.3))); }\n#include <opaque_fragment>'); }; glass.customProgramCacheKey = () => 'carglass'; }
    const mesh = (g, m, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; body.add(o); return o; };
    mesh(b.geo.body, paint); if (b.geo.inner) mesh(b.geo.inner, M.inner, false); mesh(b.geo.glass, glass).renderOrder = 3; if (b.geo.lens) mesh(b.geo.lens, M.lens, false).renderOrder = 3;
    const wheels = [[1, 1], [-1, 1], [1, 0], [-1, 0]].map(([sd, f]) => {
      const steer = new THREE.Group(), w = new THREE.Mesh(f ? b.geo.wf : b.geo.wr, M.wheel), r = (f ? mod.wf : mod.wr)[0]; w.castShadow = true;
      steer.position.set(sd * (f ? mod.tf : mod.tr), r, f ? mod.zf : mod.zr); if (sd < 0) w.rotation.y = Math.PI; const spin = new THREE.Group(); spin.add(w); steer.add(spin); const cl = new THREE.Mesh(f ? b.geo.cf : b.geo.cr, M.wheel); cl.rotation.y = w.rotation.y; steer.add(cl); root.add(steer); return { steer, spin };
    });
    // Ground quads: contact shadow, underglow, headlight throw.
    const quad = (tex, w, l, z, y, mat) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, y, z), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...mat })); q.renderOrder = 2; root.add(q); return q; };
    const shadow = quad(shadowTex, s.W * 1.55, s.L * 1.26, 0, .03, { opacity: .94 });
    const neon = quad(glowTex, s.W * 2.7, s.L * 1.55, 0, .05, { blending: THREE.AdditiveBlending, color: opts.neon || 0xffffff }); neon.visible = !!opts.neon; const glow = opts.garage ? .4 : (opts.night || 0) ** 2 * .6; neon.material.color.multiplyScalar(glow);
    let beam = null;
    if (opts.night > .2) beam = quad(glowTex, 7, 20, s.L / 2 + 8.5, .06, { blending: THREE.AdditiveBlending, color: 0xcfdcff, opacity: .3 * opts.night });
    const tailGlow = quad(glowTex, 3.2, 3.4, -s.L / 2 - .8, .055, { blending: THREE.AdditiveBlending, color: 0xff2010, opacity: .25 });
    // Nitro flames
    const flames = []; const fg = new THREE.PlaneGeometry(.24, 1).translate(0, .5, 0).rotateX(-Math.PI / 2);
    const fm = new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, color: new THREE.Color(2.2, 2.2, 3) });
    for (const m of [1, -1]) for (const r of [0, Math.PI / 2]) { const q = new THREE.Mesh(fg, fm); q.rotation.z = r; q.position.set(m * b.exhaust[0], b.exhaust[1], b.exhaust[2]); q.visible = false; body.add(q); flames.push(q); }
    let bar = null;
    if (s.cop) { const base = new THREE.Mesh(new THREE.BoxGeometry(1.12, .04, .2), M.off); base.position.set(0, b.roofY - .03, -.3); body.add(base); bar = [1, -1].map(m => { const q = new THREE.Mesh(new THREE.BoxGeometry(.5, .075, .17), M.off); q.position.set(m * .29, b.roofY + .025, -.3); body.add(q); return q; }); }
    Object.defineProperty(tail, 'emissiveIntensity', { get: () => uTail.value, set: v => { uTail.value = v; } }); tail.emissiveIntensity = opts.garage ? .3 : .6;
    const stripe = { get visible() { return uS.value > 0; }, set visible(v) { uS.value = v ? 1 : 0; } };
    return { live, liveOn, id, root, body, wheels, paint, tail, tailGlow, stripe, neon, beam, shadow, flames, bar, shape: s, exhaust: b.exhaust, M,
      setPaint(c) { uP.value.set(c); }, setNeon(c) { neon.visible = !!c; if (c) neon.material.color.set(c).multiplyScalar(glow); } };
  };
}
