// Automated play-test in real Chrome (headless, SwiftShader WebGL): console errors, controls, lights, doors, cameras, endless road.
import puppeteer from 'puppeteer-core';
const URL = 'http://127.0.0.1:8766/index.html';
const out = '/home/claude/chk/game_';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720), deviceScaleFactor: 1, isMobile: !!process.env.MOBILE, hasTouch: !!process.env.MOBILE });
const logs = [];
page.on('console', m => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', e => logs.push('[pageerror] ' + e.message));
page.on('response', r => { if (r.status() >= 400) logs.push(`[http ${r.status()}] ${r.url()}`); });
page.on('requestfailed', r => logs.push('[requestfailed] ' + r.url() + ' ' + r.failure()?.errorText));
let fails = 0; const check = (n, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n} ${info}`); };
const st = () => page.evaluate(() => window.__game.state);
const wait = ms => new Promise(r => setTimeout(r, ms));
// wait until `fn(state)` is true (game time runs slowly under software rendering)
const until = async (fn, ms = 40000) => { const t0 = Date.now(); let s; while (Date.now() - t0 < ms) { s = await st(); if (fn(s)) return s; await wait(250); } return s; };
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game && window.__game.state.loaded, { timeout: 120000 });
await wait(800); await page.screenshot({ path: out + '01_intro.png' });
const tag = process.env.TAG || '';
await page.click('[data-map="endless"]');
if (process.env.MOBILE) { await page.tap('#start'); } else { await page.click('#start'); }
await wait(500);
let s = await st(); check('started', s.started);
// real keyboard: accelerate (rendering is slow in SwiftShader, so also step the sim directly)
await page.keyboard.down('KeyW'); s = await until(s => s.kmh > 5); await page.keyboard.up('KeyW');
check('W accelerates', s.kmh > 5, `kmh=${s.kmh.toFixed(1)} fps=${s.fps.toFixed(1)}`);
await page.evaluate(() => window.__game.simulate(5.0, 1, 0, 0));
await wait(400); s = await st(); check('5 s full throttle ~ 80+ km/h', s.kmh > 75 && s.kmh < 110, `kmh=${s.kmh.toFixed(1)} gear=${s.gear}`);
await page.screenshot({ path: out + tag + '02_drive.png' });
// steering with keys
const yaw0 = s.yaw; await page.keyboard.down('KeyA'); await wait(1200); await page.keyboard.up('KeyA'); s = await st();
check('A steers left (yaw increases)', s.yaw > yaw0 + 0.0005, `dyaw=${(s.yaw - yaw0).toFixed(4)}`);
// brake to a stop then reverse
await page.evaluate(() => window.__game.simulate(6, 0, 1, 0)); s = await st(); check('brake to stop', Math.abs(s.kmh) < 1, `kmh=${s.kmh.toFixed(2)}`);
await page.keyboard.down('KeyS'); s = await until(s => s.reverse); await page.keyboard.up('KeyS');
check('S at standstill engages reverse', s.reverse, `kmh=${s.kmh.toFixed(2)}`);
await page.evaluate(() => window.__game.simulate(2, 0.7, 0, 0)); s = await st(); check('reverse moves backwards', s.kmh < -1, `kmh=${s.kmh.toFixed(1)}`);
await page.screenshot({ path: out + tag + '03_reverse.png' });
await page.evaluate(() => window.__game.simulate(3, 0, 1, 0));
await page.keyboard.down('KeyW'); s = await until(s => !s.reverse); await page.keyboard.up('KeyW'); check('W from reverse returns to D', !s.reverse);
await page.evaluate(() => window.__game.simulate(3, 0, 1, 0));
// doors & trunk at standstill
await page.keyboard.press('KeyO'); await page.keyboard.press('KeyT'); s = await until(s => s.doors > 0.95 && s.trunk > 0.95);
check('doors open', s.doors > 0.8, s.doors.toFixed(2)); check('trunk open', s.trunk > 0.7, s.trunk.toFixed(2));
for (let i = 0; i < 5; i++) await page.keyboard.press('KeyC');   // cinematic orbit camera
await wait(1500); await page.screenshot({ path: out + tag + '04_doors.png' });
await page.keyboard.press('KeyO'); await page.keyboard.press('KeyT'); await page.keyboard.press('KeyC'); s = await until(s => s.doors < 0.05); check('doors closed', s.doors < 0.2); check('camera goes to free cam after cinema', s.cam === 6, `cam=${s.cam}`);
// night + lights + hazard
await page.keyboard.press('KeyN'); await page.keyboard.press('KeyK'); await page.keyboard.press('KeyX'); await wait(1200); s = await st();
check('night on, lights auto on', s.night && s.lights); check('high beam', s.high); check('hazard', s.hazard);
await page.screenshot({ path: out + tag + '05_night.png' });
await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC'); await wait(1200);
await page.screenshot({ path: out + tag + '06_interior.png' });
await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC'); await page.keyboard.press('KeyC'); // back to chase
await page.keyboard.press('KeyN'); await page.keyboard.press('KeyX'); await page.keyboard.press('KeyL');
// endless road: autopilot 4 minutes of simulated driving at 140 km/h
const t0 = Date.now();
for (let k = 0; k < 8; k++) await page.evaluate(() => window.__game.autopilot(30, 140));
await wait(1500); s = await st();
check('endless road: drove > 8 km', s.odo > 8000, `odo=${(s.odo / 1000).toFixed(1)} km in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
check('stayed on the road', Math.abs(s.lat) < 5, `lat=${s.lat.toFixed(2)}`);
check('chunk count bounded', s.chunks > 5 && s.chunks < 30, `chunks=${s.chunks}`);
await page.screenshot({ path: out + tag + '07_far.png' });
// off-road + respawn
await page.evaluate(() => window.__game.simulate(4, 0.6, 0, 0.3)); await page.keyboard.press('KeyR'); await wait(500); s = await st();
check('respawn puts car on road', Math.abs(s.lat) < 4, `lat=${s.lat.toFixed(2)}`);
// ESP toggle
await page.keyboard.press('KeyP'); s = await st(); check('ESP toggles off', !s.esp); await page.keyboard.press('KeyP');
const mem = await page.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : -1);
console.log('JS heap MB', mem);
s = await st(); check('no page errors', s.errors.length === 0 && !logs.some(l => l.includes('pageerror')), JSON.stringify(s.errors));
console.log('--- console ---'); logs.slice(0, 20).forEach(l => console.log(l));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await browser.close(); process.exit(fails ? 1 : 0);
