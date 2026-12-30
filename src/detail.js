// Camry XV80, Maybach, Tucson, Land Cruiser 300 and X7: what the W210 has, made for each of them from its own geometry - opening doors and boot, bumpers that come off,
// live clusters and centre screens, tandem wipers, fog lamps, plates. The Camry model has no cabin at all: its interior is built here.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { attachCabin, clearCabin } from './cabin.js';
import { SCREENS } from './screens.js';
import { buildS500 } from './s500cab.js';
import { buildDialsM5, touchM5 } from './m5.js';

const near = (a, b, e) => Math.abs(a - b) < e;
// everything in the car frame, metres: x forward, y up, z right
export const DETAIL = {
  camry: {
    plate: '808 KZT', plateY: [0.30, 0.74], ex: [-2.45, 0.55], bootLid: 1.15,
    cab: { zlo: 0.80, z0: 0.775, z1: 0.565, belt: 0.93, y0: 0.20, y1: 1.418, rear: [-1.98, 1.05, 2.3] },
    glass: { mesh: /^Object_40$/, isl: b => b.lo[0] > 0.2 && b.hi[0] < 1.15 && b.hi[2] - b.lo[2] > 1.2 },
    // 650 mm driver's and 500 mm passenger's blade, both swing the same way
    arms: [{ z: -0.60, r1: 0.735, blade: 0.645 }, { z: 0.045, r1: 0.630, blade: 0.495 }],
    oldWipers: b => b.lo[0] > 1.045 && b.hi[0] < 1.215 && b.lo[1] > 0.915 && b.hi[1] < 0.995 && b.hi[2] - b.lo[2] < 0.75 && b.n < 400,
    doors: {
      LF: { p: [0.93, 0.7, -0.88], in: b => b.lo[0] > -0.37 && b.hi[0] < 1.0 && b.hi[2] < -0.55 && b.lo[1] > 0.24 && b.hi[1] < 1.40 }, RF: { p: [0.93, 0.7, 0.88], in: b => b.lo[0] > -0.37 && b.hi[0] < 1.0 && b.lo[2] > 0.55 && b.lo[1] > 0.24 && b.hi[1] < 1.40 },
      LR: { p: [-0.28, 0.7, -0.88], in: b => b.lo[0] > -1.345 && b.hi[0] < -0.20 && b.hi[2] < -0.55 && b.lo[1] > 0.24 && b.hi[1] < 1.40 }, RR: { p: [-0.28, 0.7, 0.88], in: b => b.lo[0] > -1.345 && b.hi[0] < -0.20 && b.lo[2] > 0.55 && b.lo[1] > 0.24 && b.hi[1] < 1.40 },
    },
    trunk: { p: [-1.97, 1.08, 0], in: b => b.hi[0] < -1.90 && b.lo[0] > -2.47 && b.lo[1] > 0.60 && b.hi[1] < 1.115 && Math.max(-b.lo[2], b.hi[2]) < 0.695 && !(Math.min(Math.abs(b.lo[2]), Math.abs(b.hi[2])) > 0.52 && b.n > 200 && b.lo[0] < -2.2 && b.hi[0] > -1.96) },
    boot: { x: [-2.34, -1.38], y: [0.42, 0.94], z: 0.50 },
    bumpF: b => b.lo[0] > 1.55 && b.hi[1] < 0.745 && b.lo[1] > 0.15, bumpFnot: /^LMP_(head|drl|ind)/, bumpR: b => b.hi[0] < -1.60 && b.hi[1] < 0.815 && b.lo[1] > 0.13 && b.lo[0] < -2.2, bar: [2.10, 0.50, -2.16, 0.52],
    fog: { mesh: /^Object_22$/, y: 0.34, x: 2.27, col: 0xf2f6ff }, lampY: 0.75,
  },
  maybach: {
    plate: '223 MBH', plateY: [0.37, 0.86], ex: [-2.75, 0.62], bootLid: 1.1,
    cab: { zlo: 0.835, z0: 0.80, z1: 0.60, belt: 1.0, y0: 0.20, y1: 1.475, rear: [-2.10, 1.13, 1.9] },
    glass: { isl: b => b.lo[0] > 0.15 && b.hi[2] - b.lo[2] > 1.2 },
    arms: [{ z: -0.60, r1: 0.735, blade: 0.640 }, { z: 0.040, r1: 0.660, blade: 0.540 }],
    doors: {
      LF: { p: [0.93, 0.7, -0.90], in: b => b.lo[0] > -0.40 && b.hi[0] < 1.0 && b.hi[2] < -0.45 && b.lo[1] > 0.255 && b.hi[1] < 1.47 }, RF: { p: [0.93, 0.7, 0.90], in: b => b.lo[0] > -0.40 && b.hi[0] < 1.0 && b.lo[2] > 0.45 && b.lo[1] > 0.255 && b.hi[1] < 1.47 },
      LR: { p: [-0.24, 0.7, -0.90], in: b => b.lo[0] > -1.68 && b.hi[0] < -0.17 && b.hi[2] < -0.45 && b.lo[1] > 0.255 && b.hi[1] < 1.47 }, RR: { p: [-0.24, 0.7, 0.90], in: b => b.lo[0] > -1.68 && b.hi[0] < -0.17 && b.lo[2] > 0.45 && b.lo[1] > 0.255 && b.hi[1] < 1.47 },
    },
    frame: { isl: b => b.lo[1] > 0.99 && b.hi[1] > 1.40 && b.lo[0] > -1.75 && b.hi[0] < 1.1 && b.hi[0] - b.lo[0] > 1.6 && (b.hi[2] < -0.4 || b.lo[2] > 0.4), split: -0.255 },
    trunk: { p: [-2.13, 1.13, 0], in: b => b.hi[0] < -2.05 && b.lo[0] > -2.90 && b.lo[1] > 0.655 && b.hi[1] < 1.18 && Math.max(-b.lo[2], b.hi[2]) < 0.70 },
    boot: { x: [-2.68, -1.95], y: [0.44, 0.96], z: 0.50 },
    bumpF: b => b.lo[0] > 1.75 && b.hi[1] < 0.86 && b.lo[1] > 0.15, bumpFnot: /^LMP_/, bumpR: b => b.hi[0] < -1.85 && b.hi[1] < 0.90 && b.lo[1] > 0.14 && b.lo[0] < -2.4, bumpRnot: /^LMP_/, bar: [2.20, 0.50, -2.52, 0.52],
    fog: { x: 2.3, y: 0.4, col: 0xf2f6ff }, lampY: 0.72,
  },
  tucson: {
    plate: '270 TUC', plateY: [0.52, 1.0], plateOut: 0.024, drl: 2.2, ex: [-2.38, 0.55], bootLid: 1.25,
    cab: { zlo: 0.84, z0: 0.79, z1: 0.60, belt: 1.12, y0: 0.32, y1: 1.60, rear: [-2.25, 1.18, 0.75] },
    drop: b => b.hi[0] - b.lo[0] < 0.08 && b.hi[2] - b.lo[2] > 0.40 && b.hi[2] - b.lo[2] < 0.44 && Math.abs(b.lo[2] + b.hi[2]) < 0.02 && (b.lo[0] > 2.2 || b.hi[0] < -2.2) && b.hi[1] - b.lo[1] < 0.18 || b.hi[0] < -2.2 && b.lo[1] > 0.86 && b.hi[1] < 1.06 && Math.max(-b.lo[2], b.hi[2]) < 0.2 && b.hi[2] - b.lo[2] < 0.09,
    glass: { isl: b => b.lo[0] > 0.2 && b.hi[2] - b.lo[2] > 1.2 },
    arms: [{ z: -0.600, r1: 0.720, blade: 0.640 }, { z: 0.060, r1: 0.560, blade: 0.400 }],
    doors: {
      LF: { p: [0.86, 0.8, -0.90], in: (b, o) => !/TR_/.test(o.material.name) && b.lo[0] > -0.26 && b.hi[0] < 0.97 && b.hi[2] < -0.55 && b.lo[2] < -0.69 && b.lo[1] > 0.29 && b.hi[1] < 1.575 && !(b.lo[0] > 0.55 && b.hi[2] - b.lo[2] < 0.04 && b.lo[1] > 1.08 && b.lo[2] > -0.73) }, RF: { p: [0.86, 0.8, 0.90], in: (b, o) => !/TR_/.test(o.material.name) && b.lo[0] > -0.26 && b.hi[0] < 0.97 && b.lo[2] > 0.55 && b.hi[2] > 0.69 && b.lo[1] > 0.29 && b.hi[1] < 1.575 && !(b.lo[0] > 0.55 && b.hi[2] - b.lo[2] < 0.04 && b.lo[1] > 1.08 && b.hi[2] < 0.73) },
      LR: { p: [-0.21, 0.8, -0.90], in: (b, o) => !/TR_/.test(o.material.name) && b.lo[0] > -1.34 && b.hi[0] < -0.17 && b.hi[2] < -0.55 && b.lo[2] < -0.69 && b.lo[1] > 0.29 && b.hi[1] < 1.575 }, RR: { p: [-0.21, 0.8, 0.90], in: (b, o) => !/TR_/.test(o.material.name) && b.lo[0] > -1.34 && b.hi[0] < -0.17 && b.lo[2] > 0.55 && b.hi[2] > 0.69 && b.lo[1] > 0.29 && b.hi[1] < 1.575 },
    },
    trunk: { p: [-1.68, 1.60, 0], in: b => b.hi[0] < -1.63 && b.lo[0] > -2.37 && b.lo[1] > 0.67 && b.hi[1] < 1.625 && Math.max(-b.lo[2], b.hi[2]) < 0.695 },
    bumpF: b => b.lo[0] > 1.70 && b.hi[1] < 0.935 && b.lo[1] > 0.20 && !(b.lo[1] > 0.47 && Math.min(Math.abs(b.lo[2]), Math.abs(b.hi[2])) > 0.36), bumpFnot: /^LMP_/, bumpR: b => b.hi[0] < -1.70 && b.hi[1] < 0.72 && b.lo[1] > 0.20 && b.lo[0] < -2.0, bar: [2.05, 0.50, -2.12, 0.52],
    fog: { x: 2.2, y: 0.45, col: 0xf6f8ff }, lampY: 0.70,
  },
  lc300: {
    plate: '300 VXR', plateY: [0.62, 0.93], ex: [-2.55, -0.62], bootLid: 1.32,
    cab: { zlo: 0.86, z0: 0.80, z1: 0.63, belt: 1.24, y0: 0.45, y1: 1.855, rear: [-2.36, 1.30, 0.55] },
    glass: { mesh: /Cabin_A_0(09|10)_TMI_Glass/, isl: b => b.lo[0] > 0.2 },
    arms: [{ z: -0.625, r1: 0.720, blade: 0.625 }, { z: 0.010, r1: 0.700, blade: 0.500 }],
    hide: /MI_Exhaust_021_TMI_Exhaust_030/,
    doors: { LF: { p: [0.86, 1.0, -0.90], re: /Door_FL_101|SideMirror_L_101/ }, RF: { p: [0.86, 1.0, 0.90], re: /Door_FR_101|SideMirror_R_101/ }, LR: { p: [-0.17, 1.0, -0.90], re: /Door_BL_101/ }, RR: { p: [-0.17, 1.0, 0.90], re: /Door_BR_101/ } },
    doorLamps: b => b.lo[0] > 0.3 && b.hi[0] < 0.6 && b.lo[1] > 1.3,
    trunk: { p: [-2.02, 1.83, 0], re: /Trunk_101/, lamps: b => b.hi[0] < -1.9 && Math.max(-b.lo[2], b.hi[2]) < 0.74 && b.lo[1] > 1.0, spoiler: /Fender_B_NONE/ },
    bumpF: { re: /Bumper_F_101/ }, bumpR: { re: /Bumper_B_101|Diffuser_B_101/ }, bar: [2.10, 0.66, -2.30, 0.66],
    fogLamps: b => b.lo[0] > 1.8 && b.hi[1] < 0.75, fog: { x: 2.2, y: 0.60, col: 0xf6f8ff }, lampY: 1.05,
  },
  w220: {
    plate: '220 AIR', plateY: [0.425, 0.81], plateOut: 0.012, ex: [-2.60, 0.0], bootLid: 1.1, drl: 1,
    cab: { zlo: 0.86, z0: 0.83, z1: 0.60, belt: 0.95, y0: 0.28, y1: 1.455, rear: [-2.0, 1.05, 1.55] },
    glass: { mesh: /^Object_(2184)(_\d+)?$/, isl: () => true }, hide: /^Object_(2539|2563|2258|2260|2517|2541|2521|2529|2533|2545|2553|2557|2537|2561|2519|2543|2523|2525|2527|2531|2535|2547|2549|2551|2555|2559)(_\d+)?$/,
    arms: [{ z: -0.560, r1: 0.905, blade: 0.710, dl: 0.000, slim: 1, up: 0.030 }, { z: -0.130, r1: 0.845, blade: 0.710, dl: -0.006, slim: 1, up: 0.045 }],
    doors: { LF: { p: [0.84, 0.7, -0.9], re: /^Object_(2194|2196|2369|2375|2234|2353|2192|2397|2188|2613|2343|2479|2477|2236|2244|2242|2238|2274|2591|2593)(_\d+)?$/ }, RF: { p: [0.84, 0.7, 0.9], re: /^Object_(2379|2401|2383|2389|2473|2363|2357|2405|2339|2621|2347|2485|2483|2481|2493|2491|2487|2595|2597|2599)(_\d+)?$/ }, LR: { p: [-0.31, 0.7, -0.9], re: /^Object_(2367|2393|2371|2377|2471|2351|2355|2349|2399|2337|2615|2190)(_\d+)?$/ }, RR: { p: [-0.31, 0.7, 0.9], re: /^Object_(2381|2403|2385|2391|2475|2361|2365|2359|2407|2341|2623|2345)(_\d+)?$/ } }, doorLamps: b => b.lo[0] > 0.3 && b.hi[0] < 0.8,
    trunk: { p: [-1.97, 1.065, 0], re: /^Object_(2204|2409|2206|2266|2565|2268|2567|2569|2571)(_\d+)?$/ },
    boot: { x: [-2.55, -1.62], y: [0.46, 0.98], z: 0.56 },
    bumpF: { re: /^Object_(2168|2262|2170)(_\d+)?$/ }, bumpR: { re: /^Object_(2214|2427|2429|2431|2435|2433|2212|2423|2425)(_\d+)?$/ }, bar: [2.17, 0.50, -2.50, 0.50],
    fog: { x: 2.3, y: 0.34, col: 0xfff2d6 }, lampY: 0.64,
  },
  m5e39: {
    plate: '039 MMM', plateY: [0.36, 0.700], plateOut: 0.022, ex: [-2.43, 0.43], bootLid: 1.15, drl: 0.9,
    cab: { zlo: 0.79, z0: 0.77, z1: 0.56, belt: 0.92, y0: 0.18, y1: 1.375, rear: [-1.95, 1.02, 1.5] },
    glass: { mesh: /glassF_window/, isl: () => true }, hide: /body_weatherstrip/,
    arms: [{ z: -0.585, r1: 0.700, blade: 0.620 }, { z: 0.030, r1: 0.640, blade: 0.545 }],
    doors: Object.fromEntries([['LF', -1, 0], ['RF', 1, 0], ['LR', -1, 1], ['RR', 1, 1]].map(([k, s, r]) => [k, { p: [r ? -0.31 : 0.80, 0.7, s * 0.86], in: (b, o) => { if (/seat|LMP_ind|bumper|skirt|rubber_trim|body_misc|cloth|headliner|steering|needle/.test(o.name)) return false; const a = s < 0 ? -b.hi[2] : b.lo[2], z = s < 0 ? -b.lo[2] : b.hi[2]; if (a < 0.54 || z < 0.66 || b.lo[1] < 0.30 || b.hi[1] > 1.34) return false; return r ? b.lo[0] > -1.40 && b.hi[0] < -0.25 && !/glass.R_window/.test(o.name) : b.lo[0] > -0.40 && b.hi[0] < 0.99 && !(b.lo[0] > 0.86); } }])),
    frame: { split: -0.31, isl: (b, o) => b.lo[0] < -1.2 && b.hi[0] > 0.6 && b.lo[1] > 0.80 && b.hi[1] < 1.34 && b.n < 1000 },
    trunk: { p: [-1.86, 1.005, 0], re: /lod0_trunk_(black|body|emblem)|lod0_winga_/ },
    boot: { x: [-2.30, -1.48], y: [0.42, 0.92], z: 0.50 },
    bumpF: { re: /lod0_bumperFa_/ }, bumpR: { re: /lod0_bumperRa_/ }, ownBar: true, bar: [2.05, 0.50, -2.36, 0.50],
    fog: { mesh: /bumperFa_glass/, x: 2.2, y: 0.27, col: 0xfff2d6 }, lampY: 0.557,
  },
  x7: {
    plate: '007 BMW', plateY: null, ex: [-2.62, 0.70], bootLid: 1.35,
    cab: { zlo: 0.86, z0: 0.835, z1: 0.63, belt: 1.13, y0: 0.35, y1: 1.725, rear: [-2.44, 1.20, 0.75] },
    glass: { mesh: /^Object_21$/, isl: b => b.lo[0] > 0.2 },
    arms: [{ z: -0.545, r1: 0.735, blade: 0.645 }, { z: 0.090, r1: 0.640, blade: 0.525 }],
    oldWipers: b => b.lo[0] > 0.88 && b.hi[0] < 1.03 && b.lo[1] > 1.17 && b.hi[1] < 1.225 && b.hi[2] - b.lo[2] < 0.62 && b.hi[2] - b.lo[2] > 0.25,
    trunk: { p: [-2.06, 1.66, 0], box: [-2.95, -2.13, 0.665, 1.635, 0.705], anyNot: /^(Object_6|Object_45|Object_61)$/ },
    bumpF: b => b.lo[0] > 1.74 && b.hi[1] < 0.93 && b.lo[1] > 0.20 && b.hi[0] < 2.45, bumpFnot: /^(LMP_|Object_7$|Object_6$|Object_15$)/, bumpR: b => b.hi[0] < -1.75 && b.hi[1] < 0.83 && b.lo[1] > 0.25 && b.lo[0] < -2.3, bumpRnot: /^Object_6$/, bumpRsplit: { mesh: /^Object_38$/, tri: (x, y) => x < -1.7 && y < 0.665 }, bar: [2.10, 0.55, -2.30, 0.58],
    fog: { mesh: /^Object_3$/, y: 0.63, x: 2.24, col: 0xf6f8ff }, lampY: 0.88,
  },
};

export class Kit {
  constructor(vis) { this.vis = vis; this.body = vis.parts.Body; vis.root.updateMatrixWorld(true); this.inv = new THREE.Matrix4().copy(vis.root.matrixWorld).invert(); this.cache = new Map(); }
  meshes(re) { const out = []; this.body.traverse(o => { if (o.isMesh && o.visible && !o.userData.own && (!re || re.test(o.name))) out.push(o); }); return out; }
  // connected panels of a mesh (vertices welded at 0.5 mm): label per triangle and the box of every panel
  islands(o) {
    if (this.cache.has(o)) return this.cache.get(o);
    const g = o.geometry, P = g.attributes.position, I = g.index, n = P.count, M = new THREE.Matrix4().multiplyMatrices(this.inv, o.matrixWorld), v = new THREE.Vector3(), X = new Float32Array(n * 3), rep = new Int32Array(n);
    let cap = 1; while (cap < n * 2) cap <<= 1; const table = new Int32Array(cap).fill(-1), Q = new Int32Array(n * 3);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); X[i * 3] = v.x; X[i * 3 + 1] = v.y; X[i * 3 + 2] = v.z; const a = Math.round(v.x * 2000), b = Math.round(v.y * 2000), c = Math.round(v.z * 2000); Q[i * 3] = a; Q[i * 3 + 1] = b; Q[i * 3 + 2] = c;
      let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (cap - 1); for (;;) { const j = table[h]; if (j < 0) { table[h] = i; rep[i] = i; break; } if (Q[j * 3] === a && Q[j * 3 + 1] === b && Q[j * 3 + 2] === c) { rep[i] = j; break; } h = (h + 1) & (cap - 1); }
    }
    const par = Int32Array.from({ length: n }, (_, i) => i), f = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, nt = (I ? I.count : n) / 3 | 0, ix = k => rep[I ? I.getX(k) : k];
    for (let t = 0; t < nt; t++) { const a = f(ix(t * 3)); par[f(ix(t * 3 + 1))] = a; par[f(ix(t * 3 + 2))] = a; }
    const ids = new Map(), lab = new Int32Array(nt), list = [];
    for (let t = 0; t < nt; t++) { const r = f(ix(t * 3)); let id = ids.get(r); if (id === undefined) { id = list.length; ids.set(r, id); list.push({ id, n: 0, lo: [9, 9, 9], hi: [-9, -9, -9] }); } lab[t] = id; const b = list[id]; b.n++; for (let k = 0; k < 3; k++) { const j = I ? I.getX(t * 3 + k) : t * 3 + k; for (let q = 0; q < 3; q++) { const x = X[j * 3 + q]; if (x < b.lo[q]) b.lo[q] = x; if (x > b.hi[q]) b.hi[q] = x; } } }
    const R = { lab, list, X }; this.cache.set(o, R); return R;
  }
  // cut the triangles where keep(t) is true out of a mesh into a new one (the vertex data stays shared)
  cut(o, want) {
    const g = o.geometry, I = g.index, nt = (I ? I.count : g.attributes.position.count) / 3 | 0, A = [], B = []; for (let t = 0; t < nt; t++) { const to = want(t) ? A : B; for (let k = 0; k < 3; k++) to.push(I ? I.getX(t * 3 + k) : t * 3 + k); }
    if (!A.length) return null; if (!B.length) return o;
    const mk = L => { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(L); q.computeBoundingSphere(); return q; };
    const m = new THREE.Mesh(mk(A), o.material); m.name = o.name; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); o.parent.add(m); m.updateMatrixWorld(true);
    // the panel lists follow both halves
    const c = this.cache.get(o); o.geometry = mk(B); if (c) { const la = [], lb = []; for (let t = 0; t < nt; t++) (want(t) ? la : lb).push(c.lab[t]); const sa = new Set(la), sb = new Set(lb); this.cache.set(m, { ...c, lab: Int32Array.from(la), list: c.list.map(b => b && sa.has(b.id) ? b : null) }); this.cache.set(o, { ...c, lab: Int32Array.from(lb), list: c.list.map(b => b && sb.has(b.id) ? b : null) }); }
    return m;
  }
  // cut everything inside a box (x0, x1, y0, y1, half-width) out of a mesh, triangles on the border are clipped exactly
  boxCut(o, [x0, x1, y0, y1, zw]) {
    const X = this.islands(o).X, g = o.geometry, I = g.index, ix = k => I ? I.getX(k) : k, nt = (I ? I.count : g.attributes.position.count) / 3, PL = [p => p[0] - x0, p => x1 - p[0], p => p[1] - y0, p => y1 - p[1], p => zw - p[2], p => p[2] + zw], At = Object.entries(g.attributes).filter(([, a]) => a.itemSize <= 4), IN = [], OUT = []; let hit = false;
    const vert = j => { const v = [X[j * 3], X[j * 3 + 1], X[j * 3 + 2]]; for (const [, a] of At) for (let q = 0; q < a.itemSize; q++) v.push(a.getComponent(j, q)); return v; }, mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t), fan = (P, L) => { for (let i = 1; i + 1 < P.length; i++) L.push(P[0], P[i], P[i + 1]); };
    for (let t = 0; t < nt; t++) {
      let P = [0, 1, 2].map(k => vert(ix(t * 3 + k))); if (PL.some(f => P.every(p => f(p) <= 0))) { fan(P, OUT); continue; } hit = true;
      for (const f of PL) { const A = [], B = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = f(a), db = f(b); (da >= 0 ? A : B).push(a); if (da * db < 0) { const m = mix(a, b, da / (da - db)); A.push(m); B.push(m); } } if (B.length > 2) fan(B, OUT); P = A; if (P.length < 3) break; }
      if (P.length > 2) fan(P, IN);
    }
    if (!hit || !IN.length) return null; const mk = L => { const q = new THREE.BufferGeometry(); let off = 3; for (const [k, a] of At) { const n = a.itemSize, arr = new Float32Array(L.length * n); for (let i = 0; i < L.length; i++) for (let c = 0; c < n; c++) arr[i * n + c] = L[i][off + c]; off += n; q.setAttribute(k, new THREE.BufferAttribute(arr, n)); } q.computeBoundingSphere(); return q; };
    const m = new THREE.Mesh(mk(IN), o.material); m.name = o.name; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); o.parent.add(m); m.updateMatrixWorld(true); this.cache.delete(o); if (OUT.length) o.geometry = mk(OUT); else o.visible = false; return m;
  }
  panels(o, pred) { const c = this.islands(o), ok = c.list.map(b => !!b && !!pred(b, o)); return ok.some(Boolean) ? this.cut(o, t => ok[c.lab[t]]) : null; }
  gather(group, pred, not) { let n = 0; for (const o of this.meshes()) { if (not && not.test(o.name)) continue; const m = this.panels(o, pred); if (m) { group.attach(m); n++; } } return n; }
  pivot(name, p) { const g = new THREE.Group(); g.name = name; g.position.set(...p).applyMatrix4(this.vis.root.matrixWorld).applyMatrix4(new THREE.Matrix4().copy(this.body.matrixWorld).invert()); this.body.add(g); g.updateMatrixWorld(true); this.vis.parts[name] = g; return g; }
  hold(parent = this.body) { const h = new THREE.Group(); parent.updateMatrixWorld(true); h.applyMatrix4(new THREE.Matrix4().copy(parent.matrixWorld).invert().multiply(this.vis.root.matrixWorld)); parent.add(h); return h; }   // children of it are placed in the car frame
}

// a flat piece of the model becomes a live screen: texture coordinates are laid across it as the driver sees it
function screenOn(m, kit, W, H) {
  m.updateMatrixWorld(true); const g = m.geometry = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(), P = g.attributes.position, M = new THREE.Matrix4().multiplyMatrices(kit.inv, m.matrixWorld), v = new THREE.Vector3(), L = []; let z0 = 9, z1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); L.push(v.z, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  const uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = (L[i * 2] - z0) / (z1 - z0); uv[i * 2 + 1] = (L[i * 2 + 1] - y0) / (y1 - y0); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return makeScreen(m, W, H || Math.round(W * (y1 - y0) / (z1 - z0) * 1.06));
}
export function makeScreen(m, W, H, flip = true) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = flip; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  m.material = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }); m.material.name = 'Screen'; m.castShadow = false; m.userData.own = true; return { m, c, g: c.getContext('2d'), t, W, H };
}

export function detailCar(vis) {
  const D = DETAIL[vis.kind]; if (!D) return; const kit = vis.kit = new Kit(vis), body = kit.body; vis.det = D; vis.screens = {};
  if (D.hide) for (const o of kit.meshes(D.hide)) o.visible = false;
  const S = THREE.MeshStandardMaterial, blk = new S({ color: 0x131416, roughness: 0.85 }), alu = new S({ color: 0x9a9fa4, metalness: 0.85, roughness: 0.42 }), foam = new S({ color: 0x2b2d30, roughness: 1 });
  if (vis.cabinScene) clearCabin(vis, kit, cutByCentre);
  // glass: the Camry's windows are painted body colour in the model
  if (vis.kind === 'camry') { for (const o of kit.meshes(/^Object_40$/)) { o.material = vis.windowGlass; o.castShadow = false; o.renderOrder = 3; } }
  if (D.drop) for (const o of kit.meshes()) { const m = kit.panels(o, D.drop); if (m) m.visible = false; }
  const gl = []; for (const o of D.glass.mesh ? kit.meshes(D.glass.mesh) : kit.meshes().filter(o => o.material === vis.windowGlass)) { const m = kit.panels(o, D.glass.isl); if (m) gl.push(m); }
  vis.glassFront = gl[0]; for (const m of gl.slice(1)) m.visible = false;
  if (D.oldWipers) for (const o of kit.meshes(/^Object_(53|55|56|68|69|70)/)) { const m = kit.panels(o, D.oldWipers); if (m) m.visible = false; }
  // bumpers: the panels come off as one piece, the crash bar, coolers and foam are behind
  vis.bumpers = {};
  for (const [k, sel, not, x, y, dir] of [['F', D.bumpF, D.bumpFnot, D.bar[0], D.bar[1], 1], ['R', D.bumpR, D.bumpRnot, D.bar[2], D.bar[3], -1]]) {
    const g = new THREE.Group(); body.add(g); g.updateMatrixWorld(true); if (typeof sel === 'function') kit.gather(g, sel, not); else for (const o of kit.meshes(sel.re)) g.attach(o);
    if (k === 'R' && D.bumpRsplit) for (const o of kit.meshes(D.bumpRsplit.mesh)) { const m = cutByCentre(kit, o, D.bumpRsplit.tri); if (m) g.attach(m); }
    const inner = kit.hold(), hw = vis.meta.box[2] / 2 - 0.55, mufM = new S({ color: 0x5b5f64, metalness: 0.8, roughness: 0.5 }), add = (geo, m, px, py, pz, ry = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(px, py, pz); q.rotation.y = ry; q.castShadow = q.receiveShadow = true; q.userData.own = true; inner.add(q); };
    if (D.ownBar) { inner.visible = false; vis.bumpers[k] = { g, inner, on: true, parent: body }; continue; }   // the model has the real crash bars behind the skins
    add(new THREE.BoxGeometry(0.05, 0.12, hw * 1.45), alu, x, y, 0); for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.05, 0.12, hw * 0.55), alu, x - dir * 0.04, y, s * hw * 0.97, dir * s * 0.26); add(new THREE.BoxGeometry(0.18, 0.10, 0.10), alu, x - dir * 0.11, y, s * 0.48); } add(new THREE.BoxGeometry(0.05, 0.08, hw * 1.7), foam, x + dir * 0.045, y + 0.01, 0);
    if (dir > 0) { add(new THREE.BoxGeometry(0.05, 0.40, 1.10), blk, x - 0.16, y + 0.02, 0); for (let i = 0; i < 11; i++) add(new THREE.BoxGeometry(0.006, 0.006, 1.04), alu, x - 0.132, y - 0.16 + i * 0.036, 0); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 20), blk, x - 0.04, y - 0.13, s * 0.32); }
    else { add(new THREE.BoxGeometry(0.05, 0.30, 1.30), blk, x + 0.13, y + 0.02, 0); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.085, 0.085, 0.36, 24).rotateX(Math.PI / 2), mufM, x + 0.14, y - 0.17, s * 0.38); }
    inner.visible = false; vis.bumpers[k] = { g, inner, on: true, parent: body };
  }
  // doors and boot on their hinges
  if (D.doors) for (const [k, d] of Object.entries(D.doors)) {
    const g = kit.pivot('Door_' + (k === 'LF' ? 'LF' : k === 'RF' ? 'RF' : k), d.p); if (d.re) for (const o of kit.meshes(d.re)) g.attach(o); if (d.in) kit.gather(g, d.in);
    if (D.frame) for (const o of kit.meshes()) { if (o.material === vis.windowGlass) continue; const m = kit.panels(o, b => D.frame.isl(b, o) && (k[0] === 'L' ? b.hi[2] < 0 : b.lo[2] > 0)); if (!m) continue; const q = k[1] === 'F' ? kit.boxCut(m, [D.frame.split, 1.2, 0.9, 1.6, 1.2]) : kit.boxCut(m, [-1.8, D.frame.split, 0.9, 1.6, 1.2]); if (q) g.attach(q); }
    if (D.doorLamps && k[1] === 'F') for (const o of kit.meshes(/^LMP_ind/)) { const m = kit.panels(o, b => D.doorLamps(b) && (k[0] === 'L' ? b.hi[2] < 0 : b.lo[2] > 0)); if (m) g.attach(m); }
  }
  if (vis.kind === 'x7') x7Doors(vis, kit);
  { const T = D.trunk, g = kit.pivot('Trunk', T.p); let n = 0;
    if (T.box) for (const o of kit.meshes()) { if (T.anyNot.test(o.name)) continue; const m = kit.boxCut(o, T.box); if (m) { g.attach(m); n++; } }
    if (T.split) for (const o of kit.meshes(T.split.mesh)) { const m = cutByCentre(kit, o, T.split.tri); if (m) { g.attach(m); n++; } }
    if (T.re) for (const o of kit.meshes(T.re)) { g.attach(o); n++; } if (T.lamps) for (const o of kit.meshes(/^(LMP_|TSM_Light_B)/)) { const m = kit.panels(o, T.lamps); if (m) { g.attach(m); n++; } } if (T.in) n += kit.gather(g, T.in);
    vis.lidParts = n; vis.lidAngle = D.bootLid; }
  if (D.boot) buildBoot(vis, kit, D.boot); else { vis.domeLamp = new THREE.PointLight(0xfff0dc, 0, 2.4, 1.6); vis.domeLamp.position.set(-0.1, vis.meta.box[3] - 0.25, 0); kit.hold().add(vis.domeLamp); vis.domeLamp.visible = false; }
  // fog lamps
  if (D.fog.mesh) for (const o of kit.meshes()) { if (!D.fog.mesh.test(o.name)) continue; const m = o.material = new THREE.MeshPhysicalMaterial({ color: 0xe8ecf2, transparent: true, opacity: 0.55, roughness: 0.08, clearcoat: 1, emissive: D.fog.col, emissiveIntensity: 0 }); vis.L.fog.push(m); }
  if (D.fogLamps) for (const o of kit.meshes(/^LMP_ind/)) { const m = kit.panels(o, D.fogLamps); if (m) { m.material = m.material.clone(); m.material.emissive = new THREE.Color(D.fog.col); m.material.emissiveIntensity = 0; vis.L.fog.push(m.material); m.name = 'FogLamp'; } }
  // Tucson: the light comes from the four round projectors, the cover over them is plain glass
  if (vis.kind === 'tucson') { const H = kit.meshes(/^LMP_head/)[0], G = kit.meshes().find(o => /light_glass/.test(o.material.name) && !/^LMP_/.test(o.name)); if (H && G) { const lit = H.material; H.material = G.material; G.material.opacity = 0.3; H.castShadow = false; for (const o of kit.meshes()) { if (!/phong22/.test(o.material.name)) continue; const m = kit.panels(o, b => b.lo[0] > 1.8 && b.hi[0] < 2.1 && b.lo[1] > 0.55 && b.hi[1] < 0.73 && Math.min(Math.abs(b.lo[2]), Math.abs(b.hi[2])) > 0.6); if (m) m.material = lit; } } for (const m of vis.drlMats || []) { m.color?.set(0x8d9296); m.emissiveMap = null; m.needsUpdate = true; } }
  // screens and dials
  if (vis.kind === 'lc300') { const o = kit.meshes(/Dashboard_007/)[0]; if (o) for (const [k, f, w] of [['tach', b => b.hi[2] < -0.48 && b.lo[0] > 0.57, 384], ['speed', b => b.lo[2] > -0.40 && b.hi[2] < -0.2, 384], ['tft', b => b.lo[2] > -0.53 && b.hi[2] < -0.34, 384], ['center', b => b.hi[0] < 0.57, 768]]) { const m = kit.panels(o, f); if (m) vis.screens[k] = screenOn(m, kit, w); } }
  if (vis.kind === 'tucson') for (const o of kit.meshes()) for (const [k, f, w] of [['cluster', b => b.n < 40 && b.lo[0] > 0.66 && b.hi[0] < 0.73 && b.lo[1] > 0.99 && b.hi[1] < 1.15 && b.lo[2] < -0.45 && b.hi[2] > -0.30 && b.hi[2] < -0.2, 896], ['center', b => b.n < 40 && b.lo[0] > 0.48 && b.hi[0] < 0.65 && b.lo[1] > 0.88 && b.hi[1] < 1.10 && b.lo[2] < -0.10 && b.hi[2] > 0.10, 640]]) { if (vis.screens[k] || !/tietu/.test(o.material.name)) continue; const m = kit.panels(o, f); if (m) vis.screens[k] = screenOn(m, kit, w); }
  if (vis.kind === 'x7') { const o = kit.meshes(/^Object_18$/)[0]; if (o) for (const [k, f, w] of [['cluster', b => b.hi[2] < -0.19, 896], ['center', b => b.lo[2] > -0.25, 768]]) { const m = kit.panels(o, f); if (m) vis.screens[k] = screenOn(m, kit, w); } }
  if (vis.kind === 'm5e39') { buildDialsM5(vis, kit, makeScreen, screenOn); touchM5(kit); }
  if (vis.kind === 'w220') buildS500(vis, kit, makeScreen, bake);
  if (vis.cabinScene) attachCabin(vis, kit, vis.cabinScene, makeScreen);
  for (const k of ['F', 'R']) bake(vis.bumpers[k].inner);
  vis.drawScreens = SCREENS[vis.kind]; vis.scrT = 9; vis.engT = 40;
}
// X7: the right doors are one clean panel, the left ones are melted into the side of the body. The left pair is made as the mirror image of the right one
// and the same outline is cut out of the body. The panel is divided along the B-pillar exactly, triangles on the line are clipped.
function x7Doors(vis, kit) {
  const R = kit.meshes(/^Object_40$/)[0], B = kit.meshes(/^Object_39$/)[0]; if (!R || !B) return; const c = kit.islands(R), I = R.geometry.index, N = R.geometry.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(new THREE.Matrix4().multiplyMatrices(kit.inv, R.matrixWorld)), v = new THREE.Vector3(), XB = -0.325, out = { F: [], R: [] }, tri2 = [];
  const vert = j => { v.fromBufferAttribute(N, j).applyMatrix3(nm).normalize(); return [c.X[j * 3], c.X[j * 3 + 1], c.X[j * 3 + 2], v.x, v.y, v.z]; }, mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
  const clip = (P, s) => { const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = (a[0] - XB) * s, db = (b[0] - XB) * s; if (da >= 0) Q.push(a); if (da * db < 0) Q.push(mix(a, b, da / (da - db))); } return Q; };
  const nt = (I ? I.count : N.count) / 3; for (let t = 0; t < nt; t++) { const P = [0, 1, 2].map(k => vert(I ? I.getX(t * 3 + k) : t * 3 + k)); tri2.push(P); for (const [k, s] of [['F', 1], ['R', -1]]) { const Q = clip(P, s); for (let i = 1; i + 1 < Q.length; i++) out[k].push(Q[0], Q[i], Q[i + 1]); } }
  const geo = (L, m) => { const p = new Float32Array(L.length * 3), n = new Float32Array(L.length * 3); for (let i = 0; i < L.length; i++) { const a = L[m < 0 ? i - (i % 3) + [0, 2, 1][i % 3] : i]; p.set([a[0], a[1], a[2] * m], i * 3); n.set([a[3], a[4], a[5] * m], i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(L.length * 2), 2)); return g; };
  // outline of the doors seen from the side, as a fine bitmap
  const W = 520, H = 280, bit = new Uint8Array(W * H), px = x => (x + 1.6) / 2.6 * W, py = y => (y - 0.3) / 1.4 * H; for (const P of tri2) { const a = P.map(q => [px(q[0]), py(q[1])]), x0 = Math.max(0, Math.floor(Math.min(...a.map(q => q[0])))), x1 = Math.min(W - 1, Math.ceil(Math.max(...a.map(q => q[0])))), y0 = Math.max(0, Math.floor(Math.min(...a.map(q => q[1])))), y1 = Math.min(H - 1, Math.ceil(Math.max(...a.map(q => q[1])))), e = (p, q, x, y) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const s0 = e(a[0], a[1], x, y), s1 = e(a[1], a[2], x, y), s2 = e(a[2], a[0], x, y); if ((s0 >= 0 && s1 >= 0 && s2 >= 0) || (s0 <= 0 && s1 <= 0 && s2 <= 0)) bit[y * W + x] = 1; } }
  const dead = cutByCentre(kit, B, (x, y, z) => { if (z > -0.60 || x < -1.55 || x > 0.95 || y < 0.32) return false; const i = Math.round(px(x)), j = Math.round(py(y)); return i >= 0 && j >= 0 && i < W && j < H && bit[j * W + i] === 1; }); R.visible = false; if (dead) dead.visible = false;
  for (const s of [1, -1]) for (const [k, hx] of [['F', 0.86], ['R', -0.27]]) {
    const g = kit.pivot('Door_' + (s > 0 ? 'R' : 'L') + k, [hx, 0.9, s * 0.93]), q = new THREE.Mesh(geo(out[k], s), R.material); q.name = 'DoorPanel'; q.castShadow = q.receiveShadow = true; kit.hold(g).add(q);
    const x0 = k === 'F' ? -0.44 : -1.50, x1 = k === 'F' ? 0.95 : -0.20; kit.gather(g, b => (s > 0 ? b.lo[2] > 0.585 : b.hi[2] < -0.585) && b.lo[0] > x0 && b.hi[0] < x1 && b.lo[1] > 0.36 && b.hi[1] < 1.67);
  }
  vis.x7L = 1;
}
// many small static parts of one material become one mesh: far fewer draw calls
export function bake(group, skip) {
  group.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), by = new Map(), gone = [];
  const walk = o => { if (o !== group && skip && skip(o)) return; if (o.isMesh && o.userData.own && o.material.name !== 'Screen' && !Array.isArray(o.material)) { let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); const M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); if (M.determinant() < 0) { for (const a of Object.values(g.attributes)) { const n = a.itemSize; for (let t = 0; t < a.count; t += 3) for (let q = 0; q < n; q++) { const x = a.array[(t + 1) * n + q]; a.array[(t + 1) * n + q] = a.array[(t + 2) * n + q]; a.array[(t + 2) * n + q] = x; } } } g.applyMatrix4(M); (by.get(o.material) || by.set(o.material, []).get(o.material)).push(g); gone.push(o); } for (const c of o.children.slice()) walk(c); };
  walk(group); for (const o of gone) o.removeFromParent(); for (const [m, gs] of by) { const q = new THREE.Mesh(mergeGeometries(gs), m); q.userData.own = true; q.receiveShadow = true; group.add(q); }
}
export function cutByCentre(kit, o, f, any = false) { const c = kit.islands(o), I = o.geometry.index, X = c.X, ix = k => I ? I.getX(k) : k; return kit.cut(o, t => { if (any) for (let k = 0; k < 3; k++) { const j = ix(t * 3 + k) * 3; if (f(X[j], X[j + 1], X[j + 2])) return true; } let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const j = ix(t * 3 + k) * 3; x += X[j] / 3; y += X[j + 1] / 3; z += X[j + 2] / 3; } return f(x, y, z); }); }
function buildBoot(vis, kit, B) {
  const S = THREE.MeshStandardMaterial, carpet = new S({ color: 0x2f3236, roughness: 1, envMapIntensity: 0.3, side: THREE.DoubleSide }), trim = new S({ color: 0x111214, roughness: 0.7 }), h = kit.hold(), [x0, x1] = B.x, [y0, y1] = B.y, z = B.z, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const pl = (w, hh, x, y, zz, rx, ry) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), carpet); q.position.set(x, y, zz); q.rotation.set(rx, ry, 0); q.receiveShadow = true; h.add(q); };
  pl(x1 - x0, 2 * z, cx, y0, 0, -Math.PI / 2, 0); pl(2 * z, y1 - y0, x1, cy, 0, 0, -Math.PI / 2); pl(2 * z, 0.26, x0, y0 + 0.12, 0, 0, Math.PI / 2); for (const s of [-1, 1]) pl(x1 - x0, y1 - y0, cx, cy, s * z, 0, s > 0 ? Math.PI : 0);
  const bx = (w, hh, d, x, y, zz, m) => { const q = new THREE.Mesh(new RoundedBoxGeometry(w, hh, d, 2, 0.012), m); q.position.set(x, y, zz); h.add(q); };
  bx(0.05, 0.02, 2 * z, x0 - 0.01, y0 + 0.25, 0, trim); bx(0.26, 0.17, 0.36, x1 - 0.18, y0 + 0.09, 0.24, new S({ color: 0x1b1d20, roughness: 0.8 })); bx(0.10, 0.07, 0.42, x1 - 0.12, y0 + 0.04, -0.24, new S({ color: 0xa11414, roughness: 0.55 }));
  h.traverse(o => { o.userData.own = true; }); h.visible = false; vis.bootBox = h;
}
