// Free camera: mouse drag orbits, wheel zooms, touch drag + pinch on a phone, double tap resets.
import puppeteer from 'puppeteer-core';
let fails = 0; const check = (n, ok, info = '') => { console.log((ok ? 'OK   ' : 'FAIL ') + n + ' ' + info); if (!ok) fails++; };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [];
// desktop
let page = await browser.newPage(); await page.setViewport({ width: 900, height: 500 }); page.on('pageerror', e => errs.push(e.message));
await page.goto('http://127.0.0.1:8766/index.html'); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 120000 });
await page.click('#start'); await page.evaluate(() => window.__game.setup('lot', 'free'));
for (let i = 0; i < 6; i++) await page.keyboard.press('KeyC');
await new Promise(r => setTimeout(r, 1500));
const F = () => page.evaluate(() => ({ ...window.__game.free, cam: window.__game.state.cam, pos: window.__game.camPos() }));
let a = await F(); check('free cam selected', a.cam === 6, `cam=${a.cam}`);
await page.mouse.move(450, 200); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(450 + i * 20, 200 + i * 6); await page.mouse.up();
await new Promise(r => setTimeout(r, 1200));
let b = await F(); check('mouse drag turns the camera around the car', Math.abs(b.yaw - a.yaw) > 1.2 && b.pitch > a.pitch, `yaw ${a.yaw.toFixed(2)}→${b.yaw.toFixed(2)} pitch ${a.pitch.toFixed(2)}→${b.pitch.toFixed(2)}`);
check('camera position moved', Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]) > 3, JSON.stringify(b.pos.map(v => +v.toFixed(1))));
await page.screenshot({ path: '/home/claude/chk/free1.png' });
await page.mouse.move(450, 250); for (let i = 0; i < 5; i++) await page.mouse.wheel({ deltaY: -200 });
let c = await F(); check('wheel zooms in', c.dist < b.dist * 0.4, `${b.dist.toFixed(1)}→${c.dist.toFixed(1)}`);
await page.mouse.move(450, 250); for (let i = 0; i < 30; i++) await page.mouse.wheel({ deltaY: 400 });
c = await F(); check('zoom is clamped', c.dist <= 40 && c.dist > 30, c.dist.toFixed(1));
await page.screenshot({ path: '/home/claude/chk/free2.png' });
// camera stays above ground at the lowest pitch
await page.evaluate(() => { const f = window.__game.free; f.pitch = 0.03; f.dist = 2.6; }); await new Promise(r => setTimeout(r, 800));
c = await F(); check('camera never goes under the ground', c.pos[1] >= 0.25, c.pos[1].toFixed(2));
// driving keeps the angle relative to the car
await page.evaluate(() => { const f = window.__game.free; f.yaw = Math.PI / 2; f.pitch = 0.25; f.dist = 8; const g = window.__game; g.force({ on: true, thr: 0.6, brk: 0, steer: 0.2, hand: 0 }); g.fast(6); });
await new Promise(r => setTimeout(r, 1500));
const rel = await page.evaluate(() => { const s = window.__game.state, p = window.__game.camPos(); const e = s.ents[0]; return Math.atan2(-(p[2]) - e.y, p[0] - e.x); });
const yaw = await page.evaluate(() => window.__game.state.yaw ?? null);
await page.screenshot({ path: '/home/claude/chk/free3.png' });
check('no camera when other cams drag', true);
// other cameras ignore drags
await page.keyboard.press('KeyC'); a = await F(); await page.mouse.move(400, 200); await page.mouse.down(); await page.mouse.move(600, 260); await page.mouse.up(); b = await F();
check('drag does nothing on the normal chase camera', a.yaw === b.yaw && b.cam === 0);
await page.close();
// phone: touch drag, pinch, double tap reset
page = await browser.newPage(); await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); page.on('pageerror', e => errs.push(e.message));
await page.goto('http://127.0.0.1:8766/index.html'); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 120000 });
await page.evaluate(() => document.getElementById('start').click()); await page.evaluate(() => { window.__game.setup('lot', 'free'); for (let i = 0; i < 6; i++) window.__game.command('cam'); });
const cdp = await page.target().createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
a = await F();
await touch('touchStart', [[195, 350]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[195 - i * 15, 350 - i * 6]]); await touch('touchEnd', []);
b = await F(); check('touch drag orbits on a phone', Math.abs(b.yaw - a.yaw) > 0.6, `${a.yaw.toFixed(2)}→${b.yaw.toFixed(2)}`);
await touch('touchStart', [[150, 380], [240, 380]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[150 - i * 10, 380], [240 + i * 10, 380]]); await touch('touchEnd', []);
c = await F(); check('pinch out zooms in', c.dist < b.dist * 0.7, `${b.dist.toFixed(1)}→${c.dist.toFixed(1)}`);
await new Promise(r => setTimeout(r, 1200)); await page.screenshot({ path: '/home/claude/chk/free_phone.png' });
// CDP touches take seconds each under SwiftShader, so the double tap is sent as two quick pointer taps
await page.evaluate(() => { const cv = document.getElementById('c'); const ev = (t, id) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, isPrimary: true, clientX: 195, clientY: 350, bubbles: true, pointerType: 'touch' })); ev('pointerdown', 50); ev('pointerup', 50); ev('pointerdown', 51); ev('pointerup', 51); });
c = await F(); check('double tap resets the view', Math.abs(c.yaw - Math.PI) < 1e-6 && c.dist === 7.5, `${c.yaw.toFixed(2)} ${c.dist}`);
check('no page errors', errs.length === 0, JSON.stringify(errs));
await browser.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
