// Phone test: portrait viewport, touch controls (pointer events from real touches), layout overlap check.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const [W, H] = (process.env.VP || '390x844').split('x').map(Number);
await page.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const logs = []; page.on('pageerror', e => logs.push(e.message));
let fails = 0; const check = (n, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n} ${info}`); };
const st = () => page.evaluate(() => window.__game.state); const w = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 40000) => { const t0 = Date.now(); let s; while (Date.now() - t0 < ms) { s = await st(); if (fn(s)) return s; await w(250); } return s; };
await page.goto('http://127.0.0.1:8766/index.html'); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 120000 });
await page.screenshot({ path: `/home/claude/chk/m_${W}_intro.png` });
await page.tap('#start'); await w(800);
const box = async sel => { const b = await (await page.$(sel)).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };
// layout: no overlap between cluster, pedals and steering buttons; all inside the viewport
const rects = await page.evaluate(() => [...document.querySelectorAll('.cluster, .pad.l, .pad.r, .top')].sort((a,b)=>['cluster','pad l','pad r','top'].indexOf(a.className)-['cluster','pad l','pad r','top'].indexOf(b.className)).map(e => { const r = e.getBoundingClientRect(); return { c: e.className, l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
const ov = (a, b) => !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
check('cluster does not overlap pedals', !ov(rects[0], rects[2]), JSON.stringify(rects[0]) + ' ' + JSON.stringify(rects[2]));
check('cluster does not overlap steering', !ov(rects[0], rects[1]));
const btns = await page.evaluate(() => [...document.querySelectorAll('.pad button, .top > .sw')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return { n: e.textContent.trim(), l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
let bad = []; for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) if (ov(btns[i], btns[j])) bad.push(btns[i].n + '/' + btns[j].n);
check('no two buttons overlap', bad.length === 0, bad.join(', '));
check('buttons at least 40px', btns.every(b => b.r - b.l >= 39.5 && b.b - b.t >= 39.5), JSON.stringify(btns.filter(b => b.r - b.l < 39.5 || b.b - b.t < 39.5)));
check('everything inside the screen', rects.every(r => r.l >= 0 && r.r <= W + 0.5 && r.t >= 0 && r.b <= H + 0.5), JSON.stringify(rects));
const top = rects[3]; check('top switches fit in one row', top.b - top.t < 60, `height=${(top.b - top.t).toFixed(0)}`);
// touch: hold gas
const gas = await box('.gas'); await page.touchscreen.touchStart(gas.x, gas.y);
let s = await until(s => s.kmh > 8); check('touch ГАЗ accelerates', s.kmh > 8, `kmh=${s.kmh.toFixed(1)}`);
const left = await box('[data-hold="left"]');
// second finger steering while holding gas is a multi-touch case; puppeteer supports one active touch, so test steering separately
await page.touchscreen.touchEnd();
const y0 = s.yaw; await page.touchscreen.touchStart(left.x, left.y); s = await until(s => s.yaw > y0 + 0.01, 20000); await page.touchscreen.touchEnd();
check('touch ◀ steers left', s.yaw > y0 + 0.01, `dyaw=${(s.yaw - y0).toFixed(3)}`);
await page.screenshot({ path: `/home/claude/chk/m_${W}_drive.png` });
const brk = await box('.brk'); await page.touchscreen.touchStart(brk.x, brk.y); s = await until(s => s.reverse, 60000); await page.touchscreen.touchEnd();
check('touch ТОРМОЗ stops and engages reverse', s.reverse, `kmh=${s.kmh.toFixed(1)}`);
await page.tap('#b-lights'); await page.tap('#b-more'); await w(300); await page.tap('#b-night'); await w(600); s = await st(); check('tap Фары/Ночь', s.lights && s.night);
await page.screenshot({ path: `/home/claude/chk/m_${W}_night.png` });
check('no page errors', logs.length === 0, logs.join(' | '));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); await browser.close(); process.exit(fails ? 1 : 0);
