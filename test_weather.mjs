// Weather and snowdrift physics: grip order, braking distances, and who gets out of a snowdrift (drivetrain + clearance).
import { Car, SPECS, ENV } from './src/physics.js';
const DT = 0.0005; let fails = 0; const T = [];
const check = (n, ok, i = '') => { console.log((ok ? 'OK   ' : 'FAIL ') + n + ' ' + i); if (!ok) fails++; };
const mk = (id, env, esp = true) => { const c = new Car(SPECS[id]); c.env = ENV[env]; c.esp = esp; return c; };
const roll = (c, kmh) => { const S = c.spec, v = kmh / 3.6; c.vx = v; for (let i = 0; i < 4; i++) c.w[i] = v / (i < 2 ? S.rf : S.rr); c.gear = 3; c.rpm = 2500; };
const brake = (id, env) => { const c = mk(id, env); roll(c, 60); let t = 0; while (c.speed > 0.3 && t < 40) { c.step(DT, 0, 1, 0); t += DT; } return c.x; };
const acc = (id, env) => { const c = mk(id, env); let t = 0; while (c.vx < 50 / 3.6 && t < 60) { c.step(DT, 1, 0, 0); t += DT; } return t; };
const drift = (id, depth, esp, thr = 0.6) => { const c = mk(id, 'snow', esp); c.depth = [depth, depth, depth, depth]; let t = 0; while (c.x < 4 && t < 12) { c.step(DT, thr, 0, 0); t += DT; if (!Number.isFinite(c.x)) return NaN; } return t < 12 ? t : 99; };
for (const id of Object.keys(SPECS)) {
  const b = ['clear', 'rain', 'snow', 'ice'].map(e => brake(id, e)), a = ['clear', 'rain', 'snow', 'ice'].map(e => acc(id, e));
  check(`${id}: 60-0 m clear/rain/snow/ice`, b[0] < b[1] && b[1] < b[2] && b[2] < b[3], b.map(x => x.toFixed(0)).join(' / '));
  check(`${id}: 0-50 s`, a[0] <= a[1] + .05 && a[1] < a[2] && a[2] < a[3], a.map(x => x.toFixed(1)).join(' / '));
  const d = [0.1, 0.18, 0.24, 0.3].map(z => `${drift(id, z, true).toFixed(1)}|${drift(id, z, false).toFixed(1)}|${drift(id, z, false, 0.25).toFixed(1)}`); console.log('     snowdrift 10/18/24/30 cm, s to move 4 m (esp|no esp|gentle):', d.join('   '));
  T.push(id);
}
{ // sideways slide must fade smoothly, never stop dead
  for (const id of Object.keys(SPECS)) { const c = mk(id, 'clear', false); roll(c, 80); c.r = 1.6; c.vy = -6; let pv = c.speed, m = 0; for (let i = 0; i < 6000; i++) { c.step(DT, 0, 0, 0); if (i % 20 === 19) { m = Math.max(m, (pv - c.speed) / 0.01 / 9.81); pv = c.speed; } } check(`${id}: peak deceleration in a spin g`, m < 1.6, m.toFixed(2)); }
}
const g = (id, z, thr) => drift(id, z, false, thr);
check('Land Cruiser drives out of 24 cm of snow', g('lc300', 0.24, 0.4) < 12); check('Maybach / GT3 get stuck in 24 cm', g('maybach', 0.24, 0.4) > 12 && g('gt3', 0.24, 0.4) > 12); check('rear-drive W210 gets stuck in 24 cm', g('w210', 0.24, 0.4) > 12); check('W210 pulls away in 10 cm', g('w210', 0.1, 0.3) < 12);
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
