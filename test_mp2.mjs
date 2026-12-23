// Multiplayer: three players in one room over a local PeerJS signalling server (node peersrv on 127.0.0.1:9000).
import puppeteer from 'puppeteer-core';
let fails = 0; const check = (n, ok, info = '') => { console.log((ok ? 'OK   ' : 'FAIL ') + n + ' ' + info); if (!ok) fails++; };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 400000,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebRtcHideLocalIpsWithMdns', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const URL = 'http://127.0.0.1:8771/index.html?peerhost=127.0.0.1&peerport=9000';
const errs = [];
async function player(name, car) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: 480, height: 300 });
  page.on('pageerror', e => errs.push(name + ': ' + e.message));
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 }); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 180000 });
  await page.evaluate(n => window.__game.mpName(n), name);
  await page.evaluate(() => { window.__game.noDraw(true); window.__game.quality('low'); }); if (car !== 'w210') { await page.evaluate(c => window.__game.selectCar(c), car); await page.waitForFunction(c => window.__game.carReady() && window.__game.car() === c, { timeout: 240000 }, car); }
  return page;
}
const w = ms => new Promise(r => setTimeout(r, ms));
for (const x of [0]) console.log('start'); const N = p => p.evaluate(() => window.__game.net());

const A = await player('Хост', 'w210'), B = await player('Игрок 2', 'w210');
await B.evaluate(() => window.__game.setRim('cromo')); await A.evaluate(() => window.__game.setWeather('snow'));
await A.click('[data-map="lot"]'); await A.evaluate(() => window.__game.mpHost()); const code = (await N(A)).code; check('host created a room', /^\d{4}$/.test(code || ''), code);
await B.evaluate(c => window.__game.mpJoin(c), code); await w(4000);
for (const [n, p] of [['host', A], ['guest', B]]) { const s = await N(p); check(`${n} sees two players`, s.roster.length === 2 && s.remotes.length === 1, JSON.stringify(s.roster)); }
await A.click('#start'); await w(9000);
check('guest joined the host session with its weather', await B.evaluate(() => document.getElementById('intro').hidden && window.__game.weather.id === 'snow'));
const x0 = (await N(A)).remotes[0]; await B.evaluate(() => window.__game.force({ on: true, thr: 0.5, brk: 0, steer: 0, hand: 0 })); await w(15000); const x1 = (await N(A)).remotes[0], bx = await B.evaluate(() => [window.__game.carObj().x, window.__game.carObj().y]);
check('host sees the guest driving', x1.visible && Math.hypot(x1.x - x0.x, x1.y - x0.y) > 4, JSON.stringify([x0, x1, bx]));
await B.evaluate(() => window.__game.force({ on: false })); await A.evaluate(() => window.__game.mpLeave()); await w(4000); check('guest is told when the host leaves', !(await N(B)).active); check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); await browser.close(); process.exit(fails ? 1 : 0);
