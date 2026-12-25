// One event from grid to flag: cars, rules, police, camera and effects.
{
  const U = AO.U, C = U.clamp, V3 = THREE.Vector3, HUD = () => AO.hud, snd = () => AO.audio;
  const rel = (T, a, b) => U.mod(a - b + T.len / 2, T.len) - T.len / 2;

  class Race {
    constructor(ev, garageCar, G) {
      this.ev = ev; this.G = G; const def = AO.TRACKS[ev.track], q = G.settings.quality; this.quality = q;
      const T = this.T = AO.buildTrack(def, ev.rev); this.W = AO.buildWorld(T, ev.track, G.renderer, q); this.scene = this.W.scene;
      this.cam = new THREE.PerspectiveCamera(62, 1, .25, 3200); this.camS = { x: 0, z: 0, i: 0, h: null, fov: 62, shake: 0 };
      this.smoke = new AO.Particles(this.scene, 420, false); this.sparks = new AO.Particles(this.scene, 320, true); this.skids = new AO.Skids(this.scene); if (def.wet) this.rain = new AO.Rain(this.scene);
      this.all = []; this.vis = new Map(); this.racers = []; this.cops = []; this.traffic = []; this.t = 0; this.time = 0; this.phase = 'intro'; this.phaseT = 0; this.laps = ev.laps || 0; this.score = 0; this.chain = 0; this.mult = 1; this.chainT = 0; this.bounty = 0; this.evade = 0; this.bust = 0; this.earned = 0; this.near = new Set(); this.hitCount = 0; this.slow = 1; this.flash = [0, 0, 0, 0]; this.stats = { top: 0, drift: 0, air: 0, takedowns: 0, near: 0 };
      this.dust = { docks: [.35, .35, .38], coast: [.62, .52, .38], pass: [.45, .38, .25], mesa: [.78, .55, .36] }[ev.track];

      const P = this.P = this.addCar(garageCar.id, garageCar.up, { color: garageCar.paint, stripe: garageCar.stripe, neon: garageCar.neon, fancy: q > 0 }); P.player = true; P.label = 'You';
      const rnd = U.rng(ev.id ? ev.id.charCodeAt(1) * 7 + ev.id.charCodeAt(2) : Date.now() & 65535); this.rnd = rnd;
      if (['race', 'duel', 'knockout'].includes(ev.type)) {
        const names = AO.RIVALS.filter(n => n !== ev.name && !(ev.id && AO.CAREER.some(c => c.boss === n))).sort(() => rnd() - .5);
        for (let i = 0; i < ev.field; i++) {
          const paint = AO.PAINTS.filter(p => p !== garageCar.paint)[(i * 5 + (rnd() * 3 | 0)) % (AO.PAINTS.length - 1)], boss = ev.type === 'duel';
          const c = this.addCar(ev.tier[i % ev.tier.length], boss ? { engine: 1, tires: 1, nitro: 1 } : {}, { color: paint, stripe: i % 3 === 1, neon: boss ? '#ff2d2d' : def.night > .6 ? AO.NEONS[1 + i % 6] : '' }); c.skill = ev.skill - i * .012; c.bias = (rnd() - .5) * 3.4; c.label = boss ? ev.name : names[i]; this.racers.push(c);
        }
        this.racers.forEach((c, i) => { const d = ev.type === 'duel' ? 12 : 12 + (this.racers.length - i) * 0 + i * 8; c.place(-d, ev.type === 'duel' ? -T.hw * .3 : (i % 2 ? 1 : -1) * T.hw * .3); c.dist = -d; });
        const d = ev.type === 'duel' ? 12 : 12 + this.racers.length * 8; P.place(-d, ev.type === 'duel' || this.racers.length % 2 ? T.hw * .3 : -T.hw * .3); P.dist = -d;
      } else { P.place(-90, T.hw * .28); P.dist = -90; }
      this.racers.push(P); this.alive = [...this.racers];
      const tr = ev.traffic === undefined ? { race: 7, duel: 6, knockout: 6, time: 4, drift: 0, pursuit: 11 }[ev.type] : ev.traffic;
      for (let i = 0; i < tr; i++) { const c = this.addCar(rnd() < .3 ? 'van' : 'sedan', {}, { color: ['#8c959c', '#e4e4de', '#2c3440', '#7a2f2a', '#b99c62', '#40584f'][rnd() * 6 | 0] }); this.traffic.push(c); this.setTraffic(c, 160 + (T.len - 320) * (i + rnd() * .6) / tr); }
      this.coolCop = ev.type === 'pursuit' ? 5 : 18; this.block = 26; this.heat = ev.heat || 1;
      this.elim = 1; this.finished = []; this.touring = 0;
      this.post = AO.makePost(G.renderer, this.scene, this.cam, def.grade, q); if (def.wet && q > 1) { this.mirror = AO.makeMirror(G.renderer, this.W, 640, 360); this.hide = [this.W.ground, this.rain.m, this.smoke.p, this.skids.m]; }
      if (q > 1) this.live = AO.makeLive(G.renderer, this.scene, this.vis.get(P));
    for (const c of this.all) this.sync(c, 0); this.resize();
    }
    addCar(id, up, look) { const c = new AO.Car(id, this.T, up), v = AO.makeCar(id, { ...look, night: this.T.def.night }); this.scene.add(v.root); this.vis.set(c, v); this.all.push(c); return c; }
    dropCar(c) { c.gone = true; const v = this.vis.get(c); if (v) this.scene.remove(v.root); this.vis.delete(c); this.all = this.all.filter(q => q !== c); }
    setTraffic(c, s) { c.dir = this.rnd() < .5 ? 1 : -1; c.lane = c.dir * this.T.hw * (this.T.hw > 7.5 && this.rnd() < .5 ? .74 : .3); c.cruise = 15 + this.rnd() * 8; c.railV = c.cruise; c.wreck = false; c.kin = true; c.wreckT = 0; c.place(s, c.lane, c.cruise, c.dir < 0); }
    resize() { const c = this.cam; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); this.post.resize(); }

    // --- simulation -----------------------------------------------------------
    update(dt, input) {
      this.t += dt; this.phaseT += dt; const ev = this.ev, P = this.P;
      if (this.phase === 'intro') { if (this.phaseT > 5 || (this.phaseT > .4 && input.any)) this.go('count'); }
      else if (this.phase === 'count') {
        const n = 3 - Math.floor(this.phaseT / .85); if (n !== this.lastN) { this.lastN = n; if (n > 0) { HUD().big(n); snd().count(false); } else { HUD().big('Go'); snd().count(true); this.go('run'); if (input.thr > .5 && P.rpm > .5) P.nitro = Math.min(P.nitroMax, P.nitro + .12); } }
        P.rpm = U.damp(P.rpm, input.thr > .1 ? .85 : .2, 5, dt); P.in.thr = input.thr; P.in.brk = 0;
      }
      if (this.phase === 'run' || this.phase === 'over') {
        const sdt = dt * this.slow; this.slow = U.damp(this.slow, 1, 1.6, dt); const n = Math.max(1, Math.ceil(sdt * 90)); for (let i = 0; i < n; i++) this.sim(sdt / n, input);
        if (this.phase === 'run') { this.time += sdt; this.rules(sdt); }
      }
      this.effects(dt); for (const c of this.all) this.sync(c, dt); this.camera(dt, input);
      this.W.tick(this.t, P, this.cam.position); if (this.rain) this.rain.tick(this.t, this.cam.position, new V3(P.vx, 0, P.vz)); const siren = this.cops.reduce((m, c) => c.dead ? m : Math.max(m, 1 - Math.hypot(c.x - P.x, c.z - P.z) / 220), 0); snd().drive(P, { siren: C(siren, 0, 1), rain: !!this.rain, alive: true });
    }
    go(ph) { this.phase = ph; this.phaseT = 0; if (ph === 'count') { this.camS.h = null; if (this.ev.type === 'time' || this.ev.type === 'drift' || this.ev.type === 'pursuit') this.lastN = undefined; } }

    sim(dt, input) {
      const P = this.P, T = this.T, run = this.phase === 'run';
      if (run && !this.auto) {
        Object.assign(P.in, { thr: input.thr, brk: input.brk, hand: input.hand, nitro: input.nitro, steer: input.steer });
        if (this.G.settings.assist) AO.assist(P);
      } else { AO.drive.racer(P, this.all, null, dt); P.skill = this.auto ? .97 : .7; if (!this.auto) P.in.nitro = false; if (this.phase === 'over' && (this.busted || this.out)) P.in = { thr: 0, brk: 1, steer: 0, hand: true, nitro: false }; }
      for (const c of this.racers) if (c !== P && !c.gone) AO.drive.racer(c, this.all, run ? P : null, dt);
      const escape = this.escape; for (const c of this.cops) if (!c.dead && !c.parked) AO.drive.cop(c, this.all, P, dt, { push: escape ? .9 : 1.03 + this.heat * .01 });
      for (const c of this.traffic) if (c.kin) { c.blocked = this.all.some(q => { if (q === c || (q.kin && q.dir !== c.dir)) return false; const d = rel(T, q.s, c.s) * c.dir; return d > 0 && d < 16 && Math.abs(q.lat - c.lane) < 2 && q.along * c.dir < c.railV; }); AO.drive.traffic(c, dt); }
      for (const c of this.all) if (!c.kin) c.step(dt);
      // contacts
      const L = this.all; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; if (a.kin && b.kin) continue; const hit = AO.collide(a, b); if (hit > .3) this.contact(a, b, hit); }
      // slipstream
      P.draft = 0; for (const c of this.all) if (c !== P) { const d = rel(T, c.s, P.s); if (d > 5 && d < 28 && Math.abs(c.lat - P.lat) < 1.5 && P.speed > 32 && c.along > 25) P.draft = 1; }
      P.nitro = Math.min(P.nitroMax, P.nitro + dt * (.016 + (P.drift ? Math.abs(P.slip) * .28 : 0) + P.draft * .05 + (P.air > 0 ? .1 : 0)));
      if (P.wallHit > 2.5) { const p = C(P.wallHit / 18, 0, 1); snd().crash(p * .8); this.camS.shake = Math.max(this.camS.shake, p); if (P.wallHit > 5) this.dropChain(); this.hitCount++; }
      if (P.landed) { if (P.landed > 3) { snd().crash(.18); this.camS.shake = Math.max(this.camS.shake, .35); } if (P.lastAir > .55 && run) { HUD().toast('Airtime ' + P.lastAir.toFixed(1) + ' s'); this.stats.air = Math.max(this.stats.air, P.lastAir); } P.landed = 0; }
      for (const c of this.cops) if (!c.dead && c.wallHit > 7) this.hurt(c, c.wallHit * 2.2);
    }
    contact(a, b, hit) {
      const P = this.P, mine = a === P || b === P, o = a === P ? b : a;
      for (const c of [a, b]) if (c.kin && hit > 1.2) { c.kin = false; c.wreck = true; c.wreckT = 0; c.yaw += (this.rnd() - .5) * hit * .12; }
      if (hit > 2) for (let i = 0; i < Math.min(26, hit * 2); i++) this.spark(AO.collide.x, P.y + .5, AO.collide.z, hit);
      if (mine) {
        const p = C(hit / 22, 0, 1); if (hit > 1.5) { snd().crash(p); this.camS.shake = Math.max(this.camS.shake, p * 1.3); } if (hit > 6) this.dropChain();
        if (o.isCop && !o.dead) { this.hurt(o, hit * 3.4 * (P.boosting ? 1.5 : 1)); if (o.parked && !o.smashed) { o.smashed = true; o.parked = false; o.wreck = true; o.dead = true; o.wreckT = 0; this.bounty += 1500; HUD().toast('Roadblock smashed  +$1,500'); } }
        if (hit > 16) this.slow = Math.min(this.slow, .45);
      } else for (const c of [a, b]) if (c.isCop && !c.dead) this.hurt(c, hit * 1.6);
    }
    hurt(c, n) {
      c.hp -= n; if (c.hp > 0 || c.dead) return; c.dead = c.wreck = true; c.wreckT = 0; c.wreckDrag = .8; c.yaw += (this.rnd() < .5 ? -1 : 1) * 3.5; this.coolCop = Math.max(this.coolCop, this.ev.type !== 'pursuit' ? 16 : this.escape ? 12 : 4);
      if (Math.abs(rel(this.T, c.s, this.P.s)) < 60) { const v = 2500 * Math.round(this.heat); this.bounty += v; this.stats.takedowns++; this.slow = .3; this.flash = [1, .95, .8, .35]; snd().crash(1); HUD().toast(this.ev.type === 'pursuit' ? 'Takedown  +$' + v.toLocaleString('en-US') : 'Takedown'); this.P.nitro = Math.min(this.P.nitroMax, this.P.nitro + .3); if (this.ev.type !== 'pursuit') this.earned += 500; }
    }
    dropChain() { if (this.ev.type === 'drift' && this.chain > 200) HUD().toast('Chain lost'); this.chain = 0; this.mult = 1; }

    // --- event rules ------------------------------------------------------------
    rules(dt) {
      const ev = this.ev, P = this.P, T = this.T, lapOf = c => Math.floor(c.dist / T.len); this.stats.top = Math.max(this.stats.top, P.speed);
      // near misses with traffic
      for (const c of this.traffic) { const d = Math.abs(rel(T, c.s, P.s)), closing = Math.abs(P.along - c.along); if (d < 3 && !this.near.has(c) && c.kin) { const gap = Math.abs(c.lat - P.lat) - (c.W + P.W) / 2; if (gap > 0 && gap < 1.5 && closing > 14) { this.near.add(c); this.stats.near++; P.nitro = Math.min(P.nitroMax, P.nitro + .12); snd().near(); HUD().toast('Near miss'); this.earned += 60; if (ev.type === 'pursuit') this.bounty += 250; } } else if (d > 25) this.near.delete(c); }
      // recycle wrecked or stranded traffic ahead of the player
      for (const c of this.traffic) if (!c.kin && c.wreckT > 5) { const d = rel(T, c.s, P.s); if (d < -40 || d > 260 || c.wreckT > 14) { let s = P.s + 420 + this.rnd() * 500; if (!this.racers.some(r => Math.abs(rel(T, r.s, s)) < 40)) this.setTraffic(c, U.mod(s, T.len)); } }
      // wrong way
      if (P.along < -6 && ev.type !== 'pursuit') { this.wrong = (this.wrong || 0) + dt; if (this.wrong > 1.2) { HUD().big('Wrong way', 'Press R to reset'); this.wrong = -1.5; } } else this.wrong = 0;
      if (P.drift && P.speed > 10) this.stats.drift += Math.abs(P.slip) * P.speed * dt * 3;

      const lap = lapOf(P); if (lap !== this.lapNow) { if (lap > 0 && this.lapStart !== undefined) { const lt = this.time - this.lapStart; if (!this.bestLap || lt < this.bestLap) this.bestLap = lt; if (lap < this.laps) HUD().toast((lap === this.laps - 1 ? 'Final lap  ' : 'Lap ' + (lap + 1) + '  ') + U.time(lt)); } if (lap >= 0) this.lapStart = this.time; this.lapNow = lap; }

      if (ev.type === 'race' || ev.type === 'duel') {
        for (const c of this.racers) if (!c.done && lapOf(c) >= this.laps) { c.done = this.time; this.finished.push(c); if (c === P) { const n = this.finished.length; this.end(ev.type === 'duel' ? n === 1 : n <= 3, n); } }
      } else if (ev.type === 'knockout') {
        const through = this.alive.filter(c => lapOf(c) >= this.elim).length;
        if (through >= this.alive.length - 1) {
          const lastC = this.order().filter(c => this.alive.includes(c)).pop(), n = this.alive.length; this.alive = this.alive.filter(c => c !== lastC); lastC.done = this.time; this.finished.unshift(lastC); this.elim++;
          if (lastC === P) { this.out = true; this.end(n <= 3, n); } else { HUD().toast(lastC.label + ' is out'); this.racers = this.racers.filter(c => c !== lastC); for (let i = 0; i < 16; i++) this.puff(lastC, .7, 2); this.dropCar(lastC); if (this.alive.length === 1) { this.finished.unshift(P); this.end(true, 1); } }
        }
      } else if (ev.type === 'time') { if (lap >= this.laps) { const t = this.time - this.t0; const m = ev.goals.filter(g => t <= g).length; this.result = t; this.end(m > 0, 4 - m); } else if (lap >= 0 && this.t0 === undefined) this.t0 = this.time; }
      else if (ev.type === 'drift') {
        const sl = Math.abs(P.slip); if (P.speed > 11 && sl > .12 && P.air <= 0 && sl < 1.7) { this.chain += sl * P.speed * dt * 14; this.chainT = 1.1; this.mult = Math.min(5, 1 + Math.floor(this.chain / 700)); } else if (this.chainT > 0) { this.chainT -= dt; if (this.chainT <= 0 && this.chain > 0) { const v = Math.round(this.chain * this.mult); this.score += v; if (v > 100) HUD().toast((v > 4000 ? 'Filthy  +' : v > 1500 ? 'Clean  +' : '+') + v.toLocaleString('en-US')); this.chain = 0; this.mult = 1; } }
        if (lap >= this.laps) { this.score += Math.round(this.chain * this.mult); this.chain = 0; const m = ev.goals.filter(g => this.score >= g).length; this.result = this.score; this.end(m > 0, 4 - m); }
      }
      if (ev.type === 'pursuit' || ev.cops) this.police(dt);
    }
    police(dt) {
      const ev = this.ev, P = this.P, T = this.T, chase = ev.type === 'pursuit'; if (chase) this.heat = Math.min(5, (ev.heat || 1) + Math.floor(this.time / 50)); else this.heat = ev.cops;
      const active = this.cops.filter(c => !c.dead && !c.parked), want = chase ? Math.min(5, 1 + Math.ceil(this.heat * .8)) : ev.cops;
      this.coolCop -= dt; if (this.coolCop <= 0 && active.length < want && !(this.escape && active.length >= 2)) {
        const c = this.addCar('cop', { tires: 1 }, { color: AO.CARS.cop.color }); c.isCop = true; c.hp = 70 + this.heat * 14; const back = this.cops.length % 3 < 2, s = U.mod(P.s + (back ? -115 : 260), T.len); c.place(s, (this.rnd() - .5) * T.hw, back ? P.speed + 6 : 18); this.cops.push(c);
        if (this.cops.length === 1) { HUD().big('Police', chase ? 'Earn ' + U.money(ev.bounty) + ', then lose them' : 'They are after everyone'); snd().song('chase'); } this.coolCop = this.escape ? 13 : 3.5;
      }
      for (const c of [...this.cops]) if ((c.dead && (c.wreckT > 9 || Math.abs(rel(T, c.s, P.s)) > 250)) || (!c.dead && Math.abs(rel(T, c.s, P.s)) > (c.parked ? 520 : 420))) { this.dropCar(c); this.cops = this.cops.filter(q => q !== c); }
      // roadblocks with one gap, and spikes at high heat
      if (this.heat >= 2 && !this.escape && this.time > 15) { this.block -= dt; if (this.block <= 0 && P.speed > 22) {
        const s = P.s + 330, at = Math.floor(U.mod(s, T.len) / T.ds); if (Math.abs(T.k[at]) < .006 && !T.inTunnel(at)) { this.block = 30 - this.heat * 3; const slots = [-1, -.33, .33, 1], gap = this.rnd() * 4 | 0; slots.forEach((f, i) => { if (i === gap) return; const c = this.addCar('cop', {}, { color: AO.CARS.cop.color }); c.isCop = c.parked = true; c.hp = 1e9; c.place(U.mod(s, T.len), f * (T.wall - 2.7)); c.h += Math.PI / 2 * (i % 2 ? 1 : -1) + .25; this.cops.push(c); }); HUD().toast('Roadblock ahead'); if (this.heat >= 3) this.spikes = { s: U.mod(s + 16, T.len), side: Math.sign(slots[gap]) * -1, on: true }; this.makeSpikes(); } } }
      if (this.spikes && this.spikes.on && Math.abs(rel(T, this.spikes.s, P.s)) < 2 && P.lat * this.spikes.side > 0 && P.air <= 0) { this.spikes.on = false; P.spike = 5; HUD().toast('Tyres shredded'); snd().burst(3000, 1, .5, .6); }
      const nearest = active.reduce((m, c) => Math.min(m, Math.hypot(c.x - P.x, c.z - P.z)), 1e9);
      if (!chase) return;
      if (nearest < 160) this.bounty += 110 * this.heat * dt;
      if (!this.escape && this.bounty >= ev.bounty) { this.escape = true; this.coolCop = 14; HUD().big('Lose them', 'Break away or wreck them all'); snd().cash(); }
      if (this.escape) { this.evade = C(this.evade + (nearest > 65 ? dt / 6 : -dt / 5), 0, 1); if (this.evade >= 1) return this.end(true, 1); }
      const pinned = P.speed < 6 && nearest < 11 && this.time > 4; this.bust = C(this.bust + (pinned ? dt / 3 : -dt / 2), 0, 1); if (this.bust >= 1) { this.busted = true; this.end(false, 9); }
    }
    makeSpikes() { if (this.spikeMesh) this.scene.remove(this.spikeMesh); const S = this.spikes; if (!S || !S.on) return; const T = this.T, p = T.at(S.s, S.side * T.hw / 2), m = this.spikeMesh = new THREE.Mesh(new THREE.BoxGeometry(T.hw, .07, .5), new THREE.MeshStandardMaterial({ color: 0xf2c200, emissive: 0xf2c200, emissiveIntensity: .7 })); m.position.set(p.x, p.y + .05, p.z); m.rotation.y = p.h; this.scene.add(m); }
    order() { return [...this.racers].sort((a, b) => (a.done || b.done) ? (a.done || 1e9) - (b.done || 1e9) : b.dist - a.dist); }
    end(ok, place) {
      if (this.phase === 'over') return; this.go('over'); this.ok = ok; this.place = place; this.medal = ok ? C(4 - place, 1, 3) : 0; this.slow = .35;
      HUD().big(this.busted ? 'Busted' : this.ev.type === 'pursuit' ? 'Clean away' : this.out ? 'Knocked out' : this.ev.type === 'duel' ? (ok ? 'You win' : 'Beaten') : ok && place === 1 ? 'First' : 'Finish'); this.standings = this.ev.type === 'knockout' ? this.finished : null; if (ok) snd().cash();
    }
    reset() { const P = this.P; if (this.phase !== 'run' || P.resetAt > this.t - 2) return; const d = P.dist; P.resetAt = this.t; P.place(P.s, C(P.lat, -this.T.hw + 2, this.T.hw - 2), 12); P.dist = d; this.camS.h = null; this.dropChain(); }

    // --- visuals ------------------------------------------------------------------
    spark(x, y, z, p) { this.sparks.add(x, y, z, (Math.random() - .5) * 9 + this.P.vx * .5, Math.random() * 4.5, (Math.random() - .5) * 9 + this.P.vz * .5, .25 + Math.random() * .5, .14, .05, 4, 2 + Math.random(), .7, 1, 11); }
    puff(c, a, sz = 1, dust) { const s = c.spec.shape, fx = Math.sin(c.h), fz = Math.cos(c.h), m = Math.random() < .5 ? 1 : -1, x = c.x + fx * s.zr + fz * m * .75, z = c.z + fz * s.zr - fx * m * .75, k = this.T.def.night > .6 ? .34 : .8, col = dust || [k, k, k * 1.04]; this.smoke.add(x, c.y + .25, z, c.vx * .22 + (Math.random() - .5) * 2, .7 + Math.random(), c.vz * .22 + (Math.random() - .5) * 2, .7 + Math.random() * .8, .7 * sz, 3.6 * sz, ...col, a, 0, 1.4); }
    effects(dt) {
      const P = this.P;
      for (const c of this.all) {
        if (c.kin || c.parked) continue; const v = c.speed, near = c === P || Math.hypot(c.x - P.x, c.z - P.z) < 120; if (!near) continue; const s = c.spec.shape, fx = Math.sin(c.h), fz = Math.cos(c.h), gr = c.air <= 0;
        const sl = gr && v > 7 ? C((Math.abs(c.slip) - .1) * 2.6, 0, 1) + (c.in.hand ? .4 : 0) + (c.in.brk > .85 && v > 16 && c === P ? .25 : 0) : 0;
        const off = Math.abs(c.lat) > this.T.hw + .3 && v > 8 && gr;
        if (sl > .12 && Math.random() < dt * 60 * sl) this.puff(c, .16 + sl * .2); if (off && Math.random() < dt * 40) this.puff(c, .3, 1.1, this.dust); if (c.dead && Math.random() < dt * 14) this.puff(c, .5, 1.2, [.09, .09, .1]);
        if (this.rain && v > 20 && Math.random() < dt * v * .32) this.puff(c, .07, 1.1, [.55, .6, .75]);
        if (c === P || c.drift) for (const m of [1, -1]) this.skids.mark(this.all.indexOf(c) * 2 + (m > 0 ? 1 : 0), c.x + fx * s.zr + fz * m * (s.W / 2 - .13), c.ground, c.z + fz * s.zr - fx * m * (s.W / 2 - .13), Math.cos(Math.atan2(c.vx, c.vz)), -Math.sin(Math.atan2(c.vx, c.vz)), .11, off || !gr ? 0 : Math.min(.55, sl * .6));
        if (c.wallHit > .4 && v > 8) for (let i = 0; i < Math.min(8, 1 + c.wallHit); i++) this.spark(c.x + c.nx * c.wallSide * .95 + fx * (Math.random() - .3) * 2, c.y + .35 + Math.random() * .3, c.z + c.nz * c.wallSide * .95 + fz * (Math.random() - .3) * 2, 1);
        if (c.spike > 0 && Math.random() < dt * 50) this.spark(c.x + fx * s.zr, c.y + .1, c.z + fz * s.zr, 1);
      }
      this.smoke.tick(dt, this.pxH || 700); this.sparks.tick(dt, this.pxH || 700); this.skids.tick();
    }
    sync(c, dt) {
      const v = this.vis.get(c); if (!v) return; const r = v.root, n = this.T.def.night; const rl = Math.cos(c.h - Math.atan2(c.nz, -c.nx));
      r.position.set(c.x, c.y, c.z); r.rotation.order = 'YXZ'; const pt = c.air > 0 ? C(-c.vy * .012, -.15, .15) : -Math.atan(c.slope) * rl; c.vp = dt ? U.damp(c.vp || 0, pt, 12, dt) : pt; r.rotation.set(c.vp, c.h, -Math.atan(c.bank) * rl); 
      const bump = Math.abs(c.lat) > this.T.hw + .3 ? Math.sin(this.t * 47 + c.x) * .012 * C(c.speed / 15, 0, 1) : 0; v.body.rotation.set(c.pitch + bump, 0, c.roll + bump); v.body.position.y = c.air > 0 ? .06 : 0;
      const st = C(c.steer * (c.drift ? .25 : .42 / (1 + c.speed * .02)) - (c.drift ? c.slip * .85 : 0), -.6, .6); v.wheels[0].steer.rotation.y = v.wheels[1].steer.rotation.y = st; for (const w of v.wheels) w.spin.rotation.x = c.spin % 6.28319;
      const br = (c.in.brk > .1 || c.in.hand) && !c.kin && !c.dead; v.tail.emissiveIntensity = br ? 5 : n > .3 ? 1.6 : .5; v.tailGlow.material.opacity = (br ? .5 : .16) * (n > .8 ? 1 : n > .3 ? .3 : .06);
      const f = c.boosting; for (const q of v.flames) { q.visible = f; if (f) q.scale.set(1, 1, .75 + Math.random() * .7); }
      if (v.shadow) v.shadow.visible = c.air <= 0; if (v.bar) { const on = !c.dead, k = Math.floor(this.t * 7 + c.mass) % 2; v.bar[0].material = on && k ? v.M.red : v.M.off; v.bar[1].material = on && !k ? v.M.blue : v.M.off; }
    }
    camera(dt, input) {
      const P = this.P, K = this.camS, cam = this.cam, T = this.T, mode = this.G.settings.cam, v = P.speed; let blur = 0;
      if (this.phase === 'intro') {
        const t = this.phaseT / 5, a = P.h + 2.5 - t * 1.6, d = 8.5 - t * 2.4; cam.position.set(P.x + Math.sin(a) * d, P.y + 1 + t * .9, P.z + Math.cos(a) * d); cam.fov = 48; cam.lookAt(P.x, P.y + .65, P.z);
      } else if (this.phase === 'over' && this.phaseT > .8) {
        const a = this.phaseT * .33 + P.h * 0 + 1, d = 7.6; const o = { x: P.x + Math.sin(P.h + a) * d, z: P.z + Math.cos(P.h + a) * d, i: P.i }; T.locate(o); const over = Math.abs(o.lat) - T.wall + .5; if (over > 0) { o.x -= o.nx * Math.sign(o.lat) * over; o.z -= o.nz * Math.sign(o.lat) * over; } cam.position.set(o.x, P.y + 1.5, o.z); cam.fov = 52; cam.lookAt(P.x, P.y + .6, P.z);
      } else {
        const mv = v > 4 && P.vf > 0 ? Math.atan2(P.vx, P.vz) : P.h, want = P.h + U.wrapAngle(mv - P.h) * .55; if (K.h === null) K.h = P.h; K.h += U.wrapAngle(want - K.h) * (1 - Math.exp(-7.5 * dt)); const back = input.look ? Math.PI : 0, boost = P.boosting ? 1 : 0; K.b = U.damp(K.b || 0, boost, 4, dt); K.a = U.damp(K.a || 0, C(P.accX, -20, 15), 3, dt);
        const h = K.h + back, fx = Math.sin(h), fz = Math.cos(h); K.shake = Math.max(0, K.shake - dt * 2.2); const sh = this.G.settings.shake ? (K.shake ** 2 * .35 + K.b * .012 + C(v / 90, 0, 1) ** 3 * .012) : 0, jx = (Math.random() - .5) * sh, jy = (Math.random() - .5) * sh;
        if (mode >= 2 && !back) { const s = P.spec.shape, hx = Math.sin(P.h), hz = Math.cos(P.h), z = mode === 2 ? .95 : s.L / 2 + .05, y = mode === 2 ? s.H + .02 : .62; cam.position.set(P.x + hx * z + jx * .4, P.y + y + jy * .4 + P.slope * z, P.z + hz * z); cam.lookAt(P.x + hx * (z + 12), P.y + y - .25 + P.slope * (z + 12) + P.pitch * 8, P.z + hz * (z + 12)); cam.rotateZ(-P.roll * .5); }
        else {
          const D = (mode === 1 ? 7.6 : 5.7) + K.a * .035 + K.b * .7, H = mode === 1 ? 2.75 : 1.95, o = { x: P.x - fx * D, z: P.z - fz * D, i: P.i }; T.locate(o); const over = Math.abs(o.lat) - T.wall + .35; if (over > 0) { o.x -= o.nx * Math.sign(o.lat) * over; o.z -= o.nz * Math.sign(o.lat) * over; }
          K.y = K.y === undefined || Math.abs(K.y - P.y) > 6 ? P.y : U.damp(K.y, P.y, 14, dt); cam.position.set(o.x + jx, Math.max(K.y + H - P.slope * D * .35, o.ground + .9) + jy, o.z + jx); cam.lookAt(P.x + fx * 5, P.y + 1.0 + P.slope * 5, P.z + fz * 5); cam.rotateZ(C(P.yaw * v * .0009, -.05, .05));
        }
        K.fov = U.damp(K.fov, 60 + C(v, 0, 95) * .2 + K.b * 9, 5, dt); cam.fov = K.fov * (cam.aspect < 1 ? 1.25 : 1); blur = C((v - 38) / 60, 0, .75) * .13 + K.b * .1;
      }
      cam.updateProjectionMatrix(); const u = this.post.u; u.blur.value = U.damp(u.blur.value, this.G.settings.blur ? blur : 0, 8, dt); u.ab.value = .25 + (this.camS.b || 0) * 1.1 + this.camS.shake; u.time.value = this.t % 10;
      const F = this.flash; F[3] = Math.max(0, F[3] - dt * .9); if (this.bust > 0) u.flash.value.set(.8, .02, .02, this.bust * .5); else u.flash.value.set(...F);
    }
    hud() {
      const H = HUD(), ev = this.ev, P = this.P, T = this.T, ty = ev.type, racing = ty === 'race' || ty === 'duel' || ty === 'knockout', ord = this.order(), lap = C(Math.floor(P.dist / T.len) + 1, 1, this.laps || 1);
      H.pos(racing ? ord.indexOf(P) + 1 : 0, ord.length);
      if (racing) { H.text('lap', `<b>Lap ${lap}/${this.laps}</b>${U.time(this.time)}`); H.text('board', ord.map((c, i) => { const g = c.done && P.done ? null : (c.dist - P.dist) / Math.max(20, P.speed); return `<li class="${c === P ? 'me' : ''}"><span>${i + 1}</span>${c.label}${c === P ? '' : `<small>${g > 0 ? '+' : '−'}${Math.min(99, Math.abs(g)).toFixed(1)}</small>`}</li>`; }).join('')); if (ty === 'knockout' && this.alive.length > 1) { const lead = ord[0], left = Math.max(0, this.elim * T.len - lead.dist); H.text('goal', `<small>Next out in</small>${left > 999 ? (left / 1000).toFixed(1) + ' km' : Math.round(left / 10) * 10 + ' m'}`); } }
      if (ty === 'time') { const t = this.t0 === undefined ? 0 : this.time - this.t0, g = [...ev.goals].reverse().filter(x => t <= x).pop(), nm = ['Gold', 'Silver', 'Bronze'][ev.goals.indexOf(g)]; H.text('goal', `${U.time(t)}<small>${g ? nm + ' ' + U.time(g) : 'Out of medal time'}</small>`); H.text('lap', `<b>${Math.round(C(P.dist / (T.len * this.laps), 0, 1) * 100)}%</b>of the run`); }
      if (ty === 'drift') { const g = [...ev.goals].reverse().find(x => this.score < x); H.text('goal', `${this.score.toLocaleString('en-US')}<small>${this.chain > 40 ? '+' + Math.round(this.chain).toLocaleString('en-US') + ' × ' + this.mult : g ? 'Next medal ' + g.toLocaleString('en-US') : 'Gold secured'}</small>`); H.text('lap', `<b>${Math.round(C(P.dist / (T.len * this.laps), 0, 1) * 100)}%</b>of the run`); }
      const m = []; if (ty === 'pursuit') { H.text('goal', `${U.money(this.bounty)}<small>${this.escape ? 'Lose the police' : 'Bounty target ' + U.money(ev.bounty)}</small>`); H.text('lap', `<b>Heat ${this.heat}</b>${U.time(this.time)}`); if (this.escape) m.push(['Getting away', Math.max(.02, this.evade), '#39a7ff']); } if (ty === 'drift' && this.chainT > 0 && this.chain > 40) m.push(['', this.chainT / 1.1, '#f2c200']); m.push(['Busted', this.bust, '#e5342a']); if (P.draft && this.phase === 'run') m.push(['Slipstream', 1, '#f3f1ea']); H.meters(m);
      H.tach(P); H.map(T, P, [...this.traffic.map(c => [c.x, c.z, '#8b8d90', 8]), ...this.racers.filter(c => c !== P).map(c => [c.x, c.z, '#ff8a1f', 13]), ...this.cops.filter(c => !c.dead).map((c, i) => [c.x, c.z, (this.t * 5 + i | 0) % 2 ? '#ff3a2e' : '#3f8cff', 13])]);
    }
    render() { if (this.live) { const r = this.W.reflect; if (r) r.on.value = 0; this.live.render(this.P); if (r) r.on.value = this.mirror ? 1 : 0; } if (this.mirror) this.mirror.render(this.cam, this.hide); this.post.render(); }
    dispose() { this.post.dispose(); if (this.live) this.live.dispose(); if (this.mirror) this.mirror.dispose(); this.W.dispose(); snd().quiet(); }
  }
  AO.Race = Race;
}
