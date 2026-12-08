// WebAudio sound: cross-plane V8 driven by rpm/throttle (firing frequency = rpm/60*4, plus the half-order
// "burble" each bank produces with the uneven 1-5-4-2-6-3-7-8 firing order), intake, wind, tyre squeal,
// indicator relay, door thud and horn. Starts only after a user gesture.
export class EngineAudio {
  constructor() { this.ctx = null; this.prof = EngineAudio.PROFILES.w210; }
  // w210: M113 with a road exhaust; gt3: M159 6.2 dry-sump V8 with open race exhaust (harder edge, less burble, revs to 7500)
  static PROFILES = {
    w210: { mix: [0.55, 0.35, 0.12, 0.18], gain: 0.16, lp0: 260, lpT: 2200, lpR: 0.12, rpmN: 6000, intake: 0.05, wob: 0.12 },
    gt3: { mix: [0.62, 0.2, 0.08, 0.34], gain: 0.22, lp0: 420, lpT: 3600, lpR: 0.18, rpmN: 7300, intake: 0.09, wob: 0.05 },
    // ord = firings per crank revolution (cylinders / 2): V10 5, V8 4, V6 3, inline-4 2
    huracan: { ord: 5, mix: [0.66, 0.16, 0.05, 0.4], gain: 0.21, lp0: 480, lpT: 4200, lpR: 0.22, rpmN: 8300, intake: 0.11, wob: 0.03 },   // 5.2 V10 NA, even firing, screams to 8500
    camry: { ord: 2, mix: [0.5, 0.42, 0.1, 0.12], gain: 0.09, lp0: 220, lpT: 1500, lpR: 0.1, rpmN: 6500, intake: 0.06, wob: 0.02 },        // 2.5 inline-4, quiet sedan
    tucson: { ord: 2, mix: [0.48, 0.4, 0.12, 0.1], gain: 0.085, lp0: 210, lpT: 1300, lpR: 0.09, rpmN: 6200, intake: 0.08, wob: 0.02 },     // 1.5 T-GDi inline-4, turbo hush
    lc300: { ord: 3, mix: [0.56, 0.32, 0.14, 0.14], gain: 0.13, lp0: 240, lpT: 1800, lpR: 0.1, rpmN: 5600, intake: 0.07, wob: 0.06 },      // 3.5 twin-turbo V6
    x7: { ord: 4, mix: [0.6, 0.3, 0.12, 0.16], gain: 0.13, lp0: 260, lpT: 2200, lpR: 0.12, rpmN: 6000, intake: 0.07, wob: 0.06 },     // 4.4 V8 twin-turbo with sport exhaust
    maybach: { ord: 4, mix: [0.52, 0.36, 0.14, 0.1], gain: 0.075, lp0: 200, lpT: 1200, lpR: 0.08, rpmN: 6000, intake: 0.03, wob: 0.05 },   // biturbo V8 behind double glazing
  };
  setProfile(id) {
    this.prof = EngineAudio.PROFILES[id] || EngineAudio.PROFILES.w210;
    if (this.ctx) { this.oscs.forEach((s, i) => s.g.gain.value = this.prof.mix[i]); this.lfoG.gain.value = this.prof.wob; }
  }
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
    const mk = (type, mult, gain) => { const o = c.createOscillator(); o.type = type; const g = c.createGain(); g.gain.value = gain; o.connect(g); g.connect(this.eng); o.start(); this.oscs.push({ o, mult, g }); };
    mk('sawtooth', 1.0, 0.55);   // firing order (4th)
    mk('sawtooth', 0.5, 0.35);   // bank burble (2nd)
    mk('square', 0.25, 0.12);    // 1st-order rumble
    mk('triangle', 2.0, 0.18);   // 8th harmonic edge
    // slow random wobble on the burble so idle sounds uneven
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 3.3; this.lfoG = c.createGain(); this.lfoG.gain.value = 0.12; this.lfo.connect(this.lfoG); this.lfoG.connect(this.oscs[1].g.gain); this.lfo.start();
    // noise sources
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = () => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    this.intake = c.createGain(); this.intake.gain.value = 0; const bi = c.createBiquadFilter(); bi.type = 'bandpass'; bi.frequency.value = 900; bi.Q.value = 0.8; noise().connect(bi); bi.connect(this.intake); this.intake.connect(this.master);
    this.wind = c.createGain(); this.wind.gain.value = 0; const bw = c.createBiquadFilter(); bw.type = 'lowpass'; bw.frequency.value = 450; noise().connect(bw); bw.connect(this.wind); this.wind.connect(this.master);
    this.squeal = c.createGain(); this.squeal.gain.value = 0; const bs = c.createBiquadFilter(); bs.type = 'bandpass'; bs.frequency.value = 1050; bs.Q.value = 9; noise().connect(bs); bs.connect(this.squeal); this.squeal.connect(this.master);
    this.squealF = bs;
    // horn: two detuned squares (W210 has a dual-tone horn)
    this.hornG = c.createGain(); this.hornG.gain.value = 0; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 2200;
    for (const f of [415, 505]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(this.hornG); o.start(); }
    this.hornG.connect(hf); hf.connect(this.master);
    this.setProfile(Object.keys(EngineAudio.PROFILES).find(k => EngineAudio.PROFILES[k] === this.prof) || 'w210');
  }
  update(rpm, thr, speed, slip) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, f = Math.max(20, rpm / 60 * (this.prof.ord || 4));
    for (const s of this.oscs) s.o.frequency.setTargetAtTime(f * s.mult, t, 0.015);
    const load = 0.25 + 0.75 * thr, Pp = this.prof;
    this.eng.gain.setTargetAtTime(Pp.gain * load * (0.55 + 0.45 * Math.min(rpm / Pp.rpmN, 1.1)), t, 0.05);
    this.lp.frequency.setTargetAtTime(Pp.lp0 + Pp.lpT * thr * Math.min(1, rpm / (Pp.rpmN * 0.83)) + rpm * Pp.lpR, t, 0.05);
    this.intake.gain.setTargetAtTime(Pp.intake * thr * (rpm / Pp.rpmN) ** 1.5, t, 0.05);
    this.wind.gain.setTargetAtTime(0.10 * Math.min(1.5, (speed / 45) ** 2), t, 0.1);
    this.squeal.gain.setTargetAtTime(0.10 * slip, t, 0.04);
    this.squealF.frequency.setTargetAtTime(950 + 200 * Math.sin(t * 7), t, 0.05);
  }
  blip(freq, dur, vol, type = 'square') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  tick(on) { this.blip(on ? 2600 : 1900, 0.025, 0.08); }
  click() { this.blip(1400, 0.02, 0.06); }
  thud() { this.blip(70, 0.18, 0.5, 'sine'); this.blip(140, 0.08, 0.2, 'triangle'); }
  horn(on) { if (!this.ctx) return; this.hornG.gain.setTargetAtTime(on ? 0.12 : 0, this.ctx.currentTime, 0.01); }
}
