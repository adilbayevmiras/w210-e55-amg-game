// BMW M5 (E39): its two sets of wheels, tyres that really go flat, and the dials. Local frame of a wheel: +z = to the right of the car, r from the axle.
import * as THREE from 'three';
import { rimGeometry, tyreGeometry, tyreMaterials } from './rims.js';

export const RIMS_M5 = [
  { id: 'stock', name: 'Двойной луч R18 (сток M5)', short: 'Родные M5 R18', J: [8, 9.5], et: [20, 28], tyre: [[245, 40], [275, 35]], pcd: '5×120' },
  { id: 'base', name: 'Заводские R16, 15 спиц (обычная «пятёрка»)', short: 'Заводские R16', J: [7, 7], et: [20, 20], tyre: [[225, 55], [225, 55]], inch: 16, pcd: '5×120' },
];
export const RIMS_S500 = [
  { id: 'stock', name: 'R17, пять двойных лучей', short: 'R17, двойные лучи', J: [7.5, 7.5], et: [46, 46], tyre: [[225, 55], [225, 55]] },
  { id: 'hole7', name: 'Заводские R16 «ромашки», семь окон (дорестайлинг)', short: 'Ромашки R16', J: [7.5, 7.5], et: [46, 46], tyre: [[225, 60], [225, 60]], draw: { geo: 'hole7', half: [0.1015, 0.1015], tw: [0.1125, 0.1125], fl: 0.2285, inch: 16, k: 0.93, drf: 0.215 } },
  { id: 'spoke7', name: 'Заводские R16, семь лучей (рестайлинг)', short: 'Ромашки R16, рестайлинг', J: [7.5, 7.5], et: [46, 46], tyre: [[225, 60], [225, 60]], draw: { geo: 'spoke7', half: [0.1015, 0.1015], tw: [0.1125, 0.1125], fl: 0.2285, inch: 16, k: 0.93, drf: 0.215 } },
  { id: 'star5', name: 'AMG R18, пять широких лучей', short: 'AMG R18, 5 лучей', J: [8.5, 9.5], et: [44, 46], tyre: [[245, 45], [275, 40]] },
];
// what a wheel of each car is made of and which drawn wheel it can wear
const WH = {
  m5e39: { list: RIMS_M5, R: 0.325, rf: 0.236, rim: /^(material|inner_rim|outer_rim|wheel_black)$/, drawn: 'base', geo: 'r15', half: [0.101, 0.101], tw: [0.1125, 0.1125], fl: 0.2285, inch: 16, k: 0.86, noCal: true, out: 0.012, col: 0xa4a8ac, drf: 0.215 },
  w220: { list: RIMS_S500, R: 0.341, rf: 0.224, rim: /^(rim|chrome)$/, drawn: 'star5', geo: 'star5', half: [0.114, 0.124], tw: [0.1225, 0.1375], fl: 0.254, inch: 18, k: 1, noCal: false, out: 0.004, col: 0xb4b7ba, drf: 0.240 },
};
const K = ['FL', 'FR', 'RL', 'RR'], isTyre = o => /^tire/.test(o.material.name || '');

// every wheel mesh is brought into the wheel's own frame once: then the tyre can be bent in simple coordinates
function prepare(vis) {
  if (vis.m5w) return vis.m5w; const C = WH[vis.kind], isRim = o => C.rim.test((o.material.name || '').replace(/\.\d+$/, '')); vis.root.updateMatrixWorld(true); const W = vis.m5w = {};
  for (const k of K) {
    const spn = vis.parts[`Wheel_${k}_spin`], inv = new THREE.Matrix4().copy(spn.matrixWorld).invert(), list = []; spn.traverse(o => { if (o.isMesh) list.push(o); });
    for (const o of list) { const M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), g = o.geometry.clone(), p = g.attributes.position, n = g.attributes.normal, P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(P, i * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, i * 3); } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); o.geometry = g; spn.add(o); o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1); }
    W[k] = { spn, st: vis.parts[`Wheel_${k}_steer`], stock: list.filter(o => isTyre(o) || isRim(o)), brake: list.filter(o => !isTyre(o) && !isRim(o)), tyre: list.filter(isTyre), rf: C.rf, base: null };
    if (vis.kind === 'w220') for (const o of W[k].stock) if (/^(rim|chrome)/.test(o.material.name || '')) { const m = o.material = o.material.clone(); m.color.setHex(0x9a9fa5); m.metalness = 0.72; m.roughness = 0.40; m.envMapIntensity = 0.9; }
    W[k].cal = []; W[k].st.traverse(o => { if (o.isMesh && /caliper/.test(o.material.name || '')) W[k].cal.push(o); });
  }
  return W;
}
export function setRimsM5(vis, id) {
  const C0 = WH[vis.kind], R = C0.list.find(r => r.id === id) || C0.list[0], C = R.draw ? { ...C0, ...R.draw } : C0; vis.rimId = R.id; const W = prepare(vis), base = !!R.draw || R.id === C.drawn, RK = C.R / 0.336;
  if (base && !vis.m5mat) vis.m5mat = { r: new THREE.MeshPhysicalMaterial({ color: C.col, metalness: 0.7, roughness: 0.4, envMapIntensity: 1.1, side: THREE.DoubleSide, vertexColors: true, clearcoat: 0.4 }), d: new THREE.MeshPhysicalMaterial({ color: 0x34373b, metalness: 0.6, roughness: 0.5, envMapIntensity: 0.5, side: THREE.DoubleSide, vertexColors: true }) };
  if (vis.m5mat) { const seven = id === 'hole7' || id === 'spoke7'; vis.m5mat.r.color.setHex(seven ? 0x8b8e92 : C.col); vis.m5mat.r.roughness = seven ? .34 : .4; vis.m5mat.r.metalness = seven ? .8 : .7; }   // factory silver is darker than the AMG paint
  if (base) { const T = vis.m5tyre = vis.m5tyre || {}; vis.m5mat.t = T[R.id] = T[R.id] || tyreMaterials(R.tyre[0], C.inch); }
  vis.tyreMats = vis.tyreMats || {}; if (base) { vis.tyreMats.m5 = vis.m5mat.t; vis.rimMats = { r: vis.m5mat.r, d: vis.m5mat.d }; }
  for (const k of K) {
    const w = W[k], out = k[1] === 'L' ? -1 : 1; for (const o of w.stock) o.visible = !base; if (w.own) { w.spn.remove(w.own); w.own = null; }
    for (const o of [...w.brake, ...w.cal]) { if (o.userData.s0 === undefined) o.userData.s0 = o.scale.x; const q = base ? C.k : 1; if (w.brake.includes(o)) o.scale.set(q, q, 1); }   // the big M brakes do not fit inside a 16-inch wheel: ordinary ones come with it
    for (const o of w.cal) o.visible = !base || !C.noCal;
    if (base) {
      const ax = k[0] === 'F' ? 0 : 1, half = C.half[ax], g = rimGeometry(C.geo, half), G = w.own = new THREE.Group(), add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; G.add(q); return q; };
      add(g.face, vis.m5mat.r); add(g.lip, vis.m5mat.r); add(g.dark, vis.m5mat.d); const t = add(tyreGeometry(C.tw[ax], C.fl).clone(), vis.m5mat.t); t.name = 'ownTyre'; for (const q of G.children) { const s = q.geometry.clone(); s.scale(RK, RK, 1); if (out < 0) s.rotateY(Math.PI); s.translate(0, 0, out * C.out); q.geometry = s; }
      w.spn.add(G); w.tyreNow = [t]; w.rf = C.drf;
    } else { w.tyreNow = w.tyre; w.rf = C.rf; }
    w.bent = 0; for (const o of w.tyreNow) o.userData.p0 = o.geometry.attributes.position.array.slice();
  }
  vis.dirt?.patch();
}
// flat tyre: the tread lies on the road, the sidewall folds outwards under the rim; amount 0..1, sink = how far the wheel drops (m)
export const SINK = 0.066;
export function bendTyres(vis, car) {
  const W = vis.m5w; if (!W) return; const R0 = WH[vis.kind].R; K.forEach((k, i) => {
    const w = W[k], f = car.flat[i] || 0; if (!f && !w.bent) return; w.bent = f; const rz = w.spn.rotation.z, dx = -Math.sin(rz), dy = -Math.cos(rz), R = R0, RL = R - SINK * f, rf = w.rf;
    for (const o of w.tyreNow) { const a = o.geometry.attributes.position, p0 = o.userData.p0, P = a.array; for (let j = 0; j < P.length; j += 3) {
      let x = p0[j], y = p0[j + 1], z = p0[j + 2]; const q = x * dx + y * dy, u = -x * dy + y * dx; if (f && q > 0 && Math.abs(u) < R) { const qo = Math.sqrt(R * R - u * u); if (qo > RL) { const qi = Math.sqrt(Math.max(0, rf * rf - u * u)), t = Math.min(1.02, (q - qi) / Math.max(0.01, qo - qi)); if (t > 0) { const q2 = qi + t * (RL - qi), b = (qo - RL) / (R - RL), zc = k[1] === 'L' ? -0.0 : 0; x = q2 * dx - u * dy; y = q2 * dy + u * dx; z += Math.sign(z - zc) * 0.034 * f * Math.sqrt(b) * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04)); } } }
      P[j] = x; P[j + 1] = y; P[j + 2] = z; } a.needsUpdate = true; }
  });
}

// ---------- dials: one picture laid over the four gauges of the model, drawn only inside the circles ----------
const C = { y: 0.876, z: -0.380, x: 0.557 }, WW = 0.336, HH = 0.106, PX = 5600;   // pixels per metre
export function buildDialsM5(vis, kit, makeScreen, screenOn) {
  for (const o of kit.meshes(/gauge_needle|_min_plastic|gauge_emissive/)) o.visible = false;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(WW, HH), null), X = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0.2425, 0.970, 0).normalize(), N = new THREE.Vector3().crossVectors(X, Y);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, N)); m.position.set(C.x, C.y, C.z).addScaledVector(N, 0.0035); kit.hold().add(m);
  const S = vis.screens.cluster = makeScreen(m, Math.round(WW * PX), Math.round(HH * PX)); S.m.material.transparent = true; S.t.anisotropy = 16; S.t.generateMipmaps = true; S.t.minFilter = THREE.LinearMipmapLinearFilter;
  const face = document.createElement('canvas'); face.width = S.W; face.height = S.H; S.face = face; drawFace(face.getContext('2d'), S);
  for (const o of kit.meshes(/digital_gauge/)) vis.screens.obc = screenOn(o, kit, 640); if (vis.screens.obc) { const q = vis.screens.obc.m; q.position.addScaledVector(N, 0.0006); }
  for (const o of kit.meshes(/interior_reflector/)) { const q = kit.panels(o, b => b.lo[0] > 0.39 && b.hi[0] < 0.45 && b.lo[1] > 0.67 && b.hi[1] < 0.77 && b.n < 20 && b.hi[2] - b.lo[2] > 0.12); if (q) vis.screens.center = screenOn(q, kit, 640); }
}
const T = Math.PI / 180, at = (S, z, y) => [(z - (C.z - WW / 2)) * PX, S.H / 2 - (y - C.y) / 0.970 * PX];
export const DIAL = { v: [-0.4365, 0.876, 0.0485, 300], r: [-0.324, 0.876, 0.0485, 8], f: [-0.5175, 0.8525, 0.0243], t: [-0.2425, 0.8525, 0.0243] };
export const angV = v => (225 - 270 * Math.max(0, Math.min(305, v)) / 300) * T, angR = r => (225 - 270 * Math.max(0, Math.min(8.05, r)) / 8) * T;
function drawFace(g, S) {
  const F = '"Helvetica Neue", Arial, sans-serif', tx = (s, x, y, px, c = '#f3f1ea', w = 500) => { g.fillStyle = c; g.font = `${w} ${px}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const disc = (cx, cy, R) => { const q = g.createRadialGradient(cx, cy, R * 0.1, cx, cy, R); q.addColorStop(0, '#15161a'); q.addColorStop(1, '#0a0b0d'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); };
  const tick = (cx, cy, a, r0, r1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy - Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy - Math.sin(a) * r1); g.stroke(); };
  { const [z, y, r] = DIAL.v, [cx, cy] = at(S, z, y), R = r * PX; disc(cx, cy, R); for (let v = 0; v <= 300; v += 5) { const mj = v % 20 === 0, md = v % 10 === 0; tick(cx, cy, angV(v), R * (mj ? 0.83 : md ? 0.87 : 0.91), R * 0.965, mj ? 5 : 2.6, '#f3f1ea'); if (mj) { const a = angV(v); tx(String(v), cx + Math.cos(a) * R * 0.685, cy - Math.sin(a) * R * 0.685, R * (v % 40 ? 0.095 : 0.125)); } } tx('km/h', cx, cy + R * 0.42, R * 0.105); }
  { const [z, y, r] = DIAL.r, [cx, cy] = at(S, z, y), R = r * PX; disc(cx, cy, R); g.strokeStyle = '#d5281c'; g.lineWidth = R * 0.045; g.beginPath(); g.arc(cx, cy, R * 0.945, -angR(7), -angR(8)); g.stroke(); for (let q = 0; q <= 80; q += 2) { const mj = q % 10 === 0; tick(cx, cy, angR(q / 10), R * (mj ? 0.82 : 0.89), R * 0.965, mj ? 6 : 2.8, q >= 70 ? '#ff4a3a' : '#f3f1ea'); if (mj) { const a = angR(q / 10); tx(String(q / 10), cx + Math.cos(a) * R * 0.665, cy - Math.sin(a) * R * 0.665, R * 0.17); } } tx('1/min', cx, cy - R * 0.36, R * 0.095); tx('x1000', cx, cy - R * 0.25, R * 0.095); }
  const small = (D, lab, l, h, warn) => { const [cx, cy] = at(S, D[0], D[1]), R = D[2] * PX; disc(cx, cy, R); for (let i = 0; i <= 4; i++) tick(cx, cy, (210 - 60 * i) * T, R * (i % 2 ? 0.80 : 0.70), R * 0.93, 5, '#f3f1ea'); g.strokeStyle = '#d5281c'; g.lineWidth = R * 0.10; g.beginPath(); warn === 0 ? g.arc(cx, cy, R * 0.86, -210 * T, -188 * T) : g.arc(cx, cy, R * 0.86, 8 * T, 30 * T); g.stroke(); tx(l, cx - R * 0.55, cy + R * 0.52, R * 0.24); tx(h, cx + R * 0.55, cy + R * 0.52, R * 0.24); tx(lab, cx, cy - R * 0.36, R * 0.20); };
  small(DIAL.f, '1/2', '0', '1/1', 0); small(DIAL.t, '°C', 'C', 'H', 1);
}
export function needle(g, S, D, a, len, w, col = '#ff3a26') { const [cx, cy] = at(S, D[0], D[1]), R = D[2] * PX, c = Math.cos(a), s = -Math.sin(a); g.fillStyle = col; g.beginPath(); g.moveTo(cx - s * w - c * R * 0.18, cy + c * w - s * R * 0.18); g.lineTo(cx + c * R * len, cy + s * R * len); g.lineTo(cx + s * w - c * R * 0.18, cy - c * w - s * R * 0.18); g.fill(); g.fillStyle = '#1b1c20'; g.strokeStyle = '#050506'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R * (D[3] ? 0.15 : 0.22), 0, 7); g.fill(); g.stroke(); }
export const spot = at;

// small corrections of the model: dark slats in the chrome kidneys, clear corner lamps with an amber bulb (the model is the US version with red ones)
export function touchM5(kit) {
  const own = (o, f) => { const m = o.material.clone(); f(m); m.needsUpdate = true; o.material = m; };
  for (const o of kit.meshes(/hooda_chrome/)) { const q = kit.panels(o, b => b.hi[2] - b.lo[2] < 0.02); if (q) own(q, m => { m.map = null; m.color.setHex(0x0c0d0f); m.metalness = 0.2; m.roughness = 0.35; }); }
  for (const o of kit.meshes(/headlight[LR]_reflector|LMP_ind/)) { const q = kit.panels(o, b => b.lo[0] > 1.85 && b.hi[0] < 2.02 && Math.min(Math.abs(b.lo[2]), Math.abs(b.hi[2])) > 0.67); if (!q) continue; if (/^LMP/.test(o.name)) { q.material.map = null; q.material.color.setHex(0x8a4a14); q.material.envMapIntensity = 0.5; q.material.clearcoat = 0.2; } else own(q, m => { m.map = null; m.color.setHex(0xa9a69e); m.metalness = 0.5; m.roughness = 0.35; m.envMapIntensity = 0.7; }); }
  for (const o of kit.meshes(/headlight[LR]_chrome_2/)) own(o, m => { m.map = null; m.color.setHex(0x9a5a1c); m.metalness = 0.35; m.roughness = 0.5; m.envMapIntensity = 0.5; });
  for (const o of kit.meshes(/^LMP_head/)) { o.material.emissiveMap = null; o.material.needsUpdate = true; }
  // the clear glass with the angel-eye ring must stay see-through when it is lit, or it hides the projector behind it
  const D = kit.vis.drlMats, was = new Map(); for (const o of kit.meshes(/^LMP_drl/)) { let m = was.get(o.material); if (!m) { m = o.material.clone(); m.opacity = 0.62; m.emissiveIntensity = 0; was.set(o.material, m); const i = D.indexOf(o.material); if (i >= 0) D[i] = m; else D.push(m); } o.material = m; }
}
