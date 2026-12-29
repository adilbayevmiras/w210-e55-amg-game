// Live screens of the Land Cruiser 300, X7 and Camry: every maker's own layout, drawn from the car's state. Symbols and words are generic, the map is the game's own.
import { drawW220 } from './s500.js';
import { DIAL, angV, angR, needle, spot } from './m5.js';
const F = '"Helvetica Neue", Arial, sans-serif', T = Math.PI / 180;
const txt = (g, s, x, y, px, col = '#f2f5f8', w = 500, al = 'center') => { g.fillStyle = col; g.font = `${w} ${px}px ${F}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const box = (g, x, y, w, h, r, col) => { g.fillStyle = col; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); };
const clock = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const gearOf = (car, st) => car.reverse ? 'R' : car.speed < 0.2 && !(st.thr > 0.05) ? 'P' : 'D';
const temp = st => `${(st.temp ?? 22) > 0 ? '+' : ''}${(st.temp ?? 22).toFixed(0)}°C`;
// warning and light symbols: x, y centre, s size
function sym(g, k, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s / 32, s / 32); g.strokeStyle = g.fillStyle = col; g.lineWidth = 3; g.lineCap = 'round';
  if (k === 'L' || k === 'R') { const d = k === 'L' ? -1 : 1; g.beginPath(); g.moveTo(d * 15, 0); g.lineTo(0, -12); g.lineTo(0, -5); g.lineTo(-d * 13, -5); g.lineTo(-d * 13, 5); g.lineTo(0, 5); g.lineTo(0, 12); g.closePath(); g.fill(); }
  else if (k === 'lo' || k === 'hi' || k === 'fog') { g.beginPath(); g.arc(2, 0, 10, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); for (let q = -1; q < 2; q++) { g.beginPath(); g.moveTo(-3, q * 7); g.lineTo(-16, q * 7 + (k === 'hi' ? 0 : 4)); g.stroke(); } if (k === 'fog') { g.beginPath(); g.moveTo(-10, -12); g.quadraticCurveTo(-5, 0, -11, 14); g.stroke(); } }
  else if (k === 'eng') { g.lineWidth = 3.4; g.strokeRect(-10, -6, 19, 13); g.beginPath(); g.moveTo(-5, -6); g.lineTo(-5, -11); g.moveTo(-10, -11); g.lineTo(1, -11); g.moveTo(-15, -4); g.lineTo(-15, 6); g.moveTo(-15, 1); g.lineTo(-10, 1); g.moveTo(9, 0); g.lineTo(15, 0); g.lineTo(15, 8); g.stroke(); }
  else if (k === 'esp') { g.strokeRect(-9, -10, 18, 9); g.beginPath(); g.moveTo(-8, 3); g.quadraticCurveTo(-2, 7, -8, 12); g.moveTo(6, 3); g.quadraticCurveTo(12, 7, 6, 12); g.stroke(); }
  else if (k === 'hand') { g.beginPath(); g.arc(0, 0, 9, 0, 7); g.stroke(); g.font = '700 13px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 0, 1); g.beginPath(); g.arc(0, 0, 14, 2.4, 3.9); g.stroke(); g.beginPath(); g.arc(0, 0, 14, -0.75, 0.75); g.stroke(); }
  else if (k === 'batt') { g.strokeRect(-12, -7, 24, 15); g.fillRect(-9, -11, 5, 4); g.fillRect(4, -11, 5, 4); g.beginPath(); g.moveTo(-8, 0); g.lineTo(-3, 0); g.moveTo(3, 0); g.lineTo(8, 0); g.moveTo(5.5, -2.5); g.lineTo(5.5, 2.5); g.stroke(); }
  else if (k === 'fuel') { g.strokeRect(-9, -10, 12, 20); g.beginPath(); g.moveTo(-9, -3); g.lineTo(3, -3); g.moveTo(3, -6); g.lineTo(9, -1); g.lineTo(9, 8); g.stroke(); }
  g.restore();
}
function lamps(g, vis, car, st, x, y, s, gap) {
  const on = []; if (st.lights && !st.high) on.push(['lo', '#35e06a']); if (st.high && st.lights) on.push(['hi', '#4a8dff']); if (st.fog) on.push(['fog', '#35e06a']); if (st.hand > 0.05) on.push(['hand', '#ff3b2f']); if (!car.esp || car.espActive || car.tcCut > 0.05) on.push(['esp', '#ffb21a']); if (st.engine) on.push(['eng', '#ffb21a']); if (car.misfire > 0) on.push(['batt', '#ff3b2f']);
  on.forEach(([k, c], i) => sym(g, k, x + (i - (on.length - 1) / 2) * gap, y, s, c)); return on.length;
}
const blink = (vis, k) => vis.blinkOn && (k === 'L' ? vis.indLOn : vis.indROn);
function map(g, vis, x, y, w, h, r = 0) {
  g.save(); g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.clip(); g.fillStyle = '#1a222c'; g.fillRect(x, y, w, h);
  const c = vis.navCanvas; if (c) { const k = Math.max(w / c.width, h / c.height); g.drawImage(c, x + (w - c.width * k) / 2, y + (h - c.height * k) / 2, c.width * k, c.height * k); }
  else { g.strokeStyle = '#3a4756'; g.lineWidth = 10; g.beginPath(); g.moveTo(x + w * 0.5, y); g.lineTo(x + w * 0.5, y + h); g.stroke(); g.fillStyle = '#4aa3ff'; g.beginPath(); g.moveTo(x + w / 2, y + h * 0.5 - 16); g.lineTo(x + w / 2 + 12, y + h * 0.5 + 12); g.lineTo(x + w / 2 - 12, y + h * 0.5 + 12); g.fill(); }
  g.restore();
}
// picture of the rear camera with guide lines that bend with the steering wheel
function rearView(g, vis, car, x, y, w, h) {
  g.fillStyle = '#0b0d10'; g.fillRect(x, y, w, h); const st = car.steer || 0; g.lineWidth = Math.max(3, w * 0.008); g.lineCap = 'round';
  const P = (side, d) => { const z = side * (0.95 + 0) + st * d * d * 0.35, q = 1.05 / (d + 0.75); return [x + w / 2 - z * q * w * 0.36, y + h * 0.30 + q * h * 0.52]; };
  g.fillStyle = '#20262d'; g.fillRect(x, y + h * 0.33, w, h * 0.67); g.fillStyle = '#5d6b79'; g.fillRect(x, y, w, h * 0.33);
  for (const [a, b, c] of [[0.1, 0.8, '#ff4030'], [0.8, 2.0, '#ffd23a'], [2.0, 4.2, '#3be36c']]) { g.strokeStyle = c; for (const s of [-1, 1]) { g.beginPath(); for (let i = 0; i <= 8; i++) { const p = P(s, a + (b - a) * i / 8); i ? g.lineTo(...p) : g.moveTo(...p); } g.stroke(); } g.beginPath(); g.moveTo(...P(-1, b)); g.lineTo(...P(1, b)); g.stroke(); }
}
function dial(g, W, { max, step, minor, a0, a1, red, fmt, sz, val, needle, face, tick, unit, lab, r = 0.47, inner = 0.17 }) {
  const c = W / 2, R = W * r, A = v => (a0 + (a1 - a0) * v / max) * T, P = (a, q) => [c + Math.cos(a) * q, c - Math.sin(a) * q];
  g.fillStyle = face; g.fillRect(0, 0, W, W); g.strokeStyle = '#2b3036'; g.lineWidth = W * 0.008; g.beginPath(); g.arc(c, c, R, 0, 7); g.stroke();
  if (red != null) { g.strokeStyle = '#e02a20'; g.lineWidth = W * 0.022; g.beginPath(); g.arc(c, c, R * 0.95, -A(red), -A(max)); g.stroke(); }
  for (let v = 0; v <= max + 1e-6; v += minor) { const mj = Math.abs(v / step - Math.round(v / step)) < 1e-6, a = A(v); g.strokeStyle = red != null && v >= red ? '#ff5a4a' : tick; g.lineWidth = W * (mj ? 0.013 : 0.006); g.beginPath(); g.moveTo(...P(a, R * 0.97)); g.lineTo(...P(a, R * (mj ? 0.84 : 0.90))); g.stroke(); if (mj) { const p = P(a, R * 0.69); txt(g, fmt(v), p[0], p[1], W * sz, '#f3f6f8', 600); } }
  if (unit) txt(g, unit, c, c + R * 0.50, W * 0.052, '#aeb7bf'); if (lab) txt(g, lab, c, c + R * 0.70, W * 0.062, '#f3f6f8', 600);
  const a = A(Math.max(0, Math.min(max, val))), n = P(a, R * 0.88), s1 = P(a + Math.PI / 2, W * 0.014), s2 = P(a - Math.PI / 2, W * 0.014); g.fillStyle = needle; g.beginPath(); g.moveTo(...s1); g.lineTo(...n); g.lineTo(...s2); g.fill(); const hb = g.createRadialGradient(c, c - R * 0.05, 1, c, c, R * inner); hb.addColorStop(0, '#3a4047'); hb.addColorStop(1, '#0c0e10'); g.fillStyle = hb; g.beginPath(); g.arc(c, c, R * inner, 0, 7); g.fill();
}
const lag = (vis, car, dt) => { vis.gV = (vis.gV || 0) + (Math.abs(car.vx) * 3.6 - (vis.gV || 0)) * Math.min(1, dt * 7); vis.gR = (vis.gR || 0) + (car.rpm / 1000 - (vis.gR || 0)) * Math.min(1, dt * 10); vis.engT = Math.min(88, vis.engT + dt * (0.25 + car.rpm / 6000)); vis.fuel = Math.max(0.05, 0.72 - car.odo / 500000); };
const bar = (g, x, y, w, h, f, n, col, low) => { for (let i = 0; i < n; i++) { g.fillStyle = (i + 0.5) / n < f ? (f < 0.12 ? low : col) : '#262c33'; g.fillRect(x + i * w / n, y, w / n - 2, h); } };

export const SCREENS = {
  // LC300 VX.R: two round dials with a colour display between them, wide centre screen
  lc300(vis, car, st, dt) {
    lag(vis, car, dt); const S = vis.screens;
    if (S.tach) { const { g, W, H, t } = S.tach; g.save(); g.scale(1, H / W); dial(g, W, { max: 7, step: 1, minor: 0.25, a0: 215, a1: -35, red: 5.8, fmt: v => String(v), sz: 0.105, val: vis.gR, needle: '#ff4a26', face: '#0c0e11', tick: '#f3f6f8', unit: 'x1000 r/min' }); g.restore(); t.needsUpdate = true; }
    if (S.speed) { const { g, W, H, t } = S.speed; g.save(); g.scale(1, H / W); dial(g, W, { max: 260, step: 20, minor: 10, a0: 218, a1: -38, fmt: v => v % 40 ? '' : String(v), sz: 0.082, val: vis.gV, needle: '#ff4a26', face: '#0c0e11', tick: '#f3f6f8', unit: 'km/h' }); g.restore(); t.needsUpdate = true; }
    if (S.tft) {
      const { g, W, H, t } = S.tft, k = W / 384; g.fillStyle = '#06080a'; g.fillRect(0, 0, W, H); if (blink(vis, 'L')) sym(g, 'L', 34 * k, 26 * k, 34 * k, '#2be35a'); if (blink(vis, 'R')) sym(g, 'R', W - 34 * k, 26 * k, 34 * k, '#2be35a'); lamps(g, vis, car, st, W / 2, 26 * k, 30 * k, 38 * k);
      txt(g, String(Math.round(vis.gV)), W / 2, H * 0.40, 92 * k, '#ffffff', 300); txt(g, 'km/h', W / 2, H * 0.60, 20 * k, '#9aa6b1'); g.fillStyle = '#2a323a'; g.fillRect(W * 0.08, H * 0.69, W * 0.84, 2);
      const G = gearOf(car, st); txt(g, G === 'D' ? 'D' : G, W * 0.5, H * 0.80, 44 * k, '#fff', 700); if (G === 'D') txt(g, String(car.gear), W * 0.60, H * 0.82, 26 * k, '#9ad1ff', 600); txt(g, temp(st), W * 0.17, H * 0.80, 22 * k, '#d5dce2'); txt(g, clock(), W * 0.84, H * 0.80, 22 * k, '#d5dce2'); bar(g, W * 0.06, H * 0.93, W * 0.32, 8 * k, vis.fuel, 8, '#e8edf1', '#ffb21a'); bar(g, W * 0.62, H * 0.93, W * 0.32, 8 * k, (vis.engT - 40) / 95, 8, '#63b7ff', '#63b7ff'); txt(g, `${Math.floor(24310 + car.odo / 1000)} km`, W * 0.5, H * 0.935, 18 * k, '#aeb7bf'); t.needsUpdate = true;
    }
    if (S.center && (vis.cT = (vis.cT || 0) + 1) % 4 === 1) {
      const { g, W, H, t } = S.center; g.fillStyle = '#080b0e'; g.fillRect(0, 0, W, H); const top = H * 0.12;
      if (car.reverse) { rearView(g, vis, car, 0, 0, W, H); txt(g, 'Смотрите вокруг', W / 2, H * 0.94, H * 0.055, '#fff', 600); } else {
        map(g, vis, 0, top, W * 0.60, H - top); box(g, W * 0.615, top + 6, W * 0.37, H * 0.40, 12, '#141a20'); txt(g, 'РАДИО', W * 0.64, top + H * 0.09, H * 0.055, '#8fa0ae', 600, 'left'); txt(g, 'FM 101.4', W * 0.64, top + H * 0.21, H * 0.11, '#fff', 500, 'left'); for (let i = 0; i < 22; i++) { const b = 0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + performance.now() / 260)); g.fillStyle = '#4aa3ff'; g.fillRect(W * (0.64 + i * 0.0145), top + H * 0.385 - H * 0.07 * b, W * 0.008, H * 0.07 * b); }
        box(g, W * 0.615, top + H * 0.43, W * 0.37, H * 0.42, 12, '#141a20'); const pitch = (vis.pitch || 0) * 57.3, roll = (vis.roll || 0) * 57.3; txt(g, 'НАКЛОН', W * 0.64, top + H * 0.50, H * 0.05, '#8fa0ae', 600, 'left'); txt(g, `${pitch.toFixed(0)}°  /  ${roll.toFixed(0)}°`, W * 0.80, top + H * 0.62, H * 0.095, '#fff'); txt(g, car.env && car.env.snow ? 'MTS: СНЕГ' : 'MTS: АВТО', W * 0.80, top + H * 0.76, H * 0.06, '#7fd0ff', 600);
        g.fillStyle = '#05070a'; g.fillRect(0, 0, W, top); txt(g, clock(), W * 0.95, top / 2, H * 0.07, '#fff', 600); txt(g, temp(st), W * 0.05, top / 2, H * 0.06, '#c6d0d8', 500); txt(g, 'Навигация', W * 0.30, top / 2, H * 0.06, '#c6d0d8', 500); }
      t.needsUpdate = true;
    }
  },
  // X7: angular speed / rev scales at the edges, map in the middle; wide tiles on the centre screen
  x7(vis, car, st, dt) {
    lag(vis, car, dt); const S = vis.screens;
    if (S.cluster) {
      const { g, W, H, t } = S.cluster, bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0c1015'); bg.addColorStop(1, '#020304'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      map(g, vis, W * 0.33, H * 0.20, W * 0.34, H * 0.56, 10); g.fillStyle = 'rgba(4,6,9,0.45)'; g.fillRect(W * 0.33, H * 0.20, W * 0.34, H * 0.56);
      // each scale is a bent rail: down the outer edge, along the top
      const side = (dir, val, max, step, red, col, fmt) => { const X = dir < 0 ? q => W * 0.02 + q * W : q => W * 0.98 - q * W, pts = [[0.10, 0.93], [0.018, 0.60], [0.075, 0.14], [0.27, 0.14]], len = [], P = pts.map(p => [X(p[0]), p[1] * H]); let L = 0; for (let i = 0; i < 3; i++) { const d = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); len.push(d); L += d; }
        const at = f => { let d = f * L, i = 0; while (i < 2 && d > len[i]) d -= len[i++]; const u = d / len[i]; return [P[i][0] + (P[i + 1][0] - P[i][0]) * u, P[i][1] + (P[i + 1][1] - P[i][1]) * u, i]; };
        const path = (a, b, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'miter'; g.lineCap = 'butt'; g.beginPath(); g.moveTo(...at(a).slice(0, 2)); let acc = 0; for (let i = 0; i < 2; i++) { acc += len[i] / L; if (acc > a && acc < b) g.lineTo(...P[i + 1]); } g.lineTo(...at(b).slice(0, 2)); g.stroke(); };
        path(0, 1, '#1b2129', H * 0.055); if (red) path(red / max, 1, '#6d1510', H * 0.055); const f = Math.max(0.004, Math.min(1, val / max)); path(0, f, col, H * 0.055); path(Math.max(0, f - 0.012), f, '#ffffff', H * 0.085);
        for (let v = 0; v <= max; v += step) { const p = at(v / max), n = p[2] === 2 ? [0, H * 0.085] : [-dir * W * 0.026, 0]; txt(g, fmt(v), p[0] + n[0], p[1] + n[1], H * 0.062, '#c3ccd5', 600); } };
      side(-1, vis.gV, 260, 40, 0, '#dfe7ee', v => String(v)); side(1, vis.gR, 7, 1, 6.4, '#ff7a1a', v => String(v));
      txt(g, String(Math.round(vis.gV)), W * 0.19, H * 0.53, H * 0.27, '#fff', 600); txt(g, 'km/h', W * 0.19, H * 0.72, H * 0.07, '#8b97a3'); const G = gearOf(car, st); txt(g, G === 'D' ? 'S' + car.gear : G, W * 0.81, H * 0.53, H * 0.25, '#fff', 600); txt(g, 'SPORT', W * 0.81, H * 0.72, H * 0.07, '#ff7a1a', 700);
      txt(g, clock(), W * 0.40, H * 0.10, H * 0.075, '#dfe6ec', 600); txt(g, temp(st), W * 0.60, H * 0.10, H * 0.075, '#dfe6ec', 600); lamps(g, vis, car, st, W * 0.5, H * 0.87, H * 0.12, H * 0.17); if (blink(vis, 'L')) sym(g, 'L', W * 0.30, H * 0.32, H * 0.14, '#2be35a'); if (blink(vis, 'R')) sym(g, 'R', W * 0.70, H * 0.32, H * 0.14, '#2be35a'); t.needsUpdate = true;
    }
    if (S.center && (vis.cT = (vis.cT || 0) + 1) % 4 === 1) {
      const { g, W, H, t } = S.center, bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#101a2b'); bg.addColorStop(1, '#05070c'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      if (car.reverse) rearView(g, vis, car, 0, 0, W, H); else {
        const y = H * 0.17, h = H * 0.72; map(g, vis, W * 0.02, y, W * 0.44, h, 14); txt(g, 'NAVI', W * 0.045, y + h * 0.09, H * 0.05, '#cfd8e0', 700, 'left'); box(g, W * 0.475, y, W * 0.245, h, 14, 'rgba(255,255,255,0.07)'); txt(g, 'MEDIA', W * 0.49, y + h * 0.09, H * 0.05, '#cfd8e0', 700, 'left'); box(g, W * 0.52, y + h * 0.20, W * 0.155, h * 0.42, 8, '#7a2230'); g.fillStyle = '#e9b04a'; g.beginPath(); g.arc(W * 0.5975, y + h * 0.41, h * 0.13, 0, 7); g.fill(); txt(g, 'Astana Night Drive', W * 0.5975, y + h * 0.73, H * 0.052, '#fff', 600); g.fillStyle = '#39424d'; g.fillRect(W * 0.50, y + h * 0.85, W * 0.195, 4); g.fillStyle = '#ff7a1a'; g.fillRect(W * 0.50, y + h * 0.85, W * 0.195 * ((performance.now() / 180000) % 1), 4);
        box(g, W * 0.735, y, W * 0.245, h, 14, 'rgba(255,255,255,0.07)'); txt(g, 'МОЩНОСТЬ', W * 0.75, y + h * 0.09, H * 0.05, '#cfd8e0', 700, 'left'); const kw = Math.max(0, (st.thr || 0)) * Math.min(530, car.rpm * 0.092); g.lineWidth = H * 0.05; for (const [q, v, c, l] of [[0.40, kw / 530, '#ff7a1a', Math.round(kw) + ' л.с.'], [0.78, Math.min(1, (st.thr || 0) * 1.0), '#4aa3ff', Math.round((st.thr || 0) * 750) + ' Нм']]) { g.fillStyle = '#28303a'; g.fillRect(W * 0.755, y + h * (q + 0.05), W * 0.205, H * 0.035); g.fillStyle = c; g.fillRect(W * 0.755, y + h * (q + 0.05), W * 0.205 * Math.min(1, v), H * 0.035); txt(g, l, W * 0.857, y + h * (q - 0.07), H * 0.085, '#fff', 600); }
        txt(g, clock(), W * 0.94, H * 0.085, H * 0.075, '#fff', 600); txt(g, temp(st), W * 0.05, H * 0.085, H * 0.06, '#aeb9c4'); }
      t.needsUpdate = true;
    }
  },
  // W220: one wide dark glass with needles running along the scales, COMAND in the middle
  w220(vis, car, st, dt) {
    lag(vis, car, dt); const S = vis.screens, d = new Date(); vis.clT = (vis.clT || 0) + dt;
    if (S.cluster) { drawW220(S.cluster.g, { kmh: vis.gV, rpm: vis.gR * 1000, trip: (car.odo / 1000) % 1000, odo: 214380 + car.odo / 1000, clock: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, temp: st.temp ?? 20, gear: car.reverse ? 'R' : car.speed < 0.3 && !(st.thr > 0.02) ? 'P' : 'D', engT: vis.engT, fuel: vis.fuel, t: vis.clT, hold: !car.esp && !vis.air?.fault, air: vis.air, lift: vis.air?.lift, sport: vis.air?.sport, engine: st.engine, batt: car.misfire > 0, espOff: !car.esp, espBlink: (car.espActive || car.tcCut > 0.05) && vis.clT % 0.4 < 0.2, abs: car.absActive && car.speed > 1, door: vis.doorA > 0.05, boot: vis.trunkA > 0.05, hand: st.hand > 0.05, night: st.lights, high: st.high && st.lights, fog: st.fog, indL: blink(vis, 'L'), indR: blink(vis, 'R') }); S.cluster.t.needsUpdate = true; }
    if (S.center && (vis.cT = (vis.cT || 0) + 1) % 4 === 1) { const { g, W, H, t } = S.center; if (car.reverse) rearView(g, vis, car, 0, 0, W, H); else { map(g, vis, 0, 0, W, H); g.fillStyle = '#123a86'; g.fillRect(0, 0, W, H * 0.13); g.fillRect(0, H * 0.87, W, H * 0.13); txt(g, clock(), W * 0.11, H * 0.068, H * 0.085, '#fff', 700); txt(g, 'COMAND', W * 0.5, H * 0.068, H * 0.075, '#cfe0ff', 700); txt(g, temp(st), W * 0.88, H * 0.068, H * 0.085, '#fff', 700); ['AUDIO', 'TEL', 'NAVI', 'SERVICE'].forEach((q, i) => txt(g, q, W * (0.13 + i * 0.247), H * 0.937, H * 0.07, i === 2 ? '#ffd24a' : '#cfe0ff', 700)); } t.needsUpdate = true; }
  },
  // E39 M5: four real needles, orange warm-up lights on the rev counter, the amber display under the dials, the 16:9 monitor of the time
  m5e39(vis, car, st, dt) {
    lag(vis, car, dt); const S = vis.screens;
    if (S.cluster) {
      const Q = S.cluster, { g, W, H, t } = Q; g.clearRect(0, 0, W, H); g.drawImage(Q.face, 0, 0); const cold = vis.engT < 80;
      if (cold) { const [cx, cy] = spot(Q, DIAL.r[0], DIAL.r[1]), R = DIAL.r[2] * 5600, from = 4.0 + 3.0 * Math.max(0, Math.min(1, (vis.engT - 40) / 40)); g.fillStyle = '#ff8a1c'; for (let r = 4.5; r <= 7.01; r += 0.5) if (r >= from) { const a = angR(r); g.beginPath(); g.arc(cx + Math.cos(a) * R * 0.80, cy - Math.sin(a) * R * 0.80, R * 0.032, 0, 7); g.fill(); } }
      const [vx, vy] = spot(Q, DIAL.v[0], DIAL.v[1]), [rx, ry] = spot(Q, DIAL.r[0], DIAL.r[1]), RR = DIAL.v[2] * 5600;
      const on = []; if (st.engine) on.push(['eng', '#ffb21a']); if (!car.esp || car.espActive || car.tcCut > 0.05) on.push(['esp', '#ffb21a']); if (car.misfire > 0) on.push(['batt', '#ff3b2f']); if (st.hand > 0.05) on.push(['hand', '#ff3b2f']); on.forEach(([k, c], i) => sym(g, k, rx + (i - (on.length - 1) / 2) * RR * 0.28, ry + RR * 0.50, RR * 0.24, c));
      const o2 = []; if (st.lights && !st.high) o2.push(['lo', '#35e06a']); if (st.high && st.lights) o2.push(['hi', '#4a8dff']); if (st.fog) o2.push(['fog', '#35e06a']); o2.forEach(([k, c], i) => sym(g, k, vx + (i - (o2.length - 1) / 2) * RR * 0.30, vy + RR * 0.64, RR * 0.22, c));
      if (blink(vis, 'L')) sym(g, 'L', vx + RR * 0.0, vy - RR * 0.36, RR * 0.24, '#2be35a'); if (blink(vis, 'R')) sym(g, 'R', rx, ry + RR * 0.30, RR * 0.24, '#2be35a');
      needle(g, Q, DIAL.v, angV(vis.gV), 0.90, RR * 0.024); needle(g, Q, DIAL.r, angR(vis.gR), 0.90, RR * 0.024); needle(g, Q, DIAL.f, (210 - 240 * vis.fuel) * T, 0.86, RR * 0.016); needle(g, Q, DIAL.t, (210 - 240 * Math.max(0, Math.min(1, (vis.engT - 40) / 96))) * T, 0.86, RR * 0.016); t.needsUpdate = true;
    }
    if (S.obc) { const { g, W, H, t } = S.obc, A = '#ff7a1c'; g.fillStyle = '#140603'; g.fillRect(0, 0, W, H); const px = H * 0.40, km = Math.floor(214380 + car.odo / 1000), warn = st.engine ? 'ПРОВЕРЬ ДВИГАТЕЛЬ' : vis.doorA > 0.05 ? 'ДВЕРЬ ОТКРЫТА' : vis.trunkA > 0.05 ? 'БАГАЖНИК ОТКРЫТ' : null; if (warn) txt(g, warn, W / 2, H * 0.28, px * 0.92, A, 700); else { txt(g, clock(), W * 0.17, H * 0.28, px, A, 700); txt(g, temp(st), W * 0.80, H * 0.28, px, A, 700); } txt(g, `${km} km`, W * 0.27, H * 0.74, px, A, 700); txt(g, ((car.odo / 1000) % 1000).toFixed(1), W * 0.80, H * 0.74, px, A, 700); t.needsUpdate = true; }
    if (S.center && (vis.cT = (vis.cT || 0) + 1) % 4 === 1) { const { g, W, H, t } = S.center; if (car.reverse) rearView(g, vis, car, 0, 0, W, H); else { map(g, vis, 0, 0, W * 0.66, H); g.fillStyle = '#0b1a3a'; g.fillRect(W * 0.66, 0, W * 0.34, H); txt(g, clock(), W * 0.83, H * 0.14, H * 0.13, '#ffd27a', 700); txt(g, temp(st), W * 0.83, H * 0.32, H * 0.10, '#fff', 600); txt(g, 'РАСХОД', W * 0.83, H * 0.52, H * 0.065, '#8fb0e8', 600); txt(g, (car.speed > 3 ? 13.8 + 18 * (st.thr || 0) : 14.2).toFixed(1) + ' л', W * 0.83, H * 0.63, H * 0.10, '#fff', 600); txt(g, 'ОБОРОТЫ', W * 0.83, H * 0.79, H * 0.065, '#8fb0e8', 600); txt(g, String(Math.round(vis.gR * 100) * 10), W * 0.83, H * 0.90, H * 0.10, '#ffd27a', 700); } t.needsUpdate = true; }
  },
  // Tucson L: 10.25-inch display with two thin crescents, and the tall touch panel with map, player and climate
  tucson(vis, car, st, dt) {
    lag(vis, car, dt); const S = vis.screens;
    if (S.cluster) {
      const { g, W, H, t } = S.cluster, bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#071427'); bg.addColorStop(1, '#02060d'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      const ring = (cx, f, red, max, step, fmt) => { const cy = H * 0.52, R = H * 0.36; const arc = (a, b, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.arc(cx, cy, R, Math.PI * 0.80 + Math.PI * 1.4 * a, Math.PI * 0.80 + Math.PI * 1.4 * b); g.stroke(); };
        arc(0, 1, '#12294a', H * 0.055); if (red) arc(red, 1, '#7a1a1a', H * 0.055); const q = Math.max(0.004, Math.min(1, f)); arc(0, q, '#3aa0ff', H * 0.055); arc(Math.max(0, q - 0.014), q, '#ffffff', H * 0.09);
        for (let v = 0; v <= max; v += step) { const a = Math.PI * 0.80 + Math.PI * 1.4 * v / max; txt(g, fmt(v), cx + Math.cos(a) * R * 1.24, cy + Math.sin(a) * R * 1.20, H * 0.058, '#9fb6d2', 600); } };
      ring(W * 0.21, vis.gV / 240, 0, 240, 40, v => String(v)); ring(W * 0.79, vis.gR / 8, 6.5 / 8, 8, 1, v => String(v));
      txt(g, String(Math.round(vis.gV)), W * 0.21, H * 0.50, H * 0.23, '#fff', 600); txt(g, 'km/h', W * 0.21, H * 0.66, H * 0.06, '#7f95b0'); const G = gearOf(car, st); txt(g, G === 'D' ? 'D' + car.gear : G, W * 0.79, H * 0.50, H * 0.22, '#fff', 600); txt(g, 'x1000', W * 0.79, H * 0.66, H * 0.055, '#7f95b0');
      map(g, vis, W * 0.385, H * 0.20, W * 0.23, H * 0.50, 10); txt(g, clock(), W * 0.43, H * 0.10, H * 0.07, '#dfe6ec', 600); txt(g, temp(st), W * 0.57, H * 0.10, H * 0.07, '#dfe6ec', 600); lamps(g, vis, car, st, W * 0.5, H * 0.85, H * 0.12, H * 0.16); if (blink(vis, 'L')) sym(g, 'L', W * 0.35, H * 0.12, H * 0.13, '#2be35a'); if (blink(vis, 'R')) sym(g, 'R', W * 0.65, H * 0.12, H * 0.13, '#2be35a'); t.needsUpdate = true;
    }
    if (S.center && (vis.cT = (vis.cT || 0) + 1) % 4 === 1) {
      const { g, W, H, t } = S.center; g.fillStyle = '#04070b'; g.fillRect(0, 0, W, H); const mh = H * 0.50;
      if (car.reverse) rearView(g, vis, car, 0, 0, W, mh + H * 0.06); else { map(g, vis, W * 0.03, H * 0.075, W * 0.94, mh - H * 0.05, 12); txt(g, clock(), W * 0.5, H * 0.038, H * 0.038, '#fff', 600); txt(g, temp(st), W * 0.92, H * 0.038, H * 0.03, '#aeb9c4', 500, 'right'); }
      box(g, W * 0.03, H * 0.58, W * 0.94, H * 0.17, 12, '#0f1c2c'); box(g, W * 0.055, H * 0.60, H * 0.13, H * 0.13, 8, '#254a7a'); g.fillStyle = '#7cc0ff'; g.beginPath(); g.arc(W * 0.055 + H * 0.065, H * 0.665, H * 0.034, 0, 7); g.fill(); txt(g, 'Astana Night Drive', W * 0.31, H * 0.635, H * 0.034, '#fff', 600, 'left'); g.fillStyle = '#2a3a4c'; g.fillRect(W * 0.31, H * 0.70, W * 0.62, 4); g.fillStyle = '#3aa0ff'; g.fillRect(W * 0.31, H * 0.70, W * 0.62 * ((performance.now() / 180000) % 1), 4);
      g.strokeStyle = '#22303f'; g.lineWidth = 2; g.beginPath(); g.moveTo(W * 0.03, H * 0.79); g.lineTo(W * 0.97, H * 0.79); g.stroke(); txt(g, '22.0°', W * 0.17, H * 0.86, H * 0.062, '#fff', 600); txt(g, '22.0°', W * 0.83, H * 0.86, H * 0.062, '#fff', 600); txt(g, 'AUTO', W * 0.5, H * 0.845, H * 0.034, '#3aa0ff', 700); for (let i = 0; i < 7; i++) box(g, W * 0.38 + i * W * 0.036, H * 0.885, W * 0.024, H * 0.016, 2, i < 3 ? '#3aa0ff' : '#233243'); for (const [x, s2] of [[0.12, 'A/C'], [0.31, 'SYNC'], [0.5, 'FRONT'], [0.69, 'REAR'], [0.88, 'OFF']]) txt(g, s2, W * x, H * 0.955, H * 0.026, '#8fa0b2', 600); t.needsUpdate = true;
    }
  },
  // Camry XV80: 12.3-inch display with two rings and the road view between them; big touch screen
  camry(vis, car, st, dt) {
    lag(vis, car, dt); const S = vis.screens;
    if (S.cluster) {
      const { g, W, H, t } = S.cluster; g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
      const ring = (cx, f, big, small, c1, max, step, red) => { const r = H * 0.40, cy = H * 0.53, a0 = Math.PI * 0.78, a1 = Math.PI * 2.22; g.lineWidth = H * 0.028; g.strokeStyle = '#1d242c'; g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke(); if (red) { g.strokeStyle = '#a3241b'; g.beginPath(); g.arc(cx, cy, r, a0 + (a1 - a0) * red, a1); g.stroke(); } g.strokeStyle = c1; g.beginPath(); g.arc(cx, cy, r, a0, a0 + (a1 - a0) * Math.max(0.002, Math.min(1, f))); g.stroke();
        for (let v = 0; v <= max; v += step) { const a = a0 + (a1 - a0) * v / max; g.strokeStyle = '#d9e0e6'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93); g.lineTo(cx + Math.cos(a) * r * 0.87, cy + Math.sin(a) * r * 0.87); g.stroke(); txt(g, String(v), cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74, H * 0.050, '#b9c3cc', 600); }
        const a = a0 + (a1 - a0) * Math.max(0, Math.min(1, f)); g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.60, cy + Math.sin(a) * r * 0.60); g.lineTo(cx + Math.cos(a) * r * 1.03, cy + Math.sin(a) * r * 1.03); g.stroke(); txt(g, big, cx, cy, H * 0.20, '#fff', 500); txt(g, small, cx, cy + H * 0.15, H * 0.055, '#8b97a3'); };
      ring(W * 0.185, vis.gV / 240, String(Math.round(vis.gV)), 'km/h', '#3aa0ff', 240, 40); ring(W * 0.815, vis.gR / 8, vis.gR.toFixed(1), 'x1000 r/min', '#3aa0ff', 8, 1, 6.6 / 8);
      // the road ahead with the car on it, lane marks run with the speed
      const x0 = W * 0.37, x1 = W * 0.63, hz = H * 0.26, by = H * 0.80, mx = W / 2, q = -(car.steer || 0) * W * 0.12, rd = g.createLinearGradient(0, hz, 0, by); rd.addColorStop(0, '#0a0e13'); rd.addColorStop(1, '#222b35'); g.fillStyle = rd; g.beginPath(); g.moveTo(mx - W * 0.02 + q, hz); g.lineTo(mx + W * 0.02 + q, hz); g.lineTo(x1, by); g.lineTo(x0, by); g.fill(); g.strokeStyle = '#dfe7ee'; for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const f = ((i + (car.odo * 0.12) % 1) / 6), g0 = f * f, g1 = Math.min(1, (f + 0.07) ** 2), X = u => mx + q * (1 - u) + s * W * (0.012 + 0.075 * u), Y = u => hz + (by - hz) * u; g.lineWidth = 1 + 4 * g0; g.beginPath(); g.moveTo(X(g0), Y(g0)); g.lineTo(X(g1), Y(g1)); g.stroke(); }
      const cy = H * 0.68, cw = W * 0.052; box(g, mx - cw / 2, cy - H * 0.055, cw, H * 0.10, 8, '#c9d2da'); box(g, mx - cw * 0.36, cy - H * 0.10, cw * 0.72, H * 0.06, 8, '#5b6773'); const br = vis.L.brake[0] && vis.L.brake[0].emissiveIntensity > 0.5; for (const s of [-1, 1]) box(g, mx + s * cw * 0.36 - 6, cy - H * 0.025, 12, 7, 3, br ? '#ff2a1c' : '#7d1a14');
      txt(g, temp(st), W * 0.42, H * 0.09, H * 0.065, '#cfd7de'); txt(g, clock(), W * 0.58, H * 0.09, H * 0.065, '#cfd7de'); const G = gearOf(car, st); ['P', 'R', 'N', 'D'].forEach((c, i) => txt(g, c, mx + (i - 1.5) * W * 0.035, H * 0.90, H * (c === G ? 0.095 : 0.06), c === G ? '#fff' : '#5d6873', 700)); if (blink(vis, 'L')) sym(g, 'L', W * 0.35, H * 0.09, H * 0.13, '#2be35a'); if (blink(vis, 'R')) sym(g, 'R', W * 0.65, H * 0.09, H * 0.13, '#2be35a'); lamps(g, vis, car, st, mx, H * 0.20, H * 0.10, H * 0.14);
      sym(g, 'fuel', W * 0.035, H * 0.92, H * 0.08, '#9aa6b1'); bar(g, W * 0.06, H * 0.905, W * 0.10, H * 0.03, vis.fuel, 8, '#dfe6ec', '#ffb21a'); txt(g, `${Math.floor(8640 + car.odo / 1000)} km`, W * 0.90, H * 0.92, H * 0.055, '#9aa6b1'); t.needsUpdate = true;
    }
    if (S.center && (vis.cT = (vis.cT || 0) + 1) % 4 === 1) {
      const { g, W, H, t } = S.center; g.fillStyle = '#0b0e12'; g.fillRect(0, 0, W, H);
      if (car.reverse) { rearView(g, vis, car, 0, 0, W, H); txt(g, 'Проверьте обстановку вокруг', W / 2, H * 0.94, H * 0.06, '#fff', 600); } else {
        const L = W * 0.075; g.fillStyle = '#12171d'; g.fillRect(0, 0, L, H); for (let i = 0; i < 5; i++) { const y = H * (0.14 + i * 0.18); box(g, L * 0.24, y - L * 0.26, L * 0.52, L * 0.52, 8, i === 0 ? '#2b7fd6' : '#2a323b'); }
        map(g, vis, L, 0, W * 0.565, H); box(g, W * 0.665, H * 0.05, W * 0.315, H * 0.42, 14, '#171d24'); txt(g, 'Сейчас играет', W * 0.685, H * 0.13, H * 0.05, '#8b97a3', 500, 'left'); txt(g, 'Левый берег', W * 0.685, H * 0.24, H * 0.085, '#fff', 600, 'left'); g.fillStyle = '#2a323b'; g.fillRect(W * 0.685, H * 0.36, W * 0.27, 5); g.fillStyle = '#2b9bff'; g.fillRect(W * 0.685, H * 0.36, W * 0.27 * ((performance.now() / 200000) % 1), 5);
        box(g, W * 0.665, H * 0.51, W * 0.315, H * 0.44, 14, '#171d24'); txt(g, 'Климат', W * 0.685, H * 0.59, H * 0.05, '#8b97a3', 500, 'left'); txt(g, '22.0', W * 0.745, H * 0.75, H * 0.12, '#ffb27a'); txt(g, '22.0', W * 0.90, H * 0.75, H * 0.12, '#7fc4ff'); txt(g, `${clock()}   ${temp(st)}`, W * 0.8225, H * 0.89, H * 0.06, '#cfd7de'); }
      t.needsUpdate = true;
    }
  },
  // Maybach 223: free-standing display with two dials and the map between them, tall centre screen with the zero-layer map, climate bar at the bottom
  maybach(vis, car, st, dt) {
    lag(vis, car, dt); const S = vis.screens, gold = '#d9b98a';
    if (S.cluster) {
      const { g, W, H, t } = S.cluster, bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#151017'); bg.addColorStop(1, '#050406'); g.fillStyle = bg; g.fillRect(0, 0, W, H); map(g, vis, W * 0.33, H * 0.14, W * 0.34, H * 0.66, 12); g.fillStyle = 'rgba(8,6,8,0.35)'; g.fillRect(W * 0.33, H * 0.14, W * 0.34, H * 0.66);
      const dialM = (cx, val, max, step, lab, big, unit, red) => { const cy = H * 0.52, r = H * 0.42, a0 = 215, a1 = -35, A = v => (a0 + (a1 - a0) * v / max) * T; const gr = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.1); gr.addColorStop(0, '#1d1712'); gr.addColorStop(1, '#0a0808'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r * 1.06, 0, 7); g.fill(); g.strokeStyle = gold; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, r * 1.05, 0, 7); g.stroke();
        for (let v = 0; v <= max + 1e-6; v += step / 4) { const mj = Math.abs(v / step - Math.round(v / step)) < 1e-6, a = A(v); g.strokeStyle = red && v >= red ? '#e0402c' : mj ? '#fff' : '#9b9187'; g.lineWidth = mj ? 4 : 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy - Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * r * (mj ? 0.88 : 0.94), cy - Math.sin(a) * r * (mj ? 0.88 : 0.94)); g.stroke(); if (mj) txt(g, lab(v), cx + Math.cos(a) * r * 0.74, cy - Math.sin(a) * r * 0.74, H * 0.060, '#efe8dc', 500); }
        const a = A(Math.max(0, Math.min(max, val))); g.strokeStyle = '#ff7a3a'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.46, cy - Math.sin(a) * r * 0.46); g.lineTo(cx + Math.cos(a) * r * 0.97, cy - Math.sin(a) * r * 0.97); g.stroke(); txt(g, big, cx, cy, H * 0.17, '#fff', 300); txt(g, unit, cx, cy + H * 0.125, H * 0.05, '#b9afa2'); };
      dialM(W * 0.165, vis.gV, 260, 20, v => (v % 40 ? '' : String(v)), String(Math.round(vis.gV)), 'км/ч'); dialM(W * 0.835, vis.gR, 7, 1, v => String(v), gearOf(car, st) === 'D' ? 'D' + car.gear : gearOf(car, st), 'x1000 об/мин', 6);
      txt(g, clock(), W * 0.40, H * 0.075, H * 0.065, '#efe8dc'); txt(g, temp(st), W * 0.60, H * 0.075, H * 0.065, '#efe8dc'); lamps(g, vis, car, st, W * 0.5, H * 0.90, H * 0.10, H * 0.14); if (blink(vis, 'L')) sym(g, 'L', W * 0.355, H * 0.22, H * 0.12, '#2be35a'); if (blink(vis, 'R')) sym(g, 'R', W * 0.645, H * 0.22, H * 0.12, '#2be35a'); t.needsUpdate = true;
    }
    if (S.center && (vis.cT = (vis.cT || 0) + 1) % 4 === 1) {
      const { g, W, H, t } = S.center; g.fillStyle = '#0c0a0d'; g.fillRect(0, 0, W, H);
      if (car.reverse) { rearView(g, vis, car, 0, H * 0.10, W, H * 0.62); txt(g, 'Камера заднего вида', W / 2, H * 0.05, H * 0.034, '#efe8dc'); } else {
        map(g, vis, 0, H * 0.07, W, H * 0.72); txt(g, clock(), W * 0.90, H * 0.035, H * 0.034, '#efe8dc', 600); txt(g, 'Maybach', W * 0.5, H * 0.035, H * 0.032, gold, 400); txt(g, temp(st), W * 0.10, H * 0.035, H * 0.030, '#cfc6b8');
        box(g, W * 0.03, H * 0.62, W * 0.455, H * 0.155, 16, 'rgba(22,18,22,0.88)'); txt(g, 'Музыка', W * 0.06, H * 0.655, H * 0.026, '#a89e90', 500, 'left'); txt(g, 'Ночная Астана', W * 0.06, H * 0.695, H * 0.034, '#fff', 600, 'left'); g.fillStyle = '#3a3238'; g.fillRect(W * 0.06, H * 0.745, W * 0.39, 4); g.fillStyle = gold; g.fillRect(W * 0.06, H * 0.745, W * 0.39 * ((performance.now() / 190000) % 1), 4);
        box(g, W * 0.515, H * 0.62, W * 0.455, H * 0.155, 16, 'rgba(22,18,22,0.88)'); txt(g, 'Массаж', W * 0.545, H * 0.655, H * 0.026, '#a89e90', 500, 'left'); txt(g, 'Горячие камни', W * 0.545, H * 0.70, H * 0.034, '#fff', 600, 'left'); }
      g.fillStyle = '#141014'; g.fillRect(0, H * 0.80, W, H * 0.20); txt(g, '22.0', W * 0.16, H * 0.875, H * 0.052, '#ffb27a'); txt(g, '22.0', W * 0.84, H * 0.875, H * 0.052, '#ffb27a'); txt(g, 'AUTO', W * 0.5, H * 0.86, H * 0.034, '#efe8dc', 600); for (let i = 0; i < 5; i++) { g.fillStyle = i < 3 ? gold : '#3a3238'; g.fillRect(W * (0.40 + i * 0.042), H * 0.90, W * 0.030, H * 0.010); } t.needsUpdate = true;
    }
  },
};
