// Optional wheels for the W210. Shapes are drawn here from scratch (no maker logos); sizes follow the real fitments of these two wheel types.
// Local frame of a wheel: +z = outboard, r = distance from the axle, metres.
import * as THREE from 'three';
import { sevenRim, sevenZ } from './seven220.js';
import { starFace, starMark, starZ } from './star220.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// J = rim width (in), et = offset (mm), tyre = [width, profile]; [front, rear]
export const RIMS = [
  { id: 'stock', name: 'Моноблок R18 (сток E 55)', short: 'Моноблок', J: [8, 9], et: [31, 35], tyre: [[235, 40], [265, 35]] },
  { id: 'base', name: 'Заводские R16, 8 отверстий (обычный W210)', short: 'Заводские R16', J: [7.5, 7.5], et: [41, 41], tyre: [[215, 55], [215, 55]], inch: 16, smallBrakes: true },
  { id: 'apollon', name: '«Аполлоны» R18, 5 лучей', short: 'Аполлоны', J: [8.5, 9], et: [38, 39], tyre: [[245, 40], [265, 35]] },
  { id: 'cromo', name: '«Крамадоры» R18, двойной луч, двухсоставные', short: 'Крамадоры', J: [8.5, 9.5], et: [38, 44], tyre: [[245, 40], [265, 35]] },
  { id: 'cromo5', name: '«Крамадоры» R18, тёмные 5 лучей, двухсоставные', short: 'Крамадоры тёмные', J: [8.5, 9.5], et: [38, 44], tyre: [[245, 40], [265, 35]] },
];
export const HUB = { pcd: 112, dia: 66.6 };
export const BRAKE = { discR: [0.167, 0.150], discZ: -0.004, discT: 0.030, calR: [[0.098, 0.186], [0.086, 0.168]], calHalf: 0.048 };
const FL = 0.254, HALF0 = 0.1285, TR = 0.336;   // rim flange radius (true 18-inch proportion to this tyre), half width, tyre radius

// how a rim sits compared with the stock one, mm: + = further out / further in
export function fitment(id, axle) {
  const S = RIMS[0], R = RIMS.find(r => r.id === id), dw = (R.J[axle] - S.J[axle]) * 25.4 / 2, de = R.et[axle] - S.et[axle];
  const dt = (R.tyre[axle][0] - S.tyre[axle][0]) / 2, dia = (t, q) => (q || 18) * 25.4 + 2 * t[0] * t[1] / 100;
  return { rimOut: dw - de, rimIn: dw + de, tyreOut: dt - de, tyreIn: dt + de, dDia: dia(R.tyre[axle], R.inch) - dia(S.tyre[axle]), inward: de, half: HALF0 + dw / 1000 };
}
// front surface of the spokes over the radius (dished towards the hub), and how thick they are
const two = id => id === 'cromo' || id === 'cromo5';
export const RIM_K = 0.325 / 0.336;   // the drawn wheels are in the scale of the W210 tyre, the E39 one is a little smaller
export const flange = id => id === 'hole7' || id === 'spoke7' ? 0.2285 : id === 'base' || id === 'r15' ? 0.2285 : 0.254;   // rim flange radius in the model's scale
export const faceZ = (id, half, r) => { if (id === 'hole7' || id === 'spoke7') return sevenZ(id, half, r / 0.2285, 1); if (id === 'r15') return half - 0.036 + 0.026 * Math.pow(Math.min(1, Math.max(0, (r - 0.05) / 0.155)), 1.5); if (id === 'base') return half - 0.013 - 0.010 * Math.pow(r / 0.2, 3); if (id === 'star5') return starZ(half, r); const t = Math.min(1, Math.max(0, (r - 0.05) / 0.19)); return two(id) ? half - 0.043 + 0.016 * t * t : half - 0.036 + 0.031 * Math.pow(t, 1.35); };
export const spokeDepth = (id, r) => (two(id) ? 0.026 : 0.031) - 0.006 * Math.min(1, r / 0.24);

const shade = (g, k) => { const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(k); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
const lathe = (pts, seg = 96, k = 1) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); g.rotateX(Math.PI / 2); return shade(clean(g), k); };   // profile (r, z)
const clean = g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') q.deleteAttribute(k); if (!q.attributes.color) shade(q, 1); return q; };
// quarter-circle fillet: extra half width near an end, radius R, x = distance from that end
const fil = (x, R) => x >= R ? 0 : R - Math.sqrt(Math.max(0, R * R - (R - x) * (R - x)));
// one spoke as a loft: rounded bevels, filleted into hub and rim, side walls darkened towards the back (contact shadow baked into vertex colour)
function spoke(id, half, ang, off, hw, r0, r1, { bev = 0.006, crown = 0.0015, groove = 0 } = {}) {
  const NR = 44, pos = [], col = [], idx = [], ca = Math.cos(ang), sa = Math.sin(ang); let row = 0;
  for (let i = 0; i <= NR; i++) {
    const u = i / NR, q = 0.5 - 0.5 * Math.cos(Math.PI * u), r = r0 + (r1 - r0) * (0.35 * u + 0.65 * q), [wl, wr] = hw(r), z = faceZ(id, half, r), d = spokeDepth(id, r), o = off(r);
    const P = (s, zz, k) => { pos.push(ca * r - sa * (o + s), sa * r + ca * (o + s), zz); col.push(k, k, k); }; const n0 = pos.length;
    P(-wl - 0.0015, z - d, 0.22); P(-wl - 0.0006, z - d * 0.55, 0.5); P(-wl, z - bev, 0.82);
    for (let k = 1; k <= 4; k++) { const a = k / 4 * Math.PI / 2; P(-wl + bev * (1 - Math.cos(a)), z - bev * (1 - Math.sin(a)), 0.9 + 0.1 * k / 4); }
    for (let k = 1; k < 8; k++) { const t = k / 8 * 2 - 1, w = t < 0 ? wl - bev : wr - bev; P(t * w, z + crown * (1 - t * t) - groove * Math.exp(-((t / 0.28) ** 2)), 1 - (groove ? 0.35 * Math.exp(-((t / 0.28) ** 2)) : 0)); }
    for (let k = 3; k >= 0; k--) { const a = k / 4 * Math.PI / 2; P(wr - bev * (1 - Math.cos(a)), z - bev * (1 - Math.sin(a)), 0.9 + 0.1 * k / 4); }
    P(wr + 0.0006, z - d * 0.55, 0.5); P(wr + 0.0015, z - d, 0.22); row = (pos.length - n0) / 3;
  }
  for (let i = 0; i < NR; i++) for (let k = 0; k < row - 1; k++) { const a = i * row + k, b = a + row; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return clean(g);
}
const cache = {};
// 16-inch factory disc: a smooth domed face with eight deep oval openings near the edge
function baseRim(h) {
  const F = flange('base'), face = [], lip = [], dark = [], z = r => faceZ('base', h, r), RO = 0.205, NH = 8, rc = 0.160, a = 0.0265, b = 0.0375, SEG = 40;
  const hole = (k, g) => { const A = k / NH * Math.PI * 2 + Math.PI / 8, pts = []; for (let i = 0; i < SEG; i++) { const t = i / SEG * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), rr = (a - g) * Math.sign(c) * Math.pow(Math.abs(c), 0.85), tt = (b - g) * Math.sign(s) * Math.pow(Math.abs(s), 0.9) * (1 + 0.10 * c); const x = rc + rr; pts.push([Math.cos(A) * x - Math.sin(A) * tt, Math.sin(A) * x + Math.cos(A) * tt]); } return pts; };
  const sh = new THREE.Shape(); sh.absarc(0, 0, RO, 0, Math.PI * 2, false); for (let k = 0; k < NH; k++) sh.holes.push(new THREE.Path(hole(k, 0).map(p => new THREE.Vector2(p[0], p[1])).reverse()));
  const g = new THREE.ShapeGeometry(sh, 96), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), dz = (z(r + 0.001) - z(r)) / 0.001, l = Math.hypot(dz, 1); p.setZ(i, z(r)); n.setXYZ(i, r ? -dz * x / r / l : 0, r ? -dz * y / r / l : 0, 1 / l); } face.push(clean(g));
  for (let k = 0; k < NH; k++) {   // rolled edge and tapering throat of every opening
    const loops = [[0, 0, 1], [0.0022, -0.0012, 0.95], [0.0042, -0.0045, 0.8], [0.0058, -0.012, 0.55], [0.0070, -0.030, 0.18]], pos = [], col = [], idx = [];
    loops.forEach(([g0, dz, sh0]) => hole(k, g0).forEach(q => { pos.push(q[0], q[1], z(Math.hypot(q[0], q[1])) + dz); col.push(sh0, sh0, sh0); })); for (let j = 0; j < loops.length - 1; j++) for (let i = 0; i < SEG; i++) { const A = j * SEG + i, B = j * SEG + (i + 1) % SEG; idx.push(A, B, A + SEG, B, B + SEG, A + SEG); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.setIndex(idx); q.computeVertexNormals(); face.push(clean(q)); }
  const zo = z(RO); face.push(lathe([[RO, zo], [RO + 0.003, zo - 0.0015], [RO + 0.0055, zo - 0.0055], [RO + 0.0075, zo - 0.007], [RO + 0.0105, zo + 0.002], [F - 0.008, h - 0.003], [F - 0.003, h - 0.0004], [F, h - 0.001], [F + 0.0005, h - 0.004], [F - 0.001, h - 0.010]], 128));
  dark.push(lathe([[F, -h], [F - 0.008, -h + 0.008], [F - 0.014, -h + 0.02], [0.196, -0.02], [0.196, 0.015], [0.203, h - 0.03]], 96, 0.7));
  for (let k = 0; k < 5; k++) { const A = k * Math.PI * 0.4 - Math.PI / 2, x = Math.cos(A) * HUB.pcd / 2000, y = Math.sin(A) * HUB.pcd / 2000, zz = z(0.056); const w = lathe([[0.0, zz + 0.0004], [0.0118, zz + 0.0004]], 24, 0.12); w.translate(x, y, 0); dark.push(w); const bt = new THREE.CylinderGeometry(0.0068, 0.0068, 0.004, 6).rotateX(Math.PI / 2); bt.translate(x, y, zz + 0.0012); lip.push(shade(clean(bt), 0.55)); const B = A + Math.PI / 5, s = lathe([[0, zz + 0.0004], [0.0036, zz + 0.0004]], 14, 0.1); s.translate(Math.cos(B) * 0.063, Math.sin(B) * 0.063, 0); dark.push(s); }
  return { face: mergeGeometries(face), lip: mergeGeometries(lip), dark: mergeGeometries(dark), capZ: z(0.02) + 0.001 };
}
// 16-inch factory wheel of an ordinary E39: fifteen slim straight spokes, a small flat hub, 5 x 120
function spoke15(h) {
  const F = flange('r15'), RE = 0.2065, face = [], lip = [], dark = [], z = r => faceZ('r15', h, r), wd = r => Math.tan(Math.PI / 15) * r;
  for (let k = 0; k < 15; k++) face.push(spoke('r15', h, k / 15 * Math.PI * 2 + Math.PI / 2, () => 0, r => { const w = 0.0088 + 0.0010 * (1 - (r - 0.08) / 0.12) + fil(RE - r, 0.010) + fil(Math.max(0, r - 0.081), 0.012), q = Math.min(wd(r), Math.max(0.002, w)); return [q, q]; }, 0.045, RE, { bev: 0.0045, crown: 0.0022 }));
  const zo = z(RE), zh = z(0.05); face.push(lathe([[RE - 0.004, zo - 0.020], [RE, zo - 0.0005], [RE + 0.004, zo + 0.0012], [RE + 0.009, zo + 0.003], [F - 0.007, h - 0.003], [F - 0.003, h - 0.0004], [F, h - 0.001], [F + 0.0005, h - 0.004], [F - 0.001, h - 0.010]], 128));
  face.push(lathe([[0, zh - 0.004], [0.031, zh - 0.004], [0.0325, zh + 0.003], [0.036, zh + 0.0045], [0.070, zh + 0.0040], [0.079, zh + 0.0015], [0.083, zh - 0.008]], 96)); face.push(lathe([[0.083, zh - 0.010], [0.078, zh - 0.036], [0.050, zh - 0.040]], 48, 0.35));
  dark.push(lathe([[F, -h], [F - 0.008, -h + 0.008], [F - 0.014, -h + 0.02], [0.196, -0.02], [0.196, 0.015], [0.203, h - 0.045]], 96, 0.7)); dark.push(lathe([[0, zh + 0.0052], [0.0285, zh + 0.0052], [0.0305, zh + 0.0030]], 48, 0.5));
  for (let k = 0; k < 5; k++) { const A = k * Math.PI * 0.4 - Math.PI / 2, x = Math.cos(A) * 0.060, y = Math.sin(A) * 0.060, w = lathe([[0, zh + 0.0046], [0.0118, zh + 0.0046]], 24, 0.12); w.translate(x, y, 0); dark.push(w); const b = new THREE.CylinderGeometry(0.0068, 0.0068, 0.004, 6).rotateX(Math.PI / 2); b.translate(x, y, zh + 0.0060); lip.push(shade(clean(b), 0.55)); }
  return { face: mergeGeometries(face), lip: mergeGeometries(lip), dark: mergeGeometries(dark), capZ: zh };
}
export function rimGeometry(id, half) {
  const key = id + half.toFixed(4); if (cache[key]) return cache[key];
  const h = half, T2 = two(id), face = [], lip = [], dark = [], A = k => k * Math.PI * 0.4 + Math.PI / 2, wedge = r => Math.tan(Math.PI / 5) * r;   // wedge: half the room one fifth of the wheel has at radius r
  const zh = faceZ(id, h, 0.05), RE = T2 ? 0.226 : 0.2475;
  if (id === 'hole7' || id === 'spoke7') { const q = sevenRim(id, h, flange(id), { lathe, shade, clean }); return cache[key] = { face: mergeGeometries(q.face), lip: mergeGeometries(q.lip), dark: mergeGeometries(q.dark), capZ: q.capZ }; } if (id === 'base') return cache[key] = baseRim(h); if (id === 'r15') return cache[key] = spoke15(h);
  // barrel (dark inside, drop centre), outer lip
  dark.push(lathe([[FL, -h], [0.246, -h + 0.007], [0.241, -h + 0.018], [0.234, -h + 0.028], ...(id === 'star5' ? [[0.228, -h + 0.032]] : [[0.216, -0.02], [0.216, 0.012], [0.226, h - 0.060], [0.229, h - 0.040]])], 96, 0.8));
  if (T2) lip.push(lathe([[0.222, h - 0.0345], [0.2285, h - 0.0345], [0.2315, h - 0.032], [0.2335, h - 0.026], [0.238, h - 0.010], [0.2415, h - 0.0055], [0.246, h - 0.004], [FL - 0.003, h - 0.0005], [FL, h - 0.001], [FL + 0.0005, h - 0.004], [FL - 0.001, h - 0.010]], 128));
  else if (id === 'star5') face.push(lathe([[0.2385, h - 0.0022], [0.2402, h - 0.0012], [0.2430, h - 0.0008], [FL - 0.0025, h - 0.0008], [FL - 0.0005, h - 0.0016], [FL + 0.0005, h - 0.004], [FL - 0.001, h - 0.010]], 128));
  else face.push(lathe([[0.226, h - 0.066], [0.2330, h - 0.046], [0.2380, h - 0.028], [0.2410, h - 0.014], [0.2435, h - 0.0080], [0.2470, h - 0.0050], [FL - 0.003, h - 0.0005], [FL, h - 0.001], [FL + 0.0005, h - 0.004], [FL - 0.001, h - 0.010]], 128));
  const single = (base, tip, rh, rFil) => r => { const w = tip + (base - tip) * Math.pow(Math.max(0, (RE - r) / (RE - 0.06)), 1.0) + fil(RE - r, rFil) * 1.0; const lim = wedge(r); const near = Math.max(0, w + fil(Math.max(0, r - rh), 0.020)); return [Math.min(lim, near), Math.min(lim, near)]; };
  if (id === 'apollon') for (let k = 0; k < 5; k++) face.push(spoke(id, h, A(k), () => 0, single(0.0415, 0.0235, 0.050, 0.024), 0.030, RE, { bev: 0.0085, crown: 0.0035 }));
  else if (id === 'star5') { face.push(starFace(h)); dark.push(starMark(h)); face.push(lathe([[0.2385, h - 0.0022], [0.2372, h - 0.0042], [0.2362, h - 0.0090]], 128, 0.95)); face.push(lathe([[0.2362, h - 0.0090], [0.2335, h - 0.026], [0.2300, h - 0.050]], 128, 0.66)); face.push(lathe([[0.2300, h - 0.050], [0.2240, h - 0.080], [0.2180, 0.012], [0.2165, -0.020], [0.2280, -h + 0.034]], 96, 0.40)); }
  else if (id === 'cromo5') for (let k = 0; k < 5; k++) face.push(spoke(id, h, A(k), () => 0, single(0.036, 0.0185, 0.052, 0.012), 0.030, RE, { bev: 0.004, crown: 0.001, groove: 0.0035 }));
  else for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
    // twin spoke: the pair shares a wide root, a slot opens between them from r = 0.098 and both flare into the rim
    const c = r => 0.0175 + 0.0150 * Math.max(0, Math.min(1, (r - 0.06) / 0.166)), slot = r => r < 0.086 ? 0 : 0.0050 + 0.0100 * Math.min(1, (r - 0.086) / 0.13) - fil(r - 0.086, 0.0050) - fil(RE - r, 0.007) * 0.8;
    face.push(spoke(id, h, A(k), r => s * c(r), r => { const inner = c(r) - Math.max(0, slot(r)), outer = Math.min(wedge(r) - c(r), 0.0118 + 0.006 * Math.max(0, (0.12 - r) / 0.06) + fil(RE - r, 0.012) + fil(Math.max(0, r - 0.058), 0.018)); return s > 0 ? [Math.max(0.004, inner), Math.max(0.002, outer)] : [Math.max(0.002, outer), Math.max(0.004, inner)]; }, 0.030, RE, { bev: 0.0036, crown: 0.0012 }));
  }
  if (id === 'star5') {   // 75 mm cap: grey field, raised bright star and ring; five small threaded holes between the bolts
    const zc = faceZ(id, h, 0.034); lip.push(lathe([[0.0390, zc - 0.0004], [0.0384, zc + 0.0026], [0.0368, zc + 0.0034], [0.0352, zc + 0.0026]], 64)); dark.push(lathe([[0.0398, zc + 0.0003], [0.0386, zc + 0.0003]], 64, 0.3)); dark.push(lathe([[0, zc + 0.0022], [0.0356, zc + 0.0020]], 64, 3.2));
    for (let q = 0; q < 3; q++) for (const s of [-1, 1]) { const a = q * Math.PI * 2 / 3 + Math.PI / 2, b = a + s * Math.PI / 3, e = new THREE.BufferGeometry(), T = [Math.cos(a) * 0.0346, Math.sin(a) * 0.0346, zc + 0.0026], O = [0, 0, zc + 0.0050], B = [Math.cos(b) * 0.0052, Math.sin(b) * 0.0052, zc + 0.0026]; e.setAttribute('position', new THREE.Float32BufferAttribute(s > 0 ? [...O, ...T, ...B] : [...O, ...B, ...T], 3)); e.computeVertexNormals(); lip.push(clean(e)); }
    for (let k = 0; k < 5; k++) { const a = A(k) + Math.PI / 5, q = new THREE.CircleGeometry(0.0033, 20); q.translate(Math.cos(a) * 0.0641, Math.sin(a) * 0.0641, faceZ(id, h, 0.0641) + 0.0004); dark.push(shade(clean(q), 0.1)); } }
  // hub: dished centre with the bore, back of the hub
  if (id !== 'star5') face.push(lathe([[0.0, zh - 0.006], [0.0315, zh - 0.006], [0.0325, zh + 0.0002], [0.0345, zh + 0.0022], [0.046, zh + 0.0016]])); face.push(lathe([[0.070, zh - 0.018], [0.072, zh - 0.036], [0.050, zh - 0.040]], 48, 0.35));
  if (T2) {
    const zr = h - 0.0335; face.push(lathe([[0.2105, zr - 0.016], [0.2110, zr - 0.002], [0.2125, zr], [0.2285, zr], [0.2300, zr - 0.002]], 128, 0.92));
    for (let k = 0; k < 20; k++) { const a = (k + 0.5) / 20 * Math.PI * 2, x = Math.cos(a) * 0.2205, y = Math.sin(a) * 0.2205; const b = new THREE.CylinderGeometry(0.0040, 0.0043, 0.0055, 16).rotateX(Math.PI / 2); b.translate(x, y, zr + 0.0028); lip.push(clean(b)); const hx = new THREE.CircleGeometry(0.0022, 6); hx.translate(x, y, zr + 0.0057); dark.push(shade(clean(hx), 0.25)); }
  }
  // wheel bolts sunk into the spokes' roots on the 5 x 112 circle, valve, bore for the cap
  for (let k = 0; k < 5; k++) { const a = A(k) + (id === 'star5' ? 0 : Math.PI / 5), x = Math.cos(a) * HUB.pcd / 2000, y = Math.sin(a) * HUB.pcd / 2000, z = faceZ(id, h, 0.056) + (id === 'star5' ? 0.0008 : 0);
    if (id === 'star5') { const X = x * 1.03, Y = y * 1.03, put = (g, to) => { g.translate(X, Y, 0); to.push(g); }; put(lathe([[0, z - 0.0003], [0.0143, z - 0.0003]], 32, 0.08), dark); put(lathe([[0.0142, z - 0.0004], [0.0148, z + 0.0002], [0.0156, z - 0.0006]], 32, 0.8), face); const b = new THREE.CylinderGeometry(0.0074, 0.0088, 0.0014, 6).rotateX(Math.PI / 2); b.translate(0, 0, z + 0.0002); put(shade(clean(b), 1.7), dark); continue; }
    const w = lathe([[0.0085, z - 0.002], [0.0125, z + 0.0032]], 24, 0.16); w.translate(x, y, 0); dark.push(w); const f = lathe([[0.0, z + 0.0002], [0.009, z + 0.0002]], 24, 0.10); f.translate(x, y, 0); dark.push(f);
    const b = new THREE.CylinderGeometry(0.0066, 0.0066, 0.006, 6).rotateX(Math.PI / 2); b.translate(x, y, z + 0.001); lip.push(shade(clean(b), 0.7)); }
  const va = id === 'star5' ? Math.PI * 1.1 : A(0) + Math.PI / 5, valve = new THREE.CylinderGeometry(0.0026, 0.0036, 0.028, 10).rotateX(Math.PI / 2); valve.translate(Math.cos(va) * 0.214, Math.sin(va) * 0.214, h - 0.05); dark.push(shade(clean(valve), 0.3));
  return cache[key] = { face: mergeGeometries(face), lip: mergeGeometries(lip), dark: mergeGeometries(dark), capZ: zh };
}
// tyre with real low-profile shape: tread with grooves in the texture, shoulder, sidewall with raised size marking, rim protector
export function tyreGeometry(half, FL = 0.254) {
  const w = half + 0.004, side = []; const N = 14;
  const prof = [[FL - 0.012, -w + 0.016], [FL + 0.002, -w + 0.006], [FL + 0.010, -w + 0.001], [0.290, -w - 0.002], [0.312, -w + 0.001], [0.324, -w + 0.007], [0.3315, -w + 0.017], [TR - 0.0012, -w + 0.028], [TR, 0], [TR - 0.0012, w - 0.028], [0.3315, w - 0.017], [0.324, w - 0.007], [0.312, w - 0.001], [0.290, w + 0.002], [FL + 0.010, w - 0.001], [FL + 0.002, w - 0.006], [FL - 0.012, w - 0.016]];
  const seg = 128, pos = [], uvS = [], idxS = [], idxT = [], row = prof.length;
  for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2; prof.forEach(([r, z], k) => { pos.push(Math.cos(a) * r, Math.sin(a) * r, z); uvS.push(k >= 7 && k <= 9 ? j / seg * 26 : 0.5 + 0.5 * Math.cos(a) * r / TR * (z < 0 ? -1 : 1), k >= 7 && k <= 9 ? (z / w + 1) / 2 : 0.5 + 0.5 * Math.sin(a) * r / TR); }); }
  for (let j = 0; j < seg; j++) for (let k = 0; k < row - 1; k++) { const a = j * row + k, b = a + row, L = k >= 7 && k < 9 ? idxT : idxS; L.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvS, 2)); g.setIndex([...idxS, ...idxT]); g.addGroup(0, idxS.length, 0); g.addGroup(idxS.length, idxT.length, 1); g.computeVertexNormals(); return g;
}
export function tyreMaterials(size, inch = 18) {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, N, N); const C = N / 2, px = r => r / TR * C;
  for (const [r, w, col] of [[0.262, 5, '#101113'], [0.272, 2, '#2a2b2e'], [0.3135, 2, '#2b2c2f'], [0.321, 6, '#111214']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(C, C, px(r), 0, 7); g.stroke(); }
  g.strokeStyle = '#242528'; g.lineWidth = 1.5; for (let k = 0; k < 260; k++) { const a = k / 260 * Math.PI * 2; g.beginPath(); g.moveTo(C + Math.cos(a) * px(0.3145), C + Math.sin(a) * px(0.3145)); g.lineTo(C + Math.cos(a + 0.012) * px(0.3195), C + Math.sin(a + 0.012) * px(0.3195)); g.stroke(); }
  const arc = (txt, r, a0, f, col) => { g.font = f; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; const ws = [...txt].map(q => g.measureText(q).width + 2.5), tot = ws.reduce((p, q) => p + q, 0); let a = a0 - tot / 2 / px(r); [...txt].forEach((q, i) => { a += ws[i] / 2 / px(r); g.save(); g.translate(C + Math.cos(a) * px(r), C + Math.sin(a) * px(r)); g.rotate(a + Math.PI / 2); g.fillText(q, 0, 0); g.restore(); a += ws[i] / 2 / px(r); }); };
  const t = `${size[0]}/${size[1]} ${inch === 18 ? 'ZR18' : 'R' + inch}`; for (const a of [-Math.PI / 2, Math.PI / 2]) arc(t + '  95Y', 0.293, a, 'bold 40px Arial', '#4a4c50'); for (const a of [0, Math.PI]) arc('SPORT  RADIAL', 0.293, a, 'bold 34px Arial', '#3c3e42');
  const mk = (cv, rep) => { const q = new THREE.CanvasTexture(cv); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; if (rep) q.wrapS = THREE.RepeatWrapping; return q; };
  const d = document.createElement('canvas'); d.width = 128; d.height = 256; const h = d.getContext('2d'); h.fillStyle = '#202123'; h.fillRect(0, 0, 128, 256); h.fillStyle = '#08090a'; for (const y of [58, 104, 146, 190]) h.fillRect(0, y, 128, 9); h.strokeStyle = '#08090a'; h.lineWidth = 5; for (const [x0, y0, x1, y1] of [[10, 0, 50, 56], [74, 0, 114, 56], [20, 256, 60, 200], [84, 256, 124, 200], [30, 70, 60, 102], [94, 70, 124, 102], [30, 188, 60, 156], [94, 188, 124, 156]]) { h.beginPath(); h.moveTo(x0, y0); h.lineTo(x1, y1); h.stroke(); }
  return [new THREE.MeshStandardMaterial({ map: mk(c), roughness: 0.82, envMapIntensity: 0.5, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ map: mk(d, true), roughness: 0.93, envMapIntensity: 0.4, side: THREE.DoubleSide })];
}
// brake disc (turns, ventilated and drilled) and four-piston style calliper with pads (fixed to the hub carrier)
export function brakeGeometry(axle, small = false) {   // small: brakes of an ordinary E-class, the 334 mm AMG ones do not fit inside a 16-inch rim
  const k0 = small ? 0.86 : 1, Rr = BRAKE.discR[axle] * k0, z = BRAKE.discZ, t = BRAKE.discT / 2, [c0, c1] = BRAKE.calR[axle].map(q => q * k0), H = BRAKE.calHalf * (small ? 0.85 : 1), ri = 0.090;
  const uvd = g => { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = 0.5 + p.getX(i) / Rr / 2; uv[i * 2 + 1] = 0.5 + p.getY(i) / Rr / 2; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
  const front = uvd(new THREE.RingGeometry(ri, Rr, 72, 1).translate(0, 0, z + t));
  const edge = mergeGeometries([lathe([[Rr, z + t], [Rr, z + 0.004], [Rr - 0.006, z + 0.004], [Rr - 0.006, z - 0.004], [Rr, z - 0.004], [Rr, z - t], [ri, z - t]], 72, 0.8), lathe([[0, 0.030], [0.066, 0.030], [0.071, 0.026], [0.074, z + t], [ri + 0.002, z + t + 0.0005]], 48, 0.45)]);
  const sh = new THREE.Shape(), a = 0.42, ch = 0.012; sh.moveTo(Math.cos(-a) * c0, Math.sin(-a) * c0); sh.lineTo(Math.cos(-a) * (c1 - ch), Math.sin(-a) * (c1 - ch)); sh.absarc(0, 0, c1, -a + 0.07, a - 0.07, false); sh.lineTo(Math.cos(a) * (c1 - ch), Math.sin(a) * (c1 - ch)); sh.lineTo(Math.cos(a) * c0, Math.sin(a) * c0); sh.absarc(0, 0, c0, a, -a, true);
  const cal = clean(new THREE.ExtrudeGeometry(sh, { depth: 2 * H - 0.016, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.008, bevelSegments: 5, curveSegments: 20 })); cal.translate(0, 0, z - H + 0.008); const parts = [cal];
  for (const q of [-0.22, 0.22]) { const rr = (c0 + c1) / 2; const b = new THREE.CylinderGeometry(0.017, 0.018, 0.004, 28).rotateX(Math.PI / 2); b.translate(Math.cos(q) * rr, Math.sin(q) * rr, z + H + 0.001); parts.push(shade(clean(b), 0.8)); const pin = new THREE.CylinderGeometry(0.004, 0.004, 0.006, 8).rotateX(Math.PI / 2); pin.translate(Math.cos(q * 1.7) * (c1 - 0.013), Math.sin(q * 1.7) * (c1 - 0.013), z + H + 0.002); parts.push(shade(clean(pin), 0.4)); }
  return { front, edge, cal: mergeGeometries(parts) };
}
export function discTexture() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), C = N / 2; g.fillStyle = '#767a7e'; g.fillRect(0, 0, N, N);
  for (let r = 60; r < C; r += 1) { const v = 104 + Math.random() * 34 + 8 * Math.sin(r * 0.35); g.strokeStyle = `rgb(${v},${v + 2},${v + 5})`; g.lineWidth = 1.4; g.beginPath(); g.arc(C, C, r, 0, 7); g.stroke(); }
  g.strokeStyle = '#4b4e52'; g.lineWidth = 7; g.beginPath(); g.arc(C, C, C - 3, 0, 7); g.stroke();
  for (let k = 0; k < 24; k++) for (let j = 0; j < 3; j++) { const a = (k + j * 0.36) / 24 * Math.PI * 2, r = C * (0.66 + j * 0.12); g.fillStyle = '#1c1d1f'; g.beginPath(); g.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, 5.2, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
