// Garage tuning: presets change the car the way they should, sliders are saved, stock stays stock.
import puppeteer from 'puppeteer-core';
let fails = 0; const check = (n, ok, info = '') => { console.log((ok ? 'OK   ' : 'FAIL ') + n + ' ' + info); if (!ok) fails++; };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); await page.setViewport({ width: 800, height: 600 });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://127.0.0.1:8766/index.html'); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 180000 });
const G = (f, ...a) => page.evaluate(f, ...a);
check('garage presets in the menu', await G(() => document.querySelectorAll('#tunepre .chip').length >= 4));
await page.click('[data-map="lot"]'); await page.click('#start'); await new Promise(r => setTimeout(r, 800));
const run = async (preset, fn) => G(([p, f]) => { const g = window.__game; g.setTune(p); g.setup('lot', 'drift'); return new Function('g', f)(g); }, [preset, fn]);
// acceleration 0-100
const acc = `let t = 0; g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); while (g.state.kmh < 100 && t < 20) { g.fast(0.05); t += 0.05; } return { t, tune: g.tune() };`;
const a0 = await run('stock', acc), a1 = await run('drag', acc);
check('stock tune is the stock car', a0.tune.power === 1 && a0.tune.final === 2.82 && a0.tune.lsd === 0 && a0.tune.esp === true, JSON.stringify(a0.tune));
check('stock 0-100 km/h ~5.5-6.3 s', a0.t > 5.3 && a0.t < 6.5, a0.t.toFixed(2));
check('drag tune is quicker to 100', a1.t < a0.t - 0.6, `${a0.t.toFixed(2)} -> ${a1.t.toFixed(2)}`);
// drift: handbrake entry then hold the slide with throttle + counter-steer for 4 s; compare held angle
const drift = `g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); g.fast(4.0);
  g.force({ on: true, thr: 0.7, brk: 0, steer: 0.5, hand: 1 }); g.fast(0.4);
  const lock = g.tune().lock * Math.PI / 180; let held = 0, spun = false;
  for (let i = 0; i < 300; i++) {
    const [beta, r, v] = g.slip();
    if (Math.abs(beta) > 1.5) spun = true;
    const steer = Math.max(-lock, Math.min(lock, beta * 0.6));
    const thr = Math.abs(beta) < 0.35 ? 1 : Math.abs(beta) < 0.8 ? 0.75 : 0.35;
    g.force({ on: true, thr, brk: 0, steer, hand: 0 }); g.fast(0.02);
    if (Math.abs(beta) > 0.25 && v > 6) held += 0.02;
  }
  return { held, spun, tune: g.tune() };`;
const d0 = await run('stock', drift.replace('g.setup', 'g.setup')), d1 = await run('drift', drift);
check('drift preset: ESP off, LSD, big lock', d1.tune.esp === false && d1.tune.lsd > 0.5 && d1.tune.lock >= 50, JSON.stringify(d1.tune));
check('drift preset holds a slide longer than stock (same driver)', d1.held > d0.held + 0.8, `stock ${d0.held.toFixed(1)} s${d0.spun ? ' spun' : ''} vs drift ${d1.held.toFixed(1)} s${d1.spun ? ' spun' : ''}`);
// custom slider persists
await G(() => window.__game.command('menu'));
await page.evaluate(() => { document.querySelector('.tunebox').open = true; const r = document.querySelector('[data-tk="power"]'); r.value = '1.5'; r.dispatchEvent(new Event('input')); });
const saved = await G(() => JSON.parse(localStorage.getItem('w210_tune')).power);
check('slider change is saved', saved === 1.5, String(saved));
check('label shows horsepower', (await G(() => document.getElementById('tv_power').textContent)).includes('531'));
check('no page errors', errs.length === 0, JSON.stringify(errs));
await browser.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
