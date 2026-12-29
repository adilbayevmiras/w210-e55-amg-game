// Mercedes S 500 L (W220): air suspension and the instrument cluster. Both are drawn / computed here from scratch.
export const AIR = { sag: 0.085, up: 0.025, low: 0.015, vLow: 140, vUpOff: 120, vLowOff: 70 };
// four air struts on one compressor. A leaking strut empties while the car stands; with a dead compressor nothing brings it back.
export class Airmatic {
  constructor() { this.p = [1, 1, 1, 1]; this.leak = [0, 0, 0, 0]; this.pump = true; this.lift = false; this.sport = 0; this.level = 0; this.low = false; this.msgT = 0; }
  break(i = 0, all = false) { for (let k = 0; k < 4; k++) if (all || k === i) this.leak[k] = 1; if (all) this.pump = false; }
  fix() { this.p.fill(1); this.leak.fill(0); this.pump = true; this.msgT = 0; }
  get fault() { return !this.pump || this.leak.some(x => x > 0) || this.p.some(x => x < 0.55); }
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
const D = { sp: [800, 372, 246], rp: [1262, 300, 128], tm: [300, 300, 74], fu: [452, 262, 82] };
const aV = v => (188 - 196 * Math.max(0, Math.min(262, v)) / 260) * T, aR = r => (172 - 212 * Math.max(0, Math.min(6.6, r)) / 6.5) * T;
const px = '700 30px "DejaVu Sans Mono", Menlo, monospace';
export const CLUSTER = [1600, 480];
export function clusterMessage(st) { if (st.air && st.air.fault) return ['AIRMATIC', 'VISIT WORKSHOP', st.air.pump ? AMB : RED]; if (st.engine) return ['ENGINE', 'VISIT WORKSHOP', AMB]; if (st.batt) return ['BATTERY / ALTERNATOR', 'VISIT WORKSHOP', RED]; if (st.espOff) return ['ESP', 'SWITCHED OFF', AMB]; if (st.door) return ['DOOR', 'OPEN', RED]; if (st.boot) return ['BOOT', 'OPEN', RED]; return null; }
const tri = (g, x, y, s, c) => { g.strokeStyle = g.fillStyle = c; g.lineWidth = s * 0.11; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y - s * 0.52); g.lineTo(x + s * 0.60, y + s * 0.50); g.lineTo(x - s * 0.60, y + s * 0.50); g.closePath(); g.stroke(); g.fillRect(x - s * 0.055, y - s * 0.20, s * 0.11, s * 0.36); g.beginPath(); g.arc(x, y + s * 0.30, s * 0.07, 0, 7); g.fill(); };
const arrow = (g, x, y, s, d, on) => { g.fillStyle = on ? '#2bf05f' : '#101512'; g.beginPath(); g.moveTo(x + d * s, y); g.lineTo(x, y - s * 0.75); g.lineTo(x, y - s * 0.34); g.lineTo(x - d * s * 0.8, y - s * 0.34); g.lineTo(x - d * s * 0.8, y + s * 0.34); g.lineTo(x, y + s * 0.34); g.lineTo(x, y + s * 0.75); g.fill(); };
export function drawW220(g, s) {
  const [W, H] = CLUSTER, lit = s.night, C = lit ? '#dff1ff' : W0; g.fillStyle = '#060708'; g.fillRect(0, 0, W, H);
  const txt = (t, x, y, f, c = C, a = 'center') => { g.font = f; g.fillStyle = c; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  const arc = ([x, y, r], a0, a1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, -a0, -a1); g.stroke(); }, tick = ([x, y, r], a, k0, k1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x + Math.cos(a) * r * k0, y - Math.sin(a) * r * k0); g.lineTo(x + Math.cos(a) * r * k1, y - Math.sin(a) * r * k1); g.stroke(); };
  const lab = ([x, y, r], a, k, t, f, c = C) => txt(t, x + Math.cos(a) * r * k, y - Math.sin(a) * r * k, f, c);
  // the needles are short pointers that run along the inside of the scale
  const hand = ([x, y, r], a, k0, w) => { const c = Math.cos(a), q = -Math.sin(a), X = k => x + c * r * k, Y = k => y + q * r * k; g.fillStyle = '#ff5a26'; g.beginPath(); g.moveTo(X(k0) - q * w, Y(k0) + c * w); g.lineTo(X(0.97), Y(0.97)); g.lineTo(X(k0) + q * w, Y(k0) - c * w); g.fill(); };
  arc(D.sp, aV(0), aV(260), 7, C); for (let v = 0; v <= 260; v += 10) { const m = v % 20 === 0; tick(D.sp, aV(v), 1, m ? 0.90 : 0.945, m ? 7 : 4, C); if (m) lab(D.sp, aV(v), 1.15, String(v), `600 ${v % 40 ? 31 : 38}px ${F}`); } txt('km/h', D.sp[0] - 285, D.sp[1] + 74, `500 24px ${F}`);
  arc(D.rp, aR(0), aR(6), 6, C); arc(D.rp, aR(6), aR(6.5), 13, RED); for (let i = 0; i <= 12; i++) { tick(D.rp, aR(i / 2), 1, i % 2 ? 0.93 : 0.86, i % 2 ? 4 : 6, C); if (i % 2 === 0) lab(D.rp, aR(i / 2), 0.68, String(i / 2), `600 34px ${F}`); } txt('x1000/min', D.rp[0], D.rp[1] + 12, `500 19px ${F}`);
  arc(D.tm, 200 * T, 70 * T, 6, C); [['40', 195], ['80', 135], ['120', 78]].forEach(([t, a], i) => { tick(D.tm, a * T, 1, 0.82, 6, i > 1 ? RED : C); lab(D.tm, a * T, i === 1 ? 0.56 : 0.60, t, `600 21px ${F}`, i > 1 ? RED : C); }); txt('°C', D.tm[0] + 26, D.tm[1] + 26, `500 20px ${F}`);
  arc(D.fu, 200 * T, 60 * T, 6, C); [['R', 195], ['1/2', 130], ['1/1', 65]].forEach(([t, a], i) => { tick(D.fu, a * T, 1, 0.82, 6, i ? C : RED); lab(D.fu, a * T, 0.60, t, `600 21px ${F}`, i ? C : RED); });
  const m = clusterMessage(s), [x, y] = D.sp; g.save(); g.beginPath(); g.rect(x - 178, y - 122, 356, 196); g.clip();
  g.fillStyle = lit ? '#0b2f86' : '#0a0c10'; g.fillRect(x - 178, y - 122, 356, 196); const pc = lit ? '#cfe6ff' : '#e9f1ee';
  if (m && (s.t % 9 < 6.5 || s.hold)) { const big = `700 ${m[1].length > 12 ? 35 : 40}px "DejaVu Sans Mono", Menlo, monospace`; if (m[2] !== pc) { g.fillStyle = m[2]; g.fillRect(x - 178, y - 122, 356, 9); } txt(m[0], x, y - 62, m[0].length > 14 ? '700 27px "DejaVu Sans Mono", Menlo, monospace' : big, pc); txt(m[1], x, y - 6, big, pc); txt(Math.round(s.kmh) + ' km/h', x, y + 48, px, pc); }
  else { txt(`${s.trip.toFixed(1)} km`, x, y - 86, px, pc); txt(String(Math.round(s.odo)), x, y - 26, '700 44px "DejaVu Sans Mono", Menlo, monospace', pc); txt(s.lift ? 'LEVEL ▲' : s.sport ? 'SPORT ' + s.sport : 'COMF', x, y + 40, px, pc); } g.restore();
  txt(s.clock, 372, 398, px, pc); txt(`${s.temp > 0 ? '+' : ''}${Math.round(s.temp)}°C`, 1180, 420, px, pc, 'left'); txt(s.gear, 1372, 420, '700 46px "DejaVu Sans Mono", Menlo, monospace', pc);
  hand(D.sp, aV(s.kmh), 0.70, 7); hand(D.rp, aR(s.rpm / 1000), 0.52, 6); hand(D.tm, (195 - 117 * Math.max(0, Math.min(1, (s.engT - 40) / 80))) * T, 0.35, 4); hand(D.fu, (195 - 130 * s.fuel) * T, 0.35, 4);
  arrow(g, 612, 66, 26, -1, s.indL); arrow(g, 988, 66, 26, 1, s.indR); if (s.espOff || s.espBlink) tri(g, D.sp[0], 200, 62, AMB); if (s.engine) txt('CHECK', 1476, 330, `800 27px ${F}`, AMB); if (s.batt) { g.strokeStyle = RED; g.lineWidth = 6; g.strokeRect(1446, 268, 62, 38); txt('−  +', 1477, 288, `800 24px ${F}`, RED); } if (s.hand) txt('(P)', 178, 330, `800 40px ${F}`, RED); if (s.abs) txt('ABS', 178, 276, `800 30px ${F}`, AMB); if (s.high) txt('≡D', 178, 220, `800 38px ${F}`, '#4a8dff'); if (s.fog) txt('⋮D', 116, 330, `800 38px ${F}`, '#35e06a');
}
