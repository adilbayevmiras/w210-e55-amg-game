// Mercedes S 500 L (W220): air suspension and the instrument cluster. Both are drawn / computed here from scratch.
export const AIR = { sag: 0.085, up: 0.025, low: 0.015, vLow: 140, vUpOff: 120, vLowOff: 70 };
// four air struts on one compressor. A leaking strut empties while the car stands; with a dead compressor nothing brings it back.
export class Airmatic {
  constructor() { this.p = [1, 1, 1, 1]; this.leak = [0, 0, 0, 0]; this.pump = true; this.lift = false; this.sport = 0; this.level = 0; this.low = false; this.msgT = 0; }
  break(i = 0, all = false) { for (let k = 0; k < 4; k++) if (all || k === i) this.leak[k] = 1; if (all) this.pump = false; }
  fix() { this.p.fill(1); this.leak.fill(0); this.pump = true; this.msgT = 0; }
  get fault() { return !this.pump || this.leak.some(x => x > 0) || this.p.some(x => x < 0.55); }
  // the limits of the control unit: 50 mm under the normal level in front, 60 mm at the rear
  get tooLow() { return this.p.some((p, i) => { const e = 1 - p; return AIR.sag * e * e * (3 - 2 * e) > (i < 2 ? 0.050 : 0.060); }); }
  // returns the height of every corner against the normal level, metres
  step(dt, { kmh = 0, engine = true } = {}) {
    if (kmh > AIR.vUpOff) this.lift = false; if (kmh > AIR.vLow) this.low = true; else if (kmh < AIR.vLowOff) this.low = false;
    const want = this.lift ? AIR.up : this.low ? -AIR.low : 0; this.level += (want - this.level) * Math.min(1, dt / 2.5);
    for (let k = 0; k < 4; k++) { const fill = engine && this.pump ? (1 - this.p[k]) * dt / 6 : 0; this.p[k] = Math.max(0, Math.min(1, this.p[k] + fill - this.leak[k] * dt / (this.pump && engine ? 9 : 5))); }
    this.msgT = this.fault ? this.msgT + dt : 0; const s = p => { const e = 1 - p; return AIR.sag * e * e * (3 - 2 * e); };
    return this.p.map(p => this.level * p - s(p));
  }
}
const F = '"Helvetica Neue", Arial, sans-serif', W0 = '#f4f6f4', RED = '#ff3b22', AMB = '#ffb400', T = Math.PI / 180;
const D = { sp: [800, 372, 246], rp: [1190, 340, 175], tm: [332, 312, 79], fu: [479, 265, 85] };
const aV = v => (197 - 211 * Math.max(0, Math.min(262, v)) / 260) * T, aR = r => (126 - 20.7 * Math.max(0, Math.min(6.7, r))) * T;
const pcN = '#c6f4e6', px = '700 30px "DejaVu Sans Mono", Menlo, monospace';
export const CLUSTER = [1600, 480];
export function clusterMessage(st) { if (st.air && st.air.tooLow) return ['AIRMATIC', 'STOP, CAR TOO LOW!', RED, 'car']; if (st.air && st.air.fault) return ['AIRMATIC', 'VISIT WORKSHOP!', null, 'car']; if (st.engine) return ['ENGINE', 'VISIT WORKSHOP!', AMB]; if (st.batt) return ['BATTERY / ALTERNATOR', 'VISIT WORKSHOP!', RED]; if (st.door) return ['DOOR', 'OPEN!', RED]; if (st.boot) return ['BOOT', 'OPEN!', RED]; return null; }
// the display is a dot matrix: letters of 5 x 7 points, pictures are made of the same points
const DOT = {}; (' :0000000000|!:00005F0000|+:08083E0808|,:0050300000|-:0808080808|.:0060600000|/:2010080402|0:3E5149453E|1:00427F4000|2:4261514946|3:2141454B31|4:1814127F10|5:2745454539|6:3C4A494930|7:0171090503|8:3649494936|9:064949291E|;:0036360000|A:7E1111117E|B:7F49494936|C:3E41414122|D:7F4141221C|E:7F49494941|F:7F09090901|G:3E4149497A|H:7F0808087F|I:00417F4100|J:2040413F01|K:7F08142241|L:7F40404040|M:7F020C027F|N:7F0408107F|O:3E4141413E|P:7F09090906|Q:3E4151215E|R:7F09192946|S:4649494931|T:01017F0101|U:3F4040403F|V:1F2040201F|W:3F4038403F|X:6314081463|Y:0708700807|Z:6151494543|k:7F10284400|m:7C04180478|h:7F08040478|°:0006090906|▲:04027F0204').split('|').forEach(q => { DOT[q[0] === ';' ? ':' : q[0]] = q.slice(q[0] === ':' ? 1 : 2).match(/../g).map(x => parseInt(x, 16)); });
const dots = (g, L, x, y, c, col) => { g.fillStyle = col; const s = c * 0.90; g.beginPath(); for (const [i, j] of L) g.rect(x + i * c, y + j * c, s, s); g.fill(); };
export const dotText = (g, t, x, y, c, col, a = 'center') => { const L = []; [...t].forEach((q, n) => (DOT[q] || DOT[' ']).forEach((b, i) => { for (let j = 0; j < 7; j++) if (b >> j & 1) L.push([n * 6 + i, j]); })); const w = (t.length * 6 - 1) * c; dots(g, L, a === 'left' ? x : a === 'right' ? x - w : x - w / 2, y - 3.5 * c, c, col); };
// the car with the arrow between its wheels
const CAR = (() => { const S = new Set(), put = (x, y) => S.add(Math.round(x) + ',' + Math.round(y)), line = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) put(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); }, path = P => P.slice(1).forEach((q, i) => line(...P[i], ...q)); path([[4, 14], [1, 12], [0, 9], [3, 5], [6, 3], [15, 3], [24, 0], [38, 0], [46, 4], [52, 4], [53, 7], [52, 12], [49, 14], [45, 14]]); line(14, 14, 35, 14); for (const cx of [9, 40]) for (let a = 0; a < 64; a++) put(cx + 4 * Math.cos(a / 32 * Math.PI), 14 + 4 * Math.sin(a / 32 * Math.PI)); for (let r = 0; r < 4; r++) line(31 - r, 5 + r, 31 + r, 5 + r); for (const x of [30, 31, 32]) line(x, 8, x, 12); return [...S].map(q => q.split(',').map(Number)); })();
const tri = (g, x, y, s, c) => { g.strokeStyle = g.fillStyle = c; g.lineWidth = s * 0.11; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y - s * 0.52); g.lineTo(x + s * 0.60, y + s * 0.50); g.lineTo(x - s * 0.60, y + s * 0.50); g.closePath(); g.stroke(); g.fillRect(x - s * 0.055, y - s * 0.20, s * 0.11, s * 0.36); g.beginPath(); g.arc(x, y + s * 0.30, s * 0.07, 0, 7); g.fill(); };
const arrow = (g, x, y, s, d, on) => { g.fillStyle = on ? '#2bf05f' : '#101512'; g.beginPath(); g.moveTo(x + d * s, y); g.lineTo(x, y - s * 0.75); g.lineTo(x, y - s * 0.34); g.lineTo(x - d * s * 0.8, y - s * 0.34); g.lineTo(x - d * s * 0.8, y + s * 0.34); g.lineTo(x, y + s * 0.34); g.lineTo(x, y + s * 0.75); g.fill(); };
export function drawW220(g, s) {
  const [W, H] = CLUSTER, lit = s.night, C = lit ? '#dff1ff' : W0; g.fillStyle = '#060708'; g.fillRect(0, 0, W, H);
  const txt = (t, x, y, f, c = C, a = 'center') => { g.font = f; g.fillStyle = c; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  const arc = ([x, y, r], a0, a1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, -a0, -a1); g.stroke(); }, tick = ([x, y, r], a, k0, k1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x + Math.cos(a) * r * k0, y - Math.sin(a) * r * k0); g.lineTo(x + Math.cos(a) * r * k1, y - Math.sin(a) * r * k1); g.stroke(); };
  const lab = ([x, y, r], a, k, t, f, c = C) => txt(t, x + Math.cos(a) * r * k, y - Math.sin(a) * r * k, f, c);
  // the needles are short pointers that run along the inside of the scale
  const hand = ([x, y, r], a, k0, w) => { const c = Math.cos(a), q = -Math.sin(a), X = k => x + c * r * k, Y = k => y + q * r * k; g.fillStyle = '#ff5a26'; g.beginPath(); g.moveTo(X(k0) - q * w, Y(k0) + c * w); g.lineTo(X(0.97), Y(0.97)); g.lineTo(X(k0) + q * w, Y(k0) - c * w); g.fill(); };
  // the proportions are measured on photographs of the real panel (radius of the speedometer = 1): display 1.04 x 0.50 in its lower part, scales of long dashes without ticks, needles from 0.44 to the scale
  g.save(); g.translate(800, 58); g.scale(0.93, 0.93); g.translate(-800, -58);
  const dash = ([x, y, r], A, a0, a1, st, w, c) => { const gap = 2.6 / r; for (let q = a0; q < a1 - 1e-6; q += st) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, -A(q) + gap, -A(Math.min(a1, q + st)) - gap); g.stroke(); } };
  const out = ([x, y, r], a, t, h, c = C) => { g.font = `500 ${h}px ${F}`; const w = g.measureText(t).width; txt(t, x + Math.cos(a) * (r + 11 + Math.abs(Math.cos(a)) * w / 2 + Math.abs(Math.sin(a)) * h * 0.36), y - Math.sin(a) * (r + 11 + Math.abs(Math.cos(a)) * w / 2 + Math.abs(Math.sin(a)) * h * 0.36), g.font, c); };
  const inn = ([x, y, r], a, k, t, h, c = C) => txt(t, x + Math.cos(a) * r * k, y - Math.sin(a) * r * k, `500 ${h}px ${F}`, c);
  const point = ([x, y, r], a, k0, k1, w) => { const c = Math.cos(a), q = -Math.sin(a), X = k => x + c * r * k, Y = k => y + q * r * k; g.save(); g.shadowColor = '#ff7a10'; g.shadowBlur = 9; g.fillStyle = '#ff9a22'; g.beginPath(); g.moveTo(X(k0) - q * w, Y(k0) + c * w); g.lineTo(X(k1) - q * w * 0.45, Y(k1) + c * w * 0.45); g.lineTo(X(k1) + q * w * 0.45, Y(k1) - c * w * 0.45); g.lineTo(X(k0) + q * w, Y(k0) - c * w); g.fill(); g.restore(); };
  // information display first: the needle passes over it
  const m = clusterMessage(s), [x, y, rr] = D.sp, show = m && (s.t % 9 < 6.5 || s.hold || (m[3] && m[2])), low = show && m[3] && m[2], WW = rr * 1.04, HH = rr * 0.50, X0 = x - rr * 0.515, Y0 = y - rr * 0.17, mx = X0 + WW / 2, pc = low ? '#ff3a40' : '#cdf5e8'; g.fillStyle = low ? '#3a060b' : '#10171b'; g.fillRect(X0, Y0, WW, HH);
  if (show) { const k = 2.45, c2 = m[2] === RED ? '#ff4a40' : pc, fit = t => Math.min(k, (WW - 14) / (t.length * 6 - 1)); if (m[3]) { dotText(g, m[0], mx, Y0 + 17, k, pc); dots(g, CAR, mx - 26.5 * k, Y0 + HH / 2 - 9.5 * k, k, pc); dotText(g, m[1], mx, Y0 + HH - 16, fit(m[1]), pc); } else { dotText(g, m[0], mx, Y0 + 28, fit(m[0]), c2); dotText(g, m[1], mx, Y0 + 62, fit(m[1]), c2); dotText(g, Math.round(s.kmh) + ' km/h', mx, Y0 + 98, k, pc); } }
  else { dotText(g, s.trip.toFixed(1).padStart(6, '0'), mx, Y0 + 24, 3, pc); dotText(g, s.lift ? 'LEVEL ▲' : s.sport ? 'SPORT ' + s.sport : 'km', mx, Y0 + 60, 2.2, pc); dotText(g, String(Math.round(s.odo)), mx, Y0 + 97, 3, pc); }
  // speedometer
  dash(D.sp, aV, 0, 260, 10, 9, C); for (let v = 0; v <= 260; v += 20) out(D.sp, aV(v), String(v), 39); txt('km/h', x - 322, y + 42, `500 21px ${F}`);
  // revolutions: 0 is at the upper left, 21 degrees for every thousand
  dash(D.rp, aR, 0, 6, 0.5, 8, C); dash(D.rp, aR, 6, 6.6, 0.6, 8, '#ff5a1e'); for (let i = 1; i <= 6; i++) inn(D.rp, aR(i), 0.84, String(i), 31); txt('x1000', D.rp[0] - 58, D.rp[1] - 112, `500 19px ${F}`); txt('/min', D.rp[0] - 58, D.rp[1] - 93, `500 19px ${F}`);
  // fuel and coolant
  const aF = k => (196 - 146 * k) * T; dash(D.fu, aF, 0, 1, 0.25, 7, C); inn(D.fu, aF(0.03), 0.76, 'R', 21); inn(D.fu, aF(0.47), 0.64, '1/2', 22); inn(D.fu, aF(0.93), 0.66, '1/1', 22); { const [u, v] = D.fu, X = u - 26, Y = v + 2; g.fillStyle = C; g.fillRect(X, Y - 12, 15, 24); g.fillRect(X - 3, Y + 12, 21, 3); g.fillStyle = '#05070a'; g.fillRect(X + 3, Y - 8, 9, 7); g.strokeStyle = C; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X + 15, Y); g.lineTo(X + 20, Y); g.lineTo(X + 20, Y + 8); g.lineTo(X + 24, Y + 8); g.lineTo(X + 24, Y - 7); g.lineTo(X + 19, Y - 12); g.stroke(); }
  dash(D.tm, aF, 0, 0.84, 0.28, 7, C); dash(D.tm, aF, 0.84, 1, 0.16, 7, '#ff5a1e'); inn(D.tm, aF(0.02), 0.64, '40°C', 19); inn(D.tm, aF(0.36), 0.70, '80', 21); inn(D.tm, aF(0.74), 0.66, '120', 21);
  // two small displays: temperature, gear with the programme and the clock
  g.fillStyle = '#10171b'; g.fillRect(319, 415, 124, 40); g.fillRect(1160, 408, 178, 42); dotText(g, `${s.temp < 0 ? '-' : ''}${Math.abs(s.temp).toFixed(1)}°C`, 381, 435, 2.7, pcN); dotText(g, `${s.gear} ${s.sport ? 'S' : 'C'}`, 1194, 429, 2.9, pcN); dotText(g, s.clock, 1284, 429, 2.9, pcN);
  point(D.sp, aV(s.kmh), 0.44, 0.99, 7); point(D.rp, aR(s.rpm / 1000), 0.42, 1.02, 5); point(D.tm, aF(Math.max(0, Math.min(1, (s.engT - 40) / 85))), 0.15, 0.98, 4); point(D.fu, aF(Math.max(0, Math.min(1, s.fuel))), 0.15, 0.98, 4); g.restore();
  arrow(g, 612, 66, 26, -1, s.indL); arrow(g, 988, 66, 26, 1, s.indR); if (s.espOff || s.espBlink) tri(g, D.sp[0], 200, 62, AMB); if (s.engine) txt('CHECK', 1476, 330, `800 27px ${F}`, AMB); if (s.batt) { g.strokeStyle = RED; g.lineWidth = 6; g.strokeRect(1446, 268, 62, 38); txt('−  +', 1477, 288, `800 24px ${F}`, RED); } if (s.hand) txt('(P)', 178, 330, `800 40px ${F}`, RED); if (s.abs) txt('ABS', 178, 276, `800 30px ${F}`, AMB); if (s.high) txt('≡D', 178, 220, `800 38px ${F}`, '#4a8dff'); if (s.fog) txt('⋮D', 116, 330, `800 38px ${F}`, '#35e06a');
}
