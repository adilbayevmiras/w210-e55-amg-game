// Cabins modelled in Blender (cabin/*.py): geometry with baked ambient occlusion comes from cabin-<car>.js, the materials and their fine textures are made here.
import * as THREE from 'three';
const tex = (c, srgb, rx, ry = rx) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t; };
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// height field (tileable) -> normal map
function normalFrom(N, H, k) { return cv(N, N, g => { const im = g.createImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], b = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x], n = 1 / Math.hypot(a * k, b * k, 1), i = (y * N + x) * 4; im.data[i] = 127.5 - a * k * n * 127.5; im.data[i + 1] = 127.5 + b * k * n * 127.5; im.data[i + 2] = 127.5 + n * 127.5; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }); }
function cells(N, n) { const P = Array.from({ length: n * n }, (_, i) => [((i % n) + 0.15 + rnd() * 0.7) / n * N, (Math.floor(i / n) + 0.15 + rnd() * 0.7) / n * N]), H = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const cx = Math.floor(x / N * n), cy = Math.floor(y / N * n); let a = 1e9, b = 1e9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = P[((cy + j + n) % n) * n + (cx + i + n) % n]; let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy); const d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; } H[y * N + x] = Math.min(1, (b - a) / (N / n) * 2.4); } return H; }
let LIB = null;
function textures() {
  if (LIB) return LIB; const N = 256, grain = normalFrom(N, cells(N, 30), 1.9), soft = normalFrom(N, cells(N, 34), 1.3);
  // diamond quilting: 58 mm pitch, puffed cells, sunken seams; colour map carries the thread and the perforation
  const Q = new Float32Array(N * N), dia = (x, y) => { const u = (x + y) / N, v = (x - y) / N, f = t => Math.abs(((t % 1) + 1) % 1 - 0.5) * 2; return [1 - f(u + 0.5), 1 - f(v + 0.5)]; }; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [a, b] = dia(x, y); Q[y * N + x] = Math.pow(Math.min(a, b) < 0 ? 0 : Math.min(a, b), 0.45) * 9; }
  const quiltC = cv(N, N, (g, w) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, w); const im = g.getImageData(0, 0, w, w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const [a, b] = dia(x, y), m = Math.min(a, b), i = (y * w + x) * 4; let v = 242 - 70 * Math.max(0, 1 - m / 0.07); if (m > 0.02 && m < 0.05 && ((x >> 2) + (y >> 2)) % 3) v = 255; if (m > 0.30 && x % 11 < 3 && y % 11 < 3) v = 120; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; } g.putImageData(im, 0, 0); });
  const perfC = cv(128, 128, (g, w) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, w); for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { g.fillStyle = '#6a6a6a'; g.beginPath(); g.arc(i * 8 + (j % 2 ? 6 : 2), j * 8 + 4, 1.5, 0, 7); g.fill(); } });
  // open-pore walnut: straight, slightly wandering grain, darker bands, short pores
  const walnut = cv(1024, 512, (g, w, h) => {
    g.fillStyle = '#4a2f1e'; g.fillRect(0, 0, w, h); const wob = (y, x) => Math.sin(x * 0.0061 + y * 0.021) * 5 + Math.sin(x * 0.0184 + y * 0.008) * 2.2;
    for (let k = 0; k < 26; k++) { const y0 = rnd() * h, b = 6 + rnd() * 26, a = 0.05 + rnd() * 0.12; for (const dy of [-h, 0, h]) { g.strokeStyle = rnd() < 0.55 ? `rgba(24,12,6,${a})` : `rgba(140,92,56,${a})`; g.lineWidth = b; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, y0 + dy + wob(y0, x)); g.stroke(); } }
    for (let k = 0; k < 620; k++) { const y0 = rnd() * h, d = rnd() < 0.6, a = 0.08 + rnd() * 0.26; g.strokeStyle = d ? `rgba(20,10,5,${a})` : `rgba(168,116,74,${a * 0.7})`; g.lineWidth = 0.6 + rnd() * 1.1; const x0 = rnd() * w, L = 180 + rnd() * 900; g.beginPath(); for (let x = x0; x <= x0 + L; x += 14) g.lineTo(x, y0 + wob(y0, x)); g.stroke(); }
    for (let k = 0; k < 2600; k++) { const y = rnd() * h, x = rnd() * w; g.fillStyle = `rgba(12,6,3,${0.25 + rnd() * 0.4})`; g.fillRect(x, y + wob(y, x), 5 + rnd() * 16, 0.9); }
  });
  const weave = cv(128, 128, (g, w) => { g.fillStyle = '#555a60'; g.fillRect(0, 0, w, w); for (let i = -16; i < 32; i++) { g.strokeStyle = i % 2 ? '#8d949b' : '#30343a'; g.lineWidth = 3; g.beginPath(); g.moveTo(i * 8, w); g.lineTo(i * 8 + 64, 0); g.stroke(); } });
  const pile = cv(128, 128, (g, w) => { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, w); for (let i = 0; i < 5200; i++) { const v = 168 + rnd() * 80 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * w, rnd() * w, 1, 2); } }), grille = cv(64, 64, (g, w) => { g.fillStyle = '#cfd2d5'; g.fillRect(0, 0, w, w); g.fillStyle = '#17181a'; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(i * 8 + (j % 2 ? 6 : 2), j * 8 + 4, 2.5, 0, 7); g.fill(); } });
  return LIB = { grain, soft, quilt: normalFrom(N, Q, 0.42), quiltC, perfC, walnut, weave, pile, grille };
}
// colours (sRGB) by car
const LOOK = {
  camry: { soft: 0x26272b, soft2: 0x3a3a3d, lea1: 0x9c9184, lea2: 0x2a2a2d, leaS: 0x1d1e21, head: 0xc4beb3, carpet: 0x4a4a4e, mat: 0x3c3c40, stitch: 0xcfc6b8, belt: 0x3a3a3c, trim: 'weave', quilt: 'perf', amb: 0x2f86ff },
  maybach: { soft: 0x2b211d, soft2: 0x9d8d79, lea1: 0xd8cab4, lea2: 0x4a372d, leaS: 0x231b18, head: 0xd6cab8, carpet: 0x5e5046, mat: 0x86735f, stitch: 0xe9dcc6, belt: 0x5a4a3e, trim: 'walnut', quilt: 'quilt', amb: 0xff9a4a },
};
export const hasCabin = k => !!LOOK[k];
function material(name, kind, vis) {
  const L = LOOK[kind], T = textures(), S = THREE.MeshStandardMaterial, V2 = (x, y = x) => new THREE.Vector2(x, y), N = (c, r, k) => ({ normalMap: tex(c, false, r), normalScale: V2(k) });
  const leather = (col, k = 0.5, r = 0.52) => new S({ color: col, roughness: r, ...N(T.grain, 17, k), envMapIntensity: 0.5 });
  switch (name) {
    case 'soft': return new S({ color: L.soft, roughness: 0.78, ...N(T.soft, 18, 0.45), envMapIntensity: 0.5 });
    case 'soft2': return new S({ color: L.soft2, roughness: 0.75, ...N(T.soft, 18, 0.4), envMapIntensity: 0.5 });
    case 'lea1': return leather(L.lea1); case 'lea2': return leather(L.lea2); case 'leaS': return leather(L.leaS, 0.35, 0.45);
    case 'quilt': case 'quilt2': return L.quilt === 'quilt' ? new S({ color: L.lea1, map: tex(T.quiltC, true, 1 / 0.082), normalMap: tex(T.quilt, false, 1 / 0.082), normalScale: V2(0.9), roughness: 0.5, envMapIntensity: 0.55 }) : new S({ color: name === 'quilt2' ? L.lea1 : 0xa89c8d, map: tex(T.perfC, true, 1 / 0.09), ...N(T.grain, 9, 0.35), roughness: 0.55, envMapIntensity: 0.5 });
    case 'trim': return L.trim === 'walnut' ? new THREE.MeshPhysicalMaterial({ map: tex(T.walnut, true, 1.25, 2.5), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 0.7 }) : new S({ map: tex(T.weave, true, 28), roughness: 0.32, metalness: 0.55, envMapIntensity: 0.9 });
    case 'frit': return new S({ color: 0x0a0a0b, roughness: 0.55, envMapIntensity: 0.3, side: THREE.DoubleSide }); case 'piano': return new S({ color: 0x08080a, roughness: 0.08, envMapIntensity: 0.9 }); case 'satin': return new S({ color: 0xa9adb1, metalness: 1, roughness: 0.34, envMapIntensity: 0.85 }); case 'satin2': return new S({ color: 0x5d6063, metalness: 0.95, roughness: 0.38, envMapIntensity: 0.8 }); case 'icon': return new S({ color: 0xd9dde0, emissive: 0xffffff, emissiveIntensity: 0.10, roughness: 0.5 }); case 'dark': return new S({ color: 0x0b0b0d, roughness: 0.85 });
    case 'carpet': return new S({ color: L.carpet, map: tex(T.pile, true, 9), roughness: 1, envMapIntensity: 0.3 }); case 'mat': return new S({ color: L.mat, map: tex(T.pile, true, 14), roughness: 1, envMapIntensity: 0.3 });
    case 'head': return new S({ color: L.head, map: tex(T.pile, true, 34), roughness: 1, envMapIntensity: 0.4 }); case 'stitch': return new S({ color: L.stitch, roughness: 0.7 }); case 'belt': return new S({ color: L.belt, roughness: 0.75 });
    case 'speaker': return new S({ color: 0xb9bcc0, map: tex(T.grille, true, 24), metalness: 0.8, roughness: 0.4 }); case 'btn': return new S({ color: 0x2a2b2f, roughness: 0.42 }); case 'red': return new S({ color: 0xa81616, roughness: 0.4 }); case 'lampw': return new S({ color: 0xf3efe6, emissive: 0xfff0dc, emissiveIntensity: 0.15, roughness: 0.4 });
    case 'glow': return vis.ambient = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false }); case 'mirror_in': return new S({ color: 0xdfe4e8, metalness: 1, roughness: 0.02 });
    case 'keys': { const c = cv(768, 120, (g, w, h) => { g.fillStyle = '#08090a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e4e9ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 38px Arial'; ['AUTO', 'A/C', 'MODE', 'MAX', 'REAR', 'OFF'].forEach((t, i) => g.fillText(t, 64 + i * 128, h / 2)); g.fillStyle = '#26292d'; for (let i = 1; i < 6; i++) g.fillRect(i * 128 - 1, 14, 3, h - 28); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; return new S({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.25 }); }
  }
  return new S({ color: 0x333333 });
}
// everything of the old model that sits inside the new cabin goes
const CUT = {
  camry: { zlo: 0.745, belt: 0.93, z0: 0.715, z1: 0.52, y0: 0.335, y1: 1.405, arch: 0.035, ws: [1.065, 0.94, 1.95], rs: [-1.66, 1.05, 2.2] },
  maybach: { zlo: 0.775, belt: 0.99, z0: 0.745, z1: 0.565, y0: 0.335, y1: 1.455, arch: 0.055, ws: [1.13, 0.92, 1.82], rs: [-1.80, 1.08, 1.9] },
};
export function clearCabin(vis, kit, cutByCentre) {
  const c = CUT[vis.kind], test = e => (x, y, z) => { const zl = y < c.belt ? c.zlo : c.z0 + (c.z1 - c.z0) * (y - c.belt) / (c.y1 - c.belt); return Math.abs(z) < zl + e * 0.4 && y > c.y0 && y < c.y1 + e - c.arch * (z / c.z1) ** 2 && x < c.ws[0] + e * 1.4 - (y - c.ws[1]) * c.ws[2] && x > c.rs[0] + Math.max(0, y - c.rs[1]) * c.rs[2]; }, inside = test(0), wide = test(0.045);
  for (const o of kit.meshes()) { if (o.material === vis.windowGlass || /^LMP_/.test(o.name)) continue; if (!/^PAINT/.test(o.material.name)) cutByCentre(kit, o, (x, y, z) => x > -0.1 && x < 0.80 && y > 1.12 && Math.abs(z) < 0.44 && x < c.ws[0] - (y - c.ws[1]) * c.ws[2] + 0.25, true)?.removeFromParent();
    const m = /^PAINT/.test(o.material.name) ? cutByCentre(kit, o, inside) : cutByCentre(kit, o, wide, true); if (m) m.visible = false; }
}
export function attachCabin(vis, kit, scene, makeScreen) {
  const mats = {}, holds = {}, L = LOOK[vis.kind], st = vis.meta.steer; vis.ambientHex = L.amb;
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    const q = /^CAB_(\w+?)__(\w+)$/.exec(o.name) || (o.parent && /^CAB_(\w+?)__(\w+)$/.exec(o.parent.name)); if (!o.isMesh || !q) return; const [, part, name] = q;
    if (!holds[part]) {
      if (part === 'Steer') { const h0 = kit.hold(), pv = new THREE.Group(); pv.name = 'Steer'; pv.position.set(...st.c); pv.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...st.axis).normalize()); h0.add(pv); vis.parts.Steer = pv; holds[part] = kit.hold(pv); }
      else holds[part] = part === 'Body' ? kit.hold() : kit.hold(vis.parts[part] || kit.body);
    }
    const m = new THREE.Mesh(o.geometry, null); m.name = 'Cabin_' + name; m.applyMatrix4(o.matrixWorld); m.receiveShadow = true; m.userData.own = true; holds[part].add(m);
    if (name === 'scrK') { vis.screens.cluster = makeScreen(m, 960, 370, false); return; } if (name === 'scrC') { const p = vis.kind === 'maybach'; vis.screens.center = makeScreen(m, p ? 640 : 768, p ? 768 : 416, false); return; }
    if (name === 'scrR' || name === 'scrT') { const s = makeScreen(m, 512, name === 'scrR' ? 304 : 384, false); rearScreen(s, name); return; }
    if (!mats[name]) { mats[name] = material(name, vis.kind, vis); mats[name].name = name === 'mirror_in' ? 'mirror_in' : 'Cabin'; if (!mats[name].isMeshBasicMaterial && name !== 'mirror_in') mats[name].vertexColors = true; } m.material = mats[name]; if (name === 'mirror_in') { m.name = 'mirror_in'; m.userData.own = false; }
  });
}
function rearScreen({ g, W, H, t }, name) {
  const b = g.createLinearGradient(0, 0, W, H); b.addColorStop(0, '#1b1420'); b.addColorStop(1, '#0a0d14'); g.fillStyle = b; g.fillRect(0, 0, W, H); g.textBaseline = 'middle'; g.textAlign = 'left';
  if (name === 'scrR') { g.fillStyle = '#f3ede2'; g.font = '300 40px Arial'; g.fillText('Добрый вечер', 28, 52); ['#7a3b2a', '#2a5a6e', '#5a4a86'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.roundRect ? g.roundRect(28 + i * 158, 100, 142, 130, 14) : g.rect(28 + i * 158, 100, 142, 130); g.fill(); }); g.fillStyle = '#d9d2c6'; g.font = '500 20px Arial'; ['Музыка', 'Климат', 'Сиденье'].forEach((s, i) => g.fillText(s, 42 + i * 158, 208)); g.fillStyle = '#b9b2a6'; g.fillText('22°', 28, 268); g.fillText('Астана', W - 100, 268); }
  else { g.fillStyle = '#f3ede2'; g.font = '300 44px Arial'; g.fillText('Массаж', 34, 70); for (let i = 0; i < 4; i++) { g.fillStyle = i === 1 ? '#ff9a4a' : '#3a3440'; g.beginPath(); g.arc(90 + i * 110, 200, 40, 0, 7); g.fill(); } }
  t.needsUpdate = true;
}
