// The five added cars: load on demand, lamps wired by function, in-game 0-100 matches the maker, drives in Astana, cameras, screenshots.
import puppeteer from 'puppeteer-core';
let fails = 0; const check = (n, ok, info = '') => { console.log((ok ? 'OK   ' : 'FAIL ') + n + ' ' + info); if (!ok) fails++; };
const SHOTS = process.env.SHOTS !== '0', ONLY = process.env.CAR;
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); await page.setViewport({ width: 960, height: 600 });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/peerjs/.test(m.text())) errs.push('console: ' + m.text()); });
await page.goto('http://127.0.0.1:8766/index.html?w220'); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 180000 });
const G = (f, ...a) => page.evaluate(f, ...a), w = ms => new Promise(r => setTimeout(r, ms));
check('ten car tiles in the menu', await G(() => document.querySelectorAll('#cars .tile').length === 10));
const T = { w220: [6.0, 6.9], m5e39: [5.0, 5.9], x7: [4.4, 5.3], huracan: [2.8, 3.7], camry: [8.3, 9.6], tucson: [8.3, 9.6], lc300: [5.9, 7.2], maybach: [4.4, 5.4] };
const cars = ONLY ? [ONLY] : Object.keys(T);
let started = false;
for (const id of cars) {
  await G(id => window.__game.selectCar(id), id);
  await page.waitForFunction(id => window.__game.carReady() && window.__game.car() === id, { timeout: 240000 }, id);
  check(`${id}: selected and built`, await G(id => window.__game.carObj().spec.id === id, id));
  if (!started) { await page.click('[data-map="lot"]'); await page.click('#start'); await w(500); started = true; }
  const L = await G(() => { const v = window.__game.visObj(); return { indL: v.L.indL.length, indR: v.L.indR.length, tail: v.L.tail.length, brake: v.L.brake.length, low: v.L.low.length, drl: (v.drlMats || []).length, rev: v.L.rev.length, hits: v.indHits, steer: !!v.parts.Steer, wheels: ['FL', 'FR', 'RL', 'RR'].every(k => v.parts[`Wheel_${k}_spin`] && v.parts[`Wheel_${k}_spin`].children.length), wob: v.wheelFix }; });
  check(`${id}: lamps wired`, L.indL && L.indR && (L.tail || L.brake) && (L.low || L.drl) && L.rev && L.wheels, JSON.stringify(L));
  check(`${id}: wheels centred on the axle`, Object.values(L.wob).every(x => x < 0.01), JSON.stringify(L.wob));
  const acc = await G(() => { const g = window.__game; g.setTune('stock'); g.setup('lot', 'free'); g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); let t = 0; while (g.state.kmh < 100 && t < 15) { g.fast(0.05); t += 0.05; } g.force({ on: false }); return { t }; });
  check(`${id}: 0-100 in the game`, acc.t > T[id][0] && acc.t < T[id][1], acc.t.toFixed(2));
  const city = await G(() => { const g = window.__game; g.setup('astana', 'free'); g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); g.fast(4); g.force({ on: false }); return { kmh: g.state.kmh, err: g.state.errors.length }; });
  check(`${id}: drives in Astana`, city.kmh > 50 && city.err === 0, JSON.stringify(city));
  const cams = await G(() => window.__game.cams());
  check(`${id}: cabin camera only where the model has a cabin`, cams[3].skip === !L.steer, JSON.stringify(cams[3]));
  // steering wheel turns about its column with the front wheels
  if (L.steer) { const st = await G(() => { const g = window.__game, v = g.visObj(); g.setup('lot', 'free'); g.force({ on: true, thr: 0, brk: 1, steer: 1, hand: 0 }); g.fast(1); const q = v.parts.Steer.quaternion.clone(); g.force({ on: false }); return { q: q.toArray().map(x => +x.toFixed(3)), steer: g.carObj().steer }; }); check(`${id}: steering wheel turns`, Math.abs(st.q[3]) < 0.995, JSON.stringify(st)); }
  if (SHOTS) {
    const shot = async (name) => page.screenshot({ path: `/home/claude/chk/nc/${id}_${name}.jpg`, type: 'jpeg', quality: 85 });
    await G(() => { const g = window.__game; g.setup('lot', 'free'); if (g.state.night) g.command('night'); g.setCam(6); g.free.yaw = Math.PI * 0.2; g.free.pitch = 0.2; g.free.dist = 6.8; g.command('hazard'); });
    await w(2600); await shot('day_front');
    await G(() => { const g = window.__game; g.free.yaw = Math.PI * 0.8; g.force({ on: true, thr: 0, brk: 1, steer: 0, hand: 0 }); }); await w(2200); await shot('day_rear_brake');
    await G(() => { const g = window.__game; g.force({ on: false }); g.command('hazard'); g.command('night'); if (!g.state.lights) g.command('lights'); g.free.yaw = Math.PI * 0.2; }); await w(2600); await shot('night_front');
    await G(() => { const g = window.__game; g.free.yaw = Math.PI * 0.82; g.command('hazard'); }); await w(2000); await shot('night_rear');
    await G(() => { const g = window.__game; g.command('hazard'); g.command('night'); if (g.state.lights) g.command('lights'); g.setCam(3); }); await w(2200); await shot('cabin');
    await G(() => { const g = window.__game; g.setCam(0); }); await w(1500);
  }
}
check('no page errors', errs.length === 0, errs.slice(0, 4).join(' | '));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); await browser.close(); process.exit(fails ? 1 : 0);
