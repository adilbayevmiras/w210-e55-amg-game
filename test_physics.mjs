// Check the JS port against the validated Python numbers and run stress tests for NaN / instability.
import { Car, R_F, R_R, SPECS } from './src/physics.js';
const DT = 0.0005;
let fails = 0;
const check = (name, val, lo, hi) => { const ok = val >= lo && val <= hi; if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}: ${val.toFixed(2)} (expect ${lo}..${hi})`); };
{ // acceleration
  const c = new Car(); let t = 0, ro = null, t60 = null, t100 = null, qm = null, trap = 0;
  for (let i = 0; i < 0.5 / DT; i++) c.step(DT, 0, 1, 0);
  while (t < 60) { c.step(DT, 1, 0, 0); t += DT;
    if (ro === null && c.x >= 0.3048) ro = t;
    if (t60 === null && c.vx >= 26.8224) t60 = t;
    if (t100 === null && c.vx >= 100 / 3.6) t100 = t;
    if (qm === null && c.x >= 402.336) { qm = t; trap = c.vx * 2.23694; } }
  check('0-60 mph (1ft rollout)', t60 - ro, 5.3, 5.7);
  check('0-100 km/h', t100, 5.9, 6.4);
  check('1/4 mile (rollout)', qm - ro, 13.7, 14.1);
  check('vmax km/h', c.vx * 3.6, 248, 252);
}
{ // braking 60-0
  const c = new Car(); c.vx = 26.8224; c.w = [c.vx / R_F, c.vx / R_F, c.vx / R_R, c.vx / R_R]; c.gear = 3; c.rpm = c.rpmOut();
  let t = 0; while (c.vx > 0.05 && t < 20) { c.step(DT, 0, 1, 0); t += DT; }
  check('60-0 mph ft', c.x * 3.28084, 114, 124);
}
{ // reverse
  const c = new Car(); c.setReverse(true); let t = 0; while (t < 4) { c.step(DT, 0.6, 0, 0); t += DT; }
  check('reverse speed km/h (negative)', c.vx * 3.6, -31, -5);
}
{ // stress: full lock at speed with and without ESP, handbrake turns, random inputs — no NaN, stays bounded
  for (const esp of [true, false]) {
    const c = new Car(); c.esp = esp; let t = 0, maxR = 0;
    while (t < 60) {
      const ph = Math.floor(t / 3) % 4;
      const thr = ph === 0 || ph === 2 ? 1 : Math.random() * 0.5;
      const st = (ph === 1 ? 0.6 : ph === 3 ? -0.6 : 0) * Math.min(1, 12 / Math.max(c.speed, 1));
      c.step(DT, thr, ph === 3 ? 0.3 : 0, st, ph === 1 && t % 3 < 0.5 ? 1 : 0); t += DT;
      maxR = Math.max(maxR, Math.abs(c.r));
      if (!Number.isFinite(c.x + c.vx + c.r)) { fails++; console.log('FAIL NaN', esp); break; }
    }
    check(`stress esp=${esp} max yaw rate rad/s`, maxR, 0, 6);
    check(`stress esp=${esp} final speed km/h finite`, c.speed * 3.6, 0, 260);
  }
}
{ // ESP: double lane change at 140 km/h with the game's speed-limited steering (max ~1.15 g demand)
  for (const esp of [true, false]) {
    const c = new Car(); c.esp = esp; c.vx = 140 / 3.6; c.w = [c.vx / R_F, c.vx / R_F, c.vx / R_R, c.vx / R_R]; c.gear = 4; c.rpm = c.rpmOut();
    let t = 0, maxBeta = 0;
    while (t < 4) {
      const dmax = Math.min(0.55, 1.15 * 9.81 * 2.833 / Math.max(c.speed, 1) ** 2);
      const cmd = t < 0.8 ? 1 : t < 1.8 ? -1 : t < 2.4 ? 1 : 0;
      c.step(DT, 0.3, 0, cmd * dmax); t += DT; maxBeta = Math.max(maxBeta, Math.abs(Math.atan2(c.vy, c.vx)));
    }
    check(`lane change esp=${esp} max slip angle deg`, maxBeta * 57.3, 0, esp ? 6 : 30);
  }
}

// ---- Mercedes-AMG GT3 Evo: maker / team figures (0-100 3.0 s claimed, ~290 km/h, 650 Nm, slicks + aero)
{
  const sp = SPECS.gt3;
  const c = new Car(sp); let t = 0, t100 = null, t200 = null, qm = null, trap = 0;
  for (let i = 0; i < 0.5 / DT; i++) c.step(DT, 0, 1, 0);
  while (t < 70) { c.step(DT, 1, 0, 0); t += DT;
    if (t100 === null && c.vx >= 100 / 3.6) t100 = t;
    if (t200 === null && c.vx >= 200 / 3.6) t200 = t;
    if (qm === null && c.x >= 402.336) { qm = t; trap = c.vx * 3.6; } }
  check('GT3 0-100 km/h (traction control on)', t100, 2.9, 3.5);
  check('GT3 0-200 km/h', t200, 8.0, 11.5);
  check('GT3 1/4 mile s', qm, 10.4, 11.4);
  check('GT3 top speed km/h', c.vx * 3.6, 280, 300);
  check('GT3 top speed in 6th gear', c.gear, 6, 6);
}
{ // GT3 braking 200-0 and 100-0 (slicks + downforce + ABS)
  for (const [v0, lo, hi] of [[200, 75, 100], [100, 22, 30]]) {
    const c = new Car(SPECS.gt3); c.vx = v0 / 3.6; c.w = [c.vx / c.spec.rf, c.vx / c.spec.rf, c.vx / c.spec.rr, c.vx / c.spec.rr]; c.gear = v0 > 150 ? 5 : 3; c.rpm = c.rpmOut();
    let t = 0; while (c.vx > 0.05 && t < 20) { c.step(DT, 0, 1, 0); t += DT; }
    check(`GT3 ${v0}-0 km/h braking distance m`, c.x, lo, hi);
  }
}
{ // GT3 steady cornering: lateral g at 100 and 200 km/h on a constant radius (aero adds grip with speed)
  for (const [v, lo, hi] of [[100, 1.45, 1.85], [200, 1.9, 2.6]]) {
    const c = new Car(SPECS.gt3); c.esp = false; c.vx = v / 3.6; c.w = [c.vx / c.spec.rf, c.vx / c.spec.rf, c.vx / c.spec.rr, c.vx / c.spec.rr]; c.gear = v > 150 ? 5 : 3; c.rpm = c.rpmOut();
    let maxAy = 0, steer = 0;
    for (let i = 0; i < 6 / DT; i++) {
      steer = Math.min(steer + DT * 0.03, 0.12); const thr = Math.max(0, Math.min(1, (v / 3.6 - c.vx) * 0.8 + 0.25));
      c.step(DT, thr, 0, steer); if (Math.abs(c.alpha[0]) < 0.2 && Math.abs(c.alpha[2]) < 0.2) maxAy = Math.max(maxAy, Math.abs(c.ay) / 9.81);
    }
    check(`GT3 lateral g at ${v} km/h`, maxAy, lo, hi);
  }
}
{ // GT3 stress: random inputs, no NaN
  const c = new Car(SPECS.gt3); c.esp = false; let t = 0, maxR = 0;
  while (t < 30) { const k = Math.floor(t / 0.7) % 4; c.step(DT, k === 1 ? 1 : 0.4, k === 3 ? 1 : 0, Math.sin(t * 1.3) * 0.2, k === 2 ? 1 : 0); maxR = Math.max(maxR, Math.abs(c.r)); t += DT; }
  check('GT3 stress max yaw rate', maxR, 0, 6); check('GT3 stress finite speed', Number.isFinite(c.speed) ? c.speed * 3.6 : 999, 0, 320);
}

// ---- added cars: published 0-100 / top speed (maker data), braking sanity, stability with random inputs
for (const [id, lo, hi, vlo, vhi] of [['huracan', 2.9, 3.5, 315, 330], ['camry', 8.4, 9.6, 200, 215], ['tucson', 8.4, 9.6, 192, 205], ['lc300', 6.2, 7.2, 200, 212], ['maybach', 4.5, 5.2, 245, 252], ['x7', 4.4, 5.1, 245, 252], ['m5e39', 5.0, 5.5, 245, 252], ['w220', 6.1, 6.7, 245, 252]]) {
  const c = new Car(SPECS[id]); let t = 0, t100 = null;
  for (let i = 0; i < 0.5 / DT; i++) c.step(DT, 0, 1, 0);
  while (t < 70) { c.step(DT, 1, 0, 0); t += DT; if (t100 === null && c.vx >= 100 / 3.6) t100 = t; }
  check(`${id} 0-100 km/h`, t100, lo, hi); check(`${id} top speed km/h`, c.vx * 3.6, vlo, vhi);
  const b = new Car(SPECS[id]); b.vx = 100 / 3.6; b.w = [b.vx / b.spec.rf, b.vx / b.spec.rf, b.vx / b.spec.rr, b.vx / b.spec.rr]; b.gear = 4; b.rpm = b.rpmOut();
  let tb = 0; while (b.vx > 0.05 && tb < 20) { b.step(DT, 0, 1, 0); tb += DT; }
  check(`${id} 100-0 km/h braking m`, b.x, 28, 46);
  const s = new Car(SPECS[id]); s.esp = false; let ts = 0, maxR = 0;
  while (ts < 20) { const k = Math.floor(ts / 0.7) % 4; s.step(DT, k === 1 ? 1 : 0.4, k === 3 ? 1 : 0, Math.sin(ts * 1.3) * 0.2, k === 2 ? 1 : 0); maxR = Math.max(maxR, Math.abs(s.r)); ts += DT; }
  check(`${id} stress finite`, Number.isFinite(s.speed + maxR) ? 1 : 0, 1, 1);
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
