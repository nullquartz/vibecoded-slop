// Surface shaders: photo-textured ground, asphalt, foliage cards and buildings with rooms behind the glass.
{
  const U = AO.U, T = {};
  const load = (k, srgb) => new Promise(ok => { const im = new Image(); im.onload = () => { const t = T[k] = new THREE.Texture(im); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (k !== 'trees') t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; t.userData = { keep: true }; ok(); }; im.onerror = ok; im.src = AO.IMAGES[k] || AO.PHOTOS[k]; });

  AO.loadAssets = async () => {
    await Promise.all([load('trees', true), ...Object.keys(AO.PHOTOS).map(k => load(k, !k.endsWith('N') && !k.startsWith('sky_')))]);
    for (const k in T) if (k.startsWith('sky_')) { T[k].generateMipmaps = false; T[k].minFilter = THREE.LinearFilter; T[k].wrapT = THREE.ClampToEdgeWrapping; }
    return T;
  };
  AO.tex = T;

  const NOISE = `float rh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
    float rn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rh(i),rh(i+vec2(1,0)),f.x),mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x),f.y);}`;
  const VDEF = '#include <common>\nvarying vec3 rW; varying vec3 rN;';
  const VPOS = `#include <project_vertex>
    { vec4 q=vec4(transformed,1.); vec3 m=objectNormal;
    #ifdef USE_INSTANCING
      q=instanceMatrix*q; m=mat3(instanceMatrix)*(m/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)));
    #endif
    rW=(modelMatrix*q).xyz; rN=normalize(mat3(modelMatrix)*m); }`;
  const world = s => { s.vertexShader = s.vertexShader.replace('#include <common>', VDEF).replace('#include <project_vertex>', VPOS); };

  // Average linear colour of each photo, so it can be retinted without shifting its brightness.
  const MEAN = { sand: [.297, .163, .074], dryg: [.322, .187, .084], forest: [.154, .108, .061], leaf: [.327, .24, .105], dryleaf: [.173, .123, .026], strata: [.216, .09, .03], rock: [.237, .146, .082], marble: [.35, .223, .116], tar: [.062, .038, .025], conc: [.21, .199, .179], brick: [.441, .195, .1] };
  // Photos per road: soil, grass and cliff, each with the colour it should average to.
  const SURF = {
    docks: { soil: ['conc', [.05, .05, .055]], turf: ['conc', [.05, .05, .055]], cliff: ['conc', [.05, .05, .055]] },
    coast: { soil: ['sand', [.30, .21, .125]], turf: ['dryleaf', [.155, .14, .055]], cliff: ['marble', [.33, .235, .145]] },
    pass: { soil: ['forest', [.135, .105, .07]], turf: ['leaf', [.125, .125, .045]], cliff: ['rock', [.21, .19, .165]] },
    mesa: { soil: ['dryg', [.36, .20, .105]], turf: ['dryg', [.36, .20, .105]], cliff: ['strata', [.33, .135, .062]] },
  };
  // Triplanar photo ground. Steep faces turn to cliff, flat ones to soil or grass. grass: 0..1.
  AO.groundMat = ({ set = 'mesa', grass = 0, scale = 1, rock = 0, ...o } = {}) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0, ...o }), S = SURF[set], v = c => new THREE.Vector3(...c);
    m.onBeforeCompile = s => {
      world(s); Object.assign(s.uniforms, { uG: { value: grass }, uS: { value: scale }, uRock: { value: rock } });
      for (const [k, q] of [['A', S.soil], ['B', S.turf], ['C', S.cliff]]) { s.uniforms['t' + k] = { value: T[q[0]] }; s.uniforms['n' + k] = { value: T[q[0] + 'N'] }; s.uniforms['c' + k] = { value: v(q[1].map((x, i) => x / MEAN[q[0]][i])) }; }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 rW; varying vec3 rN; uniform sampler2D tA,tB,tC,nA,nB,nC; uniform vec3 cA,cB,cC; uniform float uG,uS,uRock; vec3 gBump; float gRough; ${NOISE}
        // Two scales, swapped by noise, so the tiling never lines up.
        vec3 two(sampler2D t,vec2 p,float k){ vec2 q=vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8)*.31+.37; ${AO.lite ? 'return texture2D(t,q*1.7).rgb;' : 'return mix(texture2D(t,p).rgb,texture2D(t,q).rgb,k);'} }`)
        .replace('#include <color_fragment>', `
          vec3 wn=normalize(rN), b=pow(abs(wn),vec3(6.)); b/=b.x+b.y+b.z; float dist=length(cameraPosition-rW), far=smoothstep(25.,170.,dist); vec2 a=rW.xz*uS;
          float k1=clamp(smoothstep(.35,.65,rn(a*.07))*.55+far*.45,0.,1.), k2=clamp(smoothstep(.35,.65,rn(rW.xz*.05+rW.y*.04))*.5+far*.45,0.,1.);
          float mac=rn(a*.021+7.)*.6+rn(a*.09)*.4;
          float steep=max(uRock,smoothstep(.26,.40,1.-wn.y+(rn(rW.xz*.22+rW.y*.3)-.5)*.16));
          float gm=uG*smoothstep(.34,.56,rn(a*.10)*.55+rn(a*.55)*.45+uG*.26-.13)*(1.-steep);
          vec3 soil=two(tA,a/3.4,k1)*cA, turf=two(tB,a/3.1,k1)*cB, sN=two(nA,a/3.4,k1), gN=two(nB,a/3.1,k1);
          float cs=uS/8.5; vec3 cx=two(tC,rW.zy*cs,k2), cz=two(tC,rW.xy*cs,k2), cy=two(tC,rW.xz*cs,k2); vec3 cl=(cx*b.x+cz*b.z+cy*b.y)*cC;
          vec3 col=mix(mix(soil,turf,gm),cl,steep); col*=.72+.56*mac;
          float vl=dot(vColor,vec3(.333)); col=mix(col,col*vColor/max(vl,.02),.22); float snow=smoothstep(.55,.8,min(vColor.r,vColor.b)); col=mix(col,vec3(.82,.86,.92)*(.85+.3*dot(cl/cC,vec3(1.))),snow);
          diffuseColor.rgb=col;
          vec3 fl=mix(sN,gN,gm)*2.-1.; vec3 nx=two(nC,rW.zy*cs,k2)*2.-1., nz=two(nC,rW.xy*cs,k2)*2.-1.;
          float ns=mix(1.,.55,far); gBump=vec3(fl.x,0.,-fl.y)*(1.-steep)*ns+(vec3(0.,nx.y,nx.x)*b.x+vec3(nz.x,nz.y,0.)*b.z+vec3(fl.x,0.,-fl.y)*b.y)*steep*1.7*ns;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(gBump,0.)).xyz);');
    };
    m.customProgramCacheKey = () => 'ground2' + !!AO.lite; return m;
  };

  // Asphalt with visible stone up close; wet adds puddles and the mirrored city.
  AO.roadMat = (map, wet, R) => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: wet ? .32 : .82 });
    m.onBeforeCompile = s => {
      world(s); s.uniforms.tA = { value: T.tar }; s.uniforms.tAN = { value: T.tarN }; s.uniforms.tCo = { value: T.conc };
      if (wet) { s.uniforms.rTex = R.tex; s.uniforms.rMat = R.mat; s.uniforms.rOn = R.on; s.uniforms.rTime = R.time; s.vertexShader = s.vertexShader.replace('varying vec3 rW;', 'varying vec4 rUv; varying vec3 rW; uniform mat4 rMat;').replace('rN=normalize(mat3(modelMatrix)*m); }', 'rN=normalize(mat3(modelMatrix)*m); rUv=rMat*vec4(rW,1.); }'); }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 rW; varying vec3 rN; uniform sampler2D tA,tAN,tCo; ${wet ? 'varying vec4 rUv; uniform sampler2D rTex; uniform float rOn,rTime;' : ''} vec3 aDet; ${NOISE}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float ad=length(cameraPosition-rW), nr=1.-smoothstep(14.,90.,ad); vec2 rq=vec2(rW.x*.8-rW.z*.6,rW.x*.6+rW.z*.8); float swp=smoothstep(.4,.6,rn(rW.xz*.21));
          vec3 p1=mix(texture2D(tA,rW.xz/1.9).rgb,texture2D(tA,rq/2.3+.4).rgb,swp), n1=mix(texture2D(tAN,rW.xz/1.9).rgb,texture2D(tAN,rq/2.3+.4).rgb,swp); vec3 a2=vec3(dot(texture2D(tCo,rq/17.).rgb,vec3(1.7)));
          aDet=vec3(n1.rg,clamp(dot(p1,vec3(3.4)),0.,2.2));
          float stain=rn(rW.xz*.09)*.55+rn(rW.xz*.55)*.3+rn(rW.xz*2.1)*.15; diffuseColor.rgb*=mix(1.,.28+aDet.b*.78,nr*.8)*(.66+.68*stain)*(.72+.28*a2.b);`)
        .replace('#include <roughnessmap_fragment>', wet ? '#include <roughnessmap_fragment>\nfloat pud=smoothstep(.40,.64,rn(rW.xz*.16)*.65+rn(rW.xz*.6)*.35); roughnessFactor=mix(.5,.07,pud); diffuseColor.rgb*=mix(.85,.5,pud);' : '#include <roughnessmap_fragment>\nroughnessFactor=clamp(.98-stain*.42,.45,1.);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nvec2 as=vec2(aDet.r-.5,.5-aDet.g)*1.5*nr*${wet ? 'mix(.8,.03,pud)' : '1.0'}; normal=normalize(normal+(viewMatrix*vec4(as.x,0.,as.y,0.)).xyz);`);
      if (wet) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if(rOn>.5){ vec2 q=rUv.xy/rUv.w; float t=floor(rTime*9.); vec2 rp=vec2(rn(rW.xz*5.+t),rn(rW.zx*5.-t))-.5; vec2 n=(vec2(rn(rW.xz*2.3),rn(rW.zx*2.9))-.5)*mix(.035,.007,pud)+rp*.006*pud+(aDet.rg-.5)*.03*nr*(1.-pud);
            float bl=mix(3.2,.6,pud); vec3 r=vec3(0.); for(int i=-2;i<=2;i++) r+=textureLod(rTex,q+n+vec2(0.,float(i)*mix(.024,.003,pud)),bl).rgb*(.3-.05*abs(float(i)));
            float fr=.10+.80*pow(1.-clamp(normalize(cameraPosition-rW).y,0.,1.),3.); totalEmissiveRadiance+=min(r,vec3(5.))*fr*mix(.42,1.,pud); }`);
    };
    m.customProgramCacheKey = () => 'road' + wet; return m;
  };

  // Crossed cards. Cards seen edge-on fade out, and normals fan outward so a tree shades like a volume.
  AO.leafMat = (map, sway = .012, glow = .28) => {
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: .85 }); m.userData.time = { value: 0 };
    m.onBeforeCompile = s => {
      s.uniforms.uT = m.userData.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { float ph=instanceMatrix[3].x*.3+instanceMatrix[3].z*.2; transformed.x+=sin(uT*1.7+ph+position.y*3.)*${sway.toFixed(4)}*position.y; transformed.z+=cos(uT*1.3+ph)*${sway.toFixed(4)}*position.y; }
        #endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 g=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); diffuseColor.a*=smoothstep(.10,.42,abs(dot(g,normalize(vViewPosition)))); }`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*${glow.toFixed(3)}*.35;`);
    };
    m.customProgramCacheKey = () => 'leaf' + sway + glow; return m;
  };
  // cell: index in the 4 x 2 tree sheet
  AO.treeCards = (cell, planes = 3) => {
    const gs = []; for (let k = 0; k < planes; k++) { const g = new THREE.PlaneGeometry(1, 1, 2, 3).translate(0, .5, 0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (cell % 4 + .004 + uv.getX(i) * .992) / 4, 1 - ((cell >> 2) + .998 - uv.getY(i) * .992) / 2); gs.push(g.rotateY(k * Math.PI / planes)); }
    const g = U.merge(gs), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i) * 1.6, (p.getY(i) - .35) * 1.1 + .25, p.getZ(i) * 1.6).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g;
  };
  AO.tuftTexture = (a, b) => U.texture(256, 256, (g, w, h) => { const r = U.rng(5); g.lineCap = 'round'; for (let i = 0; i < 95; i++) { const x = w * (.5 + (r() - .5) * .75), l = h * (.35 + r() * .6), d = (r() - .5) * 110 + (x - w / 2) * .5, q = g.createLinearGradient(0, h, 0, h - l); q.addColorStop(0, a); q.addColorStop(1, b); g.strokeStyle = q; g.lineWidth = 2.5 + r() * 3; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + d * .2, h - l * .6, x + d, h - l); g.stroke(); } }, { clamp: true });
  AO.frondTexture = () => U.texture(512, 128, (g, w, h) => { const r = U.rng(8); for (let i = 0; i < 120; i++) { const x = 14 + i / 120 * (w - 40), l = (h * .52) * Math.sin(Math.min(1, (i + 12) / 60) * 1.57) * (1 - (i / 125) ** 3 * .75), c = 60 + r() * 50; for (const s of [1, -1]) { g.strokeStyle = `rgb(${c * .95 | 0},${c * 1.25 | 0},${c * .45 | 0})`; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, h / 2); g.quadraticCurveTo(x + 14, h / 2 + s * l * .6, x + 30 + r() * 10, h / 2 + s * l); g.stroke(); } } g.strokeStyle = '#8d8a4a'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w - 20, h / 2); g.stroke(); }, { clamp: true });

  // Walls whose windows open onto rooms. One uv unit is one window bay.
  AO.wallMat = ({ glow = 1, lit = .35, street = 1, style = 0, ...o } = {}) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, ...o });
    m.defines = { USE_UV: '' };
    m.onBeforeCompile = s => {
      world(s); Object.assign(s.uniforms, { uGl: { value: glow }, uLit: { value: lit }, uSt: { value: street }, uSty: { value: style }, tD: { value: style > 1.5 ? T.brick : T.conc }, uWm: { value: new THREE.Vector3(...(style > 1.5 ? MEAN.brick : MEAN.conc)) } });
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 rW; varying vec3 rN; uniform float uGl,uLit,uSt,uSty; uniform sampler2D tD; uniform vec3 uWm; ${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 wn=normalize(rN); vec2 cell=floor(vUv), f=fract(vUv); float glass=0., wall=1.-step(.5,abs(wn.y)); vec3 room=vec3(0.); vec3 vd=normalize(rW-cameraPosition); float dst=length(rW-cameraPosition);
          vec4 fr=uSty<.5?vec4(.17,.20,.83,.86):uSty<1.5?vec4(.035,.10,.965,.97):vec4(.12,.12,.88,.90); float aa=clamp(fwidth(vUv.x)*.8,.001,.3);
          vec2 e=smoothstep(fr.xy-aa,fr.xy+aa,f)*(1.-smoothstep(fr.zw-aa,fr.zw+aa,f)); float open=e.x*e.y; float mull=uSty<.5?smoothstep(.012,.02+aa,abs(f.x-.5)):uSty<1.5?1.:smoothstep(.012,.02+aa,abs(f.x-.5))*smoothstep(.012,.02+aa,abs(f.y-.66)); glass=open*mix(1.,mull,1.-smoothstep(60.,140.,dst))*wall;
          vec3 wt=abs(wn); vec2 wp=wt.x>wt.z?rW.zy:rW.xy; wp.x/=max(max(wt.x,wt.z),.5); vec3 ph=texture2D(tD,wp*(uSty>1.5?.36:.20)).rgb/uWm; float vl=dot(diffuseColor.rgb,vec3(.333)); if(uSty>1.5) diffuseColor.rgb=mix(diffuseColor.rgb,uWm*vl*2.2,.6); float streak=rn(vec2((rW.x+rW.z)*1.7,rW.y*.09)); vec3 base=diffuseColor.rgb*ph*(.66+.5*streak);
          base*=1.-.55*(1.-smoothstep(0.,.09,f.y))*wall*(uSty<1.5?1.:.4); vec2 sd=max(fr.xy-f,f-fr.zw); base*=mix(1.,.55+.45*smoothstep(0.,.07,max(sd.x,sd.y)),wall);
          if(glass>.01&&dst<900.){
            vec3 tg=normalize(cross(vec3(0.,1.,0.),wn)); vec3 r=vec3(dot(vd,tg)/2.6,vd.y/3.2,-dot(vd,wn)/4.5); r=mix(vec3(1e-4),r,step(1e-4,abs(r))); vec3 p=vec3(f,0.); vec3 tt=(step(0.,r)-p)/r; float t=min(min(tt.x,tt.y),tt.z); vec3 h=clamp(p+r*t,0.,1.);
            float id=rh(cell+floor(rW.xz*.02)*7.), on=step(1.-uLit,id), hue=rh(cell*1.7+3.); vec3 lc=hue<.62?vec3(1.,.70,.42):hue<.86?vec3(.86,.92,1.):vec3(1.,.82,.62); lc*=.55+.9*rh(cell*3.1+1.);
            float sh=t==tt.z?.78:t==tt.y?(h.y>.5?1.05:.3):.5; float lamp=(t==tt.y&&h.y>.5)?smoothstep(.22,.1,length((h.xz-.5)*vec2(1.,.8)))*3.:0.; float furn=0.; if(t==tt.z){ sh*=.72+.56*rn(h.xy*vec2(7.,9.)+id*90.); float pic=step(abs(h.x-.3-.4*id),.10+.06*id)*step(abs(h.y-.62),.12); sh*=1.-.5*pic; float c=floor(h.x*5.); furn=step(h.y,.12+.42*rh(vec2(c,id*50.))); sh*=1.-.72*furn; sh*=.6+.55*h.y; }
            float blind=step(f.y,1.)*step(1.-.55*rh(cell+9.)*step(.5,hue),(f.y-fr.y)/(fr.w-fr.y)); room=lc*(sh+lamp)*on*(.35+.75*rh(cell+5.)); float drape=smoothstep(.16+.1*id,.13+.1*id,min(f.x-fr.x,fr.z-f.x))*step(.35,hue); room*=mix(1.,.28+.2*sin(f.x*170.),drape); room=mix(room,lc*.34*on*(.8+.2*sin(f.y*230.)),blind); room*=1.-.4*smoothstep(.5,1.,h.z);
          }
          diffuseColor.rgb=mix(base,vec3(.018,.022,.03),glass);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.07,glass);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.2,glass);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance+=room*glass*uGl*1.15; totalEmissiveRadiance+=base*uSt*wall*(1.-glass)*(vec3(1.,.62,.36)*exp(-rW.y*.09)*.62+vec3(.20,.24,.42)*.22);`);
    };
    m.customProgramCacheKey = () => 'wall'; return m;
  };
}
