import { instShadow } from './batch.js';
// Ordinary traffic in the city: cars keep to their lanes on the real street graph, follow each other, slow down in bends, stop at red lights,
// choose where to turn at junctions and get knocked about when the player hits them. They live only within a few hundred metres of the player.
import * as THREE from 'three';
import { LOD, reduce } from './lod.js';
import trafficBin from './traffic.bin';
const TAU = Math.PI * 2, wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
const PAINT = [0xe9ebec, 0xe9ebec, 0xf4f4f2, 0x17191c, 0x17191c, 0x7c8287, 0xa9aeb2, 0x5b6066, 0x7a1218, 0x1c2f55, 0x3f5a78, 0x5d4632, 0x274234, 0xb7a98c];
// Light versions (about 5 500 triangles) of the game's own Camry, Tucson, X7 and Land Cruiser: outer skin only, made by trafficgen/gen.py.
// Colour white in the file = body paint, taken from the instance colour.
function unpack(bin) {
  const u = bin.slice().buffer, D = new DataView(u), n = D.getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(u, 4, n))), pad = q => q + (4 - q % 4) % 4; let o = 4 + n;
  return H.map(h => {
    const q = new Int16Array(u, o, h.v * 3); o = pad(o + h.v * 6); const nn = new Int8Array(u, o, h.v * 4); o += h.v * 4; const c = new Uint8Array(u, o, h.v * 4); o += h.v * 4; const ix = new Uint16Array(u, o, h.i); o = pad(o + h.i * 2);
    const P = new Float32Array(h.v * 3); for (let i = 0; i < P.length; i++) P[i] = q[i] / 8000; const at = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(nn, 4, true), color: new THREE.BufferAttribute(c, 4, true) };
    const geo = (keys, out = 0) => { const g = new THREE.BufferGeometry(), I = []; for (const k of keys) if (h.rng[k]) for (let i = h.rng[k][0]; i < h.rng[k][0] + h.rng[k][1]; i++) I.push(ix[i]); if (!out) { for (const [k, v] of Object.entries(at)) g.setAttribute(k, v); g.setIndex(I); } else { const R = new Float32Array(I.length * 3); I.forEach((j, i) => { R[i * 3] = P[j * 3] + out; R[i * 3 + 1] = P[j * 3 + 1]; R[i * 3 + 2] = P[j * 3 + 2]; }); g.setAttribute('position', new THREE.BufferAttribute(R, 3)); } g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 3); return g; };
    return { id: h.id, len: h.box[1] - h.box[0], w: h.box[2] * 2, body: geo(['paint', 'glass', 'black', 'grey', 'chrome', 'head', 'tail']), head: geo(['head'], 0.012), tail: geo(['tail'], -0.012) };
  });
}
const KINDS = unpack(trafficBin), farOf = K => { if (K.far) return K.far; const g = K.body, h = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) h.setAttribute(k, a); h.setIndex(Array.from(reduce(g.attributes.position, g.attributes.normal, g.index.array, 0.010))); h.boundingSphere = g.boundingSphere; return K.far = h; }, MASS = [1650, 1630, 2450, 2560];
function paintMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.3, envMapIntensity: 0.9 }); m.defines = { ...m.defines, WX_CAR: '' };
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\n vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, step(0.985, color.g));\n#endif').replace('#include <common>', '#include <common>\nvarying float vPt;').replace('#include <begin_vertex>', 'vPt = step(0.985, color.g);\n#include <begin_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPt;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n { float l = vColor.g; if (vPt < 0.5) { roughnessFactor = l < 0.04 ? 0.85 : l < 0.09 ? 0.06 : 0.45; } }').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if (vPt < 0.5) metalnessFactor = vColor.g < 0.04 ? 0.0 : vColor.g < 0.09 ? 0.5 : 0.7;');
  }; return m;
}

export class Traffic {
  constructor(track, scene, n) {
    this.t = track; this.n = n; this.cars = []; this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.time = 0; this.sig = new Map();
    for (const s of track.sigList || []) { const k = track.key(s.x, s.y, 50); (this.sig.get(k) || this.sig.set(k, []).get(k)).push(s); }
    const max = Math.max(4, n); this.paint = paintMaterial(); this.head = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true }); this.tail = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.im = KINDS.map(K => { const mk = (g, m, sh) => { const q = new THREE.InstancedMesh(g, m, max); q.frustumCulled = false; q.castShadow = sh; q.receiveShadow = sh; q.count = 0; instShadow(q); if (sh) { let full = 0; q.onBeforeShadow = () => { full = q.count; q.count = Math.min(full, q.userData.near ?? full); }; q.onAfterShadow = () => { q.count = full; }; } q.setColorAt(0, new THREE.Color(1, 1, 1)); this.group.add(q); return q; }; return { b: mk(K.body, this.paint, true), f: mk(farOf(K), this.paint, false), h: mk(K.head, this.head, false), r: mk(K.tail, this.tail, false) }; });
  }
  dispose() { this.scene.remove(this.group); for (const I of this.im) for (const o of [I.b, I.f, I.h, I.r]) o.dispose(); }
  lights(t) { const c = t % 44; return [c < 18 ? 0 : c < 21 ? 1 : 2, c < 22 ? 2 : c < 40 ? 0 : c < 43 ? 1 : 2]; }   // the same clock as the lamps on the poles
  lanes(r) { return r.one ? Math.max(1, r.lanes) : Math.max(1, Math.floor(r.lanes / 2)); }
  off(r, lane) { return r.w / 2 - 2.0 - Math.min(lane, this.lanes(r) - 1) * 3.4; }     // metres to the right of the centre line
  at(r, i, dir, o) { const p = r.pts[i], h = p.h + (dir < 0 ? Math.PI : 0); return { x: p.x + Math.sin(h) * o, y: p.y - Math.cos(h) * o, h }; }
  // lane points of a road from index i on; returned as a list the car then follows
  run(c, ri, i, dir) { const r = this.t.roads[ri], o = this.off(r, c.lane); for (let k = i; k >= 0 && k < r.pts.length; k += dir) { const p = this.at(r, k, dir, o), q = c.path[c.path.length - 1]; if (q && Math.hypot(p.x - q.x, p.y - q.y) < 1.2) continue; p.v = [19.5, 16.7, 13][r.cls] ?? 12; p.ri = ri; c.path.push(p); } c.ri = ri; c.dir = dir; }
  next(c) {
    const E = c.path[c.path.length - 1]; if (!E) return false; const cand = [], seen = new Set(), T = this.t;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of T.rgrid.get(T.key(E.x + a * 50, E.y + b * 50, 50)) || []) {
      const r = T.roads[q.ri]; if (r.ped || r.cls > 2) continue; const dx = q.x - E.x, dy = q.y - E.y, d = Math.hypot(dx, dy); if (d > 34) continue;
      for (const dir of r.one ? [1] : [1, -1]) { const id = q.ri * 2 + (dir > 0 ? 1 : 0); if (q.ri === c.ri && dir === c.dir) continue; const left = dir > 0 ? r.pts.length - 1 - q.i : q.i; if (left < 5) continue; const h = q.h + (dir < 0 ? Math.PI : 0), dh = wrap(h - E.h), p = this.at(r, q.i, dir, this.off(r, c.lane)), fx = (p.x - E.x) * Math.cos(E.h) + (p.y - E.y) * Math.sin(E.h), fy = -(p.x - E.x) * Math.sin(E.h) + (p.y - E.y) * Math.cos(E.h); if (Math.abs(dh) > 2.0 || fx < 2.5 || fx > 26 || Math.abs(fy) > 24) continue; if (Math.abs(dh) < 0.35 ? Math.abs(fy) > 5 : Math.sign(fy) !== Math.sign(dh)) continue; const miss = Math.abs(dh) < 0.35 ? Math.abs(fy) * 1.5 + fx : Math.abs(Math.hypot(fx, fy) - (dh < 0 ? 9 : 15)); const old = cand.find(k => k.id === id); if (old) { if (miss < old.miss) Object.assign(old, { miss, i: q.i, p }); } else cand.push({ id, miss, ri: q.ri, i: q.i, dir, p, dh, cls: r.cls }); }
    }
    void seen; if (!cand.length) return false; const w = cand.map(k => (Math.abs(k.dh) < 0.35 ? 3.2 : 1) * (k.cls === 0 ? 1.6 : k.cls === 1 ? 1.4 : 0.8)); let s = Math.random() * w.reduce((a, b) => a + b, 0), n = 0; while (s > w[n] && n < cand.length - 1) s -= w[n++]; const k = cand[n], p = k.p, d = Math.hypot(p.x - E.x, p.y - E.y), m = d * 0.45;
    const x1 = E.x + Math.cos(E.h) * m, y1 = E.y + Math.sin(E.h) * m, x2 = p.x - Math.cos(p.h) * m, y2 = p.y - Math.sin(p.h) * m, N = Math.max(2, Math.round(d / 1.6)); for (let j = 1; j < N; j++) { const t = j / N, u = 1 - t, x = u * u * u * E.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * p.x, y = u * u * u * E.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * p.y, q = c.path[c.path.length - 1]; c.path.push({ x, y, h: Math.atan2(y - q.y, x - q.x), v: Math.abs(k.dh) > 0.5 ? 6.2 : 13, turn: Math.sign(Math.abs(k.dh) > 0.5 ? k.dh : 0), cross: true }); }
    this.run(c, k.ri, k.i, k.dir); return true;
  }
  spawn(px, py, first) {
    const a = Math.random() * TAU, R = first ? 45 + Math.random() * 260 : 190 + Math.random() * 150, L = this.t.rgrid.get(this.t.key(px + Math.cos(a) * R, py + Math.sin(a) * R, 50)); if (!L || !L.length) return; const q = L[Math.floor(Math.random() * L.length)], r = this.t.roads[q.ri]; if (r.cls > 2 || r.pts.length < 12 || (r.cls === 2 && Math.random() < 0.55)) return;
    const dir = r.one || Math.random() < 0.5 ? 1 : -1, c = { path: [], lane: Math.floor(Math.random() * this.lanes(r)), k: Math.random() < 0.44 ? 0 : Math.random() < 0.52 ? 1 : Math.random() < 0.5 ? 2 : 3, color: PAINT[Math.floor(Math.random() * PAINT.length)], v: 9, pace: 0.86 + Math.random() * 0.28, wait: 0, loose: 0, brake: 0, id: Math.random(), vx: 0, vy: 0, r: 0, pitch: 0 };
    const i = Math.min(Math.max(q.i, 1), r.pts.length - 2); this.run(c, q.ri, i, dir); if (c.path.length < 4) return; const p = c.path[0]; if (this.t.onStreet(p.x, p.y, 0) === false || this.cars.some(o => Math.hypot(o.x - p.x, o.y - p.y) < 14) || Math.hypot(p.x - px, p.y - py) < (first ? 22 : 150)) return; c.x = p.x; c.y = p.y; c.yaw = p.h; c.v = p.v * 0.8; this.cars.push(c);
  }
  update(dt, player, others, t, night, hooks) { this.pl = player;
    this.time = t; const px = player.x, py = player.y; if (!this.primed) { this.primed = true; for (let i = 0; i < 260 && this.cars.length < this.n; i++) this.spawn(px, py, true); }
    if (this.cars.length < this.n && dt > 0) for (let i = 0; i < 3; i++) this.spawn(px, py, false);
    const L = this.lights(t), all = this.cars, far = 420;
    for (let n = all.length - 1; n >= 0; n--) { const c = all[n]; if (Math.hypot(c.x - px, c.y - py) > far || c.gone) all.splice(n, 1); }
    if (dt > 0) for (const c of all) {
      if (c.loose > 0) {   // knocked: slides on its tyres until friction stops it, then stands with the hazards on
        c.loose -= dt; const sp = Math.hypot(c.vx, c.vy), co = Math.cos(c.yaw), s = Math.sin(c.yaw), lat = Math.abs(-c.vx * s + c.vy * co) / (sp + 0.01), dec = (2.4 + 5.0 * lat) * dt; if (sp > dec) { c.vx *= 1 - dec / sp; c.vy *= 1 - dec / sp; } else c.vx = c.vy = 0; c.r *= Math.exp(-dt * 2.2); c.x += c.vx * dt; c.y += c.vy * dt; c.yaw += c.r * dt; c.v = 0; c.brake = 1; const W = this.t.contact(c.x, c.y, 1.0); if (W) { c.x += W[0] * W[2]; c.y += W[1] * W[2]; const vn = c.vx * W[0] + c.vy * W[1]; if (vn < 0) { c.vx -= 1.3 * vn * W[0]; c.vy -= 1.3 * vn * W[1]; } } if (sp > 0.4) c.loose = Math.max(c.loose, 6); if (c.loose <= 0) c.wreck = true; continue;
      }
      if (c.wreck) { c.brake = 0; c.hz = true; continue; }
      if (c.path.length < 18) { let left = 0; for (let k = 1; k < c.path.length; k++) left += Math.hypot(c.path[k].x - c.path[k - 1].x, c.path[k].y - c.path[k - 1].y); if (left < 45 && !this.next(c) && left < 5) { c.gone = true; continue; } }
      // where to look: a point ahead on the path
      while (c.path.length > 2 && Math.hypot(c.path[0].x - c.x, c.path[0].y - c.y) < 1.0 + c.v * 0.12) c.path.shift(); while (c.path.length > 2 && (c.path[0].x - c.x) * Math.cos(c.yaw) + (c.path[0].y - c.y) * Math.sin(c.yaw) < 0.2) c.path.shift();
      const look = 3.0 + c.v * 0.42; let P = c.path[0], s = Math.hypot(P.x - c.x, P.y - c.y), vt = P.v, bend = 0, acc = s; for (let k = 1; k < c.path.length && acc < 46; k++) { const a = c.path[k - 1], b = c.path[k], d = Math.hypot(b.x - a.x, b.y - a.y); acc += d; if (acc < look) P = b; const vmax = b.v; vt = Math.min(vt, Math.sqrt(vmax * vmax + 2 * 2.2 * acc)); if (b.turn && acc < 32) bend = b.turn; if (b.cross && c.junction == null) c.junction = 1; }
      vt *= c.pace; const tx = P.x - c.x, ty = P.y - c.y, al = wrap(Math.atan2(ty, tx) - c.yaw), d0 = Math.max(2, Math.hypot(tx, ty)), kap = Math.max(-0.24, Math.min(0.24, 2 * Math.sin(al) / d0)); vt = Math.min(vt, Math.sqrt(3.0 / Math.max(Math.abs(kap), 0.004))); c.ind = bend;
      // things in the way: other traffic, the player, bots, friends
      let gap = 1e9, vl = 0; const co = Math.cos(c.yaw), sn = Math.sin(c.yaw), see = 9 + c.v * 2.4, chk = (x, y, yaw, v, len, id, moving) => { const dx = x - c.x, dy = y - c.y; if (Math.abs(dx) > see + 6 || Math.abs(dy) > see + 6) return; const f = dx * co + dy * sn, l = -dx * sn + dy * co; if (f < 0.5 || f > see) return; const l0 = l - kap * f * f / 2, dh = Math.abs(wrap(yaw - c.yaw)), wid = 1.75 + (dh > 0.6 && dh < 2.5 ? 1.3 : 0); if (Math.abs(l0) > wid) return; if (moving && dh > 0.8 && id !== undefined && id < c.id && v > 1) return; const g = f - len; if (g < gap) { gap = g; vl = Math.max(0, v * Math.cos(yaw - c.yaw)); } };
      for (const o of all) if (o !== c) chk(o.x, o.y, o.yaw, o.v, (KINDS[o.k].len + KINDS[c.k].len) / 2, o.id, !o.wreck && !(o.loose > 0)); for (const o of others) chk(o.x, o.y, o.yaw, Math.hypot(o.vx, o.vy), 2.35 + KINDS[c.k].len / 2);
      // red light: stop before the line
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of this.sig.get(this.t.key(c.x + a * 50, c.y + b * 50, 50)) || []) { if (Math.abs(wrap(q.a - c.yaw)) > 0.5) continue; const f = (q.x - c.x) * co + (q.y - c.y) * sn, l = -(q.x - c.x) * sn + (q.y - c.y) * co; if (f < 0.6 || f > see || l > 1 || l < -16) continue; const st = L[q.g], g = f - KINDS[c.k].len / 2 - 0.4; if (st === 2 || (st === 1 && g > c.v * c.v / 7)) if (g < gap && g > -1.5) { gap = Math.max(0.05, g + 1.6); vl = 0; } }
      const want = 1.9 + c.v * 1.15 + Math.max(0, c.v * (c.v - vl) / (2 * Math.sqrt(1.7 * 2.6))); let ac = 1.7 * (1 - Math.pow(c.v / Math.max(vt, 0.5), 4) - (gap < 1e8 ? (want / Math.max(gap, 0.3)) ** 2 : 0)); if (c.v > vt + 0.5) ac = Math.min(ac, -2.4); ac = Math.max(-8, Math.min(1.7, ac)); c.v = Math.max(0, c.v + ac * dt); if (gap < 0.6) c.v = 0; c.brake = ac < -0.7 || (c.v < 0.2 && gap < 6) ? 1 : 0; c.pitch += (ac * 0.0055 - c.pitch) * Math.min(1, dt * 5);
      c.wait = c.v < 0.3 ? c.wait + dt : 0; if (c.wait > 5 && !c.honk && gap < 7 && Math.hypot(px - c.x, py - c.y) < 12) { c.honk = true; hooks?.horn?.(); } if (c.wait > 60 && Math.hypot(px - c.x, py - c.y) > 60) c.gone = true;
      c.yaw = wrap(c.yaw + c.v * kap * dt); c.x += Math.cos(c.yaw) * c.v * dt; c.y += Math.sin(c.yaw) * c.v * dt; c.vx = Math.cos(c.yaw) * c.v; c.vy = Math.sin(c.yaw) * c.v; c.r = c.v * kap;
    }
    this.draw(night, t, hooks?.cam);
  }
  draw(night, t, cam) {
    const D = cam ? cam.getWorldDirection(this.cd = this.cd || new THREE.Vector3()) : null;
    const m = this.m = this.m || new THREE.Matrix4(), q = this.q = this.q || new THREE.Quaternion(), e = this.e = this.e || new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), C = new THREE.Color(), n = [0, 0, 0, 0], blink = (t % 0.8) < 0.42;
    // nearest first: only those next to the player are drawn into the shadow map
    const near = this.im.map(() => 0), nb = [0, 0, 0, 0], nf = [0, 0, 0, 0], px = this.pl ? this.pl.x : 0, py = this.pl ? this.pl.y : 0, dd = c => (c.x - px) ** 2 + (c.y - py) ** 2; for (const c of [...this.cars].sort((a, b) => dd(a) - dd(b))) { if (D && (c.x - cam.position.x) * D.x + (-c.y - cam.position.z) * D.z < -14) continue; const I = this.im[c.k], i = n[c.k]++, close = dd(c) < (LOD.px > 1.2 ? 1200 : 2200); if (dd(c) < 1900) near[c.k] = i + 1; e.set(0, c.yaw, c.pitch || 0, 'YXZ'); q.setFromEuler(e); m.compose(v.set(c.x, 0, -c.y), q, one); for (const o of [I.h, I.r]) o.setMatrixAt(i, m); { const o = close ? I.b : I.f, j = close ? nb[c.k]++ : nf[c.k]++; o.setMatrixAt(j, m); o.setColorAt(j, C.setHex(c.color)); } const hz = (c.hz || c.loose > 0) && blink, ind = c.ind && blink; I.h.setColorAt(i, hz ? C.setRGB(2.2, 0.9, 0.05) : night ? C.setRGB(5, 4.8, 4.2) : ind ? C.setRGB(1.5, 1.0, 0.4) : C.setRGB(0.75, 0.78, 0.8)); I.r.setColorAt(i, hz ? C.setRGB(2.2, 0.8, 0.02) : c.brake ? C.setRGB(3.4, 0.05, 0.03) : ind ? C.setRGB(1.8, 0.6, 0.03) : night ? C.setRGB(1.0, 0.02, 0.015) : C.setRGB(0.30, 0.012, 0.012)); }
    this.im.forEach((I, k) => { I.b.userData.near = near[k]; for (const o of [I.b, I.f, I.h, I.r]) { o.count = o === I.b ? nb[k] : o === I.f ? nf[k] : n[k]; o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; } });
  }
  // contact with the player: three circles against three, momentum shared, the traffic car then slides freely
  hit(ent, crash, vel, setVel) {
    const a = ent.car, R = 0.93, M = a.spec.m; let big = 0;
    for (const c of this.cars) { if (Math.abs(c.x - a.x) > 7 || Math.abs(c.y - a.y) > 7) continue; const h = KINDS[c.k].len / 2 - 0.9, m = MASS[c.k], iz = m * 1.6;
      for (const u of [1.29, -0.21, -1.71]) for (const w of [h, 0, -h]) { const ax = a.x + Math.cos(a.yaw) * u, ay = a.y + Math.sin(a.yaw) * u, bx = c.x + Math.cos(c.yaw) * w, by = c.y + Math.sin(c.yaw) * w, dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy); if (d > 2 * R || d < 1e-6) continue; const nx = dx / d, ny = dy / d, pen = 2 * R - d, k = m / (M + m); a.x -= nx * pen * k; a.y -= ny * pen * k; c.x += nx * pen * (1 - k); c.y += ny * pen * (1 - k); const va = vel(a), rax = ax - a.x, ray = ay - a.y, rbx = bx - c.x, rby = by - c.y, vr = (c.vx - c.r * rby - va[0] + a.r * ray) * nx + (c.vy + c.r * rbx - va[1] - a.r * rax) * ny; if (vr >= 0) continue; const ra = rax * ny - ray * nx, rb = rbx * ny - rby * nx, j = -1.18 * vr / (1 / M + 1 / m + ra * ra / a.spec.iz + rb * rb / iz); setVel(a, va[0] - j * nx / M, va[1] - j * ny / M); a.r -= ra * j / a.spec.iz; c.vx += j * nx / m; c.vy += j * ny / m; c.r += rb * j / iz; if (-vr > 0.8) c.loose = Math.max(c.loose, 6); big = Math.max(big, -vr); crash(ent, ax + nx * R, ay + ny * R, -nx, -ny, -vr * 0.7); }
    }
    return big;
  }
}
