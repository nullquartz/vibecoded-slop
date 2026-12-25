// Boot, save data, input, menus, garage and the frame loop.
{
  const U = AO.U, $ = id => document.getElementById(id), $$ = (s, r = document) => [...r.querySelectorAll(s)], A = AO.audio, HUD = AO.hud;
  const touchy = matchMedia('(pointer: coarse)').matches;
  const KEY = 'apex-outlaws-1';
  const fresh = () => ({ cash: 3000, car: 'kestrel', owned: { kestrel: { paint: '#f2c200', stripe: false, neon: '', up: {} } }, done: {}, best: {}, settings: { quality: touchy ? 1 : 2, cam: 0, assist: true, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, blur: !matchMedia('(prefers-reduced-motion: reduce)').matches, units: 'kmh', sfx: .8, music: .5 } });
  let save = fresh(); try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.owned) save = { ...save, ...s, settings: { ...save.settings, ...s.settings } }; } catch (e) { /* storage blocked: play without saving */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* same */ } };
  const G = AO.G = { settings: save.settings, save, race: null, paused: false };
  const settle = () => { A.vol.sfx = save.settings.sfx; A.vol.music = save.settings.music; A.setVol(); HUD.units = save.settings.units; store(); }; 

  let renderer;
  try { renderer = G.renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { $('loadMsg').textContent = 'This browser could not start WebGL 2, which the game needs. Turn on hardware acceleration, or try another browser.'; throw e; }
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.setClearColor(0x101113);
  let resScale = 1;
  const resize = () => { const cap = [1, 1.25, 1.75][save.settings.quality]; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, cap) * resScale); renderer.setSize(innerWidth, innerHeight, false); if (G.race) { G.race.pxH = renderer.domElement.height; G.race.resize(); } if (garage) garage.resize(); };
  addEventListener('resize', () => resize());

  // --- input ---------------------------------------------------------------------
  const keys = {}, tk = {}, input = { thr: 0, brk: 0, steer: 0, hand: false, nitro: false, look: false, any: false };
  const MAP = { ArrowUp: 'thr', KeyW: 'thr', ArrowDown: 'brk', KeyS: 'brk', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hand', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro', KeyB: 'look' };
  addEventListener('keydown', e => {
    A.start(); if (/INPUT/.test(e.target.tagName) && e.code !== 'Escape') return; const racing = G.race && !G.paused && $('over').hidden;
    if (racing) { if (MAP[e.code]) { keys[MAP[e.code]] = true; e.preventDefault(); } if (e.repeat) return; if (e.code === 'KeyC') { save.settings.cam = (save.settings.cam + 1) % 4; store(); HUD.toast(['Chase camera', 'Far camera', 'Hood camera', 'Bumper camera'][save.settings.cam]); } if (e.code === 'KeyR') G.race.reset(); if (e.code === 'Escape' || e.code === 'KeyP') pause(); keys.any = true; return; }
    if (e.code === 'Escape') { if (G.paused) resume(); else if (!G.race && show.at !== 'home') show('home'); return; }
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code]; if (d) { const root = $('over').hidden ? $('menu') : $('over'), l = $$('button:not([disabled]),input', root).filter(b => b.offsetParent); const i = l.indexOf(document.activeElement); (l[U.mod(i + d, l.length)] || l[0])?.focus(); e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (MAP[e.code]) keys[MAP[e.code]] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (G.race && G.race.phase === 'run') pause(); });
  addEventListener('pointerdown', () => { A.start(); keys.any = true; });
  $$('#touch button').forEach(b => { const k = b.dataset.k, f = on => e => { e.preventDefault(); tk[k] = on; b.classList.toggle('on', on); if (on) b.setPointerCapture(e.pointerId); }; b.addEventListener('pointerdown', f(true)); b.addEventListener('pointerup', f(false)); b.addEventListener('pointercancel', f(false)); });
  $('pauseBtn').addEventListener('click', () => pause()); let padWas = {};
  function readInput() {
    const k = n => keys[n] || tk[n] ? 1 : 0; input.thr = k('thr'); input.brk = k('brk'); input.steer = k('left') - k('right'); input.hand = !!k('hand'); input.nitro = !!k('nitro'); input.look = !!keys.look;
    if (document.body.classList.contains('touch') && !input.brk) input.thr = 1;
    const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
    if (p) { const b = i => p.buttons[i] ? p.buttons[i].value : 0, x = p.axes[0] || 0; if (Math.abs(x) > .12) input.steer = -Math.sign(x) * ((Math.abs(x) - .12) / .88) ** 1.4; if (b(14)) input.steer = 1; if (b(15)) input.steer = -1; input.thr = Math.max(input.thr, b(7)); input.brk = Math.max(input.brk, b(6)); input.hand = input.hand || b(0) > .5; input.nitro = input.nitro || b(2) > .5 || b(1) > .5; input.look = input.look || b(4) > .5; if (b(9) && !padWas[9]) G.paused ? resume() : pause(); if (b(3) && !padWas[3]) G.race && G.race.reset(); padWas = { 9: b(9), 3: b(3) }; if (b(0) || b(7) > .5) keys.any = true; }
    input.any = !!keys.any; keys.any = false; return input;
  }

  // --- garage scene behind the menus ------------------------------------------------
  let garage = null;
  function makeGarage() {
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1, .1, 200); sc.background = new THREE.Color(0x0c0d0f); sc.fog = new THREE.Fog(0x0c0d0f, 14, 34);
    const std = o => new THREE.MeshStandardMaterial(o), lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.7, 4.1) }), add = (g, m, x, y, z, to = sc) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.receiveShadow = true; to.add(q); return q; };
    // Reflections come from a small studio of light boxes.
    const st = new THREE.Scene(); st.background = new THREE.Color(0x15171a); const bx = (w, h, d, x, y, z, c) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c })); q.position.set(x, y, z); st.add(q); }; for (const x of [-4.4, 0, 4.4]) bx(1, .1, 14, x, 6, 0, new THREE.Color(9, 8.6, 7.8)); bx(.1, 3, 12, -11, 2.5, 0, new THREE.Color(1.5, 1.7, 2.1)); bx(.1, 2, 12, 11, 2.5, 0, new THREE.Color(2.4, 1.6, .5)); bx(40, .1, 40, 0, -1, 0, new THREE.Color(.05, .05, .055));
    const pm = new THREE.PMREMGenerator(renderer); sc.environment = pm.fromScene(st, .02).texture; sc.environmentIntensity = .85; pm.dispose();
    const floor = U.texture(1024, 1024, (g, w) => { g.fillStyle = '#3c3d3f'; g.fillRect(0, 0, w, w); const r = U.rng(2); for (let i = 0; i < 26000; i++) { g.fillStyle = r() < .5 ? 'rgba(0,0,0,.13)' : 'rgba(255,255,255,.045)'; g.fillRect(r() * w, r() * w, r() * 4, r() * 4); } for (let i = 0; i < 9; i++) { const x = r() * w, y = r() * w, q = g.createRadialGradient(x, y, 0, x, y, 40 + r() * 80); q.addColorStop(0, 'rgba(0,0,0,.4)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); } g.fillStyle = '#d9a90c'; for (const x of [276, 736]) g.fillRect(x, 0, 12, w); g.fillRect(276, 180, 472, 12); });
    const fl = add(new THREE.PlaneGeometry(13, 13), std({ map: floor, roughness: .42, metalness: .1 }), 0, 0, 0); fl.rotation.x = -Math.PI / 2; const far = add(new THREE.PlaneGeometry(90, 90), std({ color: 0x2a2b2d, roughness: .6 }), 0, -.01, 0); far.rotation.x = -Math.PI / 2;
    for (const z of [-7.5, 7.5]) for (const x of [-13, -6.5, 6.5, 13]) { add(new THREE.BoxGeometry(.8, 4.6, .8), std({ color: 0x55565a, roughness: .9 }), x, 2.3, z); add(new THREE.BoxGeometry(.82, 1, .82), std({ color: 0xd9a90c, roughness: .8 }), x, .9, z); }
    for (const [x, z, r] of [[0, -13, 0], [-17, 0, Math.PI / 2], [17, 0, -Math.PI / 2], [0, 13, Math.PI]]) { const q = add(new THREE.PlaneGeometry(40, 4.6), std({ color: 0x4a4b4f, roughness: .95 }), x, 2.3, z); q.rotation.y = r; }
    add(new THREE.BoxGeometry(40, .3, 30), std({ color: 0x2c2d30, roughness: 1 }), 0, 4.75, 0); for (const x of [-8.8, -4.4, 0, 4.4, 8.8]) for (const z of [-6, 0, 6]) add(new THREE.BoxGeometry(.16, .07, 3.6), lampM, x, 4.5, z);
    sc.add(new THREE.HemisphereLight(0xdfe6f0, 0x33302c, .55)); const sp = new THREE.SpotLight(0xfff0dc, 130, 16, .85, .7, 1.8); sp.position.set(1.4, 4.4, 1.5); sp.castShadow = true; sp.shadow.mapSize.setScalar(1024); sp.shadow.bias = -.0005; sc.add(sp, sp.target); const s2 = new THREE.PointLight(0xb7cfff, 26, 16, 1.7); s2.position.set(-5, 2.6, 4); sc.add(s2);
    const g = { sc, cam, car: null, a: .6, drag: 0, side: 1,
      set(id, look) { if (g.car && g.car.id === id) { g.car.setPaint(look.paint); g.car.setNeon(look.neon); g.car.stripe.visible = !!look.stripe; return; } if (g.car) sc.remove(g.car.root); g.car = AO.makeCar(id, { color: look.paint, stripe: look.stripe, neon: look.neon, fancy: true, garage: true, night: 0 }); g.car.root.traverse(o => { if (o.isMesh && o.material.transparent) o.castShadow = false; }); g.car.tailGlow.visible = false; g.car.wheels[0].steer.rotation.y = g.car.wheels[1].steer.rotation.y = .2; sc.add(g.car.root); },
      resize() { const w = innerWidth, h = innerHeight; cam.aspect = w / h; if (w > 900) cam.setViewOffset(w, h, -w * (show.at === 'home' ? .13 : .2), show.at === 'home' ? -h * .02 : 0, w, h); else cam.setViewOffset(w, h, 0, h * (show.at === 'home' ? .2 : .27), w, h); cam.fov = w < h ? 58 : 36; cam.updateProjectionMatrix(); if (g.post) g.post.resize(); },
      tick(dt) { if (!g.drag) g.a += dt * .16; const d = 7.4, y = 1.35 + Math.sin(g.a * .6) * .35; cam.position.set(Math.sin(g.a) * d, y, Math.cos(g.a) * d); cam.lookAt(0, .62, 0); if (g.post) { g.post.u.vig.value = .5; g.post.render(); } },
      open() { g.post = AO.makePost(renderer, sc, cam, { bloom: .09, exposure: .95, sat: 1.0, tint: [1, 1, 1] }, save.settings.quality); renderer.shadowMap.enabled = save.settings.quality > 0; g.resize(); }, close() { if (g.post) { g.post.dispose(); g.post = null; } } };
    let px = null; $('view').addEventListener('pointerdown', e => { if (!G.race) { px = e.clientX; g.drag = 1; } }); addEventListener('pointermove', e => { if (px !== null) { g.a -= (e.clientX - px) * .008; px = e.clientX; } }); addEventListener('pointerup', () => { px = null; g.drag = 0; });
    return g;
  }
  const mine = () => save.owned[save.car]; const dress = () => garage.set(save.car, mine());

  // --- menus ---------------------------------------------------------------------------
  const show = at => { show.at = at; $$('#menu section').forEach(s => s.hidden = s.id !== at); $('menu').hidden = false; if (VIEWS[at]) VIEWS[at](); if (at !== 'garage') dress(); garage.resize(); const f = $(at).querySelector('.next, button:not([data-go=home])'); if (f && !touchy) f.focus({ preventScroll: true }); $(at).scrollTop = 0; };
  const top = t => `<div class="top"><button data-go="home">Back</button><span class="cash">${U.money(save.cash)}</span></div><h2>${t}</h2>`;
  const MED = ['', 'Bronze', 'Silver', 'Gold'], allEv = AO.CAREER.flatMap(c => c.events);
  const open = ci => ci === 0 || save.done[AO.CAREER[ci - 1].events.at(-1).id];
  const need = ev => { const t = AO.TYPES[ev.type]; if (ev.type === 'time') return 'Bronze under ' + U.time(ev.goals[2]); if (ev.type === 'drift') return 'Bronze at ' + ev.goals[2].toLocaleString('en-US') + ' points'; if (ev.type === 'pursuit') return 'Earn ' + U.money(ev.bounty) + ', then escape'; return t.how; };
  const quick = { track: 'docks', rev: 0, type: 'race', laps: 2, level: 1, cops: 0, car: null };
  const seg = (name, opts, val) => `<div class="field"><span>${name}</span><div class="row">${opts.map(([v, l]) => `<button data-set="${name}" data-v="${v}" aria-pressed="${String(v) === String(val)}">${l}</button>`).join('')}</div></div>`;
  let look = 'kestrel';
  const statBar = (n, v, up = v) => `<div class="stat"><span>${n}</span><span class="bar"><u style="width:${up * 100}%"></u><i style="width:${v * 100}%"></i></span></div>`;
  const stats = (id, up = {}) => { const c = AO.CARS[id], e = up.engine || 0, t = up.tires || 0, f = (v, a, b) => U.clamp((v - a) / (b - a), .06, 1); return statBar('Top speed', f(c.top, 52, 101), f(c.top * (1 + e * .035), 52, 101)) + statBar('Acceleration', f(c.acc, 7, 21), f(c.acc * (1 + e * .08), 7, 21)) + statBar('Grip', f(c.grip, .85, 1.52), f(c.grip * (1 + t * .055), .85, 1.52)) + statBar('Slides', f(c.drift, .8, 1.45)); };
  const VIEWS = {
    career() {
      const next = allEv.find((e, i) => !save.done[e.id]);
      $('career').innerHTML = top('Career') + AO.CAREER.map((ch, ci) => { const on = open(ci), left = ch.events.slice(0, -1).filter(e => !save.done[e.id]).length; return `<div class="chap ${on ? '' : 'shut'}"><h3>${ch.title}</h3>${ch.events.map(e => { const boss = e.type === 'duel', shut = !on || (boss && left); return `<button class="ev ${boss ? 'boss' : ''} ${e === next && !shut ? 'next' : ''}" data-ev="${e.id}" ${shut ? 'disabled' : ''}><b>${boss ? 'Duel: ' : ''}${e.name}</b><small>${boss ? '' : AO.TYPES[e.type].name + ', '}${AO.TRACKS[e.track].name}${e.rev ? ' reversed' : ''}${e.cops ? ', police' : ''}. ${shut && on ? 'Finish the other ' + left + ' first.' : need(e)}</small><em>${save.done[e.id] ? MED[save.done[e.id]] : U.money(e.prize)}</em></button>`; }).join('')}</div>`; }).join('');
    },
    quick() {
      const q = quick, tr = AO.TRACKS; q.car = q.car || save.car; const lapped = ['race', 'duel', 'knockout'].includes(q.type);
      $('quick').innerHTML = top('Quick race') + `<p class="dim">Any car, any road. Pays a little, counts for nothing.</p>` + seg('Road', Object.keys(tr).map(k => [k, tr[k].name]), q.track) + `<p class="dim">${tr[q.track].place}</p>` + seg('Direction', [[0, 'Forward'], [1, 'Reversed']], q.rev) + seg('Event', Object.keys(AO.TYPES).map(k => [k, AO.TYPES[k].name]), q.type) + (q.type === 'race' || q.type === 'duel' ? seg('Laps', [1, 2, 3, 5].map(n => [n, n]), q.laps) : '') + (lapped ? seg('Rivals', [[0, 'Easy'], [1, 'Fair'], [2, 'Hard']], q.level) + seg('Police', [[0, 'None'], [2, 'A few'], [4, 'Plenty']], q.cops) : '') + seg('Car', AO.CAR_ORDER.map(k => [k, AO.CARS[k].name]), q.car) + `<button class="go" id="goQuick">Start</button>`;
      garage.set(q.car, save.owned[q.car] || { paint: AO.CARS[q.car].color, stripe: false, neon: '' });
      $('goQuick').onclick = () => startQuick();
    },
    garage() {
      const id = look, c = AO.CARS[id], own = save.owned[id], sw = (k, list, v) => list.map(p => `<button class="sw" data-look="${k}" data-v="${p}" aria-label="${p || 'None'}" aria-pressed="${p === v}" style="background-color:${p || '#26282b'}">${p ? '' : '–'}</button>`).join('');
      $('garage').innerHTML = top(c.name) + `<p class="dim">${c.kind}. ${own ? (save.car === id ? 'This is your car.' : 'You own this one.') : 'Costs ' + U.money(c.price) + '.'}</p><div class="row">${AO.CAR_ORDER.map(k => `<button data-car="${k}" aria-pressed="${k === id}">${AO.CARS[k].name}</button>`).join('')}</div>` + stats(id, own ? own.up : {}) +
        (own ? (save.car === id ? '' : `<button class="go" data-act="use">Drive this car</button>`) + Object.entries(AO.UPGRADES).map(([k, u]) => { const l = own.up[k] || 0, cost = AO.upgradeCost(id, l); return `<div class="up"><span><b>${u.name}</b> <span class="pips">${'■'.repeat(l)}${'□'.repeat(3 - l)}</span><small>${u.does}</small></span>${l < 3 ? `<button data-up="${k}" ${cost > save.cash ? 'disabled' : ''}>${U.money(cost)}</button>` : '<span class="dim">Maxed</span>'}</div>`; }).join('') + `<div class="field"><span>Paint</span><div class="row">${sw('paint', AO.PAINTS, own.paint)}</div></div><div class="field"><span>Underglow</span><div class="row">${sw('neon', AO.NEONS, own.neon)}</div></div><div class="row"><button data-act="stripe" aria-pressed="${!!own.stripe}">Racing stripes</button></div>`
          : `<button class="go" data-act="buy" ${c.price > save.cash ? 'disabled' : ''}>${c.price > save.cash ? 'You need ' + U.money(c.price - save.cash) + ' more' : 'Buy for ' + U.money(c.price)}</button><p class="dim">You can test drive any car in Quick race.</p>`);
      garage.set(id, own || { paint: c.color, stripe: false, neon: '' });
    },
    settings() {
      const s = save.settings, yn = [[1, 'On'], [0, 'Off']], b = v => v ? 1 : 0;
      $('settings').innerHTML = top('Settings') + seg('Graphics', [[0, 'Low'], [1, 'Medium'], [2, 'High']], s.quality) + seg('Steering help', yn, b(s.assist)) + seg('Motion blur', yn, b(s.blur)) + seg('Camera shake', yn, b(s.shake)) + seg('Speed in', [['kmh', 'km/h'], ['mph', 'mph']], s.units) + `<label class="field"><span>Effects volume</span><input id="vSfx" type="range" min="0" max="1" step=".05" value="${s.sfx}"></label><label class="field"><span>Music volume</span><input id="vMus" type="range" min="0" max="1" step=".05" value="${s.music}"></label>
        <h3>Controls</h3><dl class="keys"><dt>W A S D or arrows</dt><dd>Drive</dd><dt>Space</dt><dd>Handbrake. Tap it in a corner to start a drift</dd><dt>Shift or N</dt><dd>Nitro. Refills from drifts, jumps, near misses and slipstream</dd><dt>C</dt><dd>Change camera</dd><dt>B</dt><dd>Look back</dd><dt>R</dt><dd>Reset to the road</dd><dt>Esc or P</dt><dd>Pause</dd><dt>Gamepad</dt><dd>Triggers drive, A drifts, X nitro, Y resets</dd></dl><button data-act="wipe">Erase career</button>`;
      $('vSfx').oninput = e => { s.sfx = +e.target.value; settle(); }; $('vMus').oninput = e => { s.music = +e.target.value; settle(); };
    },
  };
  let wipe = 0;
  $('menu').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; A.click(); const d = b.dataset, box = b.closest('section'), y = box.scrollTop, redo = () => { const list = $$('button', box), i = list.indexOf(b); VIEWS[show.at](); box.scrollTop = y; $$('button', box)[i]?.focus({ preventScroll: true }); };
    if (d.go) { if (d.go === 'garage') look = save.car; return show(d.go); }
    if (d.ev) return startRace(allEv.find(x => x.id === d.ev));
    if (d.set) {
      const v = d.v, s = save.settings; const f = { Road: () => quick.track = v, Direction: () => quick.rev = +v, Event: () => quick.type = v, Laps: () => quick.laps = +v, Rivals: () => quick.level = +v, Police: () => quick.cops = +v, Car: () => quick.car = v,
        Graphics: () => { s.quality = +v; resScale = 1; garage.close(); resize(); garage.open(); }, 'Steering help': () => s.assist = !!+v, 'Motion blur': () => s.blur = !!+v, 'Camera shake': () => s.shake = !!+v, 'Speed in': () => s.units = v }[d.set]; f(); settle(); return redo();
    }
    if (d.car) { look = d.car; return redo(); }
    if (d.look) { save.owned[look][d.look] = d.v; store(); return redo(); }
    if (d.up) { const o = save.owned[look], l = o.up[d.up] || 0, c = AO.upgradeCost(look, l); if (l < 3 && save.cash >= c) { save.cash -= c; o.up[d.up] = l + 1; A.cash(); store(); } return redo(); }
    if (d.act === 'stripe') { save.owned[look].stripe = !save.owned[look].stripe; store(); return redo(); }
    if (d.act === 'use') { save.car = look; store(); return redo(); }
    if (d.act === 'buy' && save.cash >= AO.CARS[look].price) { save.cash -= AO.CARS[look].price; save.owned[look] = { paint: AO.CARS[look].color, stripe: false, neon: '', up: {} }; save.car = look; A.cash(); store(); return VIEWS.garage(); }
    if (d.act === 'wipe') { if (!wipe) { wipe = 1; b.textContent = 'Press again to erase everything'; setTimeout(() => { wipe = 0; if (b.isConnected) b.textContent = 'Erase career'; }, 3000); } else { const s = save.settings; Object.assign(save, fresh(), { settings: s }); store(); wipe = 0; show('home'); } }
  });

  // --- running an event --------------------------------------------------------------------
  function startQuick() {
    const q = quick, id = q.car || save.car, ty = q.type, i = AO.CAR_ORDER.indexOf(id), near = [id, AO.CAR_ORDER[Math.max(0, i - 1)], AO.CAR_ORDER[Math.min(5, i + 1)]];
    const goals = { time: { docks: [72, 80, 92], coast: [66, 73, 85], pass: [80, 89, 102], mesa: [65, 72, 84] }[q.track], drift: [12000, 7000, 3500] }[ty];
    startRace({ type: ty, track: q.track, rev: q.rev, laps: ty === 'knockout' ? 5 : ty === 'time' || ty === 'drift' ? 1 : q.laps, name: AO.TYPES[ty].name, field: ty === 'duel' ? 1 : 5, tier: ty === 'duel' ? [id] : near, skill: [.8, .9, 1][q.level], cops: ['race', 'duel', 'knockout'].includes(ty) ? q.cops : 0, goals, bounty: 20000, heat: 2, prize: 2000, quick: true }, { id, ...(save.owned[id] || { paint: AO.CARS[id].color, up: {} }) });
  }
  function startRace(ev, car) {
    G.ev = ev; G.evCar = car = car || { id: save.car, ...mine() }; A.start(); const t = AO.TRACKS[ev.track];
    $('load').querySelector('b').textContent = ev.name; $('loadMsg').textContent = t.name + ', ' + t.place.toLowerCase(); $('load').classList.remove('off'); $('menu').hidden = true; $('over').hidden = true; HUD.clear(); HUD.show(false); A.quiet();
    setTimeout(() => {
      if (G.race) G.race.dispose(); garage.close(); G.race = null; renderer.shadowMap.enabled = save.settings.quality > 0; renderer.toneMapping = save.settings.quality < 1 ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; 
      const R = new AO.Race(ev, car, G); G.race = R; G.paused = false; resize(); A.engine(car.id); A.song(ev.type === 'pursuit' ? 'chase' : ev.track); for (const k in keys) keys[k] = false;
      R.update(.016, input); R.render(); last = performance.now(); fpsT = -3;
      HUD.show(true); HUD.big(AO.TYPES[ev.type].name, AO.TYPES[ev.type].how, true); document.body.classList.toggle('touch', touchy); $('touch').hidden = !touchy; $('load').classList.add('off'); ended = false; introText = true;
    }, 380);
  }
  let ended = false, introText = false;
  function leave() { if (G.race) { G.race.dispose(); G.race = null; } G.paused = false; $('over').hidden = true; HUD.show(false); A.song('menu'); garage.open(); show(G.ev.quick ? 'quick' : 'career'); }
  function sheet(html, acts) { const o = $('over'); o.innerHTML = `<div class="sheet">${html}<div class="row">${acts.map(([l], i) => `<button class="${i ? '' : 'go'}">${l}</button>`).join('')}</div></div>`; o.hidden = false; $$('button', o).forEach((b, i) => b.onclick = () => { A.click(); acts[i][1](); }); if (!touchy) $$('button', o)[0].focus(); }
  function pause() { if (!G.race || G.paused || G.race.phase === 'over') return; G.paused = true; A.quiet(); sheet(`<h2>Paused</h2><p class="dim">${G.ev.name}, ${AO.TRACKS[G.ev.track].name}</p>`, [['Resume', resume], ['Restart', () => startRace(G.ev, G.evCar)], ['Quit', leave]]); }
  function resume() { G.paused = false; $('over').hidden = true; last = performance.now(); for (const k in keys) keys[k] = false; }
  function results(R) {
    const ev = R.ev, ok = R.ok; let pay = 0; const was = save.done[ev.id] || 0;
    if (ok) { const f = [0, .5, .7, 1][R.medal]; pay = Math.round(ev.prize * f * (was ? .4 : 1)); if (ev.id) save.done[ev.id] = Math.max(was, R.medal); } const extra = Math.round(R.earned + Math.min(3000, R.stats.drift * .4) + (ev.type === 'pursuit' && ok ? R.bounty * .15 : 0)); save.cash += pay + extra;
    const bk = ev.track + (ev.rev ? 'r' : ''); let rec = false; if (R.bestLap && ev.type !== 'drift' && (!save.best[bk] || R.bestLap < save.best[bk])) { save.best[bk] = R.bestLap; rec = true; } store(); if (pay) A.cash();
    const all = ok && !was && ev.id === 'c4d', next = ok && ev.id && allEv.find(e => !save.done[e.id]);
    const row = (a, b, c = '') => `<tr class="${c}"><td>${a}</td><td>${b}</td></tr>`; let rows = '';
    const list = ev.type === 'knockout' ? [...R.alive.filter(c => !R.finished.includes(c)), ...R.finished] : ['race', 'duel'].includes(ev.type) ? R.order() : [];
    rows += list.map((c, i) => row(`${i + 1}. ${c.label}`, ev.type === 'knockout' ? c.spec.name : c.done ? U.time(c.done) : 'Still running', c === R.P ? 'me' : '')).join('');
    if (ev.type === 'time') rows += row('Time', U.time(R.result)); if (ev.type === 'drift') rows += row('Score', R.result.toLocaleString('en-US')); if (ev.type === 'pursuit') rows += row('Bounty', U.money(R.bounty)) + row('Takedowns', R.stats.takedowns);
    if (R.bestLap && ev.type !== 'drift') rows += row('Best lap' + (rec ? ', new record' : ''), U.time(R.bestLap)); rows += row('Top speed', Math.round(R.stats.top * (save.settings.units === 'mph' ? 2.237 : 3.6)) + (save.settings.units === 'mph' ? ' mph' : ' km/h')) + row('Prize', U.money(pay)) + row('Style bonus', U.money(extra));
    sheet(`<h2>${all ? 'Top of the list' : ok ? (ev.type === 'pursuit' || ev.type === 'duel' ? 'Won' : MED[R.medal]) : R.busted ? 'Busted' : 'Not this time'}</h2><p class="dim">${all ? 'Every name on the list is behind you now.' : ok ? `${ev.name}, ${AO.TRACKS[ev.track].name}` : need({ ...ev }) }</p><table>${rows}</table>`, [...(next && open(AO.CAREER.findIndex(c => c.events.includes(next))) ? [['Next: ' + next.name, () => startRace(next)]] : []), [ok ? 'Race again' : 'Try again', () => startRace(ev, G.evCar)], ['Menu', leave]]);
  }

  // --- frame loop --------------------------------------------------------------------------
  let last = performance.now(), fpsT = 0, fpsN = 0;
  G.step = dt => { // one frame of game time; also used by the automated tests
    const R = G.race; if (!R) return; R.update(dt, readInput()); if (introText && R.phase !== 'intro') { introText = false; } R.hud(); if (R.phase === 'over' && R.phaseT > 3 && !ended) { ended = true; HUD.show(false); A.song('menu'); results(R); }
  };
  function frame(now) {
    requestAnimationFrame(frame); if (G.hold) return; const real = (now - last) / 1000, dt = Math.min(.05, real); last = now; if (dt <= 0) return;
    if (G.race) { if (G.paused) { readInput(); return; } G.step(dt); if (G.race) G.race.render(); } else if (garage && garage.post) garage.tick(dt);
    // Drop render resolution when the machine cannot keep up.
    fpsT += real; if (fpsT > 0) fpsN++; if (fpsT > 2) { const f = fpsN / fpsT; fpsT = 0; fpsN = 0; if (!document.hidden && f < 42 && resScale > .5) { resScale = Math.max(.5, resScale * .82); resize(); } }
  }
  (document.fonts ? Promise.race([Promise.all(['800 40px', 'italic 800 40px', '700 40px', '600 40px'].map(f => document.fonts.load(f + ' "Barlow Condensed"'))), new Promise(r => setTimeout(r, 2500))]).catch(() => { }) : Promise.resolve()).then(() => Promise.all([AO.loadAssets(), AO.loadCars()])).then(() => { settle(); garage = G.garage = makeGarage(); resize(); garage.open(); show('home'); $('load').classList.add('off'); requestAnimationFrame(frame); });
  Object.assign(G, { startRace, startQuick, quick, show, leave, input: keys });
}
