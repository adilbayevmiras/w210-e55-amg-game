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
  // ---- added cars: maker data (power/torque/mass/dimensions/gearbox/0-100/vmax); ratios, Cd·A and grip are fitted so the
  //      car meets its published 0-100 and top speed (see test_physics.mjs)
  huracan: {   // Lamborghini Huracán EVO Spyder: 5.2 V10 NA 640 CV @8000, 600 Nm @6500 (>70 % from 1000 rpm), 7-speed LDF dual clutch,
               // permanent AWD, 1542 kg dry, 43/57, wb 2620, 245/30 R20 + 305/30 R20, 0-100 3.1 s, 0-200 9.3 s, 325 km/h, 100-0 32 m
    id: 'huracan', name: 'Lamborghini Huracán EVO Spyder', m: 1660, wb: 2.620, a: 2.620 * 0.57, h: 0.45, trackF: 1.668, trackR: 1.620, iz: 2200,
    cda: 0.36 * 1.95, cla: 0.35, aeroF: 0.4, crr: 0.012, rf: 0.3275, rr: 0.3455, iwf: 1.1, iwr: 1.3, ieng: 0.22,
    idle: 900, limit: 8500, tqRpm: [0, 1000, 2000, 3000, 4000, 5000, 6000, 6500, 7000, 8000, 8500, 8800], tqNm: [0, 420, 455, 485, 520, 560, 592, 600, 595, 561, 520, 300],
    gears: [3.13, 2.59, 1.96, 1.57, 1.24, 1.03, 0.86], rev: 2.9, final: 3.84, eta: 0.9, upFull: 8300, shiftTime: 0.1, trans: 'dct', shiftCut: 0.85, launchRpm: 5600,
    front: 0.36, center: 0.4, mu: 1.24, slipPeak: 0.10, alphaPeak: 7.0, loadRef: 4200, brakeF: 6400, brakeRear: 0.62, vmax: 325, yawESP: true, rollF: 0.56,
    hp: 640, cgx: 0, steerRatio: 13, pitchDeg: 1.0, rollDeg: 1.6, gearbox: 'dct', upPart0: 2400, upPartK: 3600,
  },
  camry: {     // Toyota Camry XV80 2.5 (CIS market): A25A 204 л.с. @6600, ~250 Nm @4000-5000, 8-speed auto, FWD, ~1600 kg, 61/39,
               // wb 2825, 235/45 R18, 0-100 8.9 s, 210 km/h
    id: 'camry', name: 'Toyota Camry XV80 2.5', m: 1650, wb: 2.825, a: 2.825 * 0.39, h: 0.54, trackF: 1.580, trackR: 1.590, iz: 2650,
    cda: 0.28 * 2.25, cla: 0, aeroF: 0.5, crr: 0.011, rf: 0.334, rr: 0.334, iwf: 1.2, iwr: 1.1, ieng: 0.20,
    idle: 650, limit: 6800, tqRpm: [0, 800, 1500, 2500, 3500, 4000, 5000, 6000, 6600, 7000], tqNm: [0, 160, 195, 222, 240, 248, 250, 232, 217, 150],
    gears: [5.25, 3.03, 1.95, 1.46, 1.22, 1.00, 0.81, 0.67], rev: 4.0, final: 2.95, eta: 0.88, upFull: 6500, shiftTime: 0.2, trans: 'auto',
    front: 1.0, mu: 0.98, slipPeak: 0.11, alphaPeak: 7.5, loadRef: 4000, brakeF: 4300, brakeRear: 0.5, vmax: 210, yawESP: true, rollF: 0.62,
    hp: 204, cgx: 0, steerRatio: 14, pitchDeg: 1.9, rollDeg: 3.6, gearbox: 'auto',
  },
  tucson: {    // Hyundai Tucson L 270T (NX4, China LWB): Smartstream 1.5 T-GDi 200 PS, 253 Nm @1500-3500, 7-speed DCT, FWD, ~1560 kg,
               // wb 2755, 235/55 R19, 0-100 ≈ 8.9 s, ~200 km/h
    id: 'tucson', name: 'Hyundai Tucson L 270T', m: 1630, wb: 2.755, a: 2.755 * 0.40, h: 0.63, trackF: 1.615, trackR: 1.622, iz: 2700,
    cda: 0.34 * 2.62, cla: 0, aeroF: 0.5, crr: 0.012, rf: 0.3706, rr: 0.3706, iwf: 1.3, iwr: 1.2, ieng: 0.17,
    idle: 700, limit: 6500, tqRpm: [0, 900, 1500, 2500, 3500, 4500, 5500, 6000, 6500, 6800], tqNm: [0, 170, 253, 253, 253, 240, 220, 200, 170, 100],
    gears: [3.64, 2.26, 1.41, 1.02, 0.85, 0.72, 0.62], rev: 3.5, final: 4.40, eta: 0.9, upFull: 6200, shiftTime: 0.15, trans: 'dct', shiftCut: 0.75, launchRpm: 2200,
    front: 1.0, mu: 0.96, slipPeak: 0.11, alphaPeak: 7.5, loadRef: 4200, brakeF: 4300, brakeRear: 0.5, vmax: 200, yawESP: true, rollF: 0.63,
    hp: 200, cgx: 0, steerRatio: 14, pitchDeg: 2.3, rollDeg: 4.6, gearbox: 'dct',
  },
  lc300: {     // Toyota Land Cruiser 300 VX.R 3.5 TT: V35A-FTS 415 PS @5200, 650 Nm @2000-3600, 10-speed auto, full-time 4WD (Torsen ~40/60),
               // ~2590 kg, wb 2850, 265/55 R20, 0-100 ≈ 6.7 s, 210 km/h
    id: 'lc300', name: 'Toyota Land Cruiser 300 VX.R', m: 2700, wb: 2.850, a: 2.850 * 0.46, h: 0.78, trackF: 1.665, trackR: 1.665, iz: 5200,
    cda: 0.36 * 3.15, cla: 0, aeroF: 0.5, crr: 0.014, rf: 0.40, rr: 0.40, iwf: 2.0, iwr: 2.0, ieng: 0.28,
    idle: 600, limit: 6000, tqRpm: [0, 800, 1500, 2000, 3600, 4200, 5200, 5800, 6200], tqNm: [0, 380, 560, 650, 650, 630, 560, 500, 300],
    gears: [4.92, 3.15, 2.35, 1.88, 1.46, 1.19, 1.00, 0.79, 0.64, 0.60], rev: 4.0, final: 3.31, eta: 0.82, upFull: 5700, shiftTime: 0.34, trans: 'auto',
    front: 0.4, center: 0.25, mu: 0.95, slipPeak: 0.12, alphaPeak: 8.0, loadRef: 5500, brakeF: 7200, brakeRear: 0.55, vmax: 210, yawESP: true, rollF: 0.6,
    hp: 415, cgx: 0, steerRatio: 16, pitchDeg: 2.8, rollDeg: 5.2, gearbox: 'auto',
  },
  maybach: {   // Mercedes-Maybach S 580 4MATIC (Z223): M176 4.0 V8 biturbo 503 PS @5500, 700 Nm @2000-4500, 9G-TRONIC, 4MATIC ~31/69,
               // ~2400 kg, wb 3396, 255/40 R20 + 285/35 R20, 0-100 4.8 s, 250 km/h (limited)
    id: 'maybach', name: 'Mercedes-Maybach S 580 4MATIC', m: 2470, wb: 3.396, a: 3.396 * 0.48, h: 0.56, trackF: 1.670, trackR: 1.680, iz: 5300,
    cda: 0.25 * 2.45, cla: 0, aeroF: 0.5, crr: 0.011, rf: 0.356, rr: 0.354, iwf: 1.5, iwr: 1.6, ieng: 0.26,
    idle: 600, limit: 6500, tqRpm: [0, 800, 1500, 2000, 4500, 5000, 5500, 6200, 6600], tqNm: [0, 420, 640, 700, 700, 680, 643, 560, 300],
    gears: [5.35, 3.24, 2.25, 1.64, 1.21, 1.00, 0.87, 0.72, 0.60], rev: 4.8, final: 2.80, eta: 0.87, upFull: 6200, shiftTime: 0.24, trans: 'auto',
    front: 0.31, center: 0.25, mu: 1.0, slipPeak: 0.11, alphaPeak: 7.5, loadRef: 5000, brakeF: 7000, brakeRear: 0.55, vmax: 250, yawESP: true, rollF: 0.58,
    hp: 503, cgx: 0, steerRatio: 15, pitchDeg: 1.6, rollDeg: 2.6, gearbox: 'auto',
  },
  x7: {   // BMW X7 M60i xDrive (G07): N63 4.4 V8 twin-turbo 530 PS @5500, 750 Nm @1800-4600, ZF 8HP Steptronic Sport, xDrive rear-biased,
          // ~2650 kg, wb 3105, 275/40 R22 + 315/35 R22, 0-100 4.7 s, 250 km/h (limited)
    id: 'x7', name: 'BMW X7 M60i xDrive', m: 2650, wb: 3.105, a: 3.105 * 0.49, h: 0.68, trackF: 1.686, trackR: 1.700, iz: 5600,
    cda: 0.34 * 2.85, cla: 0, aeroF: 0.5, crr: 0.012, rf: 0.389, rr: 0.390, iwf: 1.8, iwr: 2.0, ieng: 0.28,
    idle: 650, limit: 6500, tqRpm: [0, 800, 1300, 1800, 4600, 5000, 5500, 6000, 6600], tqNm: [0, 430, 640, 750, 750, 740, 690, 600, 320],
    gears: [5.50, 3.52, 2.20, 1.72, 1.32, 1.00, 0.82, 0.64], rev: 4.9, final: 3.15, eta: 0.9, upFull: 6200, shiftTime: 0.2, trans: 'auto',
    front: 0.35, center: 0.28, mu: 1.03, slipPeak: 0.11, alphaPeak: 7.5, loadRef: 5300, brakeF: 7600, brakeRear: 0.55, vmax: 250, yawESP: true, rollF: 0.58,
    hp: 530, cgx: 0, steerRatio: 15, pitchDeg: 1.8, rollDeg: 3.6, gearbox: 'auto',
  },
  w220: {   // Mercedes-Benz S 500 L (W220): M113 E50 306 PS @5600, 460 Nm @2700-4250, 5G-Tronic 722.6, rear drive, wb 3085, 225/55 R17, 0-100 km/h 6.3-6.5 s, 250 km/h (limited)
    id: 'w220', name: 'Mercedes-Benz S 500 L (W220)', m: 1890, wb: 3.085, a: 3.085 * 0.475, h: 0.54, trackF: 1.574, trackR: 1.574, iz: 3600,
    cda: 0.27 * 2.22, cla: 0, aeroF: 0.5, crr: 0.011, rf: 0.336, rr: 0.336, iwf: 1.25, iwr: 1.25, ieng: 0.30,
    idle: 600, limit: 6000, tqRpm: [0, 600, 1000, 1500, 2000, 2700, 3500, 4250, 5000, 5600, 6000, 6300], tqNm: [0, 270, 340, 395, 432, 460, 460, 460, 425, 384, 345, 240],
    gears: [3.59, 2.19, 1.41, 1.00, 0.83], rev: 3.16, final: 2.82, eta: 0.95, upFull: 5900, shiftTime: 0.28, trans: 'auto',
    mu: 1.03, slipPeak: 0.12, alphaPeak: 8.0, loadRef: 4600, brakeF: 5300, brakeRear: 0.52, vmax: 250, yawESP: true, rollF: 0.58,
    hp: 306, cgx: 0, steerRatio: 15.5, pitchDeg: 1.7, rollDeg: 3.2, gearbox: 'auto',
  },
  m5e39: {   // BMW M5 (E39): S62 4.9 V8 400 PS @6600, 500 Nm @3800, 6-speed manual Getrag 420G, limited-slip differential (25 %), rear drive,
             // 1795 kg, wb 2830, 245/40 R18 + 275/35 R18; tests: 0-60 mph 4.8 s, 0-100 mph 11.3-11.5 s, 1/4 mile 13.2-13.3 s @108 mph, 60-0 mph 34 m, 0.91 g, 250 km/h (limited)
    id: 'm5e39', name: 'BMW M5 (E39)', m: 1830, wb: 2.830, a: 2.830 * 0.478, h: 0.55, trackF: 1.547, trackR: 1.534, iz: 3050,
    cda: 0.31 * 2.16, cla: 0, aeroF: 0.5, crr: 0.012, rf: 0.325, rr: 0.325, iwf: 1.25, iwr: 1.45, ieng: 0.21,
    idle: 750, limit: 7000, tqRpm: [0, 900, 1500, 2000, 3000, 3800, 4500, 5500, 6000, 6600, 7000, 7300], tqNm: [0, 300, 390, 430, 482, 500, 494, 474, 456, 426, 392, 200],
    gears: [4.23, 2.53, 1.67, 1.23, 1.00, 0.83], rev: 3.75, final: 3.15, eta: 0.92, upFull: 6950, shiftTime: 0.22, trans: 'dct', shiftCut: 0.0, launchRpm: 3600, upPart0: 2100, upPartK: 3300,
    mu: 1.07, slipPeak: 0.11, alphaPeak: 7.2, loadRef: 4200, brakeF: 5700, brakeRear: 0.55, vmax: 250, yawESP: true, rollF: 0.57,
    hp: 400, cgx: 0, steerRatio: 15, pitchDeg: 1.5, rollDeg: 2.9, gearbox: 'manual',
  },
};
for (const sp of Object.values(SPECS)) sp.wpos = [[sp.a, sp.trackF / 2], [sp.a, -sp.trackF / 2], [-(sp.wb - sp.a), sp.trackR / 2], [-(sp.wb - sp.a), -sp.trackR / 2]];   // wheel offsets from CG
const W = SPECS.w210;
export const M = W.m, WB = W.wb, A_F = W.a, B_R = W.wb - W.a, H_CG = W.h, TRACK_F = W.trackF, TRACK_R = W.trackR, IZ = W.iz, CRR = W.crr;
export const R_F = W.rf, R_R = W.rr, RPM_IDLE = W.idle, RPM_LIMIT = W.limit, GEARS = W.gears, REV = W.rev, FINAL = W.final;
// garage tuning; the defaults are the stock car (all validation tests run on these)
export const stockTune = sp => ({ power: 1.0, final: sp.final, lsd: sp.trans === 'seq' ? 0.45 : sp.id === 'huracan' ? 0.3 : sp.id === 'm5e39' ? 0.25 : 0, lock: sp.trans === 'seq' ? 26 : sp.id === 'huracan' ? 28 : sp.id === 'lc300' ? 34 : 31, gripF: 1.0, gripR: 1.0, rollF: sp.rollF, hand: 1.0 });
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
// tyre curve: cars with sp.slide keep more force past the peak (81 % instead of 65 %), so a slide builds and fades progressively.
// On loose or icy ground the peak sits at a larger slip (soft = 1 on dry asphalt, ~2 on snow).
function tyre(kappa, alpha, fz, mu, sp = W, soft = 1) {
  if (fz <= 0) return [0, 0];
  const ls = 1 - 0.08 * (fz - sp.loadRef) / sp.loadRef;
  const sx = kappa / (sp.slipPeak * soft), sy = Math.tan(alpha) / (Math.tan(sp.alphaPeak * Math.PI / 180) * soft);
  const s = Math.hypot(sx, sy);
  if (s < 1e-9) return [0, 0];
  const f = sp.slide ? magic(s, 1.45, 1.4, 0.2) : magic(s, 1.25, 1.55, 0.6);
  return [sp.mu * ls * mu * fz * f * sx / s, sp.mu * ls * mu * fz * f * sy / s];
}

// weather: tyre grip multiplier on asphalt, softness of the slip curve; loose snow depth comes per wheel in car.depth (metres)
export const ENV = {
  clear: { id: 'clear', mu: 1.0, soft: 1.0 },
  rain: { id: 'rain', mu: 0.72, soft: 1.1, aqua: true },
  snow: { id: 'snow', mu: 0.36, soft: 2.0, snow: true },
  ice: { id: 'ice', mu: 0.15, soft: 1.4 },
};
// winter = how well the car's tyres hold on snow and ice, clr = ground clearance (m): together with the driven wheels they decide who gets out of a snowdrift
const WINTER = { w210: [1.0, 0.155], gt3: [0.55, 0.07], huracan: [0.85, 0.125], camry: [1.0, 0.155], tucson: [1.05, 0.181], lc300: [1.2, 0.235], maybach: [1.0, 0.13], x7: [1.1, 0.221], m5e39: [0.95, 0.130], w220: [0.95, 0.150] };
for (const [k, [w, c]] of Object.entries(WINTER)) Object.assign(SPECS[k], { winter: w, clr: c, slide: k !== 'huracan' && k !== 'gt3' });

// tyre width front / rear (m) and pattern (0 passenger winter, 1 off-road blocks, 2 sport ribs): what the car leaves in the snow and how deep it goes
const TYRES = { w210: [0.245, 0.275, 0], gt3: [0.300, 0.310, 2], huracan: [0.245, 0.305, 2], camry: [0.235, 0.235, 0], tucson: [0.235, 0.235, 0], lc300: [0.265, 0.265, 1], maybach: [0.255, 0.285, 0], x7: [0.275, 0.315, 1], m5e39: [0.245, 0.275, 2], w220: [0.225, 0.225, 0] };
for (const [k, [f, r, t]] of Object.entries(TYRES)) Object.assign(SPECS[k], { tyW: [f, r], tread: t });

// tyre temperature -> grip: cold rubber = 1, best at 75-110 C (+9 %), greasy when overheated
export const tyreGrip = t => t < 35 ? 1 : t < 75 ? 1 + 0.09 * (t - 35) / 40 : t < 110 ? 1.09 : Math.max(0.80, 1.09 - 0.0036 * (t - 110));
// garage and crash state -> physical numbers. bumpF / bumpR: bumper fitted; limiter: 250 km/h cut; dmg: 0..1 per side
export function applyMods(base, { bumpF = true, bumpR = true, limiter = true, rim = 'stock' } = {}, dmg = {}) {
  const S = { ...base }, mF = bumpF ? 0 : 16, mR = bumpR ? 0 : 14, f = dmg.front || 0, r = dmg.rear || 0, s = Math.max(dmg.left || 0, dmg.right || 0);
  S.m = base.m - mF - mR; S.a = base.a + mF * (base.a + 0.75) / S.m - mR * (base.wb - base.a + 0.8) / S.m; S.iz = base.iz - mF * 4.0 - mR * 4.4;   // lighter nose = CG moves back, and the other way round
  S.cda = base.cda * (1 + (bumpF ? 0 : 0.07) - (bumpR ? 0 : 0.015) + 0.14 * f + 0.03 * r + 0.05 * s);
  const lf = (bumpF ? 0 : 0.13) + 0.05 * f, lr = bumpR ? 0 : 0.03; if (lf + lr > 0) { S.cla = base.cla - lf - lr; S.aeroF = lf / (lf + lr); }   // no front apron: air gets under the car and lifts the nose at speed
  if (rim === 'base') { S.mu = base.mu * 0.955; S.brakeF = base.brakeF * 0.93; S.iwf = base.iwf * 0.88; S.iwr = base.iwr * 0.85; }   // 215 mm tyres on 16-inch rims with the ordinary brakes: less grip, lighter wheels
  if (!limiter) S.vmax = 400; S.dmgPower = 1 - 0.35 * Math.max(0, f - 0.6) / 0.4;
  return S;
}

export class Car {
  constructor(spec = W) { this.spec = spec; this.env = ENV.clear; this.tune = stockTune(spec); this.reset(); }
  reset(x = 0, y = 0, yaw = 0) {
    Object.assign(this, { x, y, yaw, vx: 0, vy: 0, r: 0, w: [0, 0, 0, 0], wang: [0, 0, 0, 0], rpm: this.spec.idle, gear: 1, clutch: 0, shiftT: 0, shiftTo: 1,
      ax: 0, ay: 0, tcCut: 0, tcInt: 0, lockup: false, absActive: false, upTimer: 0, reverse: false, esp: true, espActive: false,
      steer: 0, kap: [0, 0, 0, 0], alpha: [0, 0, 0, 0], fz: [0, 0, 0, 0], surfaceMu: [1, 1, 1, 1], odo: 0,
      tT: [22, 22, 22, 22], lineLock: false, misfire: 0, mfP: 0, aRel: [0, 0, 0, 0], depth: [0, 0, 0, 0], dig: [0, 0, 0, 0], sinkR: [0.33, 0.33, 0.33, 0.33], snowY: 0, stuck: 0, snowRes: 0, pit: [null, null, null, null], packed: 0, flat: this.flat || [0, 0, 0, 0], strut: this.strut || [0, 0, 0, 0], engK: this.engK ?? 1 });
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  ratio() { const S = this.spec; return (this.reverse ? -S.rev : S.gears[this.gear - 1]) * this.tune.final; }
  rpmOut() { const fr = this.spec.front || 0, wF = 0.5 * (this.w[0] + this.w[1]), wR = 0.5 * (this.w[2] + this.w[3]); return (fr * wF + (1 - fr) * wR) * this.ratio() * 60 / (2 * Math.PI); }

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
    // a torn strut holds nothing: its corner drops on the bump stop, the load moves to the neighbours
    const Q = this.strut; for (let i = 0; i < 4; i++) if (Q[i] >= 1) { const d = fz[i] * 0.34; fz[i] -= d; fz[i ^ 1] += d * 0.55; fz[i ^ 2] += d * 0.45; }
    this.fz = fz;
    const pos = [[A_F, S.trackF / 2], [A_F, -S.trackF / 2], [-B_R, S.trackR / 2], [-B_R, -S.trackR / 2]];
    const delta = [steer, steer, 0, 0]; this.susT = (this.susT || 0) + dt;
    // worn joints let the wheel wander a little; without the strut the wheel leans in, toes out and shakes, a front one hardly follows the steering
    for (let i = 0; i < 4; i++) if (Q[i] > 0.15) { const sd = i % 2 ? -1 : 1, sh = Math.sin(this.susT * (9 + 2.3 * i)) * Math.min(1, v / 8); delta[i] = Q[i] >= 1 ? delta[i] * 0.62 + sd * (0.060 + 0.022 * sh + 0.05 * brake) : delta[i] + sd * Q[i] * (0.006 + 0.008 * sh); }
    const rad = [S.rf, S.rf, S.rr, S.rr];
    const E = this.env, cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw); let Fx = 0, Fy = 0, Mz = 0, snowR = 0; const fxt = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const [px, py] = pos[i];
      const vwx = this.vx - this.r * py, vwy = this.vy + this.r * px;
      const c = Math.cos(delta[i]), s = Math.sin(delta[i]);
      const vl = vwx * c + vwy * s, vt = -vwx * s + vwy * c;
      const vref = Math.max(Math.abs(vl), 0.5);
      const kappa = (this.w[i] * rad[i] - vl) / vref; let alpha = -Math.atan2(vt, vref);
      // the carcass needs ~0.3 m of rolling to build side force: takes the nervousness out of quick steering
      if (S.slide) alpha = this.aRel[i] += (alpha - this.aRel[i]) * Math.min(1, dt * Math.max(Math.hypot(vl, vt), 3) / 0.3);
      this.kap[i] = kappa; this.alpha[i] = alpha;
      let wmu = 1, soft = 1;
      if (E.id !== 'clear') {
        soft = E.soft; wmu = E.mu * (E.snow || E.id === 'ice' ? S.winter : 1);
        if (this.surfaceMu[i] < 0.9) wmu = E.snow ? wmu * 1.45 : E.id === 'ice' ? 0.3 / 0.62 : 0.62;     // lawn: surfaceMu already holds 0.62
        if (E.aqua && v > 22) wmu *= 1 - Math.min(0.4, (v - 22) * 0.02) * (i < 2 ? 1 : 0.85);              // aquaplaning above ~80 km/h, front first
        // spinning a wheel in loose snow digs it in and polishes the bottom; rolling on slowly climbs back out
        const d = this.depth[i];
        if (d > 0.02 && Math.abs(this.w[i] * rad[i] - vl) > 1.2 && v < 3) this.dig[i] = Math.min(1, this.dig[i] + dt * 0.35);
        else this.dig[i] = Math.max(0, this.dig[i] - dt * (0.12 + v * 0.5));
        wmu *= 1 - 0.3 * this.dig[i] * (this.pit[i] ? Math.max(0, 1 - 0.14 * this.pit[i].n) : 1);
        const P0 = this.pit[i], h = d * (P0 ? Math.max(0.30, 1 - 0.11 * P0.n) : 1) * (1 + (E.snow ? 0.18 : 0.8) * this.dig[i]), over = Math.max(0, h - S.clr);                             // plough: tyres push snow, then the belly rides on it
        // a narrow or heavily loaded tyre cuts deeper (the packed bottom is thinner), a wide one has more snow to push; at speed the snow has to be thrown out of the way
        if (E.snow) { const tw = S.tyW ? S.tyW[i >> 1] : 0.245, pr = Math.max(2e4, fz[i] / (tw * 0.22)), res = Math.max(0.20, Math.min(0.46, 0.33 * Math.sqrt(85e3 / pr))); this.sinkR[i] += (res - this.sinkR[i]) * Math.min(1, dt * 4); snowR += fz[i] * (0.32 * h * (1 - this.sinkR[i]) / 0.67 * (0.7 + 0.3 * tw / 0.245) + 1.5 * over) + 80 * (tw * h + 0.42 * over) * v * v; }
        else snowR += fz[i] * (0.32 * h + 1.5 * over);
        // a spinning wheel melts and throws out a hole under itself: its walls hold the car like a small valley. Full throttle only deepens it;
        // rolling back and forth gathers speed for the climb and packs the walls down
        if (E.snow) {
          const wx = this.x + px * cyw - py * syw, wy = this.y + px * syw + py * cyw, spin = Math.abs(this.w[i] * rad[i] - vl); let P = this.pit[i];
          if (!P && d > 0.05 && spin > 1.6 && v < 1.6) P = this.pit[i] = { x: wx, y: wy, d: 0, n: this.packed, far: 0, s: 0 };
          if (P) { const dx = (wx - P.x) * cyw + (wy - P.y) * syw, LP = 0.44; if (Math.abs(dx) > LP || Math.hypot(wx - P.x, wy - P.y) > 0.8) { this.packed = Math.max(this.packed, P.n - 1); this.pit[i] = null; } else { if (P.s && dx * P.s < P.far * 0 - 0.02) { if (P.far > 0.035) P.n += 1.4; P.s = 0; P.far = 0; } if (!P.s && Math.abs(dx) > 0.02) P.s = Math.sign(dx); P.far = Math.max(P.far, Math.abs(dx)); const deep = Math.max(0.035, 0.115 * (1 - 0.075 * P.n)); if (P.d > deep) P.d = Math.max(deep, P.d - dt * 0.05); if (spin > 1.6 && v < 0.6) P.d = Math.min(deep, P.d + dt * 0.040 * Math.min(1.6, spin / 4) * Math.min(1.3, d / 0.12)); else if (Math.abs(vl) > 0.35) P.d = Math.max(0, P.d - dt * 0.010); Fx -= fz[i] * 2 * P.d * dx / (LP * LP); } }
        }
      }
      if (S.slide && (E.id === 'clear' || E.aqua)) wmu *= tyreGrip(this.tT[i]);
      let [fxl, fyl] = tyre(kappa, alpha, fz[i], this.surfaceMu[i] * wmu * (1 - 0.38 * this.flat[i]) * (Q[i] >= 1 ? 0.62 : 1 - 0.10 * Q[i]) * (i < 2 ? T.gripF : T.gripR), S, soft); if (this.flat[i] && v > 0.3) { Fx -= Math.sign(vl) * 0.045 * fz[i]; Mz += Math.sign(vl) * py * 0.045 * fz[i]; }
      if (Q[i] >= 1 && v > 0.3) { Fx -= Math.sign(vl) * 0.085 * fz[i]; Mz += Math.sign(vl) * py * 0.085 * fz[i]; }   // the tyre rubs in the arch
      if (v < 0.5) fyl *= v / 0.5;
      fxt[i] = fxl;
      { const amb = E.temp ?? 22, P = Math.abs(fxl * (this.w[i] * rad[i] - vl)) + Math.abs(fyl * vt) + 0.012 * fz[i] * Math.abs(vl); this.tT[i] += dt * (P * 1.15e-4 * (E.snow || E.aqua ? 0.4 : 1) - (this.tT[i] - amb) * (0.010 + 0.0011 * v)); }   // sliding friction heats the tread, air cools it
      const fxb = fxl * c - fyl * s, fyb = fxl * s + fyl * c;
      Fx += fxb; Fy += fyb; Mz += px * fyb - py * fxb;
    }
    const drag = 0.5 * RHO * S.cda * this.vx * Math.abs(this.vx);
    const offroad = this.surfaceMu[0] < 0.9 ? 4 : 1;
    const roll = S.crr * offroad * M * G * (Math.abs(this.vx) > 0.05 ? Math.sign(this.vx) : 0);
    Fx -= drag + roll;
    this.snowRes = snowR / (M * G);
    if (snowR > 0) { const sv = Math.max(v, 0.12), q = snowR * Math.min(1, v / 0.12) / sv; Fx -= q * this.vx; Fy -= q * this.vy * (E.snow ? 1.5 : 1); Mz -= snowR * 0.6 * Math.max(-1, Math.min(1, this.r * 4)); }
    if (v > 2.5) this.packed = Math.max(0, this.packed - dt * 2);   // out of the hole: fresh snow again
    this.stuck = snowR > 0 && throttle > 0.3 && v < 0.7 ? Math.min(3, this.stuck + dt) : Math.max(0, this.stuck - dt * 2);
    // drivetrain
    const shifting = this.shiftT > 0;
    if (shifting) { this.shiftT -= dt; if (this.shiftT <= S.shiftTime / 2 && this.gear !== this.shiftTo) this.gear = this.shiftTo; }
    const ratio = this.ratio();
    // driveline: fr = share of torque sent to the front axle (0 rear drive, 1 front drive, between = all-wheel drive)
    const fr = S.front || 0, wF = 0.5 * (this.w[0] + this.w[1]), wR0 = 0.5 * (this.w[2] + this.w[3]);
    const wRear = fr >= 1 ? wF : fr <= 0 ? wR0 : fr * wF + (1 - fr) * wR0;    // gearbox output speed
    const rpmT = wRear * ratio * 60 / (2 * Math.PI);
    const ks = i => this.reverse ? -this.kap[i] : this.kap[i];
    const slipR = Math.max(fr < 1 ? Math.max(ks(2), ks(3)) : -1, fr > 0 ? Math.max(ks(0), ks(1)) * (fr >= 1 ? 1 : 0.9) : -1);
    if (this.esp && !this.lineLock) {
      const e = slipR - (E.soft > 1.3 ? 0.24 : 0.108);   // on snow and ice the traction control allows more spin, like a real winter calibration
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
    if (shifting) thr *= S.shiftCut ?? (S.trans === 'seq' ? 0.0 : 0.45);   // sequential: ignition cut; dual clutch: almost seamless
    let te = engineTorque(this.rpm, thr, S); if (te > 0) te *= T.power * (S.dmgPower ?? 1) * this.engK;
    if (this.misfire > 0) { this.mfP += dt * this.rpm / 120; const dead = this.mfP % 1 < 0.25; te -= dead ? this.misfire * (Math.max(0, te) * 0.75 + 45) : 0; }   // two of eight cylinders skip: torque drops out in pulses and the idle hunts
    const rtAbs = Math.max(0, rpmT);   // rolling the wrong way for the selected gear (after a spin) must not drive the wheels: the converter just slips
    let tAxle;
    if (S.trans === 'seq' || S.trans === 'dct') {
      // sequential racing gearbox / dual-clutch with a multi-plate clutch: the clutch slips only when pulling away (launch rpm)
      this.lockup = true;
      const slip = !this.reverse && this.gear === 1 && rtAbs < S.launchRpm && throttle > 0.05;
      if (slip) {
        const target = S.idle + (S.launchRpm - S.idle) * Math.min(1, throttle * 1.2);
        this.rpm += (target - this.rpm) * Math.min(1, dt * 12); this.clutch = Math.min(1, rtAbs / S.launchRpm);
        te = engineTorque(this.rpm, thr, S) * T.power * this.engK;               // a slipping clutch passes the engine's torque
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
    if (this.lineLock) { bt[2] = bt[3] = 0; }   // burnout: front brakes hold the car, rear wheels are free to spin
    this.absActive = false;
    for (let i = 0; i < 4; i++) {
      const handLock = i >= 2 && hand > 0.5;
      if (brake > 0 && !handLock && Math.abs(this.kap[i]) > 0.10 * Math.max(1, E.soft * 0.8) && v > 1 && Math.sign(this.kap[i]) !== Math.sign(this.w[i] || 1)) {
        bt[i] *= Math.max(0, 1 - (Math.abs(this.kap[i]) - 0.10) * 12); this.absActive = true;
      }
    }
    for (let i = 0; i < 4; i++) {
      const share = i < 2 ? fr : 1 - fr;
      const drive = tAxle * share / 2;
      let I = i < 2 ? S.iwf : S.iwr;
      if (share > 0) I += (this.lockup ? S.ieng : 0.15) * ratio * ratio * share / 2;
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
    if (T.lsd > 0 && fr < 1) { const d = this.w[2] - this.w[3], k = Math.min(0.5, T.lsd * T.lsd * dt * 400); this.w[2] -= d * k; this.w[3] += d * k; }
    if (fr > 0 && fr < 1 && S.center) {   // all-wheel drive: the centre coupling pulls the axle speeds together
      const d = (this.w[0] + this.w[1]) * 0.5 * (S.rf / S.rr) - (this.w[2] + this.w[3]) * 0.5, k = Math.min(0.45, S.center * dt * 60);
      this.w[0] -= d * k * (1 - fr) * (S.rr / S.rf); this.w[1] -= d * k * (1 - fr) * (S.rr / S.rf); this.w[2] += d * k * fr; this.w[3] += d * k * fr;
    }
    const axb = Fx / M, ayb = Fy / M;
    this.vx += (axb + this.r * this.vy) * dt;
    this.vy += (ayb - this.r * this.vx) * dt;
    this.r += Mz / S.iz * dt;
    if (v < 0.35 && throttle === 0) { this.vy *= 0.99; this.r *= 0.99; }   // settle at rest only: by total speed, not by vx, or a car sliding sideways would stop dead
    this.yaw += this.r * dt;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.x += (this.vx * c - this.vy * s) * dt;
    this.y += (this.vx * s + this.vy * c) * dt;
    this.odo += v * dt;
    const k = Math.min(1, dt / 0.06);
    this.ax += (axb - this.ax) * k; this.ay += (ayb - this.ay) * k;
    // automatic gearbox (forward)
    if (!shifting && !this.reverse) {
      const up = throttle > 0.9 ? S.upFull : (S.trans === 'seq' ? 3200 + 3500 * throttle : (S.upPart0 || 1900) + (S.upPartK || 2600) * throttle);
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
