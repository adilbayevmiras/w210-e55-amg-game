// Windscreen: raindrops, dirt film and wipers - the single central arm of the W210, or the driver's + passenger's pair of the other cars. A small map of the glass keeps, per spot: drops, dirt, smears.
// The blade clears exactly the sector it passes; on a dirty glass it first drags the dirt into streaks, and only water lets it take the dirt away.
import * as THREE from 'three';
const W = 176, H = 104;   // map covers the glass: z across, y up
export const WIPER = [['auto', 'Авто'], ['off', 'Выкл'], ['int', 'Интервал'], ['low', '1 скорость'], ['high', '2 скорость']];
const REST = 0.075, END = Math.PI - 0.16, h1 = x => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
export class Windscreen {
  constructor(vis, cfg = null) {
    Object.assign(this, { Z0: -0.74, Z1: 0.74, Y0: 0.945, Y1: 1.355, LEN: 0.68, cfg }); this.vis = vis; this.mode = 'auto'; this.phase = 0; this.moving = false; this.pause = 0; this.washT = 0; this.passes = 0;
    let glass = null, base = null; vis.root.updateMatrixWorld(true); vis.root.traverse(o => { if (!o.isMesh) return; if (/windscreenokwindscreen/.test(o.name)) glass = o; if (/bodyshell0041_/.test(o.name)) base = o; }); if (cfg) glass = cfg.glass; if (!glass) return; this.glass = glass; this.ok = true;
    const inv = vis.root.matrixWorld.clone().invert(), M = inv.clone().multiply(glass.matrixWorld), hold = this.hold = new THREE.Group(); glass.parent.add(hold); hold.applyMatrix4(glass.parent.matrixWorld.clone().invert().multiply(vis.root.matrixWorld));   // everything below is in the car frame and still moves with the body
    glass.material = glass.material.clone(); glass.material.defines = { ...(glass.material.defines || {}), NO_DIRT: '' };
    if (!cfg) this.cutArm(base, inv.clone().multiply(base.matrixWorld));
    if (cfg) this.measure(glass, M);
    const { Z0, Z1, Y0, Y1, LEN } = this;
    // height map of the glass: x for every (z, y), from its own triangles
    const g = (cfg ? this.plain(glass.geometry) : glass.geometry.clone()).applyMatrix4(M), rc = new THREE.Raycaster(), tmp = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); this.NX = 37; this.NY = 17; this.X = new Float32Array(this.NX * this.NY).fill(NaN); tmp.updateMatrixWorld();
    for (let j = 0; j < this.NY; j++) for (let i = 0; i < this.NX; i++) { rc.set(new THREE.Vector3(3, Y0 + (Y1 - Y0) * j / (this.NY - 1), Z0 + (Z1 - Z0) * i / (this.NX - 1)), new THREE.Vector3(-1, 0, 0)); const q = rc.intersectObject(tmp)[0]; if (q) this.X[j * this.NX + i] = q.point.x; }
    if (cfg) this.plan(cfg.arms);
    for (let k = 0; k < 24; k++) { const c = this.X.slice(); for (let j = 0; j < this.NY; j++) for (let i = 0; i < this.NX; i++) if (Number.isNaN(c[j * this.NX + i])) { let s = 0, n = 0; for (const [a, b, d] of [[1, 0, -0.012], [-1, 0, -0.012], [0, 1, 0.036], [0, -1, -0.036]]) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < this.NX && jj < this.NY && !Number.isNaN(c[jj * this.NX + ii])) { s += c[jj * this.NX + ii] + d; n++; } } if (n) this.X[j * this.NX + i] = s / n; } }
    this.data = new Uint8Array(W * H * 4); this.tex = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.needsUpdate = true; this.dirtF = new Float32Array(W * H); this.res = new Float32Array(W * H);
    if (!cfg) this.arms = [{ z: 0, l: 0, s: -1, rest: REST, end: END, reach: a => { const c = Math.abs(Math.cos(a)), s = Math.sin(a); return [0.13, Math.min(0.735, c > 0.02 ? 0.665 / c : 9, s > 0.05 ? 0.61 / s : 9)]; } }];   // the W210's single arm runs in and out while it swings, to reach the upper corners
    for (const A of this.arms) { A.ang = A.rest; A.polar = new Float32Array(W * H * 2); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const z = (Z0 + (Z1 - Z0) * (i + 0.5) / W - A.z) * A.s, l = (j + 0.5) / H * LEN - A.l + (cfg ? 0 : 0.02); A.polar[(j * W + i) * 2] = Math.atan2(l, z); A.polar[(j * W + i) * 2 + 1] = Math.hypot(z, l); } }
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { map: { value: this.tex }, uT: { value: 0 }, uSky: { value: new THREE.Color(0xc8d2dc) }, uGnd: { value: new THREE.Color(0x30343a) }, uDirt: { value: new THREE.Color(0x6b6152) }, uFlow: { value: 0 }, uSnow: { value: 0 }, uLit: { value: 1 } },
      vertexShader: 'varying vec2 q; void main(){ q = vec2(position.z, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; uniform float uT, uFlow, uSnow, uLit; uniform vec3 uSky, uGnd, uDirt; varying vec2 q;
        float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        // one layer of drops: jittered cells, a drop appears where the map says the glass is wet enough; returns light, alpha
        vec2 drops(vec2 p, float cell, float wet, float run){ vec2 g = p / cell; float col = floor(g.x); g.y += run * uT * (0.4 + 0.9 * h(vec2(col, 3.0))); vec2 id = floor(g), f = fract(g) - 0.5; float cy = uT / (2.0 + h(id + 5.3)) + h(id + 9.9), lf = fract(cy); id += mod(floor(cy), 97.0) * 1.37; float k = h(id), ap = step(k, wet); vec2 o = (vec2(h(id + 7.1), h(id + 3.7)) - 0.5) * 0.45; float r = (0.18 + 0.22 * h(id + 1.3)) * smoothstep(0.0, 0.25, wet - k + 0.12) * smoothstep(0.0, 0.08, lf) * (1.0 - smoothstep(0.70, 1.0, lf)) + 1e-4; vec2 d = f - o; d.y += 0.40 * smoothstep(0.5, 1.0, lf); d.y *= mix(1.0, 0.72, run); d.x += 0.03 * sin(d.y * 14.0 + k * 9.0); float l = length(d); float e = fwidth(l) + 0.02; float a = ap * (1.0 - smoothstep(r - e, r, l)); float up = d.y / max(r, 0.01); float li = mix(1.0, 0.0, smoothstep(-0.8, 0.7, up)); li += 0.9 * (1.0 - smoothstep(0.0, 0.22 * r + e, length(d - vec2(-0.32, 0.36) * r))); float rim = smoothstep(r * 0.55, r, l); return vec2(li * (1.0 - 0.5 * rim), a * (0.34 + 0.45 * rim)); }
        void main(){ vec2 uv = vec2((q.x - (${Z0.toFixed(4)})) / ${(Z1 - Z0).toFixed(4)}, (q.y - ${Y0.toFixed(4)}) / ${(Y1 - Y0).toFixed(3)}); vec4 m = texture2D(map, uv); vec2 p = vec2(q.x, (q.y - ${Y0.toFixed(4)}) * 1.65);
          float n = h(floor(p * 420.0)) * 0.5 + h(floor(p * 160.0)) * 0.5; float film = clamp(m.g * (0.55 + 0.75 * n), 0.0, 0.92), sm = pow(m.b, 0.65) * (0.72 + 0.28 * n); float da = max(film, sm * 0.85); vec3 c = uDirt * (0.8 + 0.4 * n) * uLit; float a = da;
          float wet = m.r; vec2 d1 = drops(p, 0.0085, wet * 0.62, 0.0), d2 = drops(p + 0.37, 0.019, wet * 0.50 - 0.05, uFlow * 0.12), d3 = drops(p + 1.7, 0.040, wet * 0.34 - 0.10, 0.25 + uFlow);
          for (int k = 0; k < 3; k++) { vec2 d = k == 0 ? d1 : k == 1 ? d2 : d3; vec3 dc = mix(uGnd, uSky, clamp(d.x, 0.0, 1.0)) + max(0.0, d.x - 1.0) * uSky; dc = mix(dc, vec3(0.93, 0.95, 0.98) * uLit, uSnow); float da2 = d.y * mix(1.0, 1.15, uSnow); c = mix(c, dc, da2 / max(0.001, da2 + a * (1.0 - da2))); a = da2 + a * (1.0 - da2); }
          a = max(a, m.a * 0.10); if (a < 0.006) discard; gl_FragColor = vec4(c, a); #include <colorspace_fragment>
        }`.replace(' #include <colorspace_fragment>', '\n#include <colorspace_fragment>\n') });
    const film = this.film = new THREE.Mesh(g, this.mat); film.renderOrder = 4; film.raycast = () => {}; hold.add(film);
    // the wiper itself: arm and blade rebuilt every frame on the curved glass
    const rub = new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.6 }), ring = n => { const b = new THREE.BufferGeometry(), idx = []; b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3)); for (let k = 0; k < n - 1; k++) for (let s = 0; s < 4; s++) { const a = k * 4 + s, c = k * 4 + (s + 1) % 4; idx.push(a, a + 4, c, c, a + 4, c + 4); } idx.push(0, 1, 2, 0, 2, 3); const e = (n - 1) * 4; idx.push(e, e + 2, e + 1, e, e + 3, e + 2); b.setIndex(idx); return b; };
    rub.side = THREE.DoubleSide; this.nB = 16;
    for (const A of this.arms) { A.blade = new THREE.Mesh(ring(this.nB), rub); A.spine = new THREE.Mesh(ring(this.nB), rub); A.arm = new THREE.Mesh(ring(6), rub); const cap = new THREE.Mesh(new THREE.CylinderGeometry(cfg ? 0.020 : 0.032, cfg ? 0.026 : 0.04, 0.035, 24), rub); cap.position.copy(this.at(A.z, A.l - (cfg ? 0 : 0.012))).add(new THREE.Vector3(0.012, 0.012, 0)); cap.rotation.z = -0.55; for (const o of [A.blade, A.spine, A.arm, cap]) { o.frustumCulled = false; o.castShadow = true; o.userData.own = true; hold.add(o); } }
    this.pose(0);
  }
  // the glass as plain float triangles (the model shares and packs its vertex data)
  plain(g) { const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const j = ix ? ix.getX(k) : k; a[k * 3] = p.getX(j); a[k * 3 + 1] = p.getY(j); a[k * 3 + 2] = p.getZ(j); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(a, 3)); return q; }
  // size of another car's glass, from its own mesh
  measure(glass, M) {
    const p = this.plain(glass.geometry).applyMatrix4(M).attributes.position, lo = [9, 9, 9], hi = [-9, -9, -9]; for (let k = 0; k < p.count; k++) for (let q = 0; q < 3; q++) { const x = p.array[k * 3 + q]; lo[q] = Math.min(lo[q], x); hi[q] = Math.max(hi[q], x); }
    this.Z0 = lo[2]; this.Z1 = hi[2]; this.Y0 = lo[1]; this.Y1 = hi[1]; const n = Math.hypot(hi[1] - lo[1], hi[0] - lo[0]); this.LEN = n * 1.01; this.NRM = new THREE.Vector3((hi[1] - lo[1]) / n, (hi[0] - lo[0]) / n, 0);
  }
  // tandem wipers: both pivots sit under the lower edge, the blades rest along it pointing to the passenger and swing up toward the driver's pillar as far as the glass goes
  plan(arms) {
    const col = z => Math.max(0, Math.min(this.NX - 1, Math.round((z - this.Z0) / (this.Z1 - this.Z0) * (this.NX - 1)))), inside = (z, l) => z > this.Z0 && z < this.Z1 && l < this.LEN * 0.97 && !Number.isNaN(this.X[Math.round(Math.max(0, l / this.LEN) * (this.NY - 1)) * this.NX + col(z)]);
    const edge = z => { const a = col(z); for (let j = 0; j < this.NY; j++) if (!Number.isNaN(this.X[j * this.NX + a])) return j / (this.NY - 1) * this.LEN; return 0; };   // the lower edge is curved: how far up the glass starts here
    this.arms = arms.map(q => { const l = edge(q.z) - 0.025, r1 = q.r1, tip = edge(q.z + r1 * 0.95), rest = Math.max(0.03, Math.atan2(tip + 0.035 - l, r1)); let end = 1.2; for (let a = 1.2; a < 1.75; a += 0.01) { if (!inside(q.z + Math.cos(a) * (r1 + 0.03) - 0.03, l + Math.sin(a) * (r1 + 0.03))) break; end = a; } return { z: q.z, l, s: 1, rest, end, reach: () => [r1 - q.blade, r1] }; });
  }
  // the model's own wiper is frozen in the parked position inside a bigger mesh: take its triangles out
  cutArm(o, M) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), p = g.attributes.position, n = p.count / 3, v = new THREE.Vector3(), id = new Map(), par = [], vid = []; const f = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(x => x.toFixed(4)).join(); if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } vid.push(id.get(k)); } for (let t = 0; t < n; t++) { const a = f(vid[t * 3]); par[f(vid[t * 3 + 1])] = a; par[f(vid[t * 3 + 2])] = a; }
    const box = {}; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); const b = box[f(vid[i])] = box[f(vid[i])] || [9, -9]; b[0] = Math.min(b[0], v.z); b[1] = Math.max(b[1], v.z); }
    const keep = []; for (let t = 0; t < n; t++) { const b = box[f(vid[t * 3])]; if (b[1] - b[0] > 1.2 || b[0] > 0.1) keep.push(t * 3, t * 3 + 1, t * 3 + 2); } this.cut = n - keep.length / 3; g.setIndex(keep); o.geometry = g;
  }
  at(z, l, out = new THREE.Vector3()) { const { Z0, Z1, Y0, Y1, LEN } = this, y = Y0 + (l / LEN) * (Y1 - Y0), a = Math.max(0, Math.min(this.NX - 1.001, (z - Z0) / (Z1 - Z0) * (this.NX - 1))), b = Math.max(0, Math.min(this.NY - 1.001, (y - Y0) / (Y1 - Y0) * (this.NY - 1))), i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j, X = this.X, N = this.NX, e = l < 0 ? -l * 0.8 : 0; return out.set((X[j * N + i] * (1 - u) + X[j * N + i + 1] * u) * (1 - w) + (X[(j + 1) * N + i] * (1 - u) + X[(j + 1) * N + i + 1] * u) * w + e, y, z); }
  pose(f) {   // f = 0 parked, 1 far end
    for (const A of this.arms) this.poseArm(A, A.rest + (A.end - A.rest) * f);
  }
  poseArm(A, a) {
    A.ang = a; const [r0, r1] = A.reach(a), c = A.s * Math.cos(a), s = Math.sin(a), N = this.NRM || new THREE.Vector3(0.56, 0.83, 0), p = new THREE.Vector3(), put = (mesh, n, fr, w, h, lift) => { const P = mesh.geometry.attributes.position; for (let k = 0; k < n; k++) { const f = k / (n - 1), r = fr(f), L = lift(f), ww = w(f), hh = h(f); for (let q = 0; q < 4; q++) { const sd = q === 0 || q === 3 ? -1 : 1, up = q < 2 ? 0 : 1; this.at(A.z + c * r + s * sd * ww, A.l + s * r - c * sd * ww, p); p.addScaledVector(N, L + up * hh); P.setXYZ(k * 4 + q, p.x, p.y, p.z); } } P.needsUpdate = true; mesh.geometry.computeVertexNormals(); };
    put(A.blade, this.nB, f => r0 + (r1 - r0) * f, () => 0.0035, () => 0.012, () => 0.001); put(A.spine, this.nB, f => r0 + (r1 - r0) * f, f => 0.004 + 0.007 * (1 - Math.abs(f - 0.5) * 2), () => 0.007, f => 0.013 + 0.012 * (1 - (f * 2 - 1) ** 2)); const rm = r0 + (r1 - r0) * 0.52; put(A.arm, 6, f => rm * f, f => 0.013 - 0.006 * f, () => 0.012, f => 0.022 + 0.018 * Math.sin(f * 2.6));
  }
  sweep(A, a0, a1) {
    const lo = Math.min(a0, a1) - 0.006, hi = Math.max(a0, a1) + 0.006, D = this.data, Q = A.polar; for (let i = 0; i < W * H; i++) {
      const a = Q[i * 2]; if (a < lo || a > hi) continue; const r = Q[i * 2 + 1], [r0, r1] = A.reach(a), k = i * 4; if (r < r0) continue;
      if (r > r1) { if (r < r1 + 0.014) { D[k + 2] = Math.min(235, D[k + 2] + this.dirtF[i] * 22); } continue; }   // rim of dirt left outside the blade
      const wet = D[k] > 34 || this.washT > 0, streak = 0.18 + 0.82 * Math.pow(h1(Math.floor(r * 170)), 1.6), film = this.dirtF[i];
      if (film > 0.004 || D[k + 2] > 2) {
        if (wet) { const drag = film * 235 * (0.35 + 0.65 * streak); this.res[i] = Math.max(this.res[i], film * 0.52 * Math.pow(streak, 2.2)); this.dirtF[i] = film * 0.42; D[k + 2] = Math.min(240, Math.max(drag * 1.15, this.res[i] * 255, D[k + 2] * 0.70)); this.res[i] *= 0.965; }   // first pass smears, next ones carry it off, thin streaks stay
        else { D[k + 2] = Math.min(230, Math.max(D[k + 2] * 0.985, film * 215 * (0.55 + 0.45 * streak))); this.dirtF[i] = film * 0.90; }   // dry rubber only rubs the dirt about
      }
      D[k] = 0; D[k + 3] = wet ? 255 : D[k + 3];
    } this.dirtyTex = true;
  }
  addDirt(d) { if (!this.ok || d <= 0) return; for (let i = 0; i < W * H; i++) this.dirtF[i] = Math.min(1, this.dirtF[i] + d * (0.65 + 0.7 * h1(i * 0.013))); this.dirtyTex = true; }
  setDirt(v) { if (!this.ok) return; for (let i = 0; i < W * H; i++) { this.dirtF[i] = v * (0.65 + 0.5 * h1(i * 0.013)); this.res[i] = 0; this.data[i * 4 + 2] = 0; } this.dirtyTex = true; }
  clean(z, y, r) { if (!this.ok) return; const { Z0, Z1, Y0, Y1 } = this; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const dz = Z0 + (Z1 - Z0) * i / W - z, dy = (Y0 + (Y1 - Y0) * j / H - y) * 1.65; if (dz * dz + dy * dy < r * r) { const k = j * W + i; this.dirtF[k] *= 0.8; this.res[k] *= 0.8; this.data[k * 4 + 2] *= 0.8; } } this.dirtyTex = true; }
  washer() { if (this.ok) { this.washT = 2.2; this.extra = 4; if (!this.moving) this.start(); } }
  start() { this.moving = true; this.phase = 0; }
  update(dt, car, env, night, onTurn) {
    if (!this.ok || dt <= 0) return; const id = env.id, D = this.data, v = car.speed, rain = id === 'rain' ? 1 : id === 'snow' ? 0.55 : 0;
    // drops land at random; faster driving catches more of them, wind dries and pushes them up
    if (rain || this.washT > 0) { const n = Math.floor(W * H * dt * (0.30 * rain * (1 + v * 0.03) + (this.washT > 0 ? 1.6 : 0))); for (let k = 0; k < n; k++) { const i = Math.floor(Math.random() * W * H), k4 = i * 4; if (this.washT > 0 && !rain && this.arms.every(A => A.polar[i * 2 + 1] > 0.6)) continue; D[k4] = Math.min(255, D[k4] + 90 + Math.random() * 110); D[k4 + 3] = 255; } if (rain === 1) for (let k = 0; k < n * 0.5; k++) { const i = Math.floor(Math.random() * W * H); this.dirtF[i] *= 0.985; } this.dirtyTex = true; }
    if ((this.dry = (this.dry || 0) + dt) > 0.12) { const q = this.dry; this.dry = 0; let any = 0; for (let i = 0; i < W * H; i++) { const k = i * 4; if (!rain && D[k]) D[k] = Math.max(0, D[k] - q * (this.washT > 0 ? 8 : 95 + v * 2)); if (D[k + 3]) D[k + 3] = Math.max(0, D[k + 3] - q * 90); const g = Math.min(255, this.dirtF[i] * 255); if (D[k + 1] !== (g | 0)) { D[k + 1] = g; any = 1; } } if (any || !rain) this.dirtyTex = true; }
    this.washT = Math.max(0, this.washT - dt);
    // modes: interval ~4 s, 42 and 62 strokes a minute like the real relay; auto picks by the weather and speed
    let m = this.mode; if (m === 'auto') m = id === 'rain' ? (v > 24 ? 'high' : 'low') : id === 'snow' ? 'int' : 'off'; this.active = m; const per = m === 'high' ? 0.97 : 1.43;
    if (!this.moving) { this.pause -= dt; if (m === 'low' || m === 'high' || (m === 'int' && this.pause <= 0) || this.extra > 0) this.start(); }
    if (this.moving) {
      const ph0 = this.phase; this.phase += dt / per; const f = 0.5 - 0.5 * Math.cos(Math.min(1, this.phase) * Math.PI * 2), was = this.arms.map(A => A.ang); this.pose(f); this.arms.forEach((A, i) => this.sweep(A, was[i], A.ang)); if (ph0 < 0.5 && this.phase >= 0.5) onTurn && onTurn(0.6);
      if (this.phase >= 1) { this.moving = false; this.passes++; this.pause = 3.6; if (this.extra > 0) this.extra--; onTurn && onTurn(1); }
    }
    if (this.dirtyTex) { for (let i = 0; i < W * H; i++) D[i * 4 + 1] = Math.min(255, this.dirtF[i] * 255); this.tex.needsUpdate = true; this.dirtyTex = false; }
    const u = this.mat.uniforms; u.uT.value += dt; u.uFlow.value = Math.min(1.6, 0.15 + v * 0.03); u.uSnow.value = id === 'snow' ? 1 : 0; u.uLit.value = night ? 0.10 : 0.62; u.uSky.value.setHex(night ? 0x2a2f38 : 0xb9c4cf); u.uGnd.value.setHex(night ? 0x040506 : 0x23272c);
  }
  stats() { let w = 0, d = 0, s = 0, n = 0; for (let i = 0; i < W * H; i++) { const A = this.arms[0], a = A.polar[i * 2], r = A.polar[i * 2 + 1], [r0, r1] = A.reach(a); if (a < A.rest + 0.05 || a > A.end - 0.05 || r < r0 + 0.01 || r > r1 - 0.01) continue; w += this.data[i * 4]; d += this.dirtF[i] * 255; s += this.data[i * 4 + 2]; n++; } return { drops: w / n / 255, film: d / n / 255, smear: s / n / 255 }; }
}
