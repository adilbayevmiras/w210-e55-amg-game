// Random players: "Поехали" puts everybody into an open room by itself. Needs the local signalling server (node peersrv/srv.cjs on 9000 and python3 -m http.server 8767, without a CSP).
import puppeteer from 'puppeteer-core';
let fails = 0; const check = (n, ok, info = '') => { console.log((ok ? 'OK   ' : 'FAIL ') + n + ' ' + info); if (!ok) fails++; };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebRtcHideLocalIpsWithMdns', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const errs = [], w = ms => new Promise(r => setTimeout(r, ms)), N = p => p.evaluate(() => ({ ...__game.net(), o: __game.online() }));
async function player(name, hz = 60) {
  const ctx = await browser.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 400, height: 240 }); p.on('pageerror', e => errs.push(name + ': ' + e.message));
  await p.goto('http://127.0.0.1:8767/index.html?peerhost=127.0.0.1&peerport=9000', { waitUntil: 'domcontentloaded', timeout: 180000 }); await p.waitForFunction(() => window.__game?.state.loaded, { timeout: 180000 });
  await p.evaluate(n => { __game.mpName(n); __game.noDraw(true); document.querySelector('[data-q=low]').click(); document.querySelector('[data-map="astana"]').click(); document.querySelector('[data-mode="free"]').click(); }, name); return p;
}
const until = async (p, f, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await N(p); if (f(s)) return s; await w(400); } return await N(p); };
const A = await player('Первый'); await A.evaluate(() => { __game.goOnline(true); document.getElementById('start').click(); });
let a = await until(A, s => s.o.pub); check('the first one opens a room', a.o.pub && a.isHost && a.code === 'pub1', a.code);
await A.evaluate(() => __game.teleport(8, -1840, 2.6)); await w(1500);
const B = await player('Второй'); await B.evaluate(() => { __game.goOnline(true); document.getElementById('start').click(); });
let b = await until(B, s => s.o.pub && s.remotes.some(r => r.visible)); check('the second one is taken in without a code', b.code === 'pub1' && !b.isHost && b.roster.length === 2, b.code);
const pos = async p => p.evaluate(() => { const s = __game.state; return [s.x, s.y]; }); let pa = await pos(A), pb = await pos(B), d = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]); check('and is put next to him, not on top', d > 5 && d < 90, d.toFixed(1) + ' m');
a = await until(A, s => s.remotes.some(r => r.visible)); check('both see each other', a.remotes.some(r => r.visible && r.name === 'Второй'));
await A.evaluate(() => { __game.noDraw(false); __game.manual(true); const e = __game.net(); }); await w(1500); await A.evaluate(() => { __game.noDraw(false); }); await A.evaluate(() => __game.manual(false)); await w(4000); await A.screenshot({ path: '/tmp/online.jpg', type: 'jpeg' }).catch(() => {});
await A.browserContext().close(); await w(1500);
b = await until(B, s => s.o.pub && s.isHost, 60000);
check('when the host leaves the other one keeps the room open himself', b.isHost && b.code === 'pub1', String(b.code));
check('the drive goes on', await B.evaluate(() => __game.state.started && document.getElementById('intro').hidden));
await B.evaluate(() => __game.goOnline(false)); await w(1500); b = await N(B); check('"Один" leaves the room', !b.active);
check('no page errors', !errs.length, errs.join('; ').slice(0, 400)); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); await browser.close(); process.exit(fails ? 1 : 0);
