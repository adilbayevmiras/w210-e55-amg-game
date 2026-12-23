import { WashStation } from './wash.js';
import { asphaltShading } from './astana/city.js';
// Maps. Every track exposes: nearest(x,y,hint)->{i,lat,p,s}, surfaceMu(lat), wall(lat)->limit|null, startPose(slot),
// update(sCar), dispose(), closed, length, pts [{x,y,h,s}], name, minimap.
import * as THREE from 'three';
import { Road } from './road.js';

const SRGB = THREE.SRGBColorSpace;
function canvasTex(w, h, draw, repeatT = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = SRGB; t.anisotropy = 8;
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = repeatT ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; return t;
}
function noise(g, w, h, amp) { const img = g.getImageData(0, 0, w, h); for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * amp; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; } g.putImageData(img, 0, 0); }

// closed-loop centreline from control points via centripetal Catmull-Rom, resampled every `step` m
function loopFromControls(ctrl, step = 2) {
  const n = ctrl.length, dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, t2 = t * t, t3 = t2 * t;
      dense.push([0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
                  0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  // resample uniformly
  const out = []; let acc = 0; out.push(dense[0]);
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length]; let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t0 = 0;
    while (acc + d * (1 - t0) >= step) { const need = step - acc; const t = t0 + need / d; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); t0 = t; acc = 0; }
    acc += d * (1 - t0);
  }
  if (Math.hypot(out[out.length - 1][0] - out[0][0], out[out.length - 1][1] - out[0][1]) < step * 0.5) out.pop();
  const pts = out.map((p, i) => ({ x: p[0], y: p[1], h: 0, s: i * step, k: 0 }));
  const N = pts.length;
  for (let i = 0; i < N; i++) { const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N]; pts[i].h = Math.atan2(b.y - a.y, b.x - a.x); }
  for (let i = 0; i < N; i++) { const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N]; let dh = b.h - a.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); pts[i].k = dh / (2 * step); }
  return pts;
}

// ribbon along pts[i0..i1] (indices may wrap for closed loops)
function ribbon(pts, idx, w, off, vScale, y = 0) {
  const pos = [], uvs = [], ind = [];
  idx.forEach((i, k) => {
    const p = pts[i]; const nx = -Math.sin(p.h), ny = Math.cos(p.h);
    const cx = p.x + nx * off, cy = p.y + ny * off;
    pos.push(cx + nx * w / 2, y, -(cy + ny * w / 2), cx - nx * w / 2, y, -(cy - ny * w / 2));
    const v = (k * (pts[1].s - pts[0].s)) / vScale; uvs.push(0, v, 1, v);
  });
  for (let k = 0; k < idx.length - 1; k++) { const a = 2 * k; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(ind); g.computeVertexNormals(); return g;
}

class BaseTrack {
  constructor(scene) { this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.closed = true; this.wallW = null; this.drift = false; }
  nearestLoop(x, y, hint = 0) {
    const N = this.pts.length; let best = hint, bd = Infinity;
    const scan = (lo, hi) => { for (let j = lo; j <= hi; j++) { const i = ((j % N) + N) % N, p = this.pts[i]; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = i; } } };
    scan(hint - 40, hint + 40);
    if (bd > 900) scan(0, N - 1);
    const p = this.pts[best]; const lat = -(x - p.x) * Math.sin(p.h) + (y - p.y) * Math.cos(p.h);
    return { i: best, lat, p, s: p.s };
  }
  nearest(x, y, hint) { return this.nearestLoop(x, y, hint); }
  surfaceMu(lat) { return Math.abs(lat) < this.width / 2 + 0.8 ? 1.0 : 0.6; }
  update() {}
  dispose() { this.scene.remove(this.group); this.group.traverse(o => { o.geometry?.dispose?.(); }); }
  pose(i, lat, back = 0) { const N = this.pts.length; const p = this.pts[((i - back) % N + N) % N]; return { x: p.x - Math.sin(p.h) * lat, y: p.y + Math.cos(p.h) * lat, yaw: p.h }; }
  addMesh(geo, mat, y = 0, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.receiveShadow = shadow; this.group.add(m); return m; }
  guardrail(off, idx) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xb9c0c6, metalness: 0.7, roughness: 0.35 });
    const pos = [], ind = [];
    idx.forEach((i, k) => { const p = this.pts[i]; const nx = -Math.sin(p.h), ny = Math.cos(p.h); const x = p.x + nx * off, y = p.y + ny * off; pos.push(x, 0.45, -y, x, 0.78, -y); });
    for (let k = 0; k < idx.length - 1; k++) { const a = 2 * k; ind.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.material.side = THREE.DoubleSide; m.castShadow = true; this.group.add(m);
    // posts every 4 m
    const posts = idx.filter((_, k) => k % 2 === 0); const geo = new THREE.BoxGeometry(0.1, 0.8, 0.1).translate(0, 0.4, 0);
    const im = new THREE.InstancedMesh(geo, mat, posts.length); const m4 = new THREE.Matrix4();
    posts.forEach((i, k) => { const p = this.pts[i]; const nx = -Math.sin(p.h), ny = Math.cos(p.h); m4.makeTranslation(p.x + nx * (off + Math.sign(off) * 0.08), 0, -(p.y + ny * (off + Math.sign(off) * 0.08))); im.setMatrixAt(k, m4); });
    this.group.add(im);
  }
  minimapPath() { return this.pts.filter((_, i) => i % 3 === 0).map(p => [p.x, p.y]); }
}

// ---------- 1. endless highway (existing generator) ----------
export class EndlessTrack {
  constructor(scene) { this.road = new Road(scene); this.closed = false; this.width = 9; this.name = 'Трасса'; this.wallW = null; this.drift = false; }
  get pts() { return this.road.pts; }
  nearest(x, y, hint) { const n = this.road.nearest(x, y, hint); return { ...n, s: n.p.s }; }
  surfaceMu(lat) { return Math.abs(lat) < 4.5 + 1.4 ? 1.0 : 0.62; }
  update(s) { this.road.update(s); }
  setNight(n) { this.road.setNight(n); }
  startPose(slot = 0) { return { x: slot === 0 ? 0 : -9, y: slot === 0 ? -2.2 : 2.2, yaw: 0 }; }
  dispose() { for (const [, ch] of this.road.chunks) this.road.scene.remove(ch); this.road.chunks.clear(); }
  minimapPath() { return null; }
}

// ---------- 2. drift / race circuit (continuous loop) ----------
export class CircuitTrack extends BaseTrack {
  constructor(scene) {
    super(scene); this.name = 'Кольцо'; this.width = 13; this.drift = true;
    // ~1.9 km: main straight, hairpin, esses, long sweeper, chicane, fast kink
    const C = [[0, 0], [220, 0], [330, 10], [370, 60], [350, 120], [290, 135], [240, 175], [250, 240], [310, 270], [380, 300], [400, 370],
      [350, 420], [260, 420], [180, 380], [120, 320], [60, 330], [0, 360], [-70, 330], [-110, 260], [-90, 190], [-130, 120], [-110, 50], [-60, 10]];
    this.pts = loopFromControls(C, 2); this.length = this.pts.length * 2;
    // rotate the loop so index 0 sits in the middle of the main straight, heading +x
    this.build();
  }
  build() {
    const N = this.pts.length, idx = [...Array(N).keys(), 0];
    const tex = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#44484e'; g.fillRect(0, 0, w, h); noise(g, w, h, 22);
      g.fillStyle = '#e9ecef'; g.fillRect(4, 0, 6, h); g.fillRect(w - 10, 0, 6, h);
    });
    this.addMesh(ribbon(this.pts, idx, this.width, 0, 12), asphaltShading(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })), 0);
    // run-off: gravel-coloured strip, then grass
    this.addMesh(ribbon(this.pts, idx, 5, this.width / 2 + 2.5, 12), new THREE.MeshStandardMaterial({ color: 0x8c8676, roughness: 1 }), -0.012);
    this.addMesh(ribbon(this.pts, idx, 5, -this.width / 2 - 2.5, 12), new THREE.MeshStandardMaterial({ color: 0x8c8676, roughness: 1 }), -0.012);
    // red/white kerbs on corners (|curvature| > 1/140 m), on the inside and outside
    const kerbTex = canvasTex(32, 64, (g, w, h) => { g.fillStyle = '#d42020'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#f4f4f4'; g.fillRect(0, h / 2, w, h / 2); });
    const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.6 });
    let run = [];
    const flush = () => { if (run.length > 3) for (const side of [1, -1]) this.addMesh(ribbon(this.pts, run, 1.0, side * (this.width / 2 + 0.5), 3), kerbMat, 0.006); run = []; };
    for (let i = 0; i < N; i++) { if (Math.abs(this.pts[i].k) > 1 / 140) run.push(i); else flush(); } flush();
    // start/finish line + grid boxes
    const sf = canvasTex(256, 32, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); } }, false);
    const p0 = this.pts[0];
    const line = new THREE.Mesh(new THREE.PlaneGeometry(1.6, this.width).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: sf, roughness: 0.7 }));
    line.position.set(p0.x, 0.008, -p0.y); line.rotation.y = p0.h; this.group.add(line);
    this.guardrail(this.width / 2 + 5.5, idx); this.guardrail(-this.width / 2 - 5.5, idx);
    this.wallW = this.width / 2 + 5.3;
    // tyre stacks on the outside of the tightest corners, grandstand by the straight, light towers
    const tyreGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.9, 10).translate(0, 0.45, 0);
    const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.9 });
    const stacks = [];
    for (let i = 0; i < N; i += 2) if (Math.abs(this.pts[i].k) > 1 / 70) stacks.push(i);
    const im = new THREE.InstancedMesh(tyreGeo, tyreMat, stacks.length); const m4 = new THREE.Matrix4();
    stacks.forEach((i, k) => { const p = this.pts[i]; const side = -Math.sign(p.k); const off = side * (this.width / 2 + 6.3); m4.makeTranslation(p.x - Math.sin(p.h) * off, 0, -(p.y + Math.cos(p.h) * off)); im.setMatrixAt(k, m4); });
    im.castShadow = true; this.group.add(im);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(120, 8, 14), new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.8 }));
    stand.position.set(110, 4, -(-28)); stand.castShadow = true; this.group.add(stand);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(124, 0.6, 18), new THREE.MeshStandardMaterial({ color: 0xc8262f, roughness: 0.6 })); roof.position.set(110, 9.5, 28); this.group.add(roof);
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0 });
    for (let i = 0; i < N; i += 45) { const p = this.pts[i]; const off = this.width / 2 + 9; const x = p.x - Math.sin(p.h) * off, y = p.y + Math.cos(p.h) * off;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 14, 6).translate(0, 7, 0), new THREE.MeshStandardMaterial({ color: 0x7d858c, metalness: 0.5, roughness: 0.5 })); pole.position.set(x, 0, -y); this.group.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 1.0), this.lampMat); head.position.set(x, 14, -y); this.group.add(head); }
  }
  setNight(n) { this.lampMat.emissiveIntensity = n ? 4 : 0; }
  startPose(slot = 0) { return this.pose(0, slot === 0 ? -2.8 : 2.8, slot === 0 ? 6 : 10); }
}

// ---------- 3. drag strip 402 m ----------
export class DragTrack extends BaseTrack {
  constructor(scene) {
    super(scene); this.name = 'Драг 402 м'; this.closed = false; this.width = 12; this.finish = 402.336;
    this.pts = []; for (let s = -80; s <= 900; s += 2) this.pts.push({ x: s, y: 0, h: 0, s, k: 0 });
    this.build();
  }
  nearest(x, y) { const i = Math.max(0, Math.min(this.pts.length - 1, Math.round((x + 80) / 2))); const p = this.pts[i]; return { i, lat: y, p, s: x }; }
  build() {
    const idx = [...Array(this.pts.length).keys()];
    const tex = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#4a4d52'; g.fillRect(0, 0, w, h); noise(g, w, h, 18);
      g.fillStyle = 'rgba(25,25,28,0.35)'; for (const x of [42, 86, 170, 214]) g.fillRect(x - 12, 0, 24, h);   // rubbered-in launch grooves
      g.fillStyle = '#f2f2f2'; g.fillRect(126, 0, 4, h); g.fillRect(4, 0, 5, h); g.fillRect(w - 9, 0, 5, h);
    });
    this.addMesh(ribbon(this.pts, idx, this.width, 0, 12), asphaltShading(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 })), 0);
    // concrete launch pad
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(90, this.width).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a9a95, roughness: 0.8 }));
    pad.position.set(-35, 0.004, 0); pad.receiveShadow = true; this.group.add(pad);
    for (const [s, col] of [[0, 0xffffff], [this.finish, 0xffffff], [this.finish / 2, 0xffd34a], [18.288, 0x88c8ff]]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.5, this.width).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col })); l.position.set(s, 0.01, 0); this.group.add(l);
    }
    this.guardrail(this.width / 2 + 3, idx); this.guardrail(-this.width / 2 - 3, idx);
    this.wallW = this.width / 2 + 2.8;
    // christmas tree in the middle at the line
    const tree = new THREE.Group(); tree.position.set(-1.5, 0, 0);
    tree.add(new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.6, 0.25).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: 0x222 })));
    this.treeLights = [];
    const cols = [0xffb000, 0xffb000, 0xffb000, 0x18e030, 0xff2020];
    cols.forEach((c, k) => { for (const z of [-0.22, 0.22]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x111, emissive: c, emissiveIntensity: 0 })); m.position.set(0, 2.4 - k * 0.3, z); m.material.toneMapped = false; tree.add(m); this.treeLights.push({ m, k }); } });
    this.group.add(tree);
    // finish gantry and boards
    const mat = new THREE.MeshStandardMaterial({ color: 0x30343a, metalness: 0.5, roughness: 0.5 });
    for (const z of [-7.5, 7.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 0.3).translate(0, 3, 0), mat); p.position.set(this.finish, 0, z); this.group.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 15.3), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xe3262f, emissiveIntensity: 0.6 })); beam.position.set(this.finish, 6, 0); this.group.add(beam);
    // distance boards
    for (const [s, t] of [[60.96, '60 ft'], [this.finish / 2, '1/8'], [this.finish, '1/4']]) {
      const tx = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2); }, false);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ map: tx })); b.position.set(s, 2.2, 9.5); b.rotation.y = 0; this.group.add(b);
    }
  }
  setTree(stage) { // stage: -1 off, 0..2 ambers, 3 green, 4 red
    this.treeLights.forEach(({ m, k }) => { m.material.emissiveIntensity = (stage >= 0 && ((k <= 2 && k === stage) || (k === 3 && stage === 3) || (k === 4 && stage === 4))) ? 6 : 0; });
  }
  setNight() {}
  surfaceMu(lat) { return Math.abs(lat) < this.width / 2 + 0.5 ? 1.0 : 0.6; }
  startPose(slot = 0) { return { x: -2.45, y: slot === 0 ? -3.0 : 3.0, yaw: 0 }; }
  minimapPath() { return null; }
}

// ---------- 4. proving ground: open lot for drifting ----------
export class LotTrack extends BaseTrack {
  constructor(scene) {
    super(scene); this.name = 'Полигон'; this.closed = false; this.width = 400; this.drift = true;
    this.pts = [{ x: 0, y: 0, h: 0, s: 0 }];
    this.build();
  }
  nearest(x, y) { return { i: 0, lat: Math.max(Math.abs(x), Math.abs(y)) > 200 ? 999 : 0, p: this.pts[0], s: 0 }; }
  surfaceMu(lat) { return lat > 100 ? 0.6 : 1.0; }
  build() {
    this.washSt = new WashStation(34, -46, -Math.PI / 2); this.group.add(this.washSt.group);
    const tex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#505459'; g.fillRect(0, 0, w, h); noise(g, w, h, 20);
      g.strokeStyle = 'rgba(240,240,240,0.85)'; g.lineWidth = 3; g.setLineDash([]);
      g.strokeRect(4, 4, w - 8, h - 8);
    }, true);
    tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(8, 8);
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), asphaltShading(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88 })));
    lot.receiveShadow = true; this.group.add(lot);
    // painted skidpad (R 30 m) and figure-eight, cone slalom
    const ring = (cx, cy, r, w, col) => { const m = new THREE.Mesh(new THREE.RingGeometry(r - w / 2, r + w / 2, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col })); m.position.set(cx, 0.01, -cy); this.group.add(m); };
    ring(-60, 60, 30, 0.25, 0xf0f0f0); ring(-60, 60, 30 + 6, 0.25, 0xf0f0f0);
    ring(70, 60, 22, 0.25, 0xffd34a); ring(70 + 44, 60, 22, 0.25, 0xffd34a);
    const coneGeo = new THREE.ConeGeometry(0.2, 0.7, 10).translate(0, 0.35, 0), coneMat = new THREE.MeshStandardMaterial({ color: 0xff6a10, roughness: 0.5 });
    const cones = []; for (let k = 0; k < 14; k++) cones.push([-100 + k * 15, -60]); for (let k = 0; k < 12; k++) cones.push([-40 + k * 7, 120]);
    const im = new THREE.InstancedMesh(coneGeo, coneMat, cones.length); const m4 = new THREE.Matrix4();
    cones.forEach(([x, y], k) => { m4.makeTranslation(x, 0, -y); im.setMatrixAt(k, m4); }); im.castShadow = true; this.group.add(im);
    // perimeter barrier
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.7 });
    for (const [x, y, w, d] of [[0, 201, 404, 1], [0, -201, 404, 1], [201, 0, 1, 404], [-201, 0, 1, 404]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d).translate(0, 0.55, 0), wallMat); b.position.set(x, 0, -y); b.castShadow = true; this.group.add(b); }
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0 });
    for (const [x, y] of [[-192, -192], [192, -192], [-192, 192], [192, 192], [0, 192], [0, -192]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 18, 6).translate(0, 9, 0), new THREE.MeshStandardMaterial({ color: 0x7d858c, metalness: 0.5 })); pole.position.set(x, 0, -y); this.group.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 2.4), this.lampMat); head.position.set(x, 18, -y); this.group.add(head);
    }
  }
  box(x, y) { return 199.2; }
  setNight(n) { this.lampMat.emissiveIntensity = n ? 4 : 0; }
  startPose(slot = 0) { return { x: -150, y: -150 + slot * 6, yaw: Math.PI / 4 }; }
  minimapPath() { return [[-200, -200], [200, -200], [200, 200], [-200, 200], [-200, -200]]; }
}

export const MAPS = { endless: EndlessTrack, circuit: CircuitTrack, drag: DragTrack, lot: LotTrack };
