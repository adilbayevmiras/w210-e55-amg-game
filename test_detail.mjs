// Camry, LC300, X7: doors, boot, bumpers, wipers, screens, crash damage, battery - and the W210 wiper after the shared rewrite
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); await p.setViewport({ width: 320, height: 200 }); const errs = []; p.on('pageerror', e => errs.push(e.message)); let bad = 0; const ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', n, x); if (!c) bad++; };
await p.goto('http://127.0.0.1:8766/index.html?w220'); await p.waitForFunction(() => window.__game?.state.loaded, { timeout: 300000 }); await p.evaluate(() => window.__game.quality('low'));
for (const c of (process.env.ONLY || 'w210,camry,maybach,tucson,lc300,x7,m5e39,w220').split(',')) {
  await p.evaluate(c => { window.__game.manual(false); window.__game.selectCar(c); }, c); await p.waitForFunction(c => window.__game.carReady() && window.__game.car() === c, { timeout: 400000 }, c);
  const r = await p.evaluate(() => { const g = window.__game; g.setWeather('clear'); g.setup('lot', 'free'); g.force({ on: false }); g.manual(true); g.noDraw(true); let T = performance.now() + 500; const w = n => { for (let i = 0; i < n; i++) { T += 33; g.frameAt(T); } }, v = g.vis(), P = v.parts, out = {};
    w(3); g.command('doors'); g.command('trunk'); w(80); out.doors = ['Door_LF', 'Door_RF', 'Door_LR', 'Door_RR'].map(k => +(P[k]?.rotation.y || 0).toFixed(2)); out.trunk = +P.Trunk.rotation.z.toFixed(2); g.command('doors'); g.command('trunk'); w(120); out.shut = Math.abs(P.Door_LF.rotation.y) + Math.abs(P.Trunk.rotation.z);
    g.dirt(0.8); w(2); const s0 = v.ws.stats(); g.command('washer'); w(200); const s1 = v.ws.stats(); out.film = [s0.film, s1.film]; g.setWeather('rain'); g.wiper('off'); w(150); const r0 = v.ws.stats().drops; g.wiper('high'); w(120); out.drops = [r0, v.ws.stats().drops]; g.wiper('auto'); g.setWeather('clear');
    const m0 = g.carObj().spec.m; g.setMods({ bumpF: false, bumpR: false }); w(2); out.m = [m0, g.carObj().spec.m]; g.setMods({ bumpF: true, bumpR: true, damage: true }); out.sev = v.dmg.hit((v.meta ? v.meta.box[1] : 2.4) - 0.12, 0.2, -1, 0, 14); out.front = v.dmg.state.front; g.repair(); out.fixed = v.dmg.state.front;
    g.batt(12); w(5); out.mis = g.carObj().misfire; g.repair(); w(5); out.mis2 = g.carObj().misfire; out.scr = Object.keys(v.screens || {}).length; out.cam = (g.setCam(3), w(2), g.state.cam ?? 3); return out; });
  const f = x => JSON.stringify(x).replace(/(\.\d\d)\d+/g, '$1');
  ok(c + ' doors swing outward', r.doors[0] < -1 && r.doors[1] > 1 && r.doors[2] < -0.9 && r.doors[3] > 0.9, f(r.doors)); ok(c + ' boot opens and shuts', r.trunk < -0.8 && r.shut < 0.05, r.trunk);
  ok(c + ' wiper cleans dirt', r.film[1] < r.film[0] * 0.35, f(r.film)); ok(c + ' wiper clears drops', r.drops[1] < r.drops[0] * 0.6, f(r.drops)); ok(c + ' bumpers weigh', r.m[1] < r.m[0] - 20, f(r.m)); ok(c + ' dents and repair', r.sev > 0.5 && r.front > 0.5 && r.fixed === 0); ok(c + ' weak battery misfires', r.mis > 0 && !(r.mis2 > 0)); if (c !== 'w210') ok(c + ' screens', r.scr >= 2, r.scr);
}
ok('no page errors', !errs.length, errs.slice(0, 2).join(' | ')); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); await b.close();
