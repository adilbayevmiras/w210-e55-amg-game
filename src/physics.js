// Mercedes-Benz E 55 AMG (W210) vehicle model — port of the validated Python model (sim/car.py).
// Data: Mercedes-Benz Classic archive (M113 260 kW/530 Nm, 722.6 ratios, FD 2.82, 1710 kg, 235/40 & 265/35 R18),
// calibrated against C&D (0-60 5.5 s, 1/4 13.9 s, 70-0 161 ft, 0.90 g) and R&T (60-0 122 ft).
export const G = 9.81, RHO = 1.2;
// ---- car specifications -------------------------------------------------------------------------------------
// W210 E 55: Mercedes-Benz Classic archive (M113 260 kW/530 Nm, 722.6 5-speed auto, FD 2.82, 1710 kg, 235/40 + 265/35 R18),
//            calibrated against C&D (0-60 5.5 s, 1/4 13.9 s) and R&T (60-0 122 ft).
// AMG GT3 Evo: Mercedes-AMG Customer Racing / team data sheets: M159 6.2 V8 naturally aspirated, ~550 PS at 7300 rpm,
//            650 Nm at 4800 rpm, sequential 6-speed transaxle, < 1285 kg, 4746 x 2049 x 1238 mm, wheelbase 2630 mm,
//            Michelin slicks 30/68-18 front, 31/71-18 rear, 0-100 km/h 3.0 s, ~290 km/h. Gear ratios, aero and grip
//            are not published: chosen so the car meets those figures (see test_physics.mjs).
const W210_WB = 2.833;
export const SPECS = {
  w210: {
    id: 'w210', name: 'Mercedes-Benz E 55 AMG (W210)', m: 1710, wb: W210_WB, a: W210_WB * 0.47, h: 0.52, trackF: 1.560, trackR: 1.543, iz: 2900,
    cda: 0.29 * 2.10, cla: 0, aeroF: 0.5, crr: 0.012,
    rf: (457.2 + 2 * 0.40 * 235) / 2000 * 0.975, rr: (457.2 + 2 * 0.35 * 265) / 2000 * 0.975, iwf: 1.3, iwr: 1.4, ieng: 0.30,
    idle: 650, limit: 6200, tqRpm: [0, 600, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6200, 6500],
    tqNm: [0, 300, 360, 425, 475, 512, 530, 528, 518, 500, 478, 451, 412, 395, 300],
    gears: [3.59, 2.19, 1.41, 1.00, 0.83], rev: 3.16, final: 2.82, eta: 0.86, upFull: 6050, shiftTime: 0.32, trans: 'auto',
    mu: 1.02, slipPeak: 0.11, alphaPeak: 7.5, loadRef: 4000, brakeF: 5200, brakeRear: 0.55, vmax: 250, yawESP: true, rollF: 0.58,
    hp: 354, cgx: 0.21, steerRatio: 15, pitchDeg: 1.8, rollDeg: 3.4, gearbox: 'auto',
  },
  gt3: {
    id: 'gt3', name: 'Mercedes-AMG GT3 Evo', m: 1360, wb: 2.630, a: 2.630 * 0.53, h: 0.43, trackF: 1.690, trackR: 1.660, iz: 1950,
    cda: 0.78, cla: 3.0, aeroF: 0.42, crr: 0.014,
    rf: 0.680 / 2, rr: 0.710 / 2, iwf: 1.1, iwr: 1.25, ieng: 0.18,
    idle: 1250, limit: 7500, tqRpm: [0, 1000, 2000, 3000, 4000, 4800, 5500, 6500, 7300, 7600, 8000],
    tqNm: [0, 380, 470, 560, 625, 650, 640, 595, 528, 470, 300],
    gears: [2.86, 2.12, 1.71, 1.43, 1.24, 1.08], rev: 2.9, final: 3.2, eta: 0.92, upFull: 7350, shiftTime: 0.06, trans: 'seq', launchRpm: 4200,
    mu: 1.55, slipPeak: 0.09, alphaPeak: 6.0, loadRef: 4500, brakeF: 7200, brakeRear: 0.62, vmax: 400, yawESP: false, rollF: 0.55,
    hp: 550, cgx: 0.0097, steerRatio: 10, pitchDeg: 0.7, rollDeg: 1.1, gearbox: 'seq',
  },
};
for (const sp of Object.values(SPECS)) sp.wpos = [[sp.a, sp.trackF / 2], [sp.a, -sp.trackF / 2], [-(sp.wb - sp.a), sp.trackR / 2], [-(sp.wb - sp.a), -sp.trackR / 2]];   // wheel offsets from CG
const W = SPECS.w210;
export const M = W.m, WB = W.wb, A_F = W.a, B_R = W.wb - W.a, H_CG = W.h, TRACK_F = W.trackF, TRACK_R = W.trackR, IZ = W.iz, CRR = W.crr;
export const R_F = W.rf, R_R = W.rr, RPM_IDLE = W.idle, RPM_LIMIT = W.limit, GEARS = W.gears, REV = W.rev, FINAL = W.final;
// garage tuning; the defaults are the stock car (all validation tests run on these)
export const stockTune = sp => ({ power: 1.0, final: sp.final, lsd: sp.trans === 'seq' ? 0.45 : 0, lock: sp.trans === 'seq' ? 26 : 31, gripF: 1.0, gripR: 1.0, rollF: sp.rollF, hand: 1.0 });
export const STOCK_TUNE = stockTune(W);

function interp(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) { const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]); }
  return ys[ys.length - 1];
}
export function engineTorque(rpm, thr, sp = W) {
  const full = interp(rpm, sp.tqRpm, sp.tqNm);
  const drag = 18 + 0.0065 * rpm + 2e-6 * rpm * rpm;
  return thr * full - (1 - thr) * drag;
}
function converter(re, rt) {
  const sr = Math.max(0, Math.min(rt / Math.max(re, 1), 1.2));
  let tr, k;
  if (sr < 0.86) { tr = 2.05 - 1.05 * sr / 0.86; k = 118 + 30 * (sr / 0.86) ** 3; }
  else { tr = 1; k = 148 + 900 * (sr - 0.86) ** 1.5; }
  let ti = (re / k) ** 2;
  if (sr > 1) { ti = -(((rt - re) / 60) ** 2) * 1.2; return [ti, ti]; }
  return [ti, ti * tr];
}
function magic(s, B, C, E) { return Math.sin(C * Math.atan(B * s - E * (B * s - Math.atan(B * s)))); }
function tyre(kappa, alpha, fz, mu, sp = W) {
  if (fz <= 0) return [0, 0];
  const ls = 1 - 0.08 * (fz - sp.loadRef) / sp.loadRef;
  const sx = kappa / sp.slipPeak, sy = Math.tan(alpha) / Math.tan(sp.alphaPeak * Math.PI / 180);
  const s = Math.hypot(sx, sy);
  if (s < 1e-9) return [0, 0];
  const f = magic(s, 1.25, 1.55, 0.6);
  return [sp.mu * ls * mu * fz * f * sx / s, sp.mu * ls * mu * fz * f * sy / s];
}

export class Car {
  constructor(spec = W) { this.spec = spec; this.tune = stockTune(spec); this.reset(); }
  reset(x = 0, y = 0, yaw = 0) {
    Object.assign(this, { x, y, yaw, vx: 0, vy: 0, r: 0, w: [0, 0, 0, 0], wang: [0, 0, 0, 0], rpm: this.spec.idle, gear: 1, clutch: 0, shiftT: 0, shiftTo: 1,
      ax: 0, ay: 0, tcCut: 0, tcInt: 0, lockup: false, absActive: false, upTimer: 0, reverse: false, esp: true, espActive: false,
      steer: 0, kap: [0, 0, 0, 0], alpha: [0, 0, 0, 0], fz: [0, 0, 0, 0], surfaceMu: [1, 1, 1, 1], odo: 0 });
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  ratio() { const S = this.spec; return (this.reverse ? -S.rev : S.gears[this.gear - 1]) * this.tune.final; }
  rpmOut() { return 0.5 * (this.w[2] + this.w[3]) * this.ratio() * 60 / (2 * Math.PI); }

  // throttle, brake in [0,1]; steer = road-wheel angle (rad, + = left); hand = handbrake [0,1]
  step(dt, throttle, brake, steer, hand = 0) {
    this.steer = steer;
    const v = this.speed;
    const S = this.spec, M = S.m, WB = S.wb, A_F = S.a, B_R = S.wb - S.a, H_CG = S.h;
    if (!this.reverse && this.vx > S.vmax / 3.6) throttle = Math.min(throttle, Math.max(0, 1 - (this.vx - S.vmax / 3.6) * 2));
    if (this.reverse && this.vx < -30 / 3.6) throttle = 0;   // reverse speed limit
    // loads
    // aerodynamic downforce (GT3: splitter, diffuser, rear wing), split front/rear
    const down = 0.5 * RHO * S.cla * this.vx * this.vx;
    const fzf = M * G * B_R / WB - M * this.ax * H_CG / WB + down * S.aeroF, fzr = M * G * A_F / WB + M * this.ax * H_CG / WB + down * (1 - S.aeroF);
    const T = this.tune, lt = M * this.ay * H_CG, dff = lt * T.rollF / S.trackF, dfr = lt * (1 - T.rollF) / S.trackR;
    const fz = [fzf / 2 - dff / 2, fzf / 2 + dff / 2, fzr / 2 - dfr / 2, fzr / 2 + dfr / 2].map(f => Math.max(50, f));
    this.fz = fz;
    const pos = [[A_F, S.trackF / 2], [A_F, -S.trackF / 2], [-B_R, S.trackR / 2], [-B_R, -S.trackR / 2]];
    const delta = [steer, steer, 0, 0], rad = [S.rf, S.rf, S.rr, S.rr];
    let Fx = 0, Fy = 0, Mz = 0; const fxt = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const [px, py] = pos[i];
      const vwx = this.vx - this.r * py, vwy = this.vy + this.r * px;
      const c = Math.cos(delta[i]), s = Math.sin(delta[i]);
      const vl = vwx * c + vwy * s, vt = -vwx * s + vwy * c;
      const vref = Math.max(Math.abs(vl), 0.5);
      const kappa = (this.w[i] * rad[i] - vl) / vref, alpha = -Math.atan2(vt, vref);
      this.kap[i] = kappa; this.alpha[i] = alpha;
      let [fxl, fyl] = tyre(kappa, alpha, fz[i], this.surfaceMu[i] * (i < 2 ? T.gripF : T.gripR), S);
      if (v < 0.5) fyl *= v / 0.5;
      fxt[i] = fxl;
      const fxb = fxl * c - fyl * s, fyb = fxl * s + fyl * c;
      Fx += fxb; Fy += fyb; Mz += px * fyb - py * fxb;
    }
    const drag = 0.5 * RHO * S.cda * this.vx * Math.abs(this.vx);
    const offroad = this.surfaceMu[0] < 0.9 ? 4 : 1;
    const roll = S.crr * offroad * M * G * (Math.abs(this.vx) > 0.05 ? Math.sign(this.vx) : 0);
    Fx -= drag + roll;
    // drivetrain
    const shifting = this.shiftT > 0;
    if (shifting) { this.shiftT -= dt; if (this.shiftT <= S.shiftTime / 2 && this.gear !== this.shiftTo) this.gear = this.shiftTo; }
    const ratio = this.ratio();
    const wRear = 0.5 * (this.w[2] + this.w[3]);
    const rpmT = wRear * ratio * 60 / (2 * Math.PI);
    const slipR = Math.max(this.reverse ? -this.kap[2] : this.kap[2], this.reverse ? -this.kap[3] : this.kap[3]);
    if (this.esp) {
      const e = slipR - 0.108;
      this.tcInt = Math.min(1, Math.max(0, this.tcInt + e * 9 * dt));
      this.tcCut = Math.min(1, Math.max(0, this.tcInt + 2 * Math.max(e, 0)));
      if (throttle < 0.05) this.tcInt = 0;
    } else { this.tcCut = 0; this.tcInt = 0; }
    // ESP yaw control: if the car rotates much faster than the steering asks, cut power and brake the outer front wheel
    let espBrake = [0, 0, 0, 0]; this.espActive = false;
    if (this.esp && S.yawESP && v > 5) {
      const rRef = this.vx * Math.tan(steer) / (WB * (1 + 0.0025 * this.vx * this.vx));
      const err = this.r - rRef;
      const lim = 0.08 + 0.5 * Math.abs(rRef);
      if (Math.abs(err) > lim) {
        this.espActive = true;
        const amt = Math.min(1, (Math.abs(err) - lim) * 3);
        this.tcCut = Math.max(this.tcCut, amt * 0.8);
        if (err > 0) espBrake[1] = 2500 * amt; else espBrake[0] = 2500 * amt;   // brake outer front to stop oversteer
      }
    }
    let thr = throttle * (1 - this.tcCut);
    if (shifting) thr *= S.trans === 'seq' ? 0.0 : 0.45;           // sequential: ignition cut during the shift
    let te = engineTorque(this.rpm, thr, S); if (te > 0) te *= T.power;
    const rtAbs = Math.abs(rpmT);
    let tAxle;
    if (S.trans === 'seq') {
      // sequential racing gearbox with a multi-plate clutch: the clutch slips only when pulling away (launch rpm)
      this.lockup = true;
      const slip = !this.reverse && this.gear === 1 && rtAbs < S.launchRpm && throttle > 0.05;
      if (slip) {
        const target = S.idle + (S.launchRpm - S.idle) * Math.min(1, throttle * 1.2);
        this.rpm += (target - this.rpm) * Math.min(1, dt * 12); this.clutch = Math.min(1, rtAbs / S.launchRpm);
        te = engineTorque(this.rpm, thr, S) * T.power;               // a slipping clutch passes the engine's torque
      } else if (rtAbs < S.idle * 0.9 && throttle <= 0.05) { this.rpm += (S.idle - this.rpm) * Math.min(1, dt * 6); te = 0; this.clutch = 0; }   // clutch open at rest
      else { this.rpm = Math.max(S.idle * 0.9, rtAbs); this.clutch = 1; }
      if (this.rpm > S.limit) te = Math.min(te, 0);
      tAxle = te * ratio * S.eta;
    } else {
      this.lockup = !this.reverse && ((this.gear >= 3 && rtAbs > 1300) || (this.gear === 2 && rtAbs > 2200 && throttle < 0.6));
      let tTurb;
      if (this.lockup) { this.rpm = Math.max(S.idle * 0.9, rtAbs); tTurb = te; }
      else {
        const [ti, tt] = converter(this.rpm, rtAbs);
        const idle = Math.max(0, (S.idle - this.rpm) * 1.5);
        this.rpm += (te + idle - ti) / S.ieng * dt * 60 / (2 * Math.PI);
        this.rpm = Math.max(400, Math.min(this.rpm, S.limit + 150));
        tTurb = tt;
      }
      if (this.rpm > S.limit) te = Math.min(te, 0);
      tAxle = this.lockup ? te * ratio * S.eta : tTurb * Math.sign(ratio) * Math.abs(ratio) * S.eta;
    }
    // brakes + ABS
    const tb = brake * S.brakeF;
    const bt = [tb + espBrake[0], tb + espBrake[1], tb * S.brakeRear + hand * 3200 * T.hand, tb * S.brakeRear + hand * 3200 * T.hand];
    this.absActive = false;
    for (let i = 0; i < 4; i++) {
      const handLock = i >= 2 && hand > 0.5;
      if (brake > 0 && !handLock && Math.abs(this.kap[i]) > 0.10 && v > 1 && Math.sign(this.kap[i]) !== Math.sign(this.w[i] || 1)) {
        bt[i] *= Math.max(0, 1 - (Math.abs(this.kap[i]) - 0.10) * 12); this.absActive = true;
      }
    }
    for (let i = 0; i < 4; i++) {
      const drive = i >= 2 ? tAxle / 2 : 0;
      let I = i < 2 ? S.iwf : S.iwr;
      if (i >= 2) I += this.lockup ? S.ieng * ratio * ratio / 2 : 0.15 * ratio * ratio / 2;
      let tq = drive - fxt[i] * rad[i];
      const wi = this.w[i], b = bt[i];
      if (Math.abs(wi) < 1e-3 && Math.abs(tq) < b) { this.w[i] = 0; continue; }
      tq -= Math.abs(wi) > 1e-3 ? Math.sign(wi) * b : Math.sign(tq) * b;
      let nw = wi + tq / I * dt;
      if (wi !== 0 && nw * wi < 0 && b > 0) nw = 0;
      this.w[i] = nw;
      this.wang[i] += nw * dt;
    }
    // limited-slip differential: couples the rear wheel speeds (0 = open, 1 = welded)
    if (T.lsd > 0) { const d = this.w[2] - this.w[3], k = Math.min(0.5, T.lsd * T.lsd * dt * 400); this.w[2] -= d * k; this.w[3] += d * k; }
    const axb = Fx / M, ayb = Fy / M;
    this.vx += (axb + this.r * this.vy) * dt;
    this.vy += (ayb - this.r * this.vx) * dt;
    this.r += Mz / S.iz * dt;
    if (Math.abs(this.vx) < 0.3 && throttle === 0) { this.vy *= 0.9; this.r *= 0.9; }
    this.yaw += this.r * dt;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.x += (this.vx * c - this.vy * s) * dt;
    this.y += (this.vx * s + this.vy * c) * dt;
    this.odo += v * dt;
    const k = Math.min(1, dt / 0.06);
    this.ax += (axb - this.ax) * k; this.ay += (ayb - this.ay) * k;
    // automatic gearbox (forward)
    if (!shifting && !this.reverse) {
      const up = throttle > 0.9 ? S.upFull : (S.trans === 'seq' ? 3200 + 3500 * throttle : 1900 + 2600 * throttle);
      const cond = this.rpmOut() > up && this.gear < S.gears.length && (throttle > 0.05 || this.rpmOut() > 4500) && brake === 0;
      this.upTimer = cond ? this.upTimer + dt : 0;
      if (cond && (throttle > 0.9 || this.upTimer > 0.6)) { this.shiftTo = this.gear + 1; this.shiftT = S.shiftTime; }
      else if (this.gear > 1) {
        const rpmDown = wRear * S.gears[this.gear - 2] * this.tune.final * 60 / (2 * Math.PI);
        let limit;
        const seq = S.trans === 'seq';
        if (throttle > 0.9) limit = seq ? 4600 : 3000; else if (brake > 0.3) limit = rpmDown < (seq ? 6300 : 4300) ? 1e9 : 0; else limit = seq ? 2400 + 2200 * throttle : 1050 + 1300 * throttle;
        if (this.rpmOut() < limit && rpmDown < S.upFull - 700) { this.shiftTo = this.gear - 1; this.shiftT = S.shiftTime * 0.8; }
      }
    }
    if (!Number.isFinite(this.vx + this.vy + this.r + this.x + this.y + this.rpm)) this.reset(this.x || 0, this.y || 0, this.yaw || 0);
  }
  setReverse(on) { if (this.reverse !== on) { this.reverse = on; this.gear = 1; this.shiftT = 0; } }
}
