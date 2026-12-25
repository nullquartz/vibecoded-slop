// All sound is synthesised: engine loops from combustion pulses, noise beds, sirens and a small step sequencer.
{
  const U = AO.U; let ac = null, out, sfx, music, S = {}, noiseBuf, curEng = '';
  const vol = { sfx: .8, music: .5 };
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filt = (type, f, q, to) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  const loop = (buf, to, rate = 1) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(); return s; };
  const set = (p, v, k = .04) => p.setTargetAtTime(v, ac.currentTime, k);

  // Several engine cycles, each cylinder firing a decaying burst with its own small quirks.
  function engineBuffer(cyl, bright) {
    const sr = 44100, cycles = 8, base = 24, len = Math.round(sr / base), n = len * cycles, b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), r = U.rng(cyl * 7 + (bright ? 1 : 2));
    const quirk = Array.from({ length: cyl }, () => [.8 + r() * .4, (r() - .5) * (cyl === 8 ? .022 : .006), 85 + r() * 25]);
    for (let c = 0; c < cycles; c++) for (let k = 0; k < cyl; k++) {
      const [a, off, f] = quirk[k], at = Math.round((c + k / cyl + off) * len), amp = a * (.9 + r() * .2), dur = sr * (bright ? .03 : .036);
      for (let i = 0; i < dur; i++) { const t = i / sr, e = Math.exp(-t * (bright ? 120 : 95)) * Math.min(1, i / 14); const s = Math.sin(6.2832 * f * t) + (bright ? .7 : .25) * Math.sin(6.2832 * f * 2.7 * t + 1) + (bright ? .5 : .12) * Math.sin(6.2832 * f * 6.1 * t) + (r() - .5) * (bright ? .8 : .25); d[U.mod(at + i, n)] += s * e * amp; }
    }
    let m = 0; for (let i = 0; i < n; i++) { d[i] = Math.tanh(d[i] * 1.4); m = Math.max(m, Math.abs(d[i])); } for (let i = 0; i < n; i++) d[i] /= m; return b;
  }

  const A = AO.audio = {
    vol,
    start() {
      if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => { }); return; }
      const K = window.AudioContext || window.webkitAudioContext; if (!K) return; ac = new K(); ac.resume().catch(() => { });
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(ac.destination); out = gain(.9, comp); sfx = gain(vol.sfx, out); music = gain(vol.music * .5, out);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const bed = (type, f, q) => { const g = gain(0, sfx), n = filt(type, f, q, g); loop(noiseBuf, n, .8 + Math.random() * .4); return { g: g.gain, f: n.frequency }; };
      S.wind = bed('bandpass', 500, .5); S.skid = bed('bandpass', 1150, 5); S.skid2 = bed('bandpass', 1850, 9); S.nitro = bed('bandpass', 2400, .8); S.gravel = bed('lowpass', 380, 1); S.rain = bed('highpass', 3800, .4);
      const sg = gain(0, sfx), sf = filt('bandpass', 1100, .9, sg); S.siren = { g: sg.gain, o: [0, 1].map(i => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.detune.value = i * 9; o.connect(sf); o.start(); return o; }) };
      Seq.init();
    },
    setVol() { if (!ac) return; set(sfx.gain, vol.sfx); set(music.gain, vol.music * .5); },
    engine(id) {
      if (!ac) return; const [cyl, pitch] = AO.CARS[id].sound; S.pitch = pitch; S.cyl = cyl; if (curEng === id) return; curEng = id; if (S.eng) S.eng.src.forEach(s => s.stop());
      const g = gain(0, sfx), lp = filt('lowpass', 2000, .7, g), a = gain(0, lp), b = gain(0, lp), sub = gain(.5, lp); const src = [loop(engineBuffer(cyl, true), a), loop(engineBuffer(cyl, false), b), loop(engineBuffer(Math.max(3, cyl / 2 | 0), false), sub)]; S.eng = { g: g.gain, lp: lp.frequency, on: a.gain, off: b.gain, src };
    },
    drive(c, d) { // d: {siren, rain, alive}
      if (!ac || !S.eng) return; const e = S.eng, v = c.speed, r = c.rpm, thr = c.in.thr * (c.shift > 0 ? .3 : 1), rate = (.75 + r * 4.2) * S.pitch * (S.cyl > 8 ? .72 : S.cyl < 6 ? 1.15 : 1);
      e.src.forEach((s, i) => set(s.playbackRate, rate * (i === 2 ? .5 : 1), .03)); set(e.g, d.alive ? .20 + r * .12 : 0); set(e.lp, 500 + r * 3200 + thr * 2600); set(e.on, .15 + thr * .85); set(e.off, 1 - thr * .7);
      set(S.wind.g, d.alive ? U.clamp(v / 90, 0, 1) ** 2 * .35 : 0); set(S.wind.f, 350 + v * 9);
      const sl = d.alive && c.air <= 0 ? U.clamp((Math.abs(c.slip) - .09) * 3, 0, 1) * U.clamp(v / 15, 0, 1) + (c.in.hand && v > 5 ? .4 : 0) + (c.in.brk > .8 && v > 20 ? .15 : 0) : 0, wet = d.rain ? .5 : 1; set(S.skid.g, Math.min(sl, 1) * .5 * wet); set(S.skid2.g, Math.min(sl, 1) * .32 * wet); set(S.skid.f, 950 + v * 6 + Math.sin(ac.currentTime * 21) * 60); set(S.skid2.f, 1650 + v * 7);
      set(S.nitro.g, c.boosting && d.alive ? .5 : 0, .08); set(S.gravel.g, d.alive && Math.abs(c.lat) > c.T.hw + .3 && c.air <= 0 ? U.clamp(v / 30, 0, 1) * .8 : 0); set(S.rain.g, d.rain ? .05 : 0);
      set(S.siren.g, d.siren * .13, .1); const w = ac.currentTime, f = 640 + (Math.sin(w * (d.siren > .55 ? 9 : 1.9)) * .5 + .5) * 620; S.siren.o.forEach(o => set(o.frequency, f, .02));
    },
    quiet() { if (!ac) return; for (const k of ['wind', 'skid', 'skid2', 'nitro', 'gravel', 'rain', 'siren']) set(S[k].g, 0); if (S.eng) set(S.eng.g, 0); },
    burst(f, q, dur, v, type = 'bandpass') { if (!ac) return; const g = gain(v, sfx), n = filt(type, f, q, g), s = ac.createBufferSource(); s.buffer = noiseBuf; s.connect(n); g.gain.setTargetAtTime(0, ac.currentTime + .01, dur / 3); s.start(0, Math.random()); s.stop(ac.currentTime + dur * 1.6); },
    tone(f, dur, v, type = 'square', to = f) { if (!ac) return; const g = gain(v, sfx), o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, ac.currentTime); o.frequency.exponentialRampToValueAtTime(to, ac.currentTime + dur); o.connect(g); g.gain.setTargetAtTime(0, ac.currentTime + dur * .5, dur / 4); o.start(); o.stop(ac.currentTime + dur * 1.6); },
    crash(p) { p = U.clamp(p, 0, 1); A.burst(260, .6, .35, .5 + p); A.burst(2600, .9, .22 + p * .3, .15 + p * .45); A.tone(120, .22, .5 * p + .1, 'sine', 42); if (p > .5) A.burst(5200, 1, .6, .25); },
    count(go) { A.tone(go ? 880 : 440, go ? .7 : .22, .22, 'triangle'); }, click() { A.burst(1800, 2, .04, .2); A.tone(520, .05, .05); }, cash() { [660, 880, 1320].forEach((f, i) => setTimeout(() => A.tone(f, .16, .1, 'triangle'), i * 70)); }, near() { A.burst(900, .7, .3, .5); }, shift() { A.burst(700, 1.2, .07, .18); },
    song(n) { Seq.want = n; },
  };

  // --- music: four moods over the same sequencer
  const SONGS = {
    menu: { bpm: 92, root: 45, prog: [0, -4, 3, -2], hat: .35, bass: 'long', arp: 1, lead: 0, cut: 900 },
    docks: { bpm: 128, root: 41, prog: [0, 0, -4, -2], hat: 1, bass: 'eighth', arp: 1, lead: 1, cut: 1500 },
    coast: { bpm: 112, root: 45, prog: [0, 3, -4, -2], hat: .8, bass: 'off', arp: 1, lead: 1, cut: 2000 },
    pass: { bpm: 122, root: 40, prog: [0, -2, 3, -4], hat: .9, bass: 'eighth', arp: 0, lead: 1, cut: 1700 },
    mesa: { bpm: 134, root: 43, prog: [0, 3, 5, -2], hat: 1, bass: 'gallop', arp: 0, lead: 1, cut: 1900 },
    chase: { bpm: 146, root: 38, prog: [0, 0, 1, -2], hat: 1, bass: 'gallop', arp: 1, lead: 0, cut: 1300 },
  };
  const hz = m => 440 * 2 ** ((m - 69) / 12), MIN = [0, 3, 7, 10, 12, 15, 19, 22], LEAD = [12, null, 15, null, null, 19, 17, null, 15, null, null, 12, null, 10, 12, null, 19, null, null, 22, null, 19, null, 17, 15, null, 17, null, 12, null, null, null];
  const Seq = {
    want: 'menu', step: 0, t: 0,
    init() { const dl = ac.createDelay(1), fb = gain(.32, dl); dl.delayTime.value = .33; dl.connect(fb); Seq.echo = dl; dl.connect(gain(.35, music)); Seq.t = ac.currentTime + .1; setInterval(Seq.pump, 60); },
    note(f, t, d, v, type, cut, echo) { const g = ac.createGain(), l = ac.createBiquadFilter(), o = ac.createOscillator(), o2 = ac.createOscillator(); l.type = 'lowpass'; l.Q.value = 4; l.frequency.setValueAtTime(cut, t); l.frequency.exponentialRampToValueAtTime(Math.max(120, cut * .3), t + d); o.type = o2.type = type; o.frequency.value = f; o2.frequency.value = f; o2.detune.value = 11; o.connect(l); o2.connect(l); l.connect(g); g.connect(music); if (echo) g.connect(Seq.echo); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.setTargetAtTime(0, t + d * .6, d * .2); o.start(t); o2.start(t); o.stop(t + d * 1.8); o2.stop(t + d * 1.8); },
    hit(t, f, dur, v, type) { const g = ac.createGain(), n = ac.createBiquadFilter(), s = ac.createBufferSource(); n.type = type; n.frequency.value = f; s.buffer = noiseBuf; s.connect(n); n.connect(g); g.connect(music); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.start(t, Math.random()); s.stop(t + dur); },
    kick(t) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .11); g.gain.setValueAtTime(.95, t); g.gain.exponentialRampToValueAtTime(.001, t + .28); o.connect(g); g.connect(music); o.start(t); o.stop(t + .3); },
    pump() {
      if (ac.state !== 'running' || vol.music <= 0) { Seq.t = ac.currentTime + .1; return; } if (Seq.t < ac.currentTime - .3) Seq.t = ac.currentTime + .05;
      while (Seq.t < ac.currentTime + .22) {
        const g = SONGS[Seq.want] || SONGS.menu, n = Seq.step++, t = Seq.t, q = 60 / g.bpm / 4, s = n % 16, bar = (n / 16 | 0), rt = g.root + g.prog[(bar / 2 | 0) % 4], sec = (bar / 8 | 0) % 4, calm = Seq.want === 'menu'; Seq.t += q;
        if (calm ? s === 0 || s === 10 : s % 4 === 0) Seq.kick(t); if (s === 4 || s === 12) { Seq.hit(t, 1700, .17, .5, 'bandpass'); Seq.hit(t, 6000, .1, .2, 'highpass'); }
        if (s % 2 === 0 || (sec > 1 && !calm)) Seq.hit(t, 8500, s % 4 === 2 ? .09 : .035, .16 * g.hat, 'highpass');
        const b = g.bass; if (b === 'long' ? s === 0 || s === 7 : b === 'eighth' ? s % 2 === 0 : b === 'off' ? s % 4 === 2 || s === 0 : s % 4 !== 1) Seq.note(hz(rt - 12 + (s === 14 ? 12 : 0)), t, b === 'long' ? q * 5 : q * 1.6, .34, 'sawtooth', g.cut * .6);
        if (g.arp && sec !== 0) Seq.note(hz(rt + 12 + MIN[(n * 3) % 8]), t, q * 1.2, .055, 'square', g.cut * 1.6, 1);
        if (g.lead && sec >= 2) { const l = LEAD[n % 32]; if (l !== null) Seq.note(hz(rt + 12 + l), t, q * 2.4, .1, 'sawtooth', g.cut * 1.8, 1); }
        if (s === 0 && bar % 2 === 0) for (const c of [0, 7, 15]) Seq.note(hz(rt + 12 + c), t, q * 26, .045, 'sawtooth', g.cut * .8, 0);
      }
    },
  };
}
