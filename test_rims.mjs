// Fitment test of the optional W210 wheels: mounting, arch clearance, brake clearance, rolling diameter, and that the geometry spins true.
import { RIMS, HUB, BRAKE, flange, fitment, faceZ, spokeDepth, rimGeometry, brakeGeometry } from './src/rims.js';
let fails = 0; const ok = (n, c, i = '') => { console.log((c ? 'OK   ' : 'FAIL ') + n + ' ' + i); if (!c) fails++; };
ok('hub: 5x112, centre bore 66.6', HUB.pcd === 112 && HUB.dia === 66.6);
for (const R of RIMS) for (const ax of [0, 1]) {
  const f = fitment(R.id, ax), nm = `${R.short} ${ax ? 'rear' : 'front'} ${R.J[ax]}Jx18 ET${R.et[ax]} ${R.tyre[ax].join('/')}`;
  ok(nm + ' does not stick out of the arch more than stock +3 mm', f.rimOut <= 3 && f.tyreOut <= 3, `rim ${f.rimOut.toFixed(1)}, tyre ${f.tyreOut.toFixed(1)} mm`);
  ok(nm + ' inner clearance used < 20 mm', f.rimIn < 20 && f.tyreIn < 20, `rim +${f.rimIn.toFixed(1)}, tyre +${f.tyreIn.toFixed(1)} mm`);
  ok(nm + ' rolling diameter within 2 %', Math.abs(f.dDia) / 645 < 0.02, f.dDia.toFixed(1) + ' mm');
  if (R.id === 'stock') continue;
  // the brakes are fixed to the hub: with a larger offset the rim moves inward past them
  const k = R.smallBrakes ? 0.86 : 1, barrel = R.id === 'base' ? 0.196 : 0.216, calOut = BRAKE.discZ + BRAKE.calHalf * (R.smallBrakes ? 0.85 : 1) + f.inward / 1000; let gap = 9; for (let r = BRAKE.calR[ax][0] * k; r <= BRAKE.calR[ax][1] * k; r += 0.002) gap = Math.min(gap, faceZ(R.id, f.half, r) - (R.id === 'base' ? 0.032 : spokeDepth(R.id, r)) - calOut);
  ok(nm + ' calliper to spoke gap >= 3 mm', gap >= 0.003, (gap * 1000).toFixed(1) + ' mm'); ok(nm + ' calliper to barrel gap >= 10 mm', barrel - BRAKE.calR[ax][1] * k - 0.006 >= 0.010, ((barrel - 0.006 - BRAKE.calR[ax][1] * k) * 1000).toFixed(0) + ' mm');
  const g = rimGeometry(R.id, f.half); let tri = 0, nan = 0, rmax = 0, cx = 0, cy = 0, n = 0;
  for (const k of ['face', 'lip', 'dark']) { const p = g[k].attributes.position; tri += p.count / 3; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (!Number.isFinite(x + y + p.getZ(i))) nan++; rmax = Math.max(rmax, Math.hypot(x, y)); if (k === 'face') { cx += x; cy += y; n++; } } }
  ok(nm + ' geometry finite, round, centred on the axle', !nan && rmax < 0.256 && Math.hypot(cx / n, cy / n) < 2e-4, `${tri} tris, balance ${(Math.hypot(cx / n, cy / n) * 1000).toFixed(3)} mm`);
}
ok('16-inch rim does NOT clear the 334 mm AMG brakes (so it comes with ordinary E-class ones)', 0.196 - BRAKE.calR[0][1] - 0.006 < 0.010);
console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
