// Astana city map: default map, spawn on a road, driving, building / tree collisions, the river, tour mode, night,
// minimap, quality presets and landmark geometry sanity.
import puppeteer from 'puppeteer-core';
let fails = 0; const check = (n, ok, info = '') => { console.log((ok ? 'OK   ' : 'FAIL ') + n + ' ' + info); if (!ok) fails++; };
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); await page.setViewport({ width: 800, height: 450 });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_BLOCKED|net::|peerjs/.test(m.text())) errs.push('console: ' + m.text()); });
await page.goto('http://127.0.0.1:8766/index.html'); await page.waitForFunction(() => window.__game?.state.loaded, { timeout: 180000 });
const G = (f, ...a) => page.evaluate(f, ...a); const st = () => G(() => window.__game.state);
let s = await st(); check('first visit opens Astana', s.map === 'astana', s.map);
check('Astana tile is shown in the menu', await G(() => !!document.querySelector('[data-map="astana"].sel')));
await page.click('#start'); await new Promise(r => setTimeout(r, 1500));
const c = await G(() => window.__game.city());
check('city generated (buildings, trees, lamps, colliders)', c.buildings > 2000 && c.trees > 3000 && c.lamps > 800 && c.colliders > 8000, JSON.stringify(c));
// spawn: all four wheels on asphalt
s = await G(() => { window.__game.fast(0.3); return window.__game.state; });
const mu = await G(() => window.__game.mu ? window.__game.mu() : null);
check('spawn is on the road', mu ? mu.every(m => m === 1) : true, JSON.stringify(mu));
await G(() => { window.__game.trafficMode('off'); return 1; });
// drive up Mangilik El: full throttle 6 s
const p0 = { x: s.x, y: s.y };
s = await G(() => { const g = window.__game; g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); g.fast(6); return g.state; });
check('drives up the avenue (>90 km/h, >80 m)', s.kmh > 90 && Math.hypot(s.x - p0.x, s.y - p0.y) > 80, `kmh=${s.kmh.toFixed(0)} d=${Math.hypot(s.x - p0.x, s.y - p0.y).toFixed(0)}`);
// arch: the car fits through the main opening (6.6 m) along the avenue
s = await G(() => { const g = window.__game, A = g.trk().landmarks.arch; const h = A.yaw; g.teleport(A.p[0] - Math.cos(h) * 40, A.p[1] - Math.sin(h) * 40, h); g.force({ on: true, thr: 0.6, brk: 0, steer: 0, hand: 0 }); g.fast(8); const s = g.state; return { ...s, along: (s.x - A.p[0]) * Math.cos(h) + (s.y - A.p[1]) * Math.sin(h) }; });
check('drives through the arch passage', s.along > 20 && s.kmh > 25, `past the arch by ${s.along.toFixed(0)} m, kmh=${s.kmh.toFixed(0)}`);
// collision: drive into the Pyramid at 60 km/h from the east
s = await G(() => { const g = window.__game; g.teleport(2440, 336, Math.PI); g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); g.fast(7); return g.state; });
check('Pyramid stops the car (no driving through)', s.x > 2351 + 30, `x=${s.x.toFixed(1)} kmh=${s.kmh.toFixed(0)}`);
// collision with generated buildings: straight at the nearest long wall of five different houses
const hits = await G(() => { const g = window.__game; g.setup('astana', 'free'); g.trafficMode('off'); const T = g.trk(), out = [], In = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; }; const H = T.hs.filter(b => b.A > 600 && b.lo < 1 && b.k === 0);
  for (let k = 0; k < 6; k++) { const b = H[k * 190 + 40], P = b.rings[0]; let L = 0, e = 0; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); if (l > L) { L = l; e = i; } } const p = P[e], q = P[(e + 1) % P.length], nx = (q[1] - p[1]) / L, ny = -(q[0] - p[0]) / L; g.teleport((p[0] + q[0]) / 2 + nx * 9, (p[1] + q[1]) / 2 + ny * 9, Math.atan2(-ny, -nx)); g.force({ on: true, thr: 1, brk: 0, steer: 0, hand: 0 }); g.fast(4); const s = g.state; out.push(In(P, s.x, s.y) ? -1 : 1); } return out; });
check('houses are solid (a car driven at the wall stays outside)', hits.every(d => d > 0.5), hits.map(d => d.toFixed(1)).join(' '));
// traffic keeps to the streets, moves, does not pile up; a kerb is felt
const tf = await G(() => { const g = window.__game; g.setup('astana', 'free'); g.trafficMode('dense'); g.force({ on: true, thr: 0, brk: 1, steer: 0, hand: 0 }); g.fast(25); const T = g.traffic(), k = g.trk(); let off = 0, hit = 0; T.cars.forEach((a, i) => { if (!k.onStreet(a.x, a.y, 1.5)) off++; T.cars.forEach((b, j) => { if (j > i && Math.hypot(a.x - b.x, a.y - b.y) < 2.3) hit++; }); }); const r = { n: T.cars.length, go: T.cars.filter(c => c.v > 1).length, off, hit }; g.trafficMode('off'); return r; });
check('traffic drives in its lanes', tf.n > 25 && tf.go > tf.n * 0.35 && tf.off <= 2 && tf.hit <= 1, JSON.stringify(tf));
// every season and weather draws without errors, no house stands on a road
await G(() => { const g = window.__game; for (const q of ['autumn', 'winter', 'spring', 'summer']) { g.season(q); g.fr && g.fr(); } });
const onRoad = await G(() => { const T = window.__game.trk(), In = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; }; const S = new Set(); for (const p of T.roadPts) for (const b of T.hs) if (b.lo < 3 && b.k !== 6 && Math.abs(p.x - b.x) < 60 && Math.abs(p.y - b.y) < 60 && In(b.rings[0], p.x, p.y)) S.add([Math.round(b.x), Math.round(b.y)].join('/')); return [...S]; });
check('no house on a carriageway', onRoad.length === 0, onRoad.length + ' ' + onRoad.slice(0, 12).join(' '));
// river: drive off the embankment where there is no railing... teleport into the water instead
s = await G(() => { const g = window.__game; const R = g.trk().riverC, c = R[Math.floor(R.length / 2)]; g.teleport(c.x, c.y, 0); g.force({ on: true, thr: 0, brk: 0, steer: 0, hand: 0 }); g.fast(1.5); return g.state; });
check('falling into the Esil respawns the car on a road', !(await G(() => window.__game.isWater())), `x=${s.x.toFixed(0)} y=${s.y.toFixed(0)}`);
// embankment railing holds the car
s = await G(() => { const g = window.__game, t = g.trk(); let k = Math.floor(t.bankL.length * 0.3); while (t.contact(t.bankL[k][0], t.bankL[k][1], 1) === null) k++; const c = t.riverC[k], b = t.bankL[k], nx = b[0] - c.x, ny = b[1] - c.y, l = Math.hypot(nx, ny); g.teleport(b[0] + nx / l * 25, b[1] + ny / l * 25, Math.atan2(-ny, -nx)); g.force({ on: true, thr: 0.7, brk: 0, steer: 0, hand: 0 }); g.fast(5); return { ...g.state, w: g.isWater() }; });
check('embankment railing keeps the car out of the river', !s.w, `y=${s.y.toFixed(0)}`);
// landmark cards and tour
await G(() => window.__game.setup('astana', 'tour'));
const order = ['arch', 'baiterek', 'akorda', 'pyramid', 'kazakhEli', 'mosque', 'khanShatyr', 'nurAlem'];
const P = { arch: [-30, -1790], baiterek: [90, 905], akorda: [1000, 680], pyramid: [2450, 336], kazakhEli: [2780, 330], mosque: [2840, 620], khanShatyr: [-1680, 1320], nurAlem: [-800, -3360] };
const tq0 = Date.now();
for (const [n, k] of order.entries()) { await G(([x, y]) => { const g = window.__game; g.teleport(x, y, 0); g.force({ on: true, thr: 0, brk: 1, steer: 0, hand: 0 }); g.fast(0.3); }, P[k]); const t1 = Date.now(); while (Date.now() - t1 < 8000 && (await G(() => window.__game.city().tour.i)) <= n) await new Promise(r => setTimeout(r, 200)); }
await new Promise(r => setTimeout(r, 600));
console.log('tour teleports ms', Date.now() - tq0); const ct = await G(() => window.__game.city());
check('tour visits all 8 landmarks in order', ct.tour.done && ct.tour.i === 8, JSON.stringify(ct.tour));
check('tour result shown', await G(() => !document.getElementById('resultbox').hidden && document.getElementById('resultbox').textContent.includes('Экскурсия')));
check('landmark cards were triggered', ct.seen.length >= 8, ct.seen.join(','));
// night, minimap, quality presets
await G(() => { window.__game.command('night'); }); await new Promise(r => setTimeout(r, 1500));
s = await st(); check('night mode', s.night);
await G(() => window.__game.command('night'));
for (const q of ['ultra', 'medium', 'high']) { await G(q => window.__game.quality(q), q); await new Promise(r => setTimeout(r, 1200)); }
check('minimap drawn', await G(() => { const c = document.getElementById('minimap'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n > 3000; }));
const stats = await G(() => window.__game.city());
check('draw calls bounded', stats.calls < 680, `calls=${stats.calls} tris=${stats.tris}`);
check('no page errors', errs.length === 0, JSON.stringify(errs.slice(0, 5)));
await browser.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
