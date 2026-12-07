// Car selection: GT3 loads on demand, drives with its own physics, garage is per car, W210 comes back; panel toggle.
import puppeteer from 'puppeteer-core';
let fails = 0; const check = (n, ok, info = '') => { console.log((ok ? 'OK   ' : 'FAIL ') + n + ' ' + info); if (!ok) fails++; };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); await page.setViewport({ width: 800, height: 600 });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://127.0.0.1:8766/index.html'); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 180000 });
const G = (f, ...a) => page.evaluate(f, ...a);
check('seven car tiles in the menu', await G(() => document.querySelectorAll('#cars .tile').length === 7));
await page.click('[data-car="gt3"]');
check('start button shows loading while the GT3 loads', await G(() => document.getElementById('start').disabled || window.__game.carReady()));
await page.waitForFunction(() => window.__game.carReady(), { timeout: 240000 });
check('GT3 selected and built', await G(() => window.__game.car() === 'gt3' && window.__game.carObj().spec.id === 'gt3'));
check('menu title is the GT3', await G(() => document.getElementById('ctitle').textContent.includes('GT3')));
check('credit names VTX and the licence', await G(() => /VTX/.test(document.getElementById('ccredit').textContent) && /BY-NC-SA/.test(document.getElementById('ccredit').textContent)));
check('paint row hidden for the livery car', await G(() => document.getElementById('paints').hidden));
check('GT3 garage stock = stock', await G(() => { const t = window.__game.tune(); return t.final === 3.2 && t.power === 1; }));
await page.click('[data-map="lot"]'); await page.click('#start'); await new Promise(r => setTimeout(r, 600));
const acc = await G(() => { const g = window.__game; g.setTune('stock'); g.setup('lot', 'free'); g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); let t = 0; while (g.state.kmh < 100 && t < 10) { g.fast(0.05); t += 0.05; } return { t, gear: g.state.gear }; });
check('GT3 0-100 km/h in the game ~3 s', acc.t > 2.7 && acc.t < 3.8, acc.t.toFixed(2));
const hud = await G(() => document.getElementById('gear').textContent);
check('sequential gear shown as a number', /^[1-6]$/.test(hud), hud);
const lights = await G(() => { const g = window.__game; g.command('hazard'); g.fast(0.2); const v = g.visObj(); return { indL: v.L.indL.length, indR: v.L.indR.length, tail: v.L.tail.length, low: v.L.low.length, rev: v.L.rev.length }; });
check('GT3 lamps wired (indicators, tail, low, reverse)', lights.indL >= 2 && lights.indR >= 2 && lights.tail >= 1 && lights.low >= 1 && lights.rev >= 1, JSON.stringify(lights));
const city = await G(() => { const g = window.__game; g.command('hazard'); g.setup('astana', 'free'); g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); g.fast(4); return { kmh: g.state.kmh, err: g.state.errors.length }; });
check('GT3 drives in Astana', city.kmh > 60 && city.err === 0, JSON.stringify(city));
// panel toggle: full -> mini -> off -> full, also by tapping the panel
const modes = await G(() => { const g = window.__game, b = document.body, r = []; for (let i = 0; i < 3; i++) { g.command('hud'); r.push(b.classList.contains('hud-mini') ? 'mini' : b.classList.contains('hud-off') ? 'off' : 'full'); } return r; });
check('panel cycles mini/off/full', modes.join() === 'mini,off,full', modes.join());
await page.click('.hud .cluster'); check('tapping the panel makes it mini', await G(() => document.body.classList.contains('hud-mini')));
await G(() => { window.__game.command('hud'); window.__game.command('hud'); });
// back to the W210
await G(() => window.__game.selectCar('w210')); await page.waitForFunction(() => window.__game.carReady(), { timeout: 60000 });
const w = await G(() => { const g = window.__game; g.setTune('stock'); g.setup('lot', 'free'); g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); let t = 0; while (g.state.kmh < 100 && t < 15) { g.fast(0.05); t += 0.05; } return { t, id: g.carObj().spec.id, doors: !!g.visObj().parts.Door_LF }; });
check('W210 back with its own physics', w.id === 'w210' && w.t > 5.5 && w.t < 6.6 && w.doors, JSON.stringify(w));
await G(() => window.__game.selectCar('w210'));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); await browser.close(); process.exit(fails ? 1 : 0);
