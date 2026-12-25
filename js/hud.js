// Heads-up display: DOM text plus two small canvases (tachometer and minimap).
{
  const U = AO.U, $ = id => document.getElementById(id), last = {};
  const text = (id, html) => { if (last[id] !== html) { last[id] = html; $(id).innerHTML = html; } };
  const HUD = AO.hud = {
    units: 'kmh', text,
    show(on) { $('hud').hidden = !on; },
    clear() { for (const k of ['lap', 'board', 'goal', 'meters', 'big', 'toast']) text(k, ''); $('pos').hidden = true; },
    pos(n, of) { $('pos').hidden = !n; if (n) { text('posN', String(n)); text('posOf', '/' + of); } },
    toast(t) { const d = document.createElement('div'); d.textContent = t; const box = $('toast'); while (box.children.length > 2) box.firstChild.remove(); box.append(d); last.toast = null; setTimeout(() => d.remove(), 1700); },
    big(t, sub = '', stay) { const b = $('big'); b.className = stay ? 'low' : ''; text('big', t + (sub ? `<small>${sub}</small>` : '')); last.big = null; if (!stay) { void b.offsetWidth; b.className = 'pop'; } },
    meters(list) { text('meters', list.filter(m => m[1] > .01).map(([n, v, c]) => `<div>${n}<i><u style="width:${Math.round(U.clamp(v, 0, 1) * 100)}%;background:${c}"></u></i></div>`).join('')); },
    tach(c) {
      const cv = $('tach'), g = cv.getContext('2d'), w = 560, h = 460, cx = 300, cy = 236, R = 196, a0 = Math.PI * .78, a1 = Math.PI * 2.02, at = f => a0 + (a1 - a0) * f; g.clearRect(0, 0, w, h);
      const bg = g.createRadialGradient(cx, cy, 30, cx, cy, R + 34); bg.addColorStop(0, 'rgba(12,13,14,.82)'); bg.addColorStop(.85, 'rgba(12,13,14,.55)'); bg.addColorStop(1, 'rgba(12,13,14,0)'); g.fillStyle = bg; g.beginPath(); g.arc(cx, cy, R + 34, 0, 7); g.fill();
      const arc = (f0, f1, r, lw, s) => { g.strokeStyle = s; g.lineWidth = lw; g.beginPath(); g.arc(cx, cy, r, at(f0), at(f1)); g.stroke(); };
      arc(0, 1, R, 5, '#d9d7cf'); arc(.86, 1, R - 6, 17, '#e5342a');
      g.font = '700 27px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i <= 18; i++) { const f = i / 18, a = at(f), l = i % 2 ? 11 : 22; g.strokeStyle = f > .85 ? '#ff6a5c' : '#f3f1ea'; g.lineWidth = i % 2 ? 3 : 5; g.beginPath(); g.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineTo(cx + Math.cos(a) * (R - l), cy + Math.sin(a) * (R - l)); g.stroke(); if (!(i % 2)) { g.fillStyle = f > .85 ? '#ff6a5c' : '#f3f1ea'; g.fillText(i / 2, cx + Math.cos(a) * (R - 42), cy + Math.sin(a) * (R - 42)); } }
      // nitro tank on the outer edge
      arc(0, .62, R + 20, 14, 'rgba(0,0,0,.55)'); const n = c.nitro / c.nitroMax; if (n > .005) arc(0, .62 * n, R + 20, 12, c.boosting ? '#bfe6ff' : '#39a7ff');
      const a = at(U.clamp(c.rpm, 0, 1.02)); g.strokeStyle = '#f2c200'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74); g.lineTo(cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12)); g.stroke(); g.lineCap = 'butt';
      const v = Math.round(c.speed * (HUD.units === 'mph' ? 2.237 : 3.6)); g.fillStyle = '#f3f1ea'; g.font = 'italic 800 112px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(v, cx - 6, cy + 12); g.font = '600 28px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(HUD.units === 'mph' ? 'mph' : 'km/h', cx, cy + 80);
      g.fillStyle = c.shift > 0 ? '#f2c200' : '#f3f1ea'; g.font = 'italic 800 64px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(c.vf < -.5 ? 'R' : c.gear, cx + 4, cy + 142);
    },
    map(T, me, dots) {
      const cv = $('map'), g = cv.getContext('2d'), S = 380, k = .62; g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 4, 0, 7); g.fillStyle = 'rgba(12,13,14,.62)'; g.fill(); g.clip();
      g.translate(S / 2, S * .62); g.rotate(me.h); g.scale(-k, -k); g.translate(-me.x, -me.z); // forward is up
      if (!T.path) { T.path = new Path2D(); for (let i = 0; i < T.N; i += 2) T.path.lineTo(T.px[i], T.pz[i]); T.path.closePath(); }
      g.lineJoin = 'round'; g.strokeStyle = '#000'; g.lineWidth = 30; g.stroke(T.path); g.strokeStyle = '#d9d7cf'; g.lineWidth = 19; g.stroke(T.path);
      const l = T.at(0); g.strokeStyle = '#e5342a'; g.lineWidth = 8; g.beginPath(); g.moveTo(l.x - l.rx * 16, l.z - l.rz * 16); g.lineTo(l.x + l.rx * 16, l.z + l.rz * 16); g.stroke();
      for (const [x, z, c, r] of dots) { g.fillStyle = '#000'; g.beginPath(); g.arc(x, z, r + 4, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); } g.restore();
      g.fillStyle = '#f2c200'; g.strokeStyle = '#000'; g.lineWidth = 4; g.beginPath(); g.moveTo(S / 2, S * .62 - 20); g.lineTo(S / 2 + 14, S * .62 + 15); g.lineTo(S / 2, S * .62 + 7); g.lineTo(S / 2 - 14, S * .62 + 15); g.closePath(); g.stroke(); g.fill();
    },
  };
}
