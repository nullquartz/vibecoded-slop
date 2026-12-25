// Vehicle physics, collisions and drivers. No rendering in here, so it can be run headless.
{
  const U = AO.U, C = U.clamp;
  const GEARS = [0, .19, .33, .48, .64, .82, 1.04];

  class Car {
    constructor(id, T, up = {}) {
      const c = AO.CARS[id]; this.id = id; this.spec = c; this.T = T;
      const e = up.engine || 0, t = up.tires || 0, n = up.nitro || 0;
      this.top = c.top * (1 + e * .035); this.acc = c.acc * (1 + e * .08); this.grip = c.grip * (1 + t * .055); this.nitroMax = 1 + n * .3; this.nitroKick = 9 + n * 1.6; this.brakeF = 19 + t * 1.4;
      this.L = c.shape.L; this.W = c.shape.W; this.mass = c.mass; this.power = 1; this.name = c.name;
      Object.assign(this, { x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, vy: 0, yaw: 0, steer: 0, i: 0, s: 0, lat: 0, dist: 0, nitro: this.nitroMax * .5, rpm: .2, gear: 1, shift: 0, slip: 0, drift: false, driftT: 0, air: 0, boosting: false, wallHit: 0, wallSide: 0, roll: 0, pitch: 0, accX: 0, hurt: 0, spike: 0, draft: 0, spin: 0, in: { thr: 0, brk: 0, steer: 0, hand: false, nitro: false }, hitT: 0, along: 0, slope: 0, bank: 0 });
    }
    get speed() { return Math.hypot(this.vx, this.vz); }
    get vf() { return this.vx * Math.sin(this.h) + this.vz * Math.cos(this.h); }
    place(s, lat, v = 0, back = false) {
      const p = this.T.at(s, lat); this.x = p.x; this.z = p.z; this.y = p.y; this.h = p.h + (back ? Math.PI : 0); this.i = p.i; this.vx = Math.sin(this.h) * v; this.vz = Math.cos(this.h) * v; this.yaw = this.vy = this.steer = 0; this.drift = false; this.air = 0; this.along = back ? -v : v; this.T.locate(this);
    }
    step(dt) {
      const T = this.T, I = this.in, s0 = this.s, fx = Math.sin(this.h), fz = Math.cos(this.h), rx = -fz, rz = fx;
      let vf = this.vx * fx + this.vz * fz, vr = this.vx * rx + this.vz * rz; const v0 = Math.hypot(vf, vr);
      const off = Math.abs(this.lat) > T.hw + .4, ground = this.air <= 0;
      let grip = this.grip * (off ? .8 : 1) * (this.spike > 0 ? .55 : 1);
      this.spike = Math.max(0, this.spike - dt); this.hitT = Math.max(0, this.hitT - dt);

      if (this.wreck) { // knocked loose: slide, spin, stop
        const k = Math.exp(-dt * (this.wreckDrag || .9)); this.vx *= k; this.vz *= k; this.yaw *= Math.exp(-dt * 1.1); this.h += this.yaw * dt; this.wreckT += dt;
      } else {
        // --- engine, brakes, nitro
        this.boosting = I.nitro && this.nitro > 0 && I.thr > .1 && vf > 4;
        if (this.boosting) this.nitro = Math.max(0, this.nitro - dt * .34); 
        const top = this.top * this.power * (this.boosting ? 1.17 : 1) * (this.spike > 0 ? .55 : 1) * (1 + this.draft * .05);
        let a = 0;
        if (I.thr > 0 && vf > -1) { const r = C(vf / top, 0, 1.5); a += this.acc * this.power * I.thr * (1 - r ** 1.7) * (this.shift > 0 ? .35 : 1) * (vf < 9 ? .8 + vf / 45 : 1); if (this.boosting) a += this.nitroKick * C(1.25 - r, 0, 1); }
        if (I.brk > 0) { if (vf > .6) a -= this.brakeF * I.brk * (off ? .75 : 1); else if (I.thr < .1) a = vf > -13 ? -8 * I.brk : 0; }
        a -= vf * (I.thr > .1 ? .004 : .07) + (I.thr < .1 && Math.abs(vf) > .3 ? Math.sign(vf) * 1.4 : 0);
        if (off) a -= C(vf, -20, 60) * .11;
        if (I.hand) a -= C(vf, -1, 1) * 5;
        a -= this.slope * 6;
        if (ground) { const nv = vf + a * dt; vf = I.brk > 0 && vf > .6 && nv < 0 ? 0 : nv; }
        this.accX = a;

        // --- steering
        const rate = Math.abs(I.steer) > Math.abs(this.steer) && I.steer * this.steer >= 0 ? 5.5 : 10;
        this.steer += C(I.steer - this.steer, -rate * dt, rate * dt);
        const av = Math.abs(vf), latG = grip * (19 + av * .16);
        const limit = Math.min(av * .3, latG / Math.max(av, 1));
        let yawT = this.steer * limit * (vf < 0 ? -1 : 1);
        if (!this.ai && !this.drift && ground && av > 14 && Math.abs(this.steer) > .3 && I.hand) { this.drift = true; this.driftT = 0; this.yaw += Math.sign(this.steer) * .45; }
        let side = 9;
        if (this.drift) {
          this.driftT += dt;
          side = (I.hand ? 1.2 : 2.1) / this.spec.drift * grip;
          // Letting go or countersteering swings the nose back without dragging the car across the road.
          const ease = C(1 - this.steer * Math.sign(this.slip || 1) * 2, 0, 2);
          side *= 1 - ease * .33;
          yawT = this.steer * limit * 1.5 - C(this.slip, -.7, .7) * ((I.thr > .1 ? .33 : .9) + ease * 1.5);
          if (this.driftT > .35 && Math.abs(this.slip) < .10 && !I.hand || av < 9) this.drift = false;
        }
        if (ground) { this.yaw += (yawT - this.yaw) * (1 - Math.exp(-dt * (this.drift ? 4.2 : 9))); }
        this.h += this.yaw * dt;
        if (ground) {
          const keep = Math.hypot(vf, vr); vr *= Math.exp(-side * dt);
          if (this.drift && I.thr > .1) { const now = Math.hypot(vf, vr); if (now > .1) { const k = U.lerp(1, keep / now, .8); vf *= k; vr *= k; } } // slides carry their speed
        }
        this.vx = fx * vf + rx * vr; this.vz = fz * vf + rz * vr;
        // gears are for show and sound
        const r = C(av / this.top, 0, 1.2); let g = this.gear; if (g < 6 && r > GEARS[g] * .97) { g++; this.shift = .13; } else if (g > 1 && r < GEARS[g - 1] * .78) { g--; } if (vf < -.5) g = 1; this.gear = g; this.shift = Math.max(0, this.shift - dt);
        const lo = g > 1 ? GEARS[g - 1] * .45 : 0, want = C(.18 + .82 * (r - lo) / (GEARS[g] - lo), .16, 1.02); this.rpm = U.damp(this.rpm, I.thr > .1 && av < 3 ? .75 : (this.drift ? Math.min(1, want + .12) : want), this.shift > 0 ? 18 : 12, dt);
      }

      // --- move, then resolve against road surface and walls
      this.x += this.vx * dt; this.z += this.vz * dt; T.locate(this);
      let d = this.s - s0; if (d > T.len / 2) d -= T.len; else if (d < -T.len / 2) d += T.len; this.dist += d;
      const sp = this.speed; this.slip = sp > 3 ? U.wrapAngle(this.h - Math.atan2(this.vx, this.vz)) : 0; if (this.vf < 0) this.slip = 0;
      const along = this.along = this.vx * this.nz - this.vz * this.nx; // speed along the track
      if (this.air > 0) { this.vy -= 21 * dt; this.y += this.vy * dt; this.air += dt; if (this.y <= this.ground) { this.landed = -this.vy; this.y = this.ground; this.lastAir = this.air; this.air = 0; } }
      else { this.y = this.ground; if (T.kv[this.i] * along * along < -13 && sp > 25) { this.air = dt; this.vy = this.slope * along + 1.2; } }
      const rel = this.h - Math.atan2(this.nz, -this.nx), ext = Math.abs(Math.cos(rel)) * this.W / 2 + Math.abs(Math.sin(rel)) * this.L / 2, lim = T.wall - ext;
      this.wallHit = 0;
      if (Math.abs(this.lat) > lim) {
        const sg = Math.sign(this.lat), over = Math.abs(this.lat) - lim; this.x -= this.nx * sg * over; this.z -= this.nz * sg * over; this.lat = sg * lim;
        const vn = (this.vx * this.nx + this.vz * this.nz) * sg;
        if (vn > 0) {
          const tx = this.nz, tz = -this.nx, vt = this.vx * tx + this.vz * tz, scrub = C(1 - vn * .022 - .25 * dt, .45, 1);
          this.vx = tx * vt * scrub - this.nx * sg * vn * .22; this.vz = tz * vt * scrub - this.nz * sg * vn * .22; this.wallHit = vn; this.wallSide = sg;
          if (!this.wreck) { const dir = vt >= 0 ? 0 : Math.PI, al = U.wrapAngle(Math.atan2(tx, tz) + dir - this.h); if (Math.abs(al) < 1.2) this.h += al * C(.12 + vn * .02, 0, .4); this.yaw *= .5; if (vn > 5) this.drift = false; } else this.yaw *= -.5;
        }
      }
      // --- body lean, for looks
      const latA = this.yaw * sp; this.roll = U.damp(this.roll, C(latA * .0028, -.09, .09), 7, dt); this.pitch = U.damp(this.pitch, C(-this.accX * .0032, -.05, .06), 6, dt);
      this.spin += (I.hand && !this.wreck ? this.vf * .3 : this.vf) / this.spec.shape.wr * dt;
    }
  }

  // Three circles per car is close enough to a box, and never catches on corners.
  function collide(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 40 || Math.abs(a.y - b.y) > 1.6) return 0;
    let best = 0, N = null; const ra = a.W / 2 + .03, rb = b.W / 2 + .03;
    for (const p of [-1, 0, 1]) for (const q of [-1, 0, 1]) {
      const oa = p * (a.L / 2 - ra), ob = q * (b.L / 2 - rb), ax = a.x + Math.sin(a.h) * oa, az = a.z + Math.cos(a.h) * oa, bx = b.x + Math.sin(b.h) * ob, bz = b.z + Math.cos(b.h) * ob;
      const ex = bx - ax, ez = bz - az, l = Math.hypot(ex, ez), pen = ra + rb - l; if (pen > best && l > .001) { best = pen; N = [ex / l, ez / l, (ax + bx) / 2, (az + bz) / 2]; }
    }
    if (!N) return 0;
    const [nx, nz, cx, cz] = N, ma = 1 / a.mass, mb = 1 / b.mass, m = ma + mb;
    a.x -= nx * best * ma / m; a.z -= nz * best * ma / m; b.x += nx * best * mb / m; b.z += nz * best * mb / m;
    const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; if (vn >= 0) return 0;
    const j = -1.25 * vn / m; a.vx -= j * ma * nx; a.vz -= j * ma * nz; b.vx += j * mb * nx; b.vz += j * mb * nz;
    // Off-centre hits turn the cars. Heading +h is a left turn, so the torque sign is (r x F).y.
    const tw = (o, s, im) => { const rx = cx - o.x, rz = cz - o.z; o.yaw += C((rz * nx - rx * nz) * s * j * im * .30, -2.2, 2.2); };
    tw(a, -1, ma); tw(b, 1, mb); a.hitT = b.hitT = .4; collide.x = cx; collide.z = cz; return -vn;
  }

  // --- drivers -----------------------------------------------------------------
  // Shared: steer toward a point ahead at a chosen lateral offset, at a chosen speed.
  function steerTo(c, lat, look, v) {
    const T = c.T, p = T.at(c.s + look, lat), ang = U.wrapAngle(Math.atan2(p.x - c.x, p.z - c.z) - Math.atan2(c.vx + Math.sin(c.h) * 3, c.vz + Math.cos(c.h) * 3)), I = c.in;
    const sp = c.vf, limit = Math.min(sp * .3, c.grip * (19 + sp * .16) / Math.max(sp, 1));
    I.steer = sp < 3 ? C(ang * 3, -1, 1) : C(2 * sp * Math.sin(C(ang, -1.5, 1.5)) / Math.max(look, 4) / limit * 1.25, -1, 1); I.thr = sp < v ? 1 : 0; I.brk = sp > v + 2.5 ? C((sp - v) / 9, .2, 1) : 0; I.hand = false;
  }
  function cornerSpeed(c, skill) {
    // Fastest speed now that still lets us brake for every corner in range.
    const T = c.T, v = c.speed, n = Math.ceil((v * v / 28 + 25) / T.ds); let best = 200;
    for (let k = 0; k < n; k += 2) { const j = (c.i + k) % T.N, kk = Math.max(T.lk[j], 1e-4); let vc = Math.sqrt(19 * c.grip * skill / kk); vc = Math.sqrt((19 + .16 * Math.min(vc, 60)) * c.grip * skill / kk) * .93; const s = Math.sqrt(vc * vc + 2 * 13 * k * T.ds); if (s < best) best = s; }
    return best;
  }
  function avoid(c, cars, want) {
    // Shift sideways for the closest slower thing in our lane.
    const T = c.T, v = c.vf; let near = 1e9, o = null;
    for (const q of cars) { if (q === c || q.gone) continue; let d = U.mod(q.s - c.s + T.len / 2, T.len) - T.len / 2; const cl = v - q.along; if (d < 2 || d > 8 + Math.max(cl, 0) * 1.5 + v * .12) continue; if (Math.abs(q.lat - U.lerp(c.lat, want, .5)) < 2.5 && d < near) { near = d; o = q; } }
    if (!o) return want; const lim = T.hw - 1.2, l = o.lat - 2.9, r = o.lat + 2.9; if (l < -lim) return Math.min(r, lim); if (r > lim) return Math.max(l, -lim); return Math.abs(l - c.lat) < Math.abs(r - c.lat) ? l : r;
  }
  function unstick(c, dt) { c.stuck = c.speed < 3.5 ? (c.stuck || 0) + dt : 0; if (c.stuck > 2.2) { const d = c.dist; c.place(c.s, U.clamp(c.lat, -T0(c), T0(c)), 12); c.dist = d; c.stuck = 0; } }
  const T0 = c => c.T.hw - 2;

  AO.drive = {
    racer(c, cars, player, dt, o = {}) {
      c.ai = true;
      const T = c.T, v = c.speed, look = 7 + v * .42, j = (c.i + Math.round(look / T.ds)) % T.N;
      const want = avoid(c, cars, T.line[j] + (c.bias || 0) * U.clamp(1 - T.lk[j] * 60, 0, 1));
      const lead = player && player !== c ? c.dist - player.dist : 0;
      steerTo(c, want, look, cornerSpeed(c, c.skill * (1 - U.clamp(lead * .0004, -.03, .09))));
      if (player && player !== c) { // keep the pack within reach of the player
        const gap = c.dist - player.dist; c.power = U.damp(c.power, U.clamp(1 - gap * .0011, o.lo || .85, o.hi || 1.06), 1.5, dt);
      }
      c.nitro = Math.min(c.nitroMax, c.nitro + dt * .035); if (c.in.nitro) c.in.nitro = c.nitro > .02 && T.lk[j] < .006; else c.in.nitro = c.nitro > .5 && T.lk[j] < .002 && Math.random() < dt * .7;
      unstick(c, dt);
    },
    // Traffic rides on rails until something hits it.
    traffic(c, dt) {
      const T = c.T; let v = c.cruise; if (c.blocked) v *= .3; c.railV = U.damp(c.railV === undefined ? v : c.railV, v, 1.5, dt);
      const s0 = c.s + c.dir * c.railV * dt, p = T.at(s0, c.lane), s1 = U.mod(s0, T.len); c.vx = Math.sin(c.h) * c.railV; c.vz = Math.cos(c.h) * c.railV; c.x = p.x; c.z = p.z; c.y = p.y; c.h = p.h + (c.dir < 0 ? Math.PI : 0); c.i = p.i; c.s = s1; c.lat = c.lane; c.slope = T.slope[p.i]; c.bank = T.bank[p.i]; c.dist += c.dir * c.railV * dt; c.spin += c.railV / c.spec.shape.wr * dt; c.along = c.dir * c.railV; c.wallHit = 0; c.accX = 0;
    },
    cop(c, cars, player, dt, o) {
      c.ai = true;
      const T = c.T, gap = U.mod(player.s - c.s + T.len / 2, T.len) - T.len / 2, pv = player.along, v = c.speed; c.gap = gap;
      let look = 6 + v * .4, lat, spd; const cap = cornerSpeed(c, 1.12);
      if (gap > 14) { const j = (c.i + Math.round(look / T.ds)) % T.N; lat = gap > 45 ? avoid(c, cars.filter(q => q !== player), T.line[j]) : U.lerp(player.lat, T.line[j], .2); spd = pv + U.clamp(gap * .35, 6, 30); if (gap < 45) look = Math.max(6, Math.min(look, gap)); }
      else if (gap > -5) { // alongside: lean on them
        const side = Math.sign(c.lat - player.lat) || 1; c.ram = (c.ram || 0) - dt; if (c.ram < -1.6) c.ram = 1 + Math.random(); lat = c.ram > 0 ? player.lat - side * .8 : player.lat + side * 2.7; spd = pv + U.clamp(gap * .9 + 3, -4, 12); look = 5 + v * .28; }
      else { lat = U.clamp(player.lat, -T.hw + 1, T.hw - 1); spd = Math.max(6, pv * .8 + (-gap > 40 ? -14 : 0)); }
      steerTo(c, U.clamp(lat, -T.hw - .5, T.hw + .5), look, Math.min(spd, Math.max(cap, 9)));
      const far = Math.abs(gap); c.power = U.damp(c.power, (player.top * o.push) / c.top * (gap > 60 ? 1.08 : 1), 1, dt); c.in.nitro = false; if (gap > -30 && far > 6) unstick(c, dt);
    },
  };
  // Steering help: feeds in part of the corner, and straightens the car when the wheel is released.
  AO.assist = c => {
    const T = c.T, I = c.in, v = c.speed; if (v < 8 || c.vf < 5 || c.wreck) return;
    const lim = c.grip * (19 + v * .16) / v, j = (c.i + Math.round((3 + v * .22) / T.ds)) % T.N, want = C(T.k[j] * v / lim, -.8, .8), mv = Math.atan2(c.vx, c.vz);
    const off = C(U.wrapAngle(Math.atan2(T.tx[c.i], T.tz[c.i]) - mv), -.5, .5), free = 1 - Math.abs(I.steer), with_ = I.steer * want >= 0;
    if (c.drift) { if (free > .8) I.steer = C(-c.slip * .8 + off * 1.2, -.6, .6); return; }
    const keep = off * (free > .8 ? 2.6 : with_ ? .4 : 1.1);
    I.steer = C(I.steer * (.62 + .38 * C(1 - v / 80, 0, 1)) + want * (free > .8 ? .8 : .55) + keep, -1, 1);
  };
  AO.Car = Car; AO.collide = collide; AO.cornerSpeed = cornerSpeed;
}
