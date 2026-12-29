// Bonnets that open and what is under them. The bonnet panel is cut out of each car's own body and hung on its hinges;
// the engine bay (bay-<car>.js, modelled in Blender with baked shade) is loaded the first time the bonnet goes up.
import * as THREE from 'three';
import { Kit, cutByCentre } from './detail.js';

const w = b => b.hi[2] - b.lo[2], mz = b => Math.max(-b.lo[2], b.hi[2]);
// p: hinge (x, y), a: opening angle; in: panels that belong to the bonnet; box: cut by a box where the model has no separate panel
export const HOOD = {
  w210: { p: [0.98, 0.955], a: 0.90, in: b => (b.lo[0] > 0.90 && b.hi[0] < 2.32 && w(b) > 1.4 && b.hi[1] < 1.0 && b.lo[1] > 0.45 && b.n > 1500) || (b.lo[0] > 2.15 && b.lo[1] > 0.51 && b.hi[0] < 2.33 && mz(b) < 0.36 && (b.n > 1000 || b.lo[1] > 0.775)) },
  gt3: { p: [0.44, 0.80], a: 0.62, in: b => b.lo[0] > 0.42 && b.hi[0] < 2.18 && w(b) > 1.4 && b.lo[1] > 0.55 && b.hi[1] < 0.86 },
  huracan: { p: [-0.80, 1.02], a: -0.95, box: [-1.84, -0.80, 0.80, 1.08, 0.43] },
  camry: { p: [1.05, 0.965], a: 0.88, in: b => b.lo[0] > 1.02 && b.hi[0] < 2.28 && w(b) > 1.4 && b.lo[1] > 0.74 && b.hi[1] < 1.0 },
  maybach: { p: [1.02, 1.02], a: 0.86, in: b => (b.lo[0] > 0.98 && b.hi[0] < 2.44 && b.lo[1] > 0.745 && b.hi[1] < 1.06 && mz(b) < 0.88 && (b.hi[0] - b.lo[0] > 0.1 || mz(b) < 0.72)) || (b.lo[0] > 2.29 && b.hi[0] < 2.38 && b.lo[1] > 0.84 && mz(b) < 0.06), not: /PAINT|2125663085/ },
  tucson: { p: [1.04, 1.145], a: 0.88, in: b => b.lo[0] > 1.0 && b.hi[0] < 2.25 && w(b) > 1.4 && b.lo[1] > 0.86 && b.hi[1] < 1.18 },
  lc300: { p: [0.95, 1.33], a: 0.86, in: (b, o) => /1350010001/.test(o.material.name) && b.lo[0] > 0.85 && b.hi[0] < 2.32 && w(b) > 1.3 && b.lo[1] > 1.0 && b.hi[1] < 1.42 },
  w220: { p: [0.94, 0.965], a: 0.95, in: (b, o) => /^Object_(2174|2172|2264)(_\d+)?$/.test(o.name) || (/^Object_2246/.test(o.name) && b.lo[1] > 0.5) },
  m5e39: { p: [0.86, 0.925], a: 0.92, in: (b, o) => /cockpit_hooda_/.test(o.name) },
  x7: { p: [0.98, 1.18], a: 0.86, in: b => b.lo[0] > 0.8 && b.hi[0] < 2.45 && w(b) > 1.4 && b.lo[1] > 0.90 && b.hi[1] > 1.12 && b.hi[1] < 1.24 && b.n > 700 },
};

export function buildHood(vis) {
  const H = HOOD[vis.kind]; if (!H || !vis.parts.Body) return; const kit = vis.kit || new Kit(vis), g = kit.pivot('Hood', [H.p[0], H.p[1], 0]); let n = 0;
  if (H.in) n = kit.gather(g, (b, o) => (!H.not || H.not.test(o.material.name)) && H.in(b, o)); if (H.box) for (const o of kit.meshes()) { if (o.material === vis.windowGlass) continue; const m = kit.boxCut(o, H.box); if (m) { g.attach(m); n++; } }
  if (window.__HOODLOG) for (const o of kit.meshes()) for (const b of kit.islands(o).list) if (b && b.hi[0] > 1.9 && b.lo[0] > 0.3 && (w(b) > 1.2 || (b.lo[0] > 1.9 && mz(b) < 0.45 && b.lo[1] > 0.5))) console.log('>> ' + [o.name, o.material.name, b.n, ...b.lo.map(x => x.toFixed(2)), '|', ...b.hi.map(x => x.toFixed(2))].join(' '));
  vis.hoodParts = n; vis.hoodAngle = H.a; vis.hoodA = 0; vis.hood = false;
}

// ---------- what is under the bonnet ----------
export const hasBay = k => !!HOOD[k];
// where the camera looks and how the lid is held: st - gas struts, rod - a prop rod, x (from hinge) and z of both ends
const VIEW = { w210: [1.62, 0.80], gt3: [1.25, 0.62], huracan: [-1.34, 0.78], camry: [1.62, 0.84], maybach: [1.70, 0.88], tucson: [1.58, 0.94], lc300: [1.55, 1.10], x7: [1.62, 0.99], m5e39: [1.55, 0.74], w220: [1.62, 0.80] };
const HOLD = { w220: { a: [1.24, 0.80, 0.72], b: [1.58, 0.80, 0.71] }, w210: { a: [1.22, 0.86, 0.645], b: [1.58, 0.875, 0.66] }, maybach: { a: [1.28, 0.90, 0.78], b: [1.66, 0.885, 0.80] }, m5e39: { a: [1.14, 0.755, 0.70], b: [1.46, 0.735, 0.70] }, lc300: { a: [1.26, 1.18, 0.80], b: [1.64, 1.165, 0.82] }, x7: { a: [1.24, 1.08, 0.74], b: [1.62, 1.065, 0.76] }, huracan: { a: [-0.92, 0.90, 0.40], b: [-1.26, 0.935, 0.39] }, camry: { rod: 1, a: [2.05, 0.76, 0.50], b: [1.62, 0.865, 0.62] }, tucson: { rod: 1, a: [2.02, 0.90, 0.52], b: [1.58, 0.99, 0.64] } };
// the model's own stubs of an engine bay are hidden while the lid is up: x from .. to, floor, margin to the lid's edge
const CLEAR = { w220: [1.0, 1.90], m5e39: [0.98, 1.87], camry: [1.0, 2.02], maybach: [0.98, 2.30], tucson: [0.98, 1.98], lc300: [0.90, 2.32], x7: [0.93, 2.08], huracan: [-1.83, -0.79] };
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; f(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t; };
const line = (g, s, x, y, px, col, max, wt = 800, sp = 0) => { g.fillStyle = col; let p = px; do g.font = `${wt} ${p}px Montserrat, Arial, sans-serif`; while (g.measureText(s).width + sp * s.length > max && --p > 6); if ('letterSpacing' in g) g.letterSpacing = sp + 'px'; g.fillText(s, x, y); if ('letterSpacing' in g) g.letterSpacing = '0px'; };
const WORDS = {
  w210: { main: ['V8  AMG', '#d9dde1'] }, gt3: { main: ['AMG  V8', '#eceff2'], sub: ['6.2 · M159', '#aeb5bc'] }, huracan: { bank: ['V10', '#d8dde2'] },
  camry: { main: ['DYNAMIC FORCE', '#cfd4d9'], sub: ['2.5 · A25A', '#9aa1a8'] }, maybach: { star: ['V8', '#e6e9ec'], main: ['BITURBO', '#d9dde1'], main2: ['S 580 · 4MATIC', '#aab0b6'] },
  tucson: { main: ['SMARTSTREAM  1.5 T', '#cfd4d9'] }, lc300: { star: ['V6', '#dfe3e7'], main: ['TWIN TURBO', '#cfd4d9'], sub: ['3.5 · V35A', '#9aa1a8'] }, w220: { main: ['V8', '#e6e9ec'], sub: ['5.0 · M113', '#aab0b6'] }, m5e39: { main: ['M POWER', '#e4e7ea'], star: ['M5', '#cfd4d8'] }, x7: { star: ['V8', '#e6e9ec'], main: ['TWIN TURBO', '#d9dde1'], sub: ['4.4 · S68', '#9aa1a8'] },
};
function label(kind, id) {
  const W = WORDS[kind]?.[id]; if (W) return cv(512, id === 'star' ? 440 : 128, (g, w, h) => line(g, W[0], w / 2, h / 2, h * 0.78, W[1], w * 0.94, 800, 4));
  switch (id) {
    case 'order': return cv(256, 1024, (g, w, h) => { g.fillStyle = '#c9ced3'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '90,96,102'},.10)`; g.fillRect(0, Math.random() * h, w, 1 + Math.random() * 2); } g.strokeStyle = '#33383d'; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); line(g, 'FIRING ORDER', 0, -58, 46, '#22262a', 800, 700, 6); line(g, '1-6-5-10-2-7-3-8-4-9', 0, 26, 92, '#15181b', 930, 800); });
    case 'warn': return cv(512, 208, (g, w, h) => { g.fillStyle = '#f2c517'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8); g.beginPath(); g.moveTo(100, 34); g.lineTo(172, 166); g.lineTo(28, 166); g.closePath(); g.fill(); line(g, '!', 100, 122, 96, '#f2c517', 80, 900); g.textAlign = 'left'; line(g, 'ОСТОРОЖНО', 198, 60, 44, '#111', 300); line(g, 'Горячие детали.', 198, 112, 30, '#111', 300, 600); line(g, 'Вентилятор включается сам', 198, 152, 26, '#111', 300, 600); });
    case 'ac': return cv(512, 300, (g, w, h) => { g.fillStyle = '#e9ecee'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b4f9c'; g.fillRect(0, 0, w, 74); line(g, 'A/C', 80, 38, 54, '#fff', 140); line(g, 'R134a  PAG', 330, 38, 40, '#fff', 320); g.textAlign = 'left'; for (const [i, s] of ['Хладагент     0,85 кг', 'Масло             150 мл'].entries()) line(g, s, 30, 130 + i * 60, 36, '#222', 450, 600); g.fillStyle = '#222'; for (let i = 0; i < 60; i++) if ((i * 7) % 5) g.fillRect(30 + i * 7, 240, 1 + (i * 13) % 5, 40); });
    case 'batt': return cv(512, 230, (g, w, h) => { g.fillStyle = '#e8eaec'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c4a2a'; g.fillRect(0, 0, w, 84); line(g, 'AGM', w / 2, 44, 60, '#fff', 300, 900, 8); line(g, '12V  80Ah  800A', w / 2, 128, 46, '#1a1a1a', 470); line(g, '+               −', w / 2, 192, 60, '#b01818', 470); });
    case 'fuse': return cv(512, 512, (g, w, h) => { g.fillStyle = '#dcdfe2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#30353a'; g.lineWidth = 3; const C = ['#c33', '#36c', '#dcb21c', '#3a3', '#bbb']; for (let j = 0; j < 8; j++) for (let i = 0; i < 5; i++) { g.strokeRect(24 + i * 94, 22 + j * 60, 82, 46); g.fillStyle = C[(i * 3 + j) % 5]; g.fillRect(30 + i * 94, 30 + j * 60, 22, 30); line(g, String([5, 10, 15, 20, 30][(i + j * 2) % 5]), 80 + i * 94, 46 + j * 60, 24, '#222', 44, 700); } });
    case 'brake': return cv(256, 256, (g, w) => { line(g, 'DOT 4', w / 2, 90, 60, '#f0c419', 200, 900); line(g, 'BRAKE', w / 2, 160, 42, '#f0c419', 200, 700); });
    case 'cool': return cv(256, 256, (g, w) => { g.strokeStyle = '#f2f2f2'; g.lineWidth = 10; g.beginPath(); g.moveTo(128, 34); g.lineTo(218, 190); g.lineTo(38, 190); g.closePath(); g.stroke(); line(g, '!', 128, 134, 100, '#f2f2f2', 90, 900); line(g, 'HOT', 128, 228, 40, '#f2f2f2', 200, 800); });
  }
  return cv(8, 8, () => {});
}
let TX = null;
function texs() {
  if (TX) return TX; const rep = (t, r) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(r, r); return t; }, noise = (n, a, b) => cv(n, n, g => { const im = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const v = a + Math.random() * b; im.data.set([v, v, v, 255], i * 4); } g.putImageData(im, 0, 0); });
  const data = t => { t.colorSpace = THREE.NoColorSpace; return t; };
  return TX = { grain: data(rep(noise(128, 90, 120), 28)), crink: data(rep(cv(256, 256, (g, w) => { g.fillStyle = '#606060'; g.fillRect(0, 0, w, w); for (let i = 0; i < 1500; i++) { const x = Math.random() * w, y = Math.random() * w, v = 70 + Math.random() * 150 | 0; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 16); g.stroke(); } }), 18)),
    carbon: rep(cv(64, 64, (g, w) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const on = (x + y) % 4 < 2, G = on ? g.createLinearGradient(x * 8, 0, x * 8 + 8, 0) : g.createLinearGradient(0, y * 8, 0, y * 8 + 8); G.addColorStop(0, on ? '#3c4046' : '#15171a'); G.addColorStop(1, on ? '#23262a' : '#25282c'); g.fillStyle = G; g.fillRect(x * 8, y * 8, 8, 8); } }), 42),
    felt: rep(cv(128, 128, (g, w) => { g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, w, w); for (let i = 0; i < 4200; i++) { const v = 120 + Math.random() * 135 | 0; g.strokeStyle = `rgb(${v},${v},${v})`; g.beginPath(); const x = Math.random() * w, y = Math.random() * w; g.moveTo(x, y); g.lineTo(x + Math.random() * 5 - 2.5, y + Math.random() * 5 - 2.5); g.stroke(); } }), 7),
    fins: rep(cv(64, 64, (g, w) => { g.fillStyle = '#4a4d50'; g.fillRect(0, 0, w, w); for (let i = 0; i < 16; i++) { g.fillStyle = '#1b1c1e'; g.fillRect(i * 4, 0, 2, w); } g.fillStyle = '#7d8286'; g.fillRect(0, 0, w, 6); g.fillRect(0, 32, w, 6); }), 40) };
}
function mat(name, vis) {
  const S = THREE.MeshStandardMaterial, T = texs(), paint = vis.paint?.color || vis.root.getObjectByName('Body')?.material?.color, M = (color, roughness, metalness = 0, x = {}) => new S({ color, roughness, metalness, ...x });
  if (name.startsWith('dec_')) return new S({ map: label(vis.kind, name.slice(4)), transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, depthWrite: false, side: THREE.DoubleSide });
  switch (name) {
    case 'tub': return M(paint ? paint.getHex() : 0x9a9da1, 0.42, 0.25, { side: THREE.DoubleSide, envMapIntensity: 0.8 });
    case 'blackp': return M(0x3d3f43, 0.70, 0, { bumpMap: T.grain, bumpScale: 0.25, side: THREE.DoubleSide }); case 'blackg': return M(0x2c2e31, 0.36); case 'cover': return M(0x4a4c50, 0.52, 0, { bumpMap: T.grain, bumpScale: 0.18 });
    case 'crinkle': return M(vis.kind === 'gt3' ? 0x44474b : 0x52565b, 0.60, 0.25, { bumpMap: T.crink, bumpScale: 0.9 }); case 'alu': return M(0xa9adb1, 0.46, 0.85, { bumpMap: T.crink, bumpScale: 0.2 }); case 'satin': return M(0xc6cacd, 0.28, 1); case 'steel': return M(0xb4b8bc, 0.30, 0.95); case 'lead': return M(0x8b8d90, 0.5, 0.7);
    case 'foil': return M(vis.kind === 'maybach' || vis.kind === 'x7' ? 0x55585b : 0x7d8083, 0.5, 0.75, { bumpMap: T.crink, bumpScale: 0.6, side: THREE.DoubleSide }); case 'rubber': return M(0x2a2b2d, 0.80, 0, { side: THREE.DoubleSide }); case 'tape': return M(0x3a3b3d, 0.85); case 'rad': return M(0xffffff, 0.55, 0.5, { map: T.fins });
    case 'red': return M(0xb3150f, 0.42); case 'yellow': return M(0xf0b414, 0.42); case 'blue': return M(0x1950b8, 0.42); case 'mblue': return M(0x2a86d8, 0.35, 0.3); case 'orange': return M(0xe06a10, 0.5); case 'white': return M(0xe9e6d6, 0.42); case 'batt': return M(0x3a3c40, 0.5);
    case 'felt': return M(0x3a3b3e, 1, 0, { map: T.felt, side: THREE.DoubleSide, envMapIntensity: 0.5 }); case 'carbon': return new THREE.MeshPhysicalMaterial({ map: T.carbon, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide }); case 'pipe': return M(0x9a7a5c, 0.38, 0.95, { side: THREE.DoubleSide }); case 'braid': return M(0x8f9397, 0.55, 0.8, { map: T.fins });
  }
  return M(0x555555, 0.6);
}
// the glb comes in the frame of the car with the bonnet shut
export function attachBay(vis, scene) {
  if (vis.bay || !vis.parts.Hood) return; const H = vis.parts.Hood, turn = H.rotation.z, kit = new Kit(vis); H.rotation.z = 0; vis.root.updateMatrixWorld(true); kit.inv.copy(vis.root.matrixWorld).invert();
  const old = CLEAR[vis.kind] ? clearOld(vis, kit, CLEAR[vis.kind]) : null, holds = { Body: kit.hold(), Hood: kit.hold(H) }, mats = {}; scene.updateMatrixWorld(true);
  scene.traverse(o => { if (!o.isMesh) return; const q = /^(Body|Hood)__(\w+)$/.exec(o.name) || /^(Body|Hood)__(\w+)$/.exec(o.parent?.name || ''); if (!q) return; const n = q[2], M = mats[n] ??= mat(n, vis); if (!n.startsWith('dec_') && q[1] === 'Body' && o.geometry.attributes.color) M.vertexColors = true; const m = new THREE.Mesh(o.geometry, q[1] === 'Hood' && M.vertexColors ? (mats['h_' + n] ??= mat(n, vis)) : M); m.applyMatrix4(o.matrixWorld); m.name = 'Bay_' + n; m.userData.own = true; m.receiveShadow = true; if (n.startsWith('dec_')) m.renderOrder = 2; holds[q[1]].add(m); });
  // the holders of the lid
  const h = HOLD[vis.kind], rods = []; if (h) for (const s of h.rod ? [1] : [-1, 1]) { const A = new THREE.Object3D(), B = new THREE.Object3D(), g = new THREE.Group(), st = mat('steel', vis), bk = mat('blackg', vis); A.position.set(h.a[0], h.a[1], s * h.a[2]); B.position.set(h.b[0], h.b[1], s * h.b[2]); holds.Body.add(A, g); holds.Hood.add(B); const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 10).translate(0, 0.5, 0), st), outer = h.rod ? null : new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.26, 14).translate(0, 0.13, 0), bk); g.add(inner); if (outer) g.add(outer); rods.push({ A, B, g, inner, rod: !!h.rod }); }
  H.rotation.z = turn; vis.root.updateMatrixWorld(true); vis.bay = { holds, old, rods, on: null }; bayUpdate(vis);
}
function clearOld(vis, kit, [x0, x1]) {
  // outline and height of the lid, 4 cm cells
  const zE = new Map(), lid = new Map(), v = new THREE.Vector3(); vis.parts.Hood.traverse(o => { if (!o.isMesh) return; const M = new THREE.Matrix4().multiplyMatrices(kit.inv, o.matrixWorld), P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; for (let t = 0; t < n; t += 3) { const p = [0, 1, 2].map(k => v.fromBufferAttribute(P, I ? I.getX(t + k) : t + k).applyMatrix4(M).toArray()), N = Math.max(2, Math.ceil(Math.max(Math.hypot(p[1][0] - p[0][0], p[1][2] - p[0][2]), Math.hypot(p[2][0] - p[0][0], p[2][2] - p[0][2]), Math.hypot(p[2][0] - p[1][0], p[2][2] - p[1][2])) / 0.03)); for (let a = 0; a <= N; a++) for (let b = 0; a + b <= N; b++) { const u = a / N, w = b / N, q = [0, 1, 2].map(k => p[0][k] * (1 - u - w) + p[1][k] * u + p[2][k] * w), i = Math.round(q[0] / 0.04), j = Math.round(q[2] / 0.04), key = i * 1000 + j; if (vis.kind === 'lc300' ? !(lid.get(key) >= q[1] - 0.03) : !(lid.get(key) <= q[1])) lid.set(key, vis.kind === 'lc300' ? q[1] - 0.03 : q[1]); if (!(zE.get(i) >= Math.abs(q[2]))) zE.set(i, Math.abs(q[2])); } } });
  const y0 = vis.kind === 'huracan' ? 0.20 : 0.31, out = [], inside = (x, y, z) => { if (x < x0 || x > x1 || y < y0) return false; const e = zE.get(Math.round(x / 0.04)) ?? 0.6; if (Math.abs(z) > (vis.kind === 'huracan' ? 0.60 : e - 0.012)) return false; const l = lid.get(Math.round(x / 0.04) * 1000 + Math.round(z / 0.04)); return vis.kind === 'huracan' ? y < 0.80 : l === undefined ? y < 0.9 && x > x0 + 0.1 : y < l - 0.004; };
  for (const o of kit.meshes()) { if (/^(LMP_|Fog)/.test(o.name) || o.material === vis.windowGlass || (vis.ws && vis.ws.glass === o) || o.material.name === 'Screen' || under(o, vis.parts.Hood) || (vis.bumpers?.F.g && under(o, vis.bumpers.F.g)) || /Light/.test(o.material.name) || /door|trunk/i.test(o.parent?.name || '')) continue; const see = o.material.transparent && !/Engine/.test(o.material.name), all = vis.kind === 'lc300' && /Engine/.test(o.material.name + o.name), m = cutByCentre(kit, o, all ? (x, y) => x > 0.88 && y > 0.5 : see ? (x, y, z) => Math.abs(z) < 0.5 && x < 1.98 && inside(x, y, z) : inside); if (m) { if (m === o) { out.push(o); continue; } out.push(m); } }
  return out;
}
const under = (o, p) => { for (let q = o; q; q = q.parent) if (q === p) return true; return false; };
const a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export function bayUpdate(vis) {
  const b = vis.bay; if (!b) return; const on = vis.hoodA > 0.004; if (on !== b.on) { b.on = on; b.holds.Body.visible = b.holds.Hood.visible = on; if (b.old) for (const m of b.old) m.visible = !on; if (vis.domeLamp) { b.lampAt ??= vis.domeLamp.position.clone(); const V = VIEW[vis.kind]; if (on && !/huracan|gt3/.test(vis.kind)) vis.domeLamp.position.set(V[0] + 0.25, V[1] + 0.55, 0); else vis.domeLamp.position.copy(b.lampAt); } }
  if (!on) return; for (const r of b.rods) { r.B.getWorldPosition(b3); r.g.parent.worldToLocal(b3); a3.copy(r.A.position); const L = b3.distanceTo(a3); r.g.position.copy(a3); r.g.quaternion.setFromUnitVectors(UP, b3.sub(a3).normalize()); r.inner.scale.y = L; r.g.visible = !r.rod || vis.hoodA > 0.93; }
}
export const hoodView = k => VIEW[k];
