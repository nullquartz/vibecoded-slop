// Track geometry: turns a corner list into evenly spaced samples that physics, AI and scenery all read.
{
  const U = AO.U;

  function fillet(pts) {
    // Straight lines joined by arcs; radii shrink where neighbouring corners would overlap.
    const n = pts.length, seg = [], out = [];
    for (let i = 0; i < n; i++) {
      const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
      const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const d1 = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1], d2 = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
      const turn = Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]);
      seg.push({ b, d1, d2, turn, r: b[2], l1, l2, y: b[3] || 0 });
    }
    for (let k = 0; k < 20; k++) for (let i = 0; i < n; i++) {
      const p = seg[i], q = seg[(i + 1) % n];
      const need = p.r * Math.tan(Math.abs(p.turn) / 2) + q.r * Math.tan(Math.abs(q.turn) / 2);
      if (need > p.l2 * 0.97) { const f = p.l2 * 0.97 / need; p.r *= f; q.r *= f; }
    }
    for (const s of seg) {
      const t = s.r * Math.tan(Math.abs(s.turn) / 2), steps = Math.max(2, Math.ceil(Math.abs(s.turn) * s.r / 2));
      const p0 = [s.b[0] - s.d1[0] * t, s.b[1] - s.d1[1] * t], sg = Math.sign(s.turn);
      const c = [p0[0] - s.d1[1] * sg * s.r, p0[1] + s.d1[0] * sg * s.r];
      for (let k = 0; k <= steps; k++) {
        const a = s.turn * k / steps, dx = p0[0] - c[0], dz = p0[1] - c[1];
        out.push([c[0] + dx * Math.cos(a) - dz * Math.sin(a), c[1] + dx * Math.sin(a) + dz * Math.cos(a), k === Math.round(steps / 2) ? s.y : null]);
      }
    }
    return out;
  }

  function blur(arr, r, passes) {
    const n = arr.length; let a = Float64Array.from(arr);
    for (let p = 0; p < passes; p++) {
      const b = new Float64Array(n); let s = 0;
      for (let k = -r; k <= r; k++) s += a[U.mod(k, n)];
      for (let i = 0; i < n; i++) { b[i] = s / (2 * r + 1); s += a[(i + r + 1) % n] - a[U.mod(i - r, n)]; }
      a = b;
    }
    return a;
  }

  AO.buildTrack = (def, reverse) => {
    let pts = def.pts;
    if (reverse) pts = [pts[1], pts[0], ...pts.slice(2).reverse()];
    const raw = fillet(pts);
    // Start halfway along the first edge.
    const start = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2, null];
    const cut = raw.findIndex((p, i) => i > 0 && Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) > 0 && i > raw.findIndex(q => q[2] !== null) && nearEnd(raw, i, pts[0], pts[1]));
    const loop = [start, ...raw.slice(cut), ...raw.slice(0, cut)];
    const cum = [0];
    for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const total = cum[loop.length], N = Math.round(total / 3), step = total / N;
    let px = new Float64Array(N), pz = new Float64Array(N), py = new Float64Array(N);
    for (let i = 0, j = 0; i < N; i++) {
      const s = i * step; while (cum[j + 1] < s) j++;
      const a = loop[j], b = loop[(j + 1) % loop.length], t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      px[i] = U.lerp(a[0], b[0], t); pz[i] = U.lerp(a[1], b[1], t);
    }
    // Heights: linear between corners, then smoothed.
    const ys = loop.map((p, i) => [cum[i], p[2]]).filter(p => p[1] !== null);
    for (let i = 0; i < N; i++) {
      const s = i * step; let k = ys.findIndex(p => p[0] > s);
      const b = k < 0 ? [ys[0][0] + total, ys[0][1]] : ys[k], a = k === 0 ? [ys[ys.length - 1][0] - total, ys[ys.length - 1][1]] : ys[(k < 0 ? ys.length : k) - 1];
      py[i] = U.lerp(a[1], b[1], (s - a[0]) / (b[0] - a[0]));
    }
    px = blur(px, 3, 3); pz = blur(pz, 3, 3); py = blur(py, 12, 3);
    const flip = f => reverse ? 1 - f : f;
    for (const [f, h, l] of def.jumps || []) {
      const c = Math.round(flip(f) * N), w = Math.round(l / step);
      for (let k = -w; k <= w; k++) py[U.mod(c + k, N)] += h * Math.pow(Math.cos(k / w * Math.PI / 2), 2);
    }
    const T = { def, N, reverse: !!reverse, hw: def.hw, wall: def.wall, px, py, pz };
    const F = k => T[k] = new Float64Array(N);
    ['tx', 'tz', 'rx', 'rz', 'slope', 'k', 'kv', 'bank', 'line', 'vmax'].forEach(F);
    T.len = 0;
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; T.len += Math.hypot(px[j] - px[i], pz[j] - pz[i]); }
    T.ds = T.len / N;
    for (let i = 0; i < N; i++) {
      const a = U.mod(i - 1, N), b = (i + 1) % N, dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.hypot(dx, dz);
      T.tx[i] = dx / l; T.tz[i] = dz / l; T.rx[i] = -T.tz[i]; T.rz[i] = T.tx[i];
      T.slope[i] = (py[b] - py[a]) / l;
    }
    let k = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const a = U.mod(i - 1, N), b = (i + 1) % N;
      k[i] = U.wrapAngle(Math.atan2(T.tx[b], T.tz[b]) - Math.atan2(T.tx[a], T.tz[a])) / (2 * T.ds); // + is a left turn
      T.kv[i] = (T.slope[b] - T.slope[a]) / (2 * T.ds);
    }
    T.k = blur(k, 2, 2);
    // Lean into corners: the height added per metre to the right.
    T.bank = def.flat ? new Float64Array(N) : blur(T.k.map(v => U.clamp(v * 5, -0.085, 0.085)), 6, 2);

    // Which stretches are tunnels, in this direction of travel.
    T.tunnels = (def.tunnels || []).map(([a, b]) => reverse ? [1 - b, 1 - a] : [a, b]).map(r => r.map(f => Math.round(f * N)));
    T.inTunnel = i => T.tunnels.some(([a, b]) => i >= a && i <= b);

    // Racing line: an elastic band pulled tight inside the road.
    const lim = def.hw - 1.7, off = T.line, d = 5;
    for (let it = 0; it < 500; it++) for (let i = 0; i < N; i++) {
      const a = U.mod(i - d, N), b = (i + d) % N;
      const mx = (px[a] + T.rx[a] * off[a] + px[b] + T.rx[b] * off[b]) / 2 - px[i], mz = (pz[a] + T.rz[a] * off[a] + pz[b] + T.rz[b] * off[b]) / 2 - pz[i];
      off[i] = U.clamp(U.lerp(off[i], mx * T.rx[i] + mz * T.rz[i], 0.6), -lim, lim);
    }
    T.line = blur(off, 4, 2);
    // Corner speed at 1 g of grip-equivalent; AI scales it by its own tyres.
    const lk = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const p = j => { j = U.mod(j, N); return [px[j] + T.rx[j] * T.line[j], pz[j] + T.rz[j] * T.line[j]]; };
      const a = p(i - 4), b = p(i), c = p(i + 4);
      lk[i] = Math.abs(U.wrapAngle(Math.atan2(c[0] - b[0], c[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]))) / (4 * T.ds);
    }
    T.lk = blur(lk, 3, 1);

    // Nearest point on the centre line, walking from a known index.
    T.locate = (o) => {
      let i = o.i | 0;
      for (let n = 0; n < 40; n++) {
        const al = (o.x - px[i]) * T.tx[i] + (o.z - pz[i]) * T.tz[i];
        if (al < 0) i = i ? i - 1 : N - 1; else if (al >= T.ds) i = i + 1 === N ? 0 : i + 1; else break;
      }
      const j = i + 1 === N ? 0 : i + 1;
      const f = U.clamp(((o.x - px[i]) * T.tx[i] + (o.z - pz[i]) * T.tz[i]) / T.ds, 0, 1);
      const cx = U.lerp(px[i], px[j], f), cz = U.lerp(pz[i], pz[j], f), rx = U.lerp(T.rx[i], T.rx[j], f), rz = U.lerp(T.rz[i], T.rz[j], f);
      o.i = i; o.f = f; o.s = (i + f) * T.ds; o.lat = (o.x - cx) * rx + (o.z - cz) * rz;
      o.nx = rx; o.nz = rz;
      o.ground = U.lerp(py[i], py[j], f) + U.lerp(T.bank[i], T.bank[j], f) * U.clamp(o.lat, -def.wall, def.wall);
      o.slope = U.lerp(T.slope[i], T.slope[j], f); o.bank = U.lerp(T.bank[i], T.bank[j], f);
    };
    T.at = (s, lat = 0) => {
      const u = U.mod(s, T.len) / T.ds, i = Math.floor(u) % N, j = (i + 1) % N, f = u - Math.floor(u);
      const rx = U.lerp(T.rx[i], T.rx[j], f), rz = U.lerp(T.rz[i], T.rz[j], f);
      return { i, x: U.lerp(px[i], px[j], f) + rx * lat, z: U.lerp(pz[i], pz[j], f) + rz * lat, y: U.lerp(py[i], py[j], f) + T.bank[i] * lat, h: Math.atan2(T.tx[i], T.tz[i]), rx, rz };
    };
    T.dist2 = (x, z, stride = 2) => { let m = 1e12, at = 0; for (let i = 0; i < N; i += stride) { const dx = px[i] - x, dz = pz[i] - z, q = dx * dx + dz * dz; if (q < m) { m = q; at = i; } } T._near = at; return m; };
    T.lamps = [];
    if (def.lamps) for (let s = 12, side = 1; s < T.len - 10; s += def.lamps, side = -side) {
      const p = T.at(s, side * (def.wall + 0.5)); if (T.inTunnel(p.i)) continue;
      T.lamps.push({ s, side, i: p.i, x: p.x, y: p.y, z: p.z, h: p.h, hx: p.x - p.rx * side * 3.2, hz: p.z - p.rz * side * 3.2 });
    }
    return T;
  };
  // First fillet point that belongs to the corner after edge a -> b.
  function nearEnd(raw, i, a, b) {
    const t = ((raw[i][0] - a[0]) * (b[0] - a[0]) + (raw[i][1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
    const off = Math.abs((raw[i][0] - a[0]) * (b[1] - a[1]) - (raw[i][1] - a[1]) * (b[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
    return t > 0.5 && t < 1.01 && off < 0.5;
  }
}
