// Cabin of the Camry XV80. The 3D model is an empty shell with painted-over windows, so everything inside is built here in the car frame:
// x forward, y up, z right (metres). Layout follows the real car: wide low dash, 12.3" cluster and 12.3" touch screen, slim vents under it, high console.
import * as THREE from 'three';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// padded leather: a box whose sides bulge, with side bolsters, seams drawn in the texture
function pad(l, h, w, { bol = 0, crown = 0.012, r = 0.05, taper = 0, nx = 14, ny = 6, nz = 22 } = {}) {
  const g = new THREE.BoxGeometry(l, h, w, nx, ny, nz), P = g.attributes.position, v = V3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); const c = V3(Math.max(-l / 2 + r, Math.min(l / 2 - r, v.x)), Math.max(-h / 2 + r * 0.9, Math.min(h / 2 - r * 0.9, v.y)), Math.max(-w / 2 + r, Math.min(w / 2 - r, v.z))), d = v.clone().sub(c); if (d.lengthSq() > 1e-9) v.copy(c).add(d.normalize().multiply(V3(r, r * 0.9, r)));
    const u = v.x / l * 2, s = v.z / w * 2, top = Math.max(0, v.y / (h / 2)); v.y += top * (crown * (1 - u * u) * (1 - s * s) + bol * Math.pow(Math.abs(s), 5) * (1 - 0.35 * u * u) - (Math.abs(s) > 0.60 && Math.abs(s) < 0.72 ? 0.006 : 0)); v.z *= 1 - taper * (u + 1) / 2; P.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
const tex = (w, h, draw, rx = 1, ry = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t; };

export function buildCamryCabin(vis, kit, makeScreen, RoundedBox, bake) {
  const S = THREE.MeshStandardMaterial, P = THREE.MeshPhysicalMaterial, hold = kit.hold(), O = (g, m, x = 0, y = 0, z = 0, to = hold) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.receiveShadow = true; q.userData.own = true; to.add(q); return q; };
  const grain = tex(128, 128, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const v = 108 + Math.random() * 44; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 0.8 + Math.random() * 1.6, 0, 7); g.fill(); } }, 8, 8);
  const perf = tex(64, 64, (g, w, h) => { g.fillStyle = '#5b6068'; g.fillRect(0, 0, w, h); g.fillStyle = '#33373d'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(8 + i * 16 + (j % 2) * 8, 8 + j * 16, 2.4, 0, 7); g.fill(); } }, 9, 9);
  const soft = new S({ color: 0x1d1f23, roughness: 0.82, bumpMap: grain, bumpScale: 0.35, envMapIntensity: 0.6 }), softLt = new S({ color: 0x54585f, roughness: 0.78, bumpMap: grain, bumpScale: 0.35, envMapIntensity: 0.6 }), leather = new S({ color: 0x43474e, roughness: 0.55, bumpMap: grain, bumpScale: 0.3, envMapIntensity: 0.7 }), insert = new S({ map: perf, roughness: 0.6, envMapIntensity: 0.6 });
  const piano = new P({ color: 0x08090a, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }), satin = new S({ color: 0xaeb4ba, metalness: 0.9, roughness: 0.32 }), carpet = new S({ color: 0x1a1b1d, roughness: 1, envMapIntensity: 0.2 }), dark = new S({ color: 0x0b0c0d, roughness: 0.9 }), stitch = new S({ color: 0x9aa3ad, roughness: 0.8 });
  const wood = new P({ map: tex(512, 64, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#3b4148'); q.addColorStop(1, '#23272c'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(190,200,210,0.30)'; g.lineWidth = 1.4; for (let i = -2; i < 26; i++) { g.beginPath(); g.moveTo(i * 22, h); g.lineTo(i * 22 + 40, 0); g.stroke(); } }), roughness: 0.3, metalness: 0.4, clearcoat: 0.8 });
  const glow = vis.ambient = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const rb = (w, h, d, r, m, x, y, z, to) => O(new RoundedBox(w, h, d, 4, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), m, x, y, z, to);
  // a strip that follows the dash across the car: section (list of [x, y]) swept along z, the ends swing back toward the doors
  const sweep = (pts, m, z0, z1, curve = 0.10, n = 28, to = hold) => {
    const k = pts.length, pos = [], uv = [], idx = []; let L = [0]; for (let i = 1; i < k; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    for (let j = 0; j <= n; j++) { const z = z0 + (z1 - z0) * j / n, dx = -curve * Math.pow(Math.abs(z) / 0.75, 2.4); for (let i = 0; i < k; i++) { pos.push(pts[i][0] + dx, pts[i][1], z); uv.push((z + 0.75) / 1.5, L[i] / L[k - 1]); } }
    for (let j = 0; j < n; j++) for (let i = 0; i < k - 1; i++) { const a = j * k + i, b = a + k; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const q = O(g, m, 0, 0, 0, to); m.side = THREE.DoubleSide; return q;
  };
  const arc = (cx, cy, r, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });

  // ---- dash
  sweep([[1.02, 0.905], [0.80, 0.925], ...arc(0.66, 0.895, 0.035, 85, 180, 7), [0.628, 0.872]], soft, -0.745, 0.745);                       // upper pad
  sweep([[0.628, 0.872], [0.640, 0.868], [0.640, 0.836], [0.628, 0.832]], wood, -0.745, 0.745);                                              // decor strip
  sweep([[0.6265, 0.8735], [0.6235, 0.8715], [0.6265, 0.8695]], satin, -0.745, 0.745); sweep([[0.6265, 0.8335], [0.6225, 0.8315], [0.6265, 0.8295]], glow, -0.745, 0.745);   // chrome line and the ambient light line under the decor
  sweep([[0.628, 0.832], ...arc(0.640, 0.800, 0.030, 140, 200, 5), [0.625, 0.70], [0.66, 0.58], [0.78, 0.46], [1.02, 0.42]], softLt, -0.745, 0.745);   // knee area
  sweep([[0.612, 0.7935], [0.609, 0.7915], [0.612, 0.7895]], stitch, -0.72, 0.72);
  for (const [z, w] of [[-0.655, 0.12], [0.655, 0.12], [-0.115, 0.19], [0.155, 0.19]]) {   // vents
    const e = Math.abs(z) > 0.5, g = new THREE.Group(); g.position.set(e ? 0.553 : 0.618, e ? 0.852 : 0.805, z); g.rotation.y = e ? Math.sign(z) * 0.32 : 0; g.userData.own = true; hold.add(g); rb(0.03, 0.050, w + 0.012, 0.010, satin, 0.004, 0, 0, g); rb(0.03, 0.042, w, 0.008, dark, -0.001, 0, 0, g); for (let i = -1; i < 2; i++) rb(0.012, 0.0035, w - 0.006, 0.0015, piano, -0.014, i * 0.011, 0, g); rb(0.012, 0.014, 0.016, 0.003, satin, -0.018, 0, w * 0.18, g);
  }
  rb(0.010, 0.095, 0.40, 0.006, softLt, 0.606, 0.665, 0.40); rb(0.012, 0.012, 0.09, 0.004, satin, 0.600, 0.705, 0.40);                       // glove box
  // climate row: knobs with rings, keys between
  rb(0.030, 0.046, 0.40, 0.010, piano, 0.612, 0.752, 0.02); for (const z of [-0.145, 0.185]) { O(new THREE.CylinderGeometry(0.021, 0.023, 0.026, 36).rotateZ(Math.PI / 2), satin, 0.592, 0.752, z); O(new THREE.CylinderGeometry(0.017, 0.017, 0.028, 36).rotateZ(Math.PI / 2), piano, 0.590, 0.752, z); }
  const keys = tex(512, 80, (g, w, h) => { g.fillStyle = '#08090a'; g.fillRect(0, 0, w, h); g.fillStyle = '#dfe5ea'; g.font = '600 26px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['AUTO', 'A/C', 'MODE', 'FRONT', 'REAR', 'SYNC'].forEach((t, i) => g.fillText(t, 44 + i * 85, h / 2)); g.fillStyle = '#272b30'; for (let i = 1; i < 6; i++) g.fillRect(i * 85, 8, 2, h - 16); });
  const kp = O(new THREE.PlaneGeometry(0.262, 0.034), new THREE.MeshStandardMaterial({ map: keys, emissiveMap: keys, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3 }), 0.5955, 0.752, 0.02); kp.rotation.y = -Math.PI / 2;
  // ---- screens
  const panel = (w, h, x, y, z, tilt, yaw, px) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(0, -Math.PI / 2 + yaw, 0); g.userData.own = true; hold.add(g); const t = new THREE.Group(); t.rotation.x = -tilt; g.add(t); rb(w + 0.022, h + 0.024, 0.020, 0.010, piano, 0, 0, -0.0112, t); const s = O(new THREE.PlaneGeometry(w, h), piano, 0, 0, 0.0004, t); return makeScreen(s, px, Math.round(px * h / w)); };
  vis.screens.cluster = panel(0.300, 0.114, 0.585, 0.968, -0.37, 0.20, 0, 960); vis.screens.center = panel(0.292, 0.150, 0.575, 0.962, 0.02, 0.10, -0.06, 768);
  { const q = rb(0.10, 0.030, 0.40, 0.013, soft, 0.632, 1.052, -0.37); q.rotation.z = -0.10; rb(0.12, 0.07, 0.36, 0.02, soft, 0.665, 0.905, -0.37); rb(0.05, 0.05, 0.16, 0.015, dark, 0.622, 0.905, 0.02); }   // hood over the cluster, foot of the screen
  // ---- steering wheel on its column
  const C = vis.meta.steer.c, ax = V3(...vis.meta.steer.axis).normalize(), st = new THREE.Group(); st.name = 'Steer'; st.position.set(...C); st.quaternion.setFromUnitVectors(V3(0, 1, 0), ax); hold.add(st); st.userData.own = true; vis.parts.Steer = st;
  const w = new THREE.Group(); st.add(w); w.rotation.y = -Math.PI / 2;   // local: y = toward the driver, wheel lies in x (right of the driver) / z (down)
  const rimG = new THREE.TorusGeometry(0.183, 0.0165, 18, 72).rotateX(Math.PI / 2); { const p = rimG.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0.15) p.setZ(i, 0.15 + (p.getZ(i) - 0.15) * 0.72); rimG.computeVertexNormals(); } O(rimG, soft, 0, 0, 0, w);
  O(new THREE.CylinderGeometry(0.070, 0.062, 0.045, 40).scale(1.12, 1, 0.92), soft, 0, -0.004, 0.012, w); O(new THREE.TorusGeometry(0.0225, 0.0028, 10, 40).rotateX(Math.PI / 2).scale(1.35, 1, 0.9), satin, 0, 0.0205, 0.008, w); O(new THREE.TorusGeometry(0.012, 0.0024, 10, 32).rotateX(Math.PI / 2).scale(0.8, 1, 1.4), satin, 0, 0.0205, 0.008, w);
  for (const s of [-1, 1]) { const sp = rb(0.105, 0.020, 0.036, 0.009, soft, s * 0.118, -0.004, 0.004, w); sp.rotation.y = s * 0.06; const kpad = rb(0.062, 0.010, 0.036, 0.004, piano, s * 0.106, 0.009, 0.004, w); kpad.rotation.y = s * 0.06; for (let i = 0; i < 4; i++) rb(0.018, 0.004, 0.012, 0.002, satin, s * (0.092 + (i % 2) * 0.028), 0.0145, -0.004 + (i > 1 ? 0.016 : 0), w); const lo = rb(0.018, 0.016, 0.11, 0.007, satin, s * 0.040, -0.006, 0.105, w); lo.rotation.y = s * 0.30; }
  rb(0.20, 0.09, 0.10, 0.03, soft, C[0] + 0.13, C[1] - 0.055, C[2]); for (const s of [-1, 1]) { const q = rb(0.014, 0.012, 0.13, 0.005, dark, C[0] + 0.075, C[1] - 0.005, C[2] + s * 0.115); q.rotation.x = s * -0.22; }   // column shroud and stalks
  // ---- console
  rb(0.98, 0.26, 0.235, 0.04, softLt, 0.12, 0.505, 0.02); rb(0.50, 0.012, 0.205, 0.005, piano, 0.32, 0.638, 0.02); for (const s of [-1, 1]) rb(0.56, 0.008, 0.007, 0.003, satin, 0.30, 0.642, 0.02 + s * 0.106);
  rb(0.15, 0.020, 0.13, 0.008, dark, 0.50, 0.640, 0.02); O(new THREE.CylinderGeometry(0.016, 0.028, 0.045, 28), soft, 0.335, 0.665, -0.025); { const q = rb(0.052, 0.062, 0.048, 0.016, piano, 0.328, 0.705, -0.025); q.rotation.z = 0.18; const r = rb(0.054, 0.008, 0.050, 0.003, satin, 0.323, 0.726, -0.025); r.rotation.z = 0.18; }
  for (const x of [0.225, 0.135]) { O(new THREE.CylinderGeometry(0.040, 0.036, 0.012, 36), dark, x, 0.642, 0.055); O(new THREE.TorusGeometry(0.041, 0.0035, 10, 40).rotateX(Math.PI / 2), satin, x, 0.647, 0.055); } for (let i = 0; i < 4; i++) rb(0.018, 0.006, 0.030, 0.002, satin, 0.25 - i * 0.030, 0.647, -0.050);
  O(pad(0.36, 0.09, 0.215, { crown: 0.010, r: 0.03 }), leather, -0.18, 0.665, 0.02);   // armrest
  // ---- seats
  const seat = (x, z, w0, front) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.userData.own = true; hold.add(g); const q = O(pad(0.50, 0.17, w0, { bol: 0.035, r: 0.055 }), leather, 0, 0.50, 0, g); q.rotation.z = 0.10; const i1 = O(pad(0.40, 0.03, w0 * 0.56, { r: 0.014, crown: 0.006 }), insert, 0.02, 0.590, 0, g); i1.rotation.z = 0.10;
    const b = new THREE.Group(); b.position.set(-0.245, 0.555, 0); b.rotation.z = Math.PI / 2 + 0.36; g.add(b); O(pad(0.62, 0.14, w0 * 0.98, { bol: 0.045, r: 0.055, taper: 0.16 }), leather, 0.30, -0.03, 0, b).scale.y = -1; const i2 = O(pad(0.46, 0.03, w0 * 0.52, { r: 0.014, crown: 0.006 }), insert, 0.28, -0.108, 0, b); i2.scale.y = -1;
    for (const s of [-1, 1]) O(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 12).rotateZ(Math.PI / 2), satin, 0.64, -0.03, s * 0.06, b); O(pad(0.17, 0.105, 0.26, { r: 0.045, crown: 0.012 }), leather, 0.745, -0.035, 0, b); if (front) { rb(0.44, 0.10, w0 * 0.86, 0.02, dark, 0, 0.385, 0, g); rb(0.16, 0.030, 0.012, 0.005, satin, 0.02, 0.42, z < 0 ? -w0 / 2 - 0.004 : w0 / 2 + 0.004, g); rb(0.02, 0.36, 0.36, 0.01, dark, 0.28, 0.052, 0, b).rotation.z = Math.PI / 2; }
  };
  seat(-0.12, -0.375, 0.50, true); seat(-0.12, 0.385, 0.50, true);
  { const y = 0.50, x = -0.93, q = O(pad(0.48, 0.19, 1.30, { r: 0.06, crown: 0.012, nz: 40 }), leather, x, y, 0); q.rotation.z = 0.12; const b = new THREE.Group(); b.position.set(-1.17, 0.56, 0); b.rotation.z = Math.PI / 2 + 0.42; b.userData.own = true; hold.add(b); O(pad(0.58, 0.14, 1.28, { r: 0.06, crown: 0.010, taper: 0.10, nz: 40 }), leather, 0.28, -0.03, 0, b).scale.y = -1;
    for (const s of [-1, 1]) { const a = O(pad(0.38, 0.03, 0.40, { r: 0.014, crown: 0.006 }), insert, x + 0.02, y + 0.100, s * 0.36); a.rotation.z = 0.12; O(pad(0.42, 0.03, 0.38, { r: 0.014, crown: 0.006 }), insert, 0.27, -0.106, s * 0.33, b).scale.y = -1; O(pad(0.13, 0.09, 0.25, { r: 0.04 }), leather, 0.645, -0.03, s * 0.32, b); } O(pad(0.09, 0.08, 0.20, { r: 0.035 }), leather, 0.61, -0.03, 0, b); }
  // ---- floor, tunnel, pedals, mats
  rb(2.05, 0.02, 1.44, 0.008, carpet, -0.25, 0.315, 0); rb(1.60, 0.16, 0.24, 0.05, carpet, -0.45, 0.38, 0.0); for (const s of [-1, 1]) { rb(0.52, 0.012, 0.44, 0.005, soft, 0.36, 0.331, s * 0.38); rb(0.36, 0.012, 0.44, 0.005, soft, -0.58, 0.331, s * 0.38); }
  { const a = rb(0.012, 0.14, 0.05, 0.005, satin, 0.71, 0.45, -0.23); a.rotation.z = -0.45; const b = rb(0.012, 0.065, 0.11, 0.005, dark, 0.70, 0.50, -0.36); b.rotation.z = -0.40; const c = rb(0.02, 0.18, 0.08, 0.008, dark, 0.74, 0.44, -0.56); c.rotation.z = -0.5; }
  // ---- door cards: they hang on the doors and swing with them
  for (const [k, x0, x1, s] of [['LF', -0.26, 0.74, -1], ['RF', -0.26, 0.74, 1], ['LR', -1.02, -0.36, -1], ['RR', -1.02, -0.36, 1]]) {
    const d = vis.parts['Door_' + k]; if (!d) continue; const h = kit.hold(d), cx = (x0 + x1) / 2, L = x1 - x0, F = k[1] === 'F', pn = (l, hh, t, r, m, x, y, z) => { const q = rb(l, hh, t, r, m, x, y, s * z, h); q.rotation.x = s * 0.06; return q; };
    pn(L, 0.60, 0.035, 0.016, softLt, cx, 0.615, 0.742); pn(L * 0.97, 0.10, 0.045, 0.02, soft, cx, 0.885, 0.742); pn(L * 0.86, 0.030, 0.012, 0.005, wood, cx + 0.02, 0.805, 0.722); pn(L * 0.86, 0.005, 0.010, 0.002, glow, cx + 0.02, 0.784, 0.7215); pn(L * 0.62, 0.17, 0.02, 0.009, insert, cx + 0.04, 0.690, 0.7255);
    { const a = O(pad(L * 0.52, 0.055, 0.085, { r: 0.022, crown: 0.004 }), leather, cx - 0.02, 0.640, s * 0.700, h); a.rotation.z = 0.05; } const sw = rb(F ? 0.17 : 0.06, 0.010, 0.050, 0.004, piano, cx + L * 0.17, 0.673, s * 0.700, h); sw.rotation.z = 0.05; for (let i = 0; i < (F && s < 0 ? 4 : 1); i++) rb(0.026, 0.008, 0.016, 0.003, satin, cx + L * 0.17 - 0.03 + (i % 2) * 0.045, 0.681, s * (0.690 + (i > 1 ? 0.022 : 0)), h);
    rb(0.095, 0.020, 0.014, 0.006, satin, cx + L * 0.28, 0.752, s * 0.7175, h); O(new THREE.CylinderGeometry(0.075, 0.078, 0.012, 40).rotateX(Math.PI / 2), dark, x1 - 0.13, 0.46, s * 0.722, h); O(new THREE.TorusGeometry(0.077, 0.003, 8, 48), satin, x1 - 0.13, 0.46, s * 0.716, h); pn(L * 0.5, 0.09, 0.03, 0.012, dark, cx - 0.06, 0.42, 0.722);
  }
  // roof lining, visors, lamp, belts
  { const g = new THREE.PlaneGeometry(1.36, 1.04, 12, 10).rotateX(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 0.68, z = p.getZ(i) / 0.52; p.setY(i, -0.045 * x * x - 0.035 * z * z); } g.computeVertexNormals(); O(g, new S({ color: 0x8b8f94, roughness: 1, envMapIntensity: 0.35, side: THREE.DoubleSide }), -0.66, 1.402, 0); }
  for (const s of [-1, 1]) { const q = rb(0.13, 0.010, 0.33, 0.004, softLt, 0.165, 1.357, s * 0.30); q.rotation.z = -0.20; const b = O(new THREE.PlaneGeometry(0.045, 0.60), new S({ color: 0x15161a, roughness: 0.8, side: THREE.DoubleSide }), -0.34, 0.86, s * 0.690); b.rotation.set(0, s > 0 ? Math.PI / 2 - 1.57 : 0, 0); } 
  bake(hold, o => o === st); bake(st); for (const k of ['LF', 'RF', 'LR', 'RR']) { const d = vis.parts['Door_' + k]; if (d) for (const c of d.children) if (c.isGroup) bake(c); }
  const lamp = vis.domeLamp = new THREE.PointLight(0xfff0dc, 0, 2.2, 1.6); lamp.position.set(-0.1, 1.25, 0); hold.add(lamp);
}
