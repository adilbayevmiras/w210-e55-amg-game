// Bonnets: every car opens, gets its engine bay, shuts again, and will not open (or stay open) on the move. Then a phone taps the button.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => /^bay/.test(m.text()) && errs.push(m.text()));
let fails = 0; const check = (n, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n} ${info}`); };
await page.goto('http://127.0.0.1:8766/index.html?w220'); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 120000 }); await page.evaluate(() => window.__game.quality('low'));
for (const c of ['w210', 'gt3', 'huracan', 'camry', 'maybach', 'tucson', 'lc300', 'x7', 'm5e39', 'w220']) {
  if (c !== 'w210') await page.evaluate(c => window.__game.selectCar(c), c); await page.waitForFunction(c => window.__game.carReady() && window.__game.car() === c, { timeout: 120000 }, c);
  const r = await page.evaluate(async () => {
    const g = window.__game, out = {}; g.setup('lot', 'free'); g.manual(true); g.noDraw(true); let T = performance.now() + 500; const run = n => { for (let i = 0; i < n; i++) { T += 33; g.frameAt(T); } }, v = g.vis(); run(20);
    const box = () => { v.root.updateMatrixWorld(true); const m = v.parts.Hood; let y = -9; m.traverse(o => { if (o.isMesh && !/^Bay/.test(o.name)) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); y = Math.max(y, b.max.y); } }); return y; };
    out.parts = v.hoodParts; const y0 = box(); g.command('hood'); const t0 = performance.now(); while (!v.bay && performance.now() - t0 < 30000) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 50)); run(80); out.rise = box() - y0; out.bay = v.bay.holds.Body.visible; out.n = 0; v.bay.holds.Body.traverse(o => { if (o.isMesh) out.n++; });
    g.command('hood'); run(120); out.shut = Math.abs(box() - y0) < 0.002 && !v.bay.holds.Body.visible && v.hoodA === 0 && (v.bay.old || []).every(m => m.visible);
    g.command('hood'); run(60); out.again = v.hoodA > 0.9; g.force({ on: true, thr: 1, brk: 0, steer: 0 }); run(150); out.kmh = g.state.kmh; out.auto = !v.hood; g.command('hood'); run(5); out.refuse = !v.hood; g.force({ on: false, thr: 0 }); return out;
  });
  check(`${c}: bonnet is a part of its own`, r.parts > 0, r.parts); check(`${c}: opens, engine bay shown`, r.rise > 0.25 && r.bay && r.n >= 2, `rise ${r.rise.toFixed(2)} m, meshes ${r.n}`); check(`${c}: shuts flush, old parts back`, r.shut); check(`${c}: falls shut and stays shut on the move`, r.again && r.auto && r.refuse && r.kmh > 8, r.kmh.toFixed(0));
}
await page.evaluate(() => { const g = window.__game; g.manual(false); g.noDraw(false); g.setup('lot', 'free'); }); await page.tap('#start').catch(() => {}); await new Promise(r => setTimeout(r, 800));
const more = await page.$('#morebtn, [data-more], #b-more'); if (more) await more.tap(); else await page.evaluate(() => document.getElementById('more').classList.add('open')); await new Promise(r => setTimeout(r, 300)); await page.evaluate(() => document.getElementById('b-hood').scrollIntoView()); await page.tap('#b-hood');
const ok = await page.waitForFunction(() => window.__game.vis().hood, { timeout: 30000 }).then(() => true, () => false); check('phone: the button opens it', ok); check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
