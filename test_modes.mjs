// Gameplay tests: race vs bot to the flag, drag timing + false start, drift scoring + smoke, trunk/doors stay attached, indicators placed.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); await page.setViewport({ width: 960, height: 540 });
const logs = []; page.on('pageerror', e => logs.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/peerjs/.test(m.text())) logs.push(m.text()); });
let fails = 0; const check = (n, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n} ${info}`); };
const st = () => page.evaluate(() => window.__game.state); const w = ms => new Promise(r => setTimeout(r, ms));
const G = (fn, ...a) => page.evaluate(fn, ...a);
await page.goto('http://127.0.0.1:8766/index.html'); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 120000 });
await page.click('#start'); await w(500);
let s = await st(); check('indicator lenses found the lamp/mirror surfaces', s.indHits === 6, `hits=${s.indHits}/6`);
// --- trunk & doors stay on the car
await G(() => { window.__game.setup('endless', 'free'); window.__game.command('trunk'); window.__game.command('doors'); window.__game.fast(3); });
const tb = await G(() => window.__game.trunkBox());
check('trunk lid opens upward and stays at the rear', tb.maxY > 1.35 && tb.maxY < 2.0 && tb.cx < -1.2 && tb.cx > -2.6, JSON.stringify(tb));
const dl = await G(() => window.__game.doorBox('Door_LF'));
check('front-left door swings out on its hinge', dl.min[2] < -1.4 && dl.min[2] > -2.2 && dl.max[0] < 1.2 && dl.min[1] > 0.1, JSON.stringify(dl));
await G(() => { window.__game.command('cam'); window.__game.command('cam'); window.__game.command('cam'); window.__game.command('cam'); window.__game.command('cam'); window.__game.command('hazard'); });
await w(5000); await page.screenshot({ path: '/home/claude/chk/v2_open.png' });
await G(() => { window.__game.command('trunk'); window.__game.command('doors'); window.__game.command('cam'); window.__game.command('hazard'); });
// --- circuit race vs bot, player on autopilot, 3 laps
await G(() => { window.__game.setup('circuit', 'race'); });
s = await st(); check('race: two cars on the grid, countdown', s.ents.length === 2 && s.phase === 'count');
await G(() => window.__game.fast(4)); s = await st(); check('race: green after countdown', s.phase === 'go');
await G(() => window.__game.auto(true));
await G(() => window.__game.fast(25)); await page.screenshot({ path: '/home/claude/chk/v2_race.png' });
for (let k = 0; k < 14; k++) { await G(() => window.__game.fast(20)); s = await st(); if (s.ents.every(e => e.finished)) break; }
const [P, B] = s.ents;
check('race: both cars finished 3 laps', P.finished && B.finished, `laps P=${P.laps.length} B=${B.laps.length}`);
check('race: bot lap times plausible (50–90 s for 1.86 km)', B.laps.length >= 3 && B.laps.slice(1).every(t => t > 50 && t < 90), B.laps.map(t => t.toFixed(1)).join(' '));
check('race: bot stayed on the asphalt (max |lat| < 7 m)', B.maxLat < 7, `maxLat=${B.maxLat?.toFixed(2)}`);
check('race: result decided', !!s.result, JSON.stringify(s.result));
await G(() => window.__game.auto(false));
// --- drag vs bot: launch on green
await G(() => { window.__game.setup('drag', 'race'); window.__game.fast(3.3); }); s = await st(); check('drag: green light', s.phase === 'go');
await G(() => { window.__game.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); window.__game.fast(0.05); });
await G(() => window.__game.fast(18)); s = await st();
const pd = s.ents[0].drag, bd = s.ents[1].drag;
check('drag: player 1/4 mile ET 13.9–14.8 s (sim, from green)', pd && pd.et > 13.9 && pd.et < 14.8, JSON.stringify(pd));
check('drag: trap speed 165–178 km/h (C&D 103 mph = 166)', pd && pd.trap > 165 && pd.trap < 178, `${pd?.trap?.toFixed(1)}`);
check('drag: bot finished with reaction delay', bd && bd.et > 14.0 && bd.et < 15.2, JSON.stringify(bd));
check('drag: bot kept its lane', Math.abs(s.ents[1].y - 3) < 1.2, `y=${s.ents[1].y.toFixed(2)}`);
await page.screenshot({ path: '/home/claude/chk/v2_drag.png' });
await G(() => { window.__game.force({ on: false }); window.__game.setup('drag', 'solo'); window.__game.fast(1.9); window.__game.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); window.__game.fast(0.5); });
s = await st(); check('drag: throttle on the ambers = false start', s.falseStart);
await G(() => window.__game.force({ on: false }));
// --- drift on the proving ground: ESP off, handbrake flick, hold the slide
await G(() => { window.__game.setup('lot', 'drift'); window.__game.command('esp'); });
await G(() => { const g = window.__game; g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); g.fast(4.5); g.force({ on: true, thr: 0.6, brk: 0, steer: 0.45, hand: 1 }); g.fast(0.35); });
let maxSmoke = 0;
for (let k = 0; k < 12; k++) { await G(() => { const g = window.__game, s = g.state; const b = Math.atan2(s.ents[0] ? 0 : 0, 1); g.force({ on: true, thr: 0.85, brk: 0, steer: 0.32, hand: 0 }); g.fast(0.25); }); s = await st(); maxSmoke = Math.max(maxSmoke, s.smoke); }
await page.screenshot({ path: '/home/claude/chk/v2_drift.png' });
check('drift: tyre smoke while sliding', maxSmoke > 40, `particles=${maxSmoke}`);
check('drift: points scored', s.drift.score + s.drift.combo > 100, `score=${Math.round(s.drift.score)} combo=${Math.round(s.drift.combo)}`);
await G(() => { window.__game.force({ on: false }); window.__game.fast(4); }); s = await st();
check('drift: combo banked after the slide', s.drift.score > 100 && s.drift.combo === 0, `score=${s.drift.score}`);
// --- menu: pick a map through the UI
await G(() => window.__game.command('menu')); await w(300);
await page.click('[data-map="circuit"]'); await page.click('[data-mode="drift"]'); await page.click('[data-paint="2"]'); await page.click('#start'); await w(600);
s = await st(); check('menu: map/mode chosen in UI', s.map === 'circuit' && s.mode === 'drift', `${s.map}/${s.mode}`);
check('no page errors', logs.length === 0 && s.errors.length === 0, logs.concat(s.errors).slice(0, 5).join(' | '));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); await browser.close(); process.exit(fails ? 1 : 0);
