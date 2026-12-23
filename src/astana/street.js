// Street-level detail: trees with leaf cards, spruces, kerbs, crossings, traffic lights, bus stops, paving around houses, entrances and roof plant, parked cars.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const col = (g, c) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(typeof c === 'function' ? c(q.attributes.position, i) : c, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
const noUv = g => { g.deleteAttribute('uv'); return g; };
export function leafTexture(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = 'rgba(92,120,58,0)'; g.clearRect(0, 0, 256, 256);
  // left half: leaf cluster, right strip: bark
  for (let k = 0; k < 420; k++) { const a = rnd() * 6.283, r = Math.pow(rnd(), 0.6) * 84, x = 96 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 1.25, s = 6 + rnd() * 7, L = 70 + rnd() * 90 + (128 - y) * 0.18; g.save(); g.translate(x, y); g.rotate(rnd() * 6.28); g.fillStyle = `rgb(${L * 0.80 | 0},${L * 1.02 | 0},${L * 0.46 | 0})`; g.beginPath(); g.ellipse(0, 0, s, s * 0.52, 0, 0, 7); g.fill(); g.restore(); }
  g.fillStyle = '#6d6257'; g.fillRect(200, 0, 56, 256); for (let k = 0; k < 240; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '40,34,30' : '150,140,126'},0.35)`; g.fillRect(200 + rnd() * 56, rnd() * 256, 1.5 + rnd() * 2, 8 + rnd() * 26); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// the same cards without leaves: a spray of bare twigs
export function twigTexture(rnd) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.clearRect(0, 0, 256, 256); g.lineCap = 'round';
  const br = (x, y, a, l, w) => { if (l < 9) return; const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l; g.strokeStyle = `rgb(${84 + rnd() * 26 | 0},${72 + rnd() * 20 | 0},${62 + rnd() * 18 | 0})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); const n = 2 + (rnd() < 0.5 ? 1 : 0); for (let k = 0; k < n; k++) br(x1, y1, a + (k - (n - 1) / 2) * 0.62 + (rnd() - 0.5) * 0.35, l * (0.68 + rnd() * 0.16), Math.max(1.7, w * 0.72)); };
  for (const a of [-1.57, -2.15, -0.95]) br(96, 236, a, 52, 5.5);
  g.clearRect(192, 0, 64, 256); g.fillStyle = '#6d6257'; g.fillRect(200, 0, 56, 256); for (let k = 0; k < 240; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '40,34,30' : '150,140,126'},0.35)`; g.fillRect(200 + rnd() * 56, rnd() * 256, 1.5 + rnd() * 2, 8 + rnd() * 26); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// deciduous tree: tapering trunk, three limbs, ~20 leaf cards on an ellipsoid with normals pointing outwards (soft, round lighting)
export function treeGeometry(rnd, { h = 7, r = 1.9, ry = 2.4, cards = 22, size = 2.3 } = {}) {
  const parts = [], cy = h - ry * 0.95, bark = g => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.80 + uv.getX(i) * 0.18, uv.getY(i)); return g; };
  parts.push(col(bark(new THREE.CylinderGeometry(0.05, 0.13, cy + 0.4, 7, 1, true).translate(0, (cy + 0.4) / 2, 0)), [1, 1, 1]));
  for (let k = 0; k < (cards < 12 ? 0 : 3); k++) { const a = k * 2.1 + rnd(), g = new THREE.CylinderGeometry(0.025, 0.065, 1.7, 5, 1, true).translate(0, 0.85, 0).rotateZ(0.7).rotateY(a).translate(0, cy - 0.9 + k * 0.25, 0); parts.push(col(bark(g), [0.95, 0.95, 0.95])); }
  for (let k = 0; k < cards; k++) {
    const u = 1 - 2 * (k + 0.5) / cards, a = k * 2.399963, s = Math.sqrt(1 - u * u), n = new THREE.Vector3(Math.cos(a) * s, u, Math.sin(a) * s), rr = 0.55 + rnd() * 0.32, p = new THREE.Vector3(n.x * r * rr, cy + n.y * ry * rr, n.z * r * rr), g = new THREE.PlaneGeometry(size, size * 1.15, 1, 1), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.02 + uv.getX(i) * 0.70, uv.getY(i)); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 1.2, rnd() * 6.28, (rnd() - 0.5) * 1.2)); g.applyQuaternion(q); g.translate(p.x, p.y, p.z);
    const N = g.attributes.normal; for (let i = 0; i < N.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(g.attributes.position, i).sub(new THREE.Vector3(0, cy - 0.5, 0)).normalize(); N.setXYZ(i, v.x, v.y * 0.8 + 0.25, v.z); }
    const ao = 0.62 + 0.38 * (p.y - (cy - ry)) / (2 * ry); parts.push(col(g, [ao, ao, ao]));
  }
  return mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)), false);
}
export function spruceGeometry(far) {
  const parts = [noUv(col(new THREE.CylinderGeometry(0.09, 0.14, 1.2, 6).translate(0, 0.6, 0), [0.42, 0.34, 0.28]))];
  for (let k = 0; k < 7; k += far ? 2 : 1) { const t = k / 6, r = 1.75 * (1 - t * 0.86), hh = 1.75 - t * 0.5, y = 0.8 + k * 0.95, g = new THREE.ConeGeometry(r, far ? hh * 1.5 : hh, far ? 6 : 14, 1, true).translate(0, y + hh / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const rr = Math.hypot(p.getX(i), p.getZ(i)); if (rr > r * 0.9) { const j = i % 2 ? 0.80 : 1.06; p.setX(i, p.getX(i) * j); p.setZ(i, p.getZ(i) * j); p.setY(i, p.getY(i) - (i % 2 ? -0.12 : 0.18)); } } g.computeVertexNormals(); parts.push(noUv(col(g, (P, i) => { const rr = Math.hypot(P.getX(i), P.getZ(i)) / r, s = 0.45 + 0.65 * rr; return [0.105 * s, 0.185 * s, 0.085 * s]; }))); }
  return mergeGeometries(parts, false);
}
// low-poly saloon in one draw: vertex colour black for glass / tyres, white for paint (tinted per instance)
export function parkedCarGeometry() {
  const side = (pts, w, z0) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 2 }).translate(0, 0, -w / 2); };
  const body = side([[-2.2, 0.32], [-2.28, 0.55], [-2.22, 0.86], [-1.5, 0.96], [0.75, 0.94], [1.95, 0.80], [2.24, 0.62], [2.24, 0.34]], 1.62), cabin = side([[-1.55, 0.95], [-1.0, 1.38], [0.05, 1.42], [0.85, 0.95]], 1.34), roof = side([[-0.98, 1.38], [-0.9, 1.44], [0.0, 1.47], [0.06, 1.41]], 1.28), P = [noUv(col(body, [1, 1, 1])), noUv(col(cabin, [0.05, 0.06, 0.07])), noUv(col(roof, [1, 1, 1]))];
  for (const x of [-1.38, 1.38]) for (const z of [-0.78, 0.78]) { P.push(noUv(col(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 16).rotateX(Math.PI / 2).translate(x, 0.33, z), [0.035, 0.035, 0.04]))); P.push(noUv(col(new THREE.CylinderGeometry(0.20, 0.20, 0.26, 10).rotateX(Math.PI / 2).translate(x, 0.33, z), [0.6, 0.62, 0.65]))); }
  for (const z of [-0.6, 0.6]) { P.push(noUv(col(new THREE.BoxGeometry(0.06, 0.13, 0.34).translate(2.24, 0.68, z), [1.2, 1.2, 1.2]))); P.push(noUv(col(new THREE.BoxGeometry(0.06, 0.14, 0.36).translate(-2.27, 0.74, z), [0.6, 0.03, 0.03]))); }
  return mergeGeometries(P, false);
}
export function stripeTexture() { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d'); g.clearRect(0, 0, 128, 32); g.fillStyle = 'rgba(236,236,230,0.92)'; g.fillRect(0, 0, 64, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
// round and special buildings; returns { solid: [geometry with colour], glass: [...] } around the origin, y up
export function shape(d) {
  const solid = [], glass = [], S = (g, c) => solid.push(noUv(col(g, c))), Gl = (g, c) => glass.push(noUv(col(g, c))), w = [0.90, 0.88, 0.82];
  const box = (W, H, D, x, y, z) => new THREE.BoxGeometry(W, H, D).translate(x, y, z), el = (g, a, b) => g.scale(a, 1, b);
  if (d.k === 'opera' || d.k === 'ballet') { const B = d.k === 'opera' ? [96, 62, 22] : [70, 44, 16]; S(box(B[0], B[2], B[1], 0, B[2] / 2, 0), w); S(box(B[0] * 0.62, B[2] * 0.7, B[1] * 0.5, 0, B[2] * 1.35, -B[1] * 0.12), w); S(box(B[0] * 0.7, 1.4, 14, 0, 0.7, B[1] / 2 + 8), [0.75, 0.73, 0.68]);
    const n = 9, W = B[0] * 0.6; for (let i = 0; i < n; i++) S(new THREE.CylinderGeometry(0.95, 1.15, B[2] - 4, 18).translate(-W / 2 + i * W / (n - 1), (B[2] - 4) / 2 + 1.4, B[1] / 2 + 9), w); S(box(W + 6, 2.6, 13, 0, B[2] - 1.2, B[1] / 2 + 5.5), w); const p = new THREE.Shape(); p.moveTo(-W / 2 - 3, 0); p.lineTo(W / 2 + 3, 0); p.lineTo(0, 8.5); S(new THREE.ExtrudeGeometry(p, { depth: 11, bevelEnabled: false }).translate(0, B[2], B[1] / 2), w); for (let i = 0; i < 11; i++) for (const s of [-1, 1]) Gl(box(0.5, B[2] * 0.6, 3.2, s * (B[0] / 2 + 0.05), B[2] * 0.5, -B[1] / 2 + 5 + i * 5.2), [0.18, 0.24, 0.3]); for (let i = 0; i < 8; i++) Gl(box(4, B[2] * 0.62, 0.5, -W / 2 + 4 + i * (W - 8) / 7, B[2] * 0.42, B[1] / 2 + 0.1), [0.2, 0.26, 0.32]); }
  else if (d.k === 'library') { const P = []; for (let i = 0; i <= 22; i++) { const a = i / 22 * Math.PI; P.push(new THREE.Vector2(22 + 26 * Math.sin(a) * (0.85 + 0.15 * Math.cos(a)), 3 + 26 * i / 22)); } Gl(new THREE.LatheGeometry(P, 64), [0.42, 0.55, 0.62]); for (let k = 0; k < 6; k++) { const y = 6 + k * 4.2, a = (y - 3) / 26 * Math.PI, r = 22 + 26 * Math.sin(a) * (0.85 + 0.15 * Math.cos(a)); S(new THREE.TorusGeometry(r + 0.2, 0.45, 6, 72).rotateX(Math.PI / 2 + 0.05 * (k % 2 ? 1 : -1)).translate(0, y, 0), [0.85, 0.87, 0.88]); } S(new THREE.CylinderGeometry(23, 23, 1.2, 48).translate(0, 29.2, 0), [0.6, 0.62, 0.64]); S(new THREE.CylinderGeometry(20, 24, 4, 48).translate(0, 2, 0), [0.7, 0.7, 0.68]); }
  else if (d.k === 'circus') { S(new THREE.CylinderGeometry(20, 26, 7, 48).translate(0, 3.5, 0), [0.75, 0.76, 0.78]); S(new THREE.LatheGeometry([[0, 0], [20, 0], [43, 6], [45, 7.5], [43, 9], [24, 13], [22, 16], [14, 20], [0, 22]].map(p => new THREE.Vector2(p[0], p[1] + 6)), 72), [0.72, 0.80, 0.88]); Gl(new THREE.TorusGeometry(44.6, 0.9, 8, 72).rotateX(Math.PI / 2).translate(0, 13.5, 0), [0.25, 0.4, 0.6]); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; S(new THREE.CylinderGeometry(0.5, 0.7, 11, 8).translate(Math.cos(a) * 34, 5.5, Math.sin(a) * 34), [0.85, 0.86, 0.88]); } }
  else if (d.k === 'arena') { const c = new THREE.Color(d.col), C = [c.r, c.g, c.b]; Gl(el(new THREE.CylinderGeometry(0.97, 0.90, d.h * 0.42, 72, 1, true).translate(0, d.h * 0.21, 0), d.a, d.b), [0.22, 0.30, 0.36]); S(el(new THREE.LatheGeometry([[0.90, 0.36], [1.0, 0.44], [1.03, 0.62], [0.98, 0.82], [0.80, 0.97], [0.45, 1.0], [0, 1.0]].map(p => new THREE.Vector2(p[0], p[1] * d.h)), 72), d.a, d.b), C); for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; S(new THREE.BoxGeometry(1.1, d.h * 0.46, 1.1).translate(Math.cos(a) * d.a * 0.985, d.h * 0.23, Math.sin(a) * d.b * 0.985), [0.8, 0.82, 0.84]); } }
  else if (d.k === 'velo') { const c = new THREE.Color(d.col), g = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(d.a, d.h, d.b); S(g, (P, i) => { const s = 0.88 + 0.12 * Math.sign(Math.sin(P.getX(i) * 0.35)); return [c.r * s, c.g * s, c.b * s]; }); Gl(new THREE.TorusGeometry(1, 0.03, 6, 64).rotateX(Math.PI / 2).scale(d.a * 1.0, 60, d.b * 1.0).translate(0, 2.4, 0), [0.2, 0.28, 0.36]); }
  else if (d.k === 'palace') { Gl(new THREE.CylinderGeometry(92, 78, 28, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.62).translate(0, 14, 0), [0.28, 0.46, 0.66]); for (let i = 0; i < 18; i++) for (const s of [-1, 1]) for (const q of [-1, 1]) { const x = -56 + i * 6.6, z = s * 37.6, g = new THREE.CylinderGeometry(0.28, 0.28, 30, 5).rotateZ(q * 0.42).translate(x, 14, z); S(g, [0.95, 0.96, 0.97]); } S(new THREE.BoxGeometry(131, 1.2, 82).translate(0, 28.4, 0), [0.88, 0.9, 0.92]); }
  return { solid: solid.length ? mergeGeometries(solid.map(g => (g.index ? g.toNonIndexed() : g)), false) : null, glass: glass.length ? mergeGeometries(glass.map(g => (g.index ? g.toNonIndexed() : g)), false) : null };
}
