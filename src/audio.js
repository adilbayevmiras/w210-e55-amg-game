// WebAudio sound: cross-plane V8 driven by rpm/throttle (firing frequency = rpm/60*4, plus the half-order
// "burble" each bank produces with the uneven 1-5-4-2-6-3-7-8 firing order), intake, wind, tyre squeal,
// indicator relay, door thud and horn. Starts only after a user gesture.
import { renderLoop, bandGains, BANDS } from './exhaust.js';
export class EngineAudio {
  constructor() { this.ctx = null; this.pT = 0; this.cabin = false; this.prof = EngineAudio.PROFILES.w210; }
  // w210: M113 with a road exhaust; gt3: M159 6.2 dry-sump V8 with open race exhaust (harder edge, less burble, revs to 7500)
  static PROFILES = {
    w210: { mix: [0.55, 0.35, 0.12, 0.18], gain: 0.16, lp0: 260, lpT: 2200, lpR: 0.12, rpmN: 6000, intake: 0.05, wob: 0.12 },
    gt3: { whine: 0.05, mix: [0.62, 0.2, 0.08, 0.34], gain: 0.22, lp0: 420, lpT: 3600, lpR: 0.18, rpmN: 7300, intake: 0.09, wob: 0.05 },
    // ord = firings per crank revolution (cylinders / 2): V10 5, V8 4, V6 3, inline-4 2
    huracan: { ord: 5, mix: [0.66, 0.16, 0.05, 0.4], gain: 0.21, lp0: 480, lpT: 4200, lpR: 0.22, rpmN: 8300, intake: 0.11, wob: 0.03 },   // 5.2 V10 NA, even firing, screams to 8500
    camry: { ord: 2, mix: [0.5, 0.42, 0.1, 0.12], gain: 0.09, lp0: 220, lpT: 1500, lpR: 0.1, rpmN: 6500, intake: 0.06, wob: 0.02 },        // 2.5 inline-4, quiet sedan
    tucson: { turbo: 0.55, ord: 2, mix: [0.48, 0.4, 0.12, 0.1], gain: 0.085, lp0: 210, lpT: 1300, lpR: 0.09, rpmN: 6200, intake: 0.08, wob: 0.02 },     // 1.5 T-GDi inline-4, turbo hush
    lc300: { turbo: 0.7, ord: 3, mix: [0.56, 0.32, 0.14, 0.14], gain: 0.13, lp0: 240, lpT: 1800, lpR: 0.1, rpmN: 5600, intake: 0.07, wob: 0.06 },      // 3.5 twin-turbo V6
    x7: { turbo: 0.55, ord: 4, mix: [0.6, 0.3, 0.12, 0.16], gain: 0.13, lp0: 260, lpT: 2200, lpR: 0.12, rpmN: 6000, intake: 0.07, wob: 0.06 },     // 4.4 V8 twin-turbo with sport exhaust
    w220: { rec: 'w210', ord: 4, mix: [0.62, 0.30, 0.10, 0.1], gain: 0.10, lp0: 210, lpT: 1500, lpR: 0.09, rpmN: 6000, intake: 0.05, wob: 0.07 },     // 5.0 V8 M113 behind stock silencers
    m5e39: { ord: 4, mix: [0.58, 0.34, 0.12, 0.2], gain: 0.16, lp0: 280, lpT: 2600, lpR: 0.14, rpmN: 7000, intake: 0.08, wob: 0.10 },     // 4.9 V8, eight throttle bodies
    maybach: { turbo: 0.25, ord: 4, mix: [0.52, 0.36, 0.14, 0.1], gain: 0.075, lp0: 200, lpT: 1200, lpR: 0.08, rpmN: 6000, intake: 0.03, wob: 0.05 },   // biturbo V8 behind double glazing
  };
  setProfile(id) {
    this.prof = EngineAudio.PROFILES[id] || EngineAudio.PROFILES.w210;
    if (this.ctx) this.loadLoops();
    if (this.ctx) { this.oscs.forEach((s, i) => s.g.gain.value = this.prof.mix[i]); this.lfoG.gain.value = this.prof.wob; }
  }
  // cuts from real recordings (sounds.js): each loop is one steady engine speed; the turn-signal relay has its own click and clack
  static unpack(b, c, rate) { const u = atob(b), n = u.length, B = c.createBuffer(1, n, rate), d = B.getChannelData(0); for (let i = 0; i < n; i++) { const v = (u.charCodeAt(i) / 255 - 0.5) * 2; d[i] = Math.sign(v) * (Math.pow(256, Math.abs(v)) - 1) / 255; } return B; }
  // A recording of 0.6 s played in a circle is heard as a machine: the same bump comes back again and again. Here it is taken apart into engine cycles
  // (two turns of the crank) and laid out anew for several seconds: cycles follow in a changing order, joined in phase, each a little louder or softer.
  static live(d, rpm, sr, sec, rnd) {
    const N = d.length, m = Math.max(1, Math.round(N / (120 / rpm * sr))), C = N / m, K = Math.max(4, Math.round(sec * sr / C)), n = Math.round(K * C), W = Math.round(Math.min(C * 0.45, sr * 0.022)), out = new Float32Array(n + W), at = i => d[((i % N) + N) % N], run = () => 1 + Math.floor(rnd() * Math.max(2, 0.16 * sr / C));
    let src = Math.floor(rnd() * m) * C, left = run(), g = 1, g1 = 1;
    for (let k = 0; k < K + 1; k++) {
      const o0 = Math.round(k * C), o1 = Math.min(n + W, Math.round((k + 1) * C)); g = g1; g1 = 1 + (rnd() - 0.5) * 0.11;
      if (left-- <= 0 && m > 1) { left = run(); let best = -2, bo = src; const from = Math.round(src); for (let t = 0; t < 5; t++) { const base = Math.floor(rnd() * m) * C, lag = Math.round(C * 0.05); for (let q = -lag; q <= lag; q += Math.max(1, lag >> 3)) { const b = Math.round(base + q); if (Math.abs(((b - from) % N + N) % N) < C * 0.3) continue; let x = 0, e = 1e-9, f = 1e-9; for (let i = 0; i < W; i += 3) { const u = at(from + i), v = at(b + i); x += u * v; e += u * u; f += v * v; } const r = x / Math.sqrt(e * f); if (r > best) { best = r; bo = b; } } }
        const r = Math.max(0, Math.min(1, best)); for (let i = 0; i < W && o0 + i < o1; i++) { const u = i / W, b = u * u * (3 - 2 * u), a = 1 - b, c = 1 / Math.sqrt(a * a + b * b + 2 * a * b * r); out[o0 + i] = (at(from + i) * a + at(bo + i) * b) * c * (g + (g1 - g) * i / C); } src = bo; for (let i = W; o0 + i < o1; i++) out[o0 + i] = at(Math.round(src) + i) * (g + (g1 - g) * i / C); }
      else for (let i = 0; o0 + i < o1; i++) out[o0 + i] = at(Math.round(src) + i) * (g + (g1 - g) * i / C);
      src += C;
    }
    for (let i = 0; i < W; i++) { const u = i / W; out[i] = out[i] * u + out[n + i] * (1 - u); } return out.subarray(0, n);
  }
  // both ears get their own order of cycles: the beat stays in the middle, the breath of the exhaust becomes wide
  wide(rpm, d, sr, k) { let q = 7919 + k * 104729; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, sec = rpm < 1200 ? 6 : 4, A = EngineAudio.live(d, rpm, sr, sec, rnd), B = EngineAudio.live(d, rpm, sr, sec, rnd), b = this.ctx.createBuffer(2, A.length, sr), L = b.getChannelData(0), R = b.getChannelData(1); for (let i = 0; i < A.length; i++) { L[i] = 0.72 * A[i] + 0.34 * B[i]; R[i] = 0.34 * A[i] + 0.72 * B[i]; } return b; }
  // which recordings make the scale of one engine: closer neighbours, so none of them is bent far from its own pitch
  static SETS = { w210: [['w210', 680], ['maybach', 1300], ['maybach', 2000], ['w210', 2900], ['w210', 3800], ['w210', 4900]] };
  real(id) { const S = window.QALA_SND; id = EngineAudio.PROFILES[id]?.rec || id; if (!S || !S.loops[id]) return null; const L = (EngineAudio.SETS[id] || []).map(([k, r]) => S.loops[k]?.find(q => q[0] === r)).filter(Boolean); return (L.length > 2 ? L : S.loops[id]).map(([r, b], i) => [r, this.wide(r, EngineAudio.unpack(b, this.ctx, S.sr).getChannelData(0), S.sr, i)]); }
  arrived() { if (this.ctx) { this.loopId = null; this.loadLoops(); } }
  mixReal(rpm) { const L = this.loops, n = L.length, G = new Array(n).fill(0); if (rpm <= L[0].rpm) G[0] = 1; else if (rpm >= L[n - 1].rpm) G[n - 1] = 1; else for (let i = 0; i < n - 1; i++) if (rpm < L[i + 1].rpm) { const k = Math.log(rpm / L[i].rpm) / Math.log(L[i + 1].rpm / L[i].rpm), q = k * k * (3 - 2 * k); G[i] = Math.cos(q * Math.PI / 2); G[i + 1] = Math.sin(q * Math.PI / 2); break; } return G; }
  // exhaust loops for this engine; the Huracan keeps its own voice
  loadLoops() {
    const id = Object.keys(EngineAudio.PROFILES).find(k => EngineAudio.PROFILES[k] === this.prof), X = { w210: { cyl: 8, pipe: [2.55, 2.95], bright: 0.42, gain: 1.0 }, gt3: { cyl: 8, pipe: [1.5, 1.7], bright: 0.85, gain: 1.25 }, x7: { cyl: 8, pipe: [2.6, 2.7], bright: 0.4, gain: 0.8 }, w220: { cyl: 8, pipe: [2.9, 3.1], bright: 0.36, gain: 1.0 }, m5e39: { cyl: 8, pipe: [2.5, 2.7], bright: 0.5, gain: 1.05 }, maybach: { cyl: 8, pipe: [3.2, 3.5], bright: 0.15, gain: 0.45 }, lc300: { cyl: 6, pipe: [2.9, 3.0], bright: 0.3, gain: 0.7 }, huracan: { cyl: 10, pipe: [1.45, 1.55], bright: 0.95, gain: 1.15 }, camry: { cyl: 4, pipe: [3.1, 3.1], bright: 0.2, gain: 0.5 }, tucson: { cyl: 4, pipe: [2.9, 2.9], bright: 0.2, gain: 0.48 } }[id];
    if (this.loopId === id) return; this.loopId = id; if (this.loops) for (const l of this.loops) { try { l.s.stop(); } catch (e) {} l.s.disconnect(); } this.loops = null; this.xcfg = X; if (!X) return;
    const real = this.real(id); if (real) { this.realOn = true; const c = this.ctx; this.loops = real.map(([rpm, buf]) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.exIn); s.start(0); return { s, g, rpm }; }); return; } this.realOn = false;
    const c = this.ctx, rate = 32000; this.loops = BANDS.map((rpm, i) => { const r = renderLoop({ rpm, cyl: X.cyl, pipe: X.pipe, bright: X.bright, rate, cycles: rpm < 1000 ? 8 : 14, seed: 11 + i * 97 }), b = c.createBuffer(2, r.N, rate); b.getChannelData(0).set(r.L); b.getChannelData(1).set(r.R); const s = c.createBufferSource(); s.buffer = b; s.loop = true; const g = c.createGain(); g.gain.value = 0; s.connect(g); g.connect(this.exIn); s.start(0, Math.random() * r.N / rate); return { s, g, rpm }; });
  }
  // crackle in the exhaust when the throttle shuts at high revs
  pops(rpm) { const c = this.ctx, t = c.currentTime; for (let k = 0, n = 2 + Math.floor(Math.random() * 4); k < n; k++) { const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), at = t + 0.05 + Math.random() * 0.55; s.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.value = 180 + Math.random() * 260; f.Q.value = 1.1; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35 + Math.random() * 0.4, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05 + Math.random() * 0.05); s.connect(f); f.connect(g); g.connect(this.master); s.start(at, Math.random()); s.stop(at + 0.15); } }
  // sequential gearbox ignition cut: a short dip and an exhaust pop
  shiftCut() { if (!this.ctx) return; const t = this.ctx.currentTime; this.eng.gain.cancelScheduledValues(t); this.eng.gain.setTargetAtTime(0.02, t, 0.01); this.blip(95, 0.07, 0.35, 'sawtooth'); this.blip(180, 0.04, 0.18, 'square'); }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.55; this.master.connect(c.destination);
    // engine: harmonic stack through a waveshaper and a throttle-controlled low-pass
    this.eng = c.createGain(); this.eng.gain.value = 0.0;
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 600; this.lp.Q.value = 1.2;
    const shaper = c.createWaveShaper(); const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(2.2 * x); } shaper.curve = curve;
    this.eng.connect(shaper); shaper.connect(this.lp); this.lp.connect(this.master);
    this.oscs = [];
    // sampled exhaust path: load-dependent low-pass, body boom, gentle limiter
    this.exIn = c.createGain(); this.exLP = c.createBiquadFilter(); this.exLP.type = 'lowpass'; this.exLP.frequency.value = 900; this.exLP.Q.value = 0.5; this.exLow = c.createBiquadFilter(); this.exLow.type = 'peaking'; this.exLow.frequency.value = 95; this.exLow.Q.value = 0.9; this.exLow.gain.value = 5; this.exG = c.createGain(); this.exG.gain.value = 0;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.12; this.exIn.connect(this.exLP); this.exLP.connect(this.exLow); this.exLow.connect(this.exG); this.exG.connect(lim); lim.connect(this.master);
    // the street answers: first echo from the road and the walls, then a short tail; almost nothing of it reaches the cabin
    { const n = Math.round(c.sampleRate * 0.34), ir = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * (0.5 * Math.exp(-t * 6) + 0.06); q[i] = t < 0.009 ? 0 : lp * Math.exp(-t / 0.075) * 0.5; } for (const [t, a] of [[0.0043, 0.5], [0.0117, -0.28], [0.0231, 0.22], [0.0412, -0.15]]) q[Math.round((t + ch * 0.0009) * c.sampleRate)] += a; } const cv = c.createConvolver(); cv.buffer = ir; this.room = c.createGain(); this.room.gain.value = 0.3; lim.connect(cv); cv.connect(this.room); this.room.connect(this.master); }
    const mk = (type, mult, gain) => { const o = c.createOscillator(); o.type = type; const g = c.createGain(); g.gain.value = gain; o.connect(g); g.connect(this.eng); o.start(); this.oscs.push({ o, mult, g }); };
    mk('sawtooth', 1.0, 0.55);   // firing order (4th)
    mk('sawtooth', 0.5, 0.35);   // bank burble (2nd)
    mk('square', 0.25, 0.12);    // 1st-order rumble
    mk('triangle', 2.0, 0.18);   // 8th harmonic edge
    // slow random wobble on the burble so idle sounds uneven
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 3.3; this.lfoG = c.createGain(); this.lfoG.gain.value = 0.12; this.lfo.connect(this.lfoG); this.lfoG.connect(this.oscs[1].g.gain); this.lfo.start();
    // noise sources
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = buf;
    const noise = () => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    this.intake = c.createGain(); this.intake.gain.value = 0; const bi = c.createBiquadFilter(); bi.type = 'bandpass'; bi.frequency.value = 900; bi.Q.value = 0.8; noise().connect(bi); bi.connect(this.intake); this.intake.connect(this.master);
    this.wind = c.createGain(); this.wind.gain.value = 0; const bw = c.createBiquadFilter(); bw.type = 'lowpass'; bw.frequency.value = 450; noise().connect(bw); bw.connect(this.wind); this.wind.connect(this.master);
    this.squeal = c.createGain(); this.squeal.gain.value = 0; const bs = c.createBiquadFilter(); bs.type = 'bandpass'; bs.frequency.value = 1050; bs.Q.value = 9; noise().connect(bs); bs.connect(this.squeal); this.squeal.connect(this.master);
    this.squealF = bs;
    // tyres on the surface, snow crunch, turbocharger, straight-cut gears, a knocking engine
    const band = (type, fr, Q) => { const g = c.createGain(), f = c.createBiquadFilter(); g.gain.value = 0; f.type = type; f.frequency.value = fr; f.Q.value = Q; noise().connect(f); f.connect(g); g.connect(this.master); return { g, f }; }, tone = (type) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = 0; o.connect(g); g.connect(this.master); o.start(); return { o, g }; };
    this.roll = band('lowpass', 220, 0.6); this.crunch = band('bandpass', 700, 0.7); this.hiss = band('bandpass', 2600, 1.2); this.wh = tone('sine'); this.gearT = tone('triangle'); this.knock = tone('square'); { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 1.5; this.knock.g.disconnect(); this.knock.g.connect(f); f.connect(this.master); } this.boost = 0;
    // horn: two detuned squares (W210 has a dual-tone horn)
    this.hornG = c.createGain(); this.hornG.gain.value = 0; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 2200;
    for (const f of [415, 505]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(this.hornG); o.start(); }
    this.hornG.connect(hf); hf.connect(this.master);
    this.setProfile(Object.keys(EngineAudio.PROFILES).find(k => EngineAudio.PROFILES[k] === this.prof) || 'w210');
  }
  // a kerb under a tyre: thump of the carcass, rattle of the suspension
  kerb(k) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = 'lowpass'; f.frequency.value = 260 + 500 * k; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 + 0.75 * k, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13 + 0.1 * k); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.3); this.blip(62 - 14 * k, 0.12 + 0.08 * k, 0.35 + 0.5 * k, 'sine'); if (k > 0.45) this.blip(310, 0.05, 0.10 * k, 'triangle'); }
  // a strut tears out: heavy bang, the spring rings, pieces rattle
  strut() { if (!this.ctx) return; this.smash(0.9); this.blip(46, 0.35, 1.0, 'sine'); this.blip(140, 0.12, 0.5, 'square'); const c = this.ctx, t = c.currentTime; for (const [f, v, d] of [[372, 0.10, 0.9], [611, 0.07, 0.7], [988, 0.04, 0.5]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + d); g.gain.setValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + d + 0.05); } }
  // loose joint or broken strut: knocks that follow the road, and the tyre grinding in the arch
  suspension(q, torn, speed, dt) {
    if (!this.ctx) return; const t = this.ctx.currentTime; if (!this.scr) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 2.2; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.master); s.start(); this.scr = { g, f }; }
    const sp = Math.min(1, speed / 14), cab = this.cabin ? 0.8 : 1; this.scr.g.gain.setTargetAtTime(torn ? 0.34 * sp * (0.65 + 0.35 * Math.sin(t * (6 + speed * 1.6))) * cab : 0, t, 0.03); this.scr.f.frequency.setTargetAtTime(260 + speed * 14 + 60 * Math.sin(t * 11), t, 0.03);
    if (q > 0.15 && speed > 0.8) { this.knT = (this.knT || 0) - dt * Math.min(9, 1.2 + speed * (torn ? 0.55 : 0.30)); if (this.knT <= 0) { this.knT = 0.5 + Math.random() * (torn ? 0.8 : 1.8); const k = (torn ? 0.42 : 0.20 * q) * (0.6 + 0.6 * Math.random()); this.blip(torn ? 72 : 118, 0.06, k, 'sine'); this.blip(torn ? 260 : 340, 0.03, k * 0.35, 'triangle'); } }
  }
  // metal and glass
  smash(k) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; for (const [fr, q, v, d] of [[180, 0.6, 1.0, 0.22], [1100, 1.4, 0.45, 0.16], [4200, 2.5, 0.22, 0.34]]) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = q; g.gain.setValueAtTime(v * k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 1.5); s.stop(t + d + 0.05); } if (k > 0.5) for (let i = 0; i < 7; i++) { const at = t + 0.05 + Math.random() * 0.5, o = c.createOscillator(), g = c.createGain(); o.frequency.value = 2400 + Math.random() * 3800; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.035 * k, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.09); o.connect(g); g.connect(this.master); o.start(at); o.stop(at + 0.1); } }
  far(dist) { if (!this.ctx) return; const v = 0.10 * Math.max(0, 1 - dist / 30); if (v > 0) for (const f of [392, 494]) { const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = 'square'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 1600; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.setValueAtTime(v, t + 0.45); g.gain.linearRampToValueAtTime(0, t + 0.5); o.connect(l); l.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.55); } }
  extra(t, rpm, thr, speed, slip, x) {
    const P = this.prof, cab = this.cabin ? 0.6 : 1, n = Math.min(1, rpm / P.rpmN), h = x.health ?? 1, mov = Math.min(1, speed / 28);
    this.roll.g.gain.setTargetAtTime((x.grass ? 0.55 : x.snow ? 0.12 : 0.20) * mov * cab, t, 0.08); this.roll.f.frequency.setTargetAtTime((x.grass ? 130 : 170) + speed * 9, t, 0.1);
    this.crunch.g.gain.setTargetAtTime(x.snow ? Math.min(0.30, 0.05 * Math.min(1, speed) + 0.012 * speed + 0.05 * Math.min(4, x.spin || 0)) * cab : x.grass ? 0.05 * mov : 0, t, 0.05); this.crunch.f.frequency.setTargetAtTime(x.snow ? 620 + 60 * speed : 420, t, 0.1);
    if (P.turbo) { const want = thr * Math.max(0, Math.min(1, (rpm - 1300) / 2200)) * h; const was = this.boost; this.boost += (want - this.boost) * (want > this.boost ? 0.05 : 0.14); this.wh.o.frequency.setTargetAtTime(2600 + 6800 * this.boost, t, 0.04); this.wh.g.gain.setTargetAtTime(0.018 * P.turbo * this.boost * cab, t, 0.05); this.hiss.g.gain.setTargetAtTime(0.05 * P.turbo * this.boost * cab, t, 0.05); if (was > 0.55 && thr < 0.15 && !this.bov) { this.bov = true; const g = this.hiss.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(0.22 * P.turbo * cab, t); g.exponentialRampToValueAtTime(0.001, t + 0.28); } if (thr > 0.4) this.bov = false; } else { this.wh.g.gain.setTargetAtTime(0, t, 0.1); this.hiss.g.gain.setTargetAtTime(0, t, 0.1); }
    this.gearT.o.frequency.setTargetAtTime(160 + speed * 46, t, 0.03); this.gearT.g.gain.setTargetAtTime(x.reverse ? 0 : (P.whine || 0) * mov * (0.4 + 0.6 * thr), t, 0.05);
    const bad = Math.max(0, 1 - h) + (x.misfire || 0) * 0.35; this.knock.o.frequency.setTargetAtTime(Math.max(5, rpm / 120), t, 0.02); this.knock.g.gain.setTargetAtTime(Math.min(0.5, bad * 0.55) * (0.5 + 0.5 * thr), t, 0.05);
    if (this.loops) { const dip = x.shift ? 0.45 : 1; this.exG.gain.setTargetAtTime(this.xcfg.gain * (this.cabin ? 0.5 : 0.95) * (0.42 + 0.58 * thr) * (0.62 + 0.5 * n) * dip * (1 - 0.25 * bad), t, x.shift ? 0.015 : 0.05); if (bad > 0.05) this.exLP.frequency.setTargetAtTime((this.cabin ? 0.45 : 1) * (420 + (900 + 1500 * thr) * h), t, 0.05); }
    if (x.flat && speed > 1) { this.flT = (this.flT || 0) + speed * 0.016; if (this.flT > 2.0) { this.flT = 0; this.blip(58, 0.09, 0.4, 'sine'); } }
  }
  update(rpm, thr, speed, slip, x = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, f = Math.max(20, rpm / 60 * (this.prof.ord || 4));
    for (const s of this.oscs) s.o.frequency.setTargetAtTime(f * s.mult, t, 0.015);
    // the foot is never a switch: gas opens in about a tenth of a second and closes slower; the revs of a live engine wander a little, most of all at idle
    const dt = Math.min(0.1, Math.max(0.001, t - (this.t0 ?? t))); this.t0 = t; this.foot = (this.foot ?? 0) + (thr - (this.foot ?? 0)) * (1 - Math.exp(-dt / (thr > (this.foot ?? 0) ? 0.09 : 0.16))); thr = this.foot; this.wn = (this.wn || 0) * Math.exp(-dt * 2.2) + (Math.random() - 0.5) * Math.sqrt(dt) * 1.6; const live = rpm * (1 + this.wn * (0.0035 + 0.011 * Math.max(0, 1 - rpm / 1500)) * (1 - 0.6 * thr));
    if (this.room) this.room.gain.setTargetAtTime(this.cabin ? 0.04 : 0.3, t, 0.1);
    const load = 0.25 + 0.75 * thr, Pp = this.prof;
    if (this.loops) {   // sampled exhaust carries the sound, the oscillator stack only adds a little edge
      const G = this.realOn ? this.mixReal(rpm) : bandGains(rpm); this.loops.forEach((l, i) => { l.s.playbackRate.setTargetAtTime(Math.max(0.3, (this.realOn ? live : rpm) / l.rpm), t, 0.02); l.g.gain.setTargetAtTime(G[i], t, 0.04); });
      this.exG.gain.setTargetAtTime(this.xcfg.gain * (this.cabin ? 0.5 : 0.95) * (0.42 + 0.58 * thr) * (0.62 + 0.5 * Math.min(1, rpm / Pp.rpmN)), t, 0.05); this.exLP.frequency.setTargetAtTime((this.cabin ? 0.45 : 1) * ((this.realOn ? 900 : 420) + 700 * this.xcfg.bright + (this.realOn ? 3200 : 1500 + 2600 * this.xcfg.bright) * thr + rpm * 0.16), t, 0.05);
      if (this.pT > 0.7 && thr < 0.15 && rpm > 3000 && this.xcfg.bright > 0.35) this.pops(rpm); this.pT += (thr - this.pT) * 0.25;
    }
    this.eng.gain.setTargetAtTime((this.loops ? (this.realOn ? 0 : 0.10) : 1) * Pp.gain * load * (0.55 + 0.45 * Math.min(rpm / Pp.rpmN, 1.1)), t, 0.05);
    this.lp.frequency.setTargetAtTime(Pp.lp0 + Pp.lpT * thr * Math.min(1, rpm / (Pp.rpmN * 0.83)) + rpm * Pp.lpR, t, 0.05);
    this.intake.gain.setTargetAtTime(Pp.intake * thr * (rpm / Pp.rpmN) ** 1.5, t, 0.05);
    this.wind.gain.setTargetAtTime(0.10 * Math.min(1.5, (speed / 45) ** 2), t, 0.1);
    this.squeal.gain.setTargetAtTime(0.10 * slip, t, 0.04);
    this.squealF.frequency.setTargetAtTime(950 + 200 * Math.sin(t * 7), t, 0.05); this.extra(t, rpm, thr, speed, slip, x);
  }
  blip(freq, dur, vol, type = 'square') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  spray(tool) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime; if (!this.sprG) { const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; this.sprF = c.createBiquadFilter(); this.sprF.type = 'bandpass'; this.sprF.Q.value = 0.6; this.sprG = c.createGain(); this.sprG.gain.value = 0; s.connect(this.sprF); this.sprF.connect(this.sprG); this.sprG.connect(this.master); s.start(); }
    const P = { foam: [1300, 0.10], water: [3200, 0.20], wax: [2200, 0.09], dry: [700, 0.28] }[tool]; if (P) this.sprF.frequency.setTargetAtTime(P[0], t, 0.03); this.sprG.gain.setTargetAtTime(P ? P[1] : 0, t, 0.04);
  }
  // dry rubber stutters over the glass
  rub(k) { const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.value = 210 + Math.random() * 60; f.Q.value = 3; g.gain.setValueAtTime((this.cabin ? 0.16 : 0.04) * k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.06); }
  wiper(k, dry) { if (!this.ctx) return; if (dry) for (let q = 0; q < 5; q++) setTimeout(() => this.ctx && this.rub(k), q * 55); const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 1.4; const v = (this.cabin ? 0.10 : 0.03) * k; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.3); }
  stream() { if (!this.ctx) return null; if (!this.dst) { this.dst = this.ctx.createMediaStreamDestination(); this.master.connect(this.dst); } return this.dst.stream; }
  tick(on) {
    if (!this.ctx) return; const S = window.QALA_SND; let id = Object.keys(EngineAudio.PROFILES).find(k => EngineAudio.PROFILES[k] === this.prof); if (id === 'm5e39') id = 'x7'; else if (id === 'w220') id = 'w210'; if (!S || !S.tick[id]) { this.blip(on ? 2600 : 1900, 0.025, 0.08); return; }
    this.tk = this.tk || {}; const B = this.tk[id] = this.tk[id] || S.tick[id].map(b => EngineAudio.unpack(b, this.ctx, S.sr)), c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = B[on ? 0 : 1]; g.gain.value = this.cabin ? 0.55 : 0.16; s.connect(g); g.connect(this.master); s.start();
  }
  click() { this.blip(1400, 0.02, 0.06); }
  thud() { this.blip(70, 0.18, 0.5, 'sine'); this.blip(140, 0.08, 0.2, 'triangle'); }
  horn(on) { if (!this.ctx) return; this.hornG.gain.setTargetAtTime(on ? 0.12 : 0, this.ctx.currentTime, 0.01); }
}
