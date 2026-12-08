// Multiplayer: three players in one room over a local PeerJS signalling server (node peersrv on 127.0.0.1:9000).
import puppeteer from 'puppeteer-core';
let fails = 0; const check = (n, ok, info = '') => { console.log((ok ? 'OK   ' : 'FAIL ') + n + ' ' + info); if (!ok) fails++; };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const URL = 'http://127.0.0.1:8766/index.html?peerhost=127.0.0.1&peerport=9000';
const errs = [];
async function player(name, car) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: 900, height: 560 });
  page.on('pageerror', e => errs.push(name + ': ' + e.message));
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 180000 }); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 180000 });
  await page.evaluate(n => window.__game.mpName(n), name);
  if (car !== 'w210') { await page.evaluate(c => window.__game.selectCar(c), car); await page.waitForFunction(c => window.__game.carReady() && window.__game.car() === c, { timeout: 240000 }, car); }
  return page;
}
const w = ms => new Promise(r => setTimeout(r, ms));
const N = p => p.evaluate(() => window.__game.net());
const A = await player('Хост', 'w210'), B = await player('Игрок 2', 'camry'), C = await player('Игрок 3', 'huracan');
await A.click('[data-map="circuit"]'); await A.click('[data-mode="race"]');
await A.evaluate(() => window.__game.mpHost());
const code = (await N(A)).code; check('host created a room', /^\d{4}$/.test(code || ''), code);
check('mode label says friends', await A.evaluate(() => document.querySelector('[data-mode="race"]').textContent.includes('друзьями')));
await B.evaluate(c => window.__game.mpJoin(c), code); await C.evaluate(c => window.__game.mpJoin(c), code);
await w(2500);
for (const [n, p] of [['host', A], ['p2', B], ['p3', C]]) { const s = await N(p); check(`${n} sees three players`, s.roster.length === 3 && s.remotes.length === 2, JSON.stringify(s.roster.map(r => r.name + ':' + r.car))); }
check('wrong code is refused', await (async () => { const D = await player('Лишний', 'w210'); await D.evaluate(() => window.__game.mpJoin('0000').catch(() => {})); await w(9000); const t = await D.evaluate(() => document.getElementById('mpstatus').textContent); await D.close(); return /нет|не отвечает/.test(t) ? true : t; })());
await A.click('#start'); await w(1500);
for (const [n, p] of [['p2', B], ['p3', C]]) { const st = await p.evaluate(() => ({ map: window.__game.state.map ?? null, started: document.getElementById('intro').hidden, phase: window.__game.state.phase })); check(`${n} started the host's race`, st.started && st.phase === 'count', JSON.stringify(st)); }
await w(3500);
const grid = await A.evaluate(() => window.__game.net().remotes.map(r => ({ v: r.visible, x: r.x, y: r.y })));
check('host sees both cars on the grid', grid.every(r => r.v), JSON.stringify(grid));
const x0 = (await N(A)).remotes.find(r => r.name === 'Игрок 2').x;
await B.evaluate(() => window.__game.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 })); await w(3000);
const x1 = (await N(A)).remotes.find(r => r.name === 'Игрок 2').x, x1c = (await N(C)).remotes.find(r => r.name === 'Игрок 2').x;
const bx = await B.evaluate(() => window.__game.carObj().x);
check('host sees player 2 driving', Math.abs(x1 - x0) > 10, `${x0} -> ${x1}`);
check('player 3 sees player 2 too (relayed by host)', Math.abs(x1c - x0) > 10 && Math.abs(x1c - bx) < 8, `${x1c} vs real ${bx.toFixed(1)}`);
await C.evaluate(() => window.__game.command('hazard'));
let blinked = false; for (let i = 0; i < 10; i++) { await w(150); const r = (await N(A)).remotes.find(r => r.name === 'Игрок 3'); if (r.ind) blinked = true; }
check('player 3 hazard lights blink on the host screen', blinked);
await A.screenshot({ path: '/home/claude/chk/mp_host.jpg', type: 'jpeg', quality: 85 });
await B.evaluate(() => window.__game.force({ on: false }));
await B.evaluate(() => window.__game.mpFinish(95.5)); await w(1500);
check('finish time reaches host and player 3', (await N(A)).fins.includes(95.5) && (await N(C)).fins.includes(95.5), JSON.stringify([(await N(A)).fins, (await N(C)).fins]));
const rb = await B.evaluate(() => { const r = document.getElementById('resultbox'); return r.hidden ? null : r.innerText; });
check('player 2 gets a standings table', rb && /Победа|место/.test(rb) && rb.includes('Игрок 3'), JSON.stringify(rb));
await C.evaluate(() => window.__game.mpLeave()); await w(2000);
const h = await N(A); check('leaving player disappears for the host', h.roster.length === 2 && h.remotes.length === 1, JSON.stringify(h.roster.map(r => r.name)));
await A.evaluate(() => window.__game.mpLeave()); await w(2500);
check('guest is told when the host leaves', !(await N(B)).active);
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); await browser.close(); process.exit(fails ? 1 : 0);
