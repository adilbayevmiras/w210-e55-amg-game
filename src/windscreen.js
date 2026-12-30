// Windscreen: raindrops, dirt film and wipers - the single central arm of the W210, or the driver's + passenger's pair of the other cars. A small map of the glass keeps, per spot: drops, dirt, smears.
// The blade clears exactly the sector it passes; on a dirty glass it first drags the dirt into streaks, and only water lets it take the dirt away.
import * as THREE from 'three';
const W = 256, H = 152, BINS = 160;   // map covers the glass: z across, y up
export const WIPER = [['auto', 'Авто'], ['off', 'Выкл'], ['int', 'Интервал'], ['low', '1 скорость'], ['high', '2 скорость']];
const REST = 0.075, END = Math.PI - 0.16, h1 = x => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
const u0 = w => w.phase * 6.283;
export class Windscreen {
  constructor(vis, cfg = null) {
    Object.assign(this, { Z0: -0.74, Z1: 0.74, Y0: 0.945, Y1: 1.355, LEN: 0.68, cfg }); this.vis = vis; this.mode = 'auto'; this.phase = 0; this.moving = false; this.pause = 0; this.washT = 0; this.passes = 0;
    let glass = null, base = null; vis.root.updateMatrixWorld(true); vis.root.traverse(o => { if (!o.isMesh) return; if (/windscreenokwindscreen/.test(o.name)) glass = o; if (/bodyshell0041_/.test(o.name)) base = o; }); if (cfg) glass = cfg.glass; if (!glass) return; this.glass = glass; this.ok = true;
    const inv = vis.root.matrixWorld.clone().invert(), M = inv.clone().multiply(glass.matrixWorld), hold = this.hold = new THREE.Group(); glass.parent.add(hold); hold.applyMatrix4(glass.parent.matrixWorld.clone().invert().multiply(vis.root.matrixWorld));   // everything below is in the car frame and still moves with the body
    glass.material = glass.material.clone(); glass.material.defines = { ...(glass.material.defines || {}), NO_DIRT: '' }; if (glass.material.transparent) glass.material.opacity = Math.min(glass.material.opacity, 0.12);
    if (!cfg) { this.cutArm(base, inv.clone().multiply(base.matrixWorld)); const L = []; vis.root.traverse(o => { if (o.isMesh && o !== base && /doorrfok0061Mtl/.test(o.material?.name || '') && !/^Door_|^Wheel_/.test(o.parent?.name || '')) L.push(o); }); for (const o of L) this.cutArm(o, inv.clone().multiply(o.matrixWorld), true); }
    if (cfg) {   // panes of some models have pieces wound the wrong way: seen from inside they stood out as grey squares
      const G = glass.geometry.clone(), p = G.attributes.position, I = G.index ? Array.from(G.index.array) : Array.from({ length: p.count }, (_, q) => q), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); for (let t = 0; t < I.length; t += 3) { A.fromBufferAttribute(p, I[t]).applyMatrix4(M); B.fromBufferAttribute(p, I[t + 1]).applyMatrix4(M).sub(A); C.fromBufferAttribute(p, I[t + 2]).applyMatrix4(M).sub(A); if (B.cross(C).y < 0) { const q = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = q; } } G.setIndex(I); glass.geometry = G; }
    if (cfg) this.measure(glass, M);
    const { Z0, Z1, Y0, Y1, LEN } = this;
    // height map of the glass: x for every (z, y), from its own triangles
    const g = (cfg ? this.plain(glass.geometry) : glass.geometry.clone()).applyMatrix4(M), rc = new THREE.Raycaster(), tmp = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); this.NX = 37; this.NY = 17; this.X = new Float32Array(this.NX * this.NY).fill(NaN); tmp.updateMatrixWorld();
    for (let j = 0; j < this.NY; j++) for (let i = 0; i < this.NX; i++) { rc.set(new THREE.Vector3(3, Y0 + (Y1 - Y0) * j / (this.NY - 1), Z0 + (Z1 - Z0) * i / (this.NX - 1)), new THREE.Vector3(-1, 0, 0)); const q = rc.intersectObject(tmp)[0]; if (q) this.X[j * this.NX + i] = q.point.x; }
    if (cfg) {   // stray pieces of the screen that the model glued to a door or doubled in the body are dropped
      const c = new THREE.Vector3(), t0 = new THREE.Vector3(); vis.root.traverse(o => { if (!o.isMesh || o === glass || o.material !== vis.windowGlass) return; const G = o.geometry, P = G.attributes.position, I = G.index ? G.index.array : null, n = I ? I.length : P.count, W4 = inv.clone().multiply(o.matrixWorld), keep = [];
        for (let t = 0; t < n; t += 3) { c.set(0, 0, 0); const q = [0, 1, 2].map(k => I ? I[t + k] : t + k); for (const j of q) c.add(t0.fromBufferAttribute(P, j).applyMatrix4(W4)); c.multiplyScalar(1 / 3); const i = Math.round((c.z - Z0) / (Z1 - Z0) * (this.NX - 1)), j = Math.round((c.y - Y0) / (Y1 - Y0) * (this.NY - 1)), x = i >= 0 && j >= 0 && i < this.NX && j < this.NY ? this.X[j * this.NX + i] : NaN; if (!(Math.abs(c.x - x) < 0.05)) keep.push(...q); }
        if (keep.length < n) { const g2 = G.clone(); g2.setIndex(keep); o.geometry = g2; } }); }
    if (cfg) { this.low = Array.from({ length: this.NX }, (_, i) => { for (let j = 0; j < this.NY; j++) if (!Number.isNaN(this.X[j * this.NX + i])) return j / (this.NY - 1) * this.LEN; return NaN; }); for (let k = 0; k < this.NX; k++) for (let i = 0; i < this.NX; i++) if (Number.isNaN(this.low[i])) { const a = this.low[i - 1], b = this.low[i + 1]; if (a === a && a != null) this.low[i] = a; else if (b === b && b != null) this.low[i] = b; } }
    if (cfg) this.plan(cfg.arms); else this.X0 = Array.from(this.X, x => !Number.isNaN(x));
    for (let k = 0; k < 24; k++) { const c = this.X.slice(); for (let j = 0; j < this.NY; j++) for (let i = 0; i < this.NX; i++) if (Number.isNaN(c[j * this.NX + i])) { let s = 0, n = 0; for (const [a, b, d] of [[1, 0, -0.012], [-1, 0, -0.012], [0, 1, 0.036], [0, -1, -0.036]]) { const ii = i + a, jj = j + b; if (ii >= 0 && jj >= 0 && ii < this.NX && jj < this.NY && !Number.isNaN(c[jj * this.NX + ii])) { s += c[jj * this.NX + ii] + d; n++; } } if (n) this.X[j * this.NX + i] = s / n; } }
    this.data = new Uint8Array(W * H * 4); this.tex = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.needsUpdate = true; this.dirtF = new Float32Array(W * H); this.res = new Float32Array(W * H);
    if (!cfg) {   // W210: one arm on an eccentric gear. The blade keeps its length; the arm slides out twice per stroke, toward each upper corner, and draws in at both ends and in the middle
      const BL = 0.600, lim = a => { const c = Math.cos(a), q = Math.sin(a); let r = 0.4; for (; r < 0.90; r += 0.005) { const y = q * r / LEN * (this.NY - 1), x = (c * r - Z0) / (Z1 - Z0) * (this.NX - 1); if (y > this.NY - 1.3 || x < 0.5 || x > this.NX - 1.5) break; const m = this.X0[Math.round(y) * this.NX + Math.round(x)]; if (!m && y > 1.5) break; } return r - 0.022; };
      const raw = [], n = 90; for (let k = 0; k <= n; k++) { const a = Math.PI * k / n; raw.push(Math.min(0.615 + 0.165 * Math.pow(Math.sin(2 * a), 2), lim(a))); }
      for (let q = 0; q < 6; q++) for (let k = 1; k < n; k++) raw[k] = Math.min(raw[k], (raw[k - 1] + raw[k] * 2 + raw[k + 1]) / 4 + 0.0004);
      this.arms = [{ z: 0, l: 0, s: -1, rest: REST, end: END, slide: true, reach: a => { const x = Math.max(0, Math.min(n - 0.001, a / Math.PI * n)), k = Math.floor(x), r = raw[k] + (raw[k + 1] - raw[k]) * (x - k); return [Math.max(0.012, r - BL), r]; } }];
    }
    for (const A of this.arms) { A.ang = A.rest; A.polar = new Float32Array(W * H * 4); A.load = new Float32Array(BINS); A.nick = [0, 1].map(d => Float32Array.from({ length: BINS }, (_, b) => { const u = b / BINS, n = (h1(b * 1.7 + d * 31 + A.z * 9) + h1(Math.floor(b / 3) * 2.3 + d * 17) + h1(Math.floor(b / 9) * 5.1 + d * 7)) / 3; return Math.min(1, Math.pow(n, 2.2) * 1.5 + 0.30 * Math.pow(Math.abs(2 * u - 1), 6)); })); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const z = (Z0 + (Z1 - Z0) * (i + 0.5) / W - A.z) * A.s, l = (j + 0.5) / H * LEN - A.l + (cfg ? 0 : 0.02); const k = (j * W + i) * 4, a = Math.atan2(l, z), q = A.reach(Math.max(0, a)); A.polar[k] = a; A.polar[k + 1] = Math.hypot(z, l); A.polar[k + 2] = q[0]; A.polar[k + 3] = q[1]; } }
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { map: { value: this.tex }, uA: { value: [0, 1].map(k => { const A = this.arms[k] || this.arms[0]; return new THREE.Vector4(A.z, A.l - (cfg ? 0 : 0.02), A.s, Math.max(...[0.3, 0.8, 1.2, 1.57].map(a => A.reach(a)[1]))); }) }, uT: { value: 0 }, uSky: { value: new THREE.Color(0xc8d2dc) }, uGnd: { value: new THREE.Color(0x30343a) }, uDirt: { value: new THREE.Color(0x6b6152) }, uFlow: { value: 0 }, uSnow: { value: 0 }, uLit: { value: 1 } },
      vertexShader: 'varying vec2 q; void main(){ q = vec2(position.z, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; uniform vec4 uA[2]; uniform float uT, uFlow, uSnow, uLit; uniform vec3 uSky, uGnd, uDirt; varying vec2 q;
        float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float vn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float spot(vec2 p, float c, float k){ p = mat2(0.83, 0.56, -0.56, 0.83) * p; vec2 g = p / c, id = floor(g), f = fract(g) - 0.5; float a = h(id + 2.3); if (a > k) return 0.0; vec2 d = f - (vec2(h(id + 7.1), h(id + 3.7)) - 0.5) * 0.5; float ra = (0.06 + 0.24 * a / k * h(id + 5.5)), an = atan(d.y, d.x), w = 1.0 + 0.22 * sin(an * 3.0 + a * 40.0) + 0.14 * sin(an * 7.0 + a * 90.0), l = length(d); return (1.0 - smoothstep(ra * w * 0.7, ra * w + fwidth(l), l)) * (0.55 + 0.45 * smoothstep(0.2, 0.9, l / (ra * w))); }
        // one layer of drops: jittered cells, a drop appears where the map says the glass is wet enough; returns light, alpha
        vec2 drops(vec2 p, float cell, float wet, float run){ vec2 g = p / cell; float col = floor(g.x); g.y += run * uT * (0.4 + 0.9 * h(vec2(col, 3.0))); vec2 id = floor(g), f = fract(g) - 0.5; float cy = uT / (2.0 + h(id + 5.3)) + h(id + 9.9), lf = fract(cy); id += mod(floor(cy), 97.0) * 1.37; float k = h(id), ap = step(k, wet); vec2 o = (vec2(h(id + 7.1), h(id + 3.7)) - 0.5) * 0.45; float r = (0.18 + 0.22 * h(id + 1.3)) * smoothstep(0.0, 0.25, wet - k + 0.12) * smoothstep(0.0, 0.08, lf) * (1.0 - smoothstep(0.70, 1.0, lf)) + 1e-4; vec2 d = f - o; d.y += 0.40 * smoothstep(0.5, 1.0, lf); d.y *= mix(1.0, 0.72, run); d.x += 0.03 * sin(d.y * 14.0 + k * 9.0); float l = length(d); float e = fwidth(l) + 0.02; float a = ap * (1.0 - smoothstep(r - e, r, l)); float up = d.y / max(r, 0.01); float li = mix(1.0, 0.0, smoothstep(-0.8, 0.7, up)); li += 0.9 * (1.0 - smoothstep(0.0, 0.22 * r + e, length(d - vec2(-0.32, 0.36) * r))); float rim = smoothstep(r * 0.55, r, l); return vec2(li * (1.0 - 0.5 * rim), a * (0.34 + 0.45 * rim)); }
        void main(){ vec2 uv = vec2((q.x - (${Z0.toFixed(4)})) / ${(Z1 - Z0).toFixed(4)}, (q.y - ${Y0.toFixed(4)}) / ${(Y1 - Y0).toFixed(3)}); vec4 m = texture2D(map, uv); vec2 p = vec2(q.x, (q.y - ${Y0.toFixed(4)}) * 1.65);
          // dust: a thin haze, fine grains and dried splashes of many sizes
          float haze = 0.62 + 0.38 * vn(p * 34.0), gr = vn(p * 900.0), sp = max(spot(p, 0.010, 0.55), max(spot(p + 3.1, 0.021, 0.50), spot(p + 7.7, 0.0048, 0.6)));
          float film = clamp(m.g * (0.42 * haze + 0.38 * gr) + sp * smoothstep(0.10, 0.75, m.g) * 0.75, 0.0, 0.93);
          // smears: hair-thin arcs left by the nicks of the lip, each starting and fading along its way, over a soft rubbed veil; dry rubber also leaves a fine ripple across them
          float l = q.y > -9.0 ? (q.y - ${Y0.toFixed(4)}) / ${(Y1 - Y0).toFixed(4)} * ${LEN.toFixed(4)} : 0.0; vec2 e0 = vec2((q.x - uA[0].x) * uA[0].z, l - uA[0].y), e1 = vec2((q.x - uA[1].x) * uA[1].z, l - uA[1].y); float r0 = length(e0), r1 = length(e1); bool s1 = r0 > uA[0].w || e0.x < 0.0 && uA[0].z > 0.0 && r1 < uA[1].w && e1.x > 0.0; float rr = s1 ? r1 : r0, an = s1 ? atan(e1.y, e1.x) : atan(e0.y, e0.x);
          float ln = vn(vec2(rr * 620.0, an * 5.0)) * 0.5 + vn(vec2(rr * 230.0 + 9.0, an * 3.0)) * 0.32 + vn(vec2(rr * 1500.0, an * 9.0)) * 0.18, px = fwidth(rr) * 300.0; ln = mix(smoothstep(0.42, 0.78, ln), 0.40, clamp(px, 0.0, 1.0));
          float ch = 0.5 + 0.5 * sin(an * rr * 520.0 + 5.0 * vn(vec2(rr * 40.0, an * 12.0))); ch = mix(1.0, 0.62 + 0.55 * ch, (1.0 - smoothstep(0.05, 0.5, m.a)) * 0.55 * (1.0 - clamp(fwidth(an * rr) * 260.0, 0.0, 1.0)));
          float sm = clamp((pow(m.b, 0.8) * (0.30 * haze + 1.05 * ln)) * ch, 0.0, 0.93), n = 0.5 + 0.5 * gr; float da = 1.0 - (1.0 - film) * (1.0 - sm); vec3 c = uDirt * mix(1.12, 0.82, sp * 0.8) * (0.88 + 0.24 * n) * mix(vec3(1.0), vec3(0.72, 0.68, 0.62), m.a * 0.8) * uLit; float a = da;
          float wet = m.r; vec2 d1 = drops(p, 0.0085, wet * 0.62, 0.0), d2 = drops(p + 0.37, 0.019, wet * 0.50 - 0.05, uFlow * 0.12), d3 = drops(p + 1.7, 0.040, wet * 0.34 - 0.10, 0.25 + uFlow);
          for (int k = 0; k < 3; k++) { vec2 d = k == 0 ? d1 : k == 1 ? d2 : d3; vec3 dc = mix(uGnd, uSky, clamp(d.x, 0.0, 1.0)) + max(0.0, d.x - 1.0) * uSky; dc = mix(dc, vec3(0.93, 0.95, 0.98) * uLit, uSnow); float da2 = d.y * mix(1.0, 1.15, uSnow); c = mix(c, dc, da2 / max(0.001, da2 + a * (1.0 - da2))); a = da2 + a * (1.0 - da2); }
          a = max(a, m.a * 0.10); if (a < 0.006) discard; gl_FragColor = vec4(c, a); #include <colorspace_fragment>
        }`.replace(' #include <colorspace_fragment>', '\n#include <colorspace_fragment>\n') });
    const film = this.film = new THREE.Mesh(g, this.mat); film.renderOrder = 4; film.raycast = () => {}; hold.add(film);
    // the wiper itself: arm and blade rebuilt every frame on the curved glass
    const rub = new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 0.6 }), ring = n => { const b = new THREE.BufferGeometry(), idx = []; b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3)); for (let k = 0; k < n - 1; k++) for (let s = 0; s < 4; s++) { const a = k * 4 + s, c = k * 4 + (s + 1) % 4; idx.push(a, a + 4, c, c, a + 4, c + 4); } idx.push(0, 1, 2, 0, 2, 3); const e = (n - 1) * 4; idx.push(e, e + 2, e + 1, e, e + 3, e + 2); b.setIndex(idx); return b; };
    rub.side = THREE.DoubleSide; this.nB = 16;
    for (const A of this.arms) { A.blade = new THREE.Mesh(ring(this.nB), rub); A.spine = new THREE.Mesh(ring(this.nB), rub); A.arm = new THREE.Mesh(ring(6), rub); if (A.slide) A.rod = new THREE.Mesh(ring(4), new THREE.MeshStandardMaterial({ color: 0x26282b, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide })); const cap = new THREE.Mesh(new THREE.CylinderGeometry(A.slim ? 0.013 : cfg ? 0.020 : 0.032, A.slim ? 0.018 : cfg ? 0.026 : 0.04, 0.035, 24), rub); cap.position.copy(this.at(A.z, A.l - (cfg ? 0 : 0.012))).add(new THREE.Vector3(0.012, 0.012, 0)); cap.rotation.z = -0.55; if (A.slim) A.clip = new THREE.Mesh(ring(4), rub); for (const o of [A.blade, A.spine, A.arm, cap, A.rod, A.clip]) { if (!o) continue; o.frustumCulled = false; o.castShadow = true; o.userData.own = true; hold.add(o); } }
    if (!cfg) {   // black band under the lower edge of the glass: hides the wiper drive and the back of the dashboard
      const n = 25, pos = [], ix = []; for (let k = 0; k < n; k++) { const z = -0.66 + 1.32 * k / (n - 1); for (const l of [-0.03, 0.062]) { const q = this.at(z, l); pos.push(q.x - 0.007, q.y - 0.010, q.z); } if (k) ix.push(k * 2 - 2, k * 2, k * 2 - 1, k * 2 - 1, k * 2, k * 2 + 1); }
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setIndex(ix); b.computeVertexNormals(); const m = new THREE.Mesh(b, new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.5, side: THREE.DoubleSide })); m.userData.own = true; hold.add(m); }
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
    this.arms = arms.map(q => { const l = edge(q.z) - 0.025 - (q.dl || 0), r1 = q.r1, tip = edge(q.z + r1 * 0.95), rest = Math.max(0.03, Math.atan2(tip + 0.035 + (q.up || 0) - l, r1)); let end = 1.2; for (let a = 1.2; a < 1.75; a += 0.01) { if (!inside(q.z + Math.cos(a) * (r1 + 0.03) - 0.03, l + Math.sin(a) * (r1 + 0.03))) break; end = a; } return { z: q.z, l, s: 1, rest, end, slim: q.slim, reach: () => [r1 - q.blade, r1] }; });
  }
  edgeAt(z) { const u = Math.max(0, Math.min(this.NX - 1.001, (z - this.Z0) / (this.Z1 - this.Z0) * (this.NX - 1))), i = Math.floor(u), f = a => this.low[a]; return f(i) + (f(i + 1) - f(i)) * (u - i); }
  // the model's own wiper is frozen in the parked position inside a bigger mesh: take its triangles out
  cutArm(o, M, strict = false) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), p = g.attributes.position, n = p.count / 3, v = new THREE.Vector3(), id = new Map(), par = [], vid = []; const f = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(x => x.toFixed(4)).join(); if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } vid.push(id.get(k)); } for (let t = 0; t < n; t++) { const a = f(vid[t * 3]); par[f(vid[t * 3 + 1])] = a; par[f(vid[t * 3 + 2])] = a; }
    const box = {}; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(M); const b = box[f(vid[i])] = box[f(vid[i])] || [9, -9, 9, -9, 9, -9]; b[0] = Math.min(b[0], v.z); b[1] = Math.max(b[1], v.z); b[2] = Math.min(b[2], v.x); b[3] = Math.max(b[3], v.x); b[4] = Math.min(b[4], v.y); b[5] = Math.max(b[5], v.y); }
    const keep = []; for (let t = 0; t < n; t++) { const b = box[f(vid[t * 3])]; if (strict ? !(b[0] > -0.68 && b[1] < 0.12 && b[2] > 0.84 && b[3] < 1.18 && b[4] > 0.90 && b[5] < 1.12) : b[1] - b[0] > 1.2 || b[0] > 0.1) keep.push(t * 3, t * 3 + 1, t * 3 + 2); } if (keep.length === n * 3) return; this.cut = (this.cut || 0) + n - keep.length / 3; g.setIndex(keep); o.geometry = g;
  }
  at(z, l, out = new THREE.Vector3()) { const { Z0, Z1, Y0, Y1, LEN } = this, y = Y0 + (l / LEN) * (Y1 - Y0), a = Math.max(0, Math.min(this.NX - 1.001, (z - Z0) / (Z1 - Z0) * (this.NX - 1))), b = Math.max(0, Math.min(this.NY - 1.001, (y - Y0) / (Y1 - Y0) * (this.NY - 1))), i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j, X = this.X, N = this.NX, e = l < 0 ? -l * 0.8 : 0; return out.set((X[j * N + i] * (1 - u) + X[j * N + i + 1] * u) * (1 - w) + (X[(j + 1) * N + i] * (1 - u) + X[(j + 1) * N + i + 1] * u) * w + e, y, z); }
  pose(f) {   // f = 0 parked, 1 far end
    for (const A of this.arms) this.poseArm(A, A.rest + (A.end - A.rest) * f);
  }
  poseArm(A, a) {
    A.ang = a; const [r0, r1] = A.reach(a), c = A.s * Math.cos(a), s = Math.sin(a), N = this.NRM || new THREE.Vector3(0.56, 0.83, 0), p = new THREE.Vector3(), put = (mesh, n, fr, w, h, lift) => { const P = mesh.geometry.attributes.position; for (let k = 0; k < n; k++) { const f = k / (n - 1), r = fr(f), L = lift(f), ww = w(f), hh = h(f); for (let q = 0; q < 4; q++) { const sd = q === 0 || q === 3 ? -1 : 1, up = q < 2 ? 0 : 1; this.at(A.z + c * r + s * sd * ww, A.l + s * r - c * sd * ww, p); p.addScaledVector(N, L + up * hh); P.setXYZ(k * 4 + q, p.x, p.y, p.z); } } P.needsUpdate = true; mesh.geometry.computeVertexNormals(); };
    put(A.blade, this.nB, f => r0 + (r1 - r0) * f, () => 0.0035, () => 0.012, () => 0.001); put(A.spine, this.nB, f => r0 + (r1 - r0) * f, f => (A.slim ? 0.0065 : 0.004) + 0.007 * (1 - Math.abs(f - 0.5) * 2), () => 0.007, f => 0.013 + 0.012 * (1 - (f * 2 - 1) ** 2)); const rm = r0 + (r1 - r0) * 0.52; if (A.rod) put(A.rod, 4, f => 0.20 + (rm - 0.20) * f, () => 0.0055, () => 0.008, f => 0.034 - 0.010 * f); if (A.slim) { put(A.arm, 6, f => rm * f, f => 0.0085 - 0.0040 * f, () => 0.0065, f => 0.016 + 0.020 * Math.sin(f * 2.75)); A.clip && put(A.clip, 4, f => rm - 0.030 + 0.060 * f, () => 0.0085, () => 0.013, () => 0.017); } else put(A.arm, 6, f => (A.rod ? 0.255 : rm) * f, f => 0.013 - 0.006 * f, () => 0.012, f => 0.022 + 0.018 * Math.sin(f * 2.6));
  }
  // One stroke of the rubber lip over the glass.
  // The lip has nicks and a softer grip at its ends (a separate pattern for each direction, because it flips over at the turn): there it rides over the dirt.
  // Dry: it lifts a little dust, drags it along and rubs most of it back as arcs. Washer water: the dirt comes loose and leaves step by step, clean on the third or fourth wipe.
  // What the lip still carries is dropped as a ridge where it turns round and past its outer end.
  sweep(A, a0, a1) {
    const lo = Math.min(a0, a1), hi = Math.max(a0, a1), D = this.data, Q = A.polar; if (hi - lo < 1e-5) return; const wash = this.washT > 0 || this.wetT > 0, L = A.load, nick = A.nick[a1 > a0 ? 0 : 1], T0 = A.rest + 0.035, T1 = A.end - 0.035;
    for (let i = 0; i < W * H; i++) {
      const p = i * 4, a = Q[p]; if (a <= lo || a > hi) continue; const r = Q[p + 1], r0 = Q[p + 2], r1 = Q[p + 3]; if (r < r0) continue;
      if (r > r1) { if (r < r1 + 0.012) { const c = L[BINS - 1]; D[p + 2] = Math.min(235, D[p + 2] + c * 26); } continue; }
      const u = (r - r0) / (r1 - r0) * (BINS - 1.001), b = u | 0, w = u - b, nk = nick[b] * (1 - w) + nick[b + 1] * w, ld = L[b], wet = wash || D[p] > 34, film = this.dirtF[i], pk = this.res[i] = Math.max(this.res[i], film);
      L[b] += (Math.max(film, D[p + 2] / 340) - ld) * (wet ? 0.05 : 0.03);
      if (pk > 0.004 || ld > 0.02) {
        let f, sm = D[p + 2] / 255; const turn = a < T0 || a > T1 ? 1 : 0;
        if (wash) { f = film * (0.745 + 0.12 * nk); sm = Math.max(sm * (0.74 + 0.12 * nk), f * (0.18 + 0.95 * nk)); if (f < pk * 0.19) { f *= 0.42; sm *= 0.42; } }
        else if (wet) { f = film * (0.86 + 0.10 * nk); sm = Math.max(sm * 0.92, f * (0.15 + 0.9 * nk)); }
        else { const keep = pk * (0.30 + 0.45 * nk); f = Math.max(film * (0.86 + 0.12 * nk), Math.min(film, keep)); sm = Math.max(sm * 0.98, pk * (0.16 + 0.95 * nk), ld * (0.10 + 0.6 * nk)); }
        if (turn) sm = Math.min(0.9, sm + ld * (wash ? 0.05 : 0.16));
        if (f < 0.006 && sm < 0.02) { f = sm = 0; this.res[i] = 0; } this.dirtF[i] = f; D[p + 2] = Math.min(235, sm * 255);
      }
      D[p] = 0; D[p + 3] = wet ? 255 : D[p + 3];
    }
    if (wash) for (let b = 0; b < BINS; b++) L[b] *= 0.985; this.dirtyTex = true;
  }
  // muddy water past the edge of the blade runs down the glass in threads
  runDown() { const D = this.data; for (let j = 0; j < H - 1; j++) for (let i = 0; i < W; i++) { const p = (j * W + i) * 4, q = p + W * 4; if (D[q + 2] < 40 || D[q + 3] < 60 || h1(i * 3.7) < 0.55 || this.arms.some(A => { const k = q; return A.polar[k + 1] < A.polar[k + 3] && A.polar[k + 1] > A.polar[k + 2]; })) continue; const m = D[q + 2] * 0.35; D[q + 2] -= m * 0.8; D[p + 2] = Math.min(235, D[p + 2] + m * 0.75); D[p + 3] = Math.max(D[p + 3], 120); } this.dirtyTex = true; }
  addDirt(d) { if (!this.ok || d <= 0) return; for (let i = 0; i < W * H; i++) this.dirtF[i] = Math.min(1, this.dirtF[i] + d * (0.65 + 0.7 * h1(i * 0.013))); this.dirtyTex = true; }
  setDirt(v) { if (!this.ok) return; for (let i = 0; i < W * H; i++) { this.dirtF[i] = v * (0.65 + 0.5 * h1(i * 0.013)); this.res[i] = 0; this.data[i * 4 + 2] = 0; } this.dirtyTex = true; }
  clean(z, y, r) { if (!this.ok) return; const { Z0, Z1, Y0, Y1 } = this; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const dz = Z0 + (Z1 - Z0) * i / W - z, dy = (Y0 + (Y1 - Y0) * j / H - y) * 1.65; if (dz * dz + dy * dy < r * r) { const k = j * W + i; this.dirtF[k] *= 0.8; this.res[k] *= 0.8; this.data[k * 4 + 2] *= 0.8; } } this.dirtyTex = true; }
  washer() { if (this.ok) { this.washT = 2.4; this.wetT = 7; this.extra = 4; if (!this.moving) this.start(); } }
  isDry(rain) { return !rain && !(this.wetT > 0); }
  start() { this.moving = true; this.phase = 0; }
  update(dt, car, env, night, onTurn) {
    if (!this.ok || dt <= 0) return; const id = env.id, D = this.data, v = car.speed, rain = id === 'rain' ? 1 : id === 'snow' ? 0.55 : 0;
    // drops land at random; faster driving catches more of them, wind dries and pushes them up
    if (rain || this.washT > 0) { const n = Math.floor(W * H * dt * (0.30 * rain * (1 + v * 0.03) + (this.washT > 0 ? 1.6 : 0))); for (let k = 0; k < n; k++) { const i = Math.floor(Math.random() * W * H), k4 = i * 4; if (this.washT > 0 && !rain && this.arms.every(A => A.polar[i * 4 + 1] > 0.6)) continue; D[k4] = Math.min(255, D[k4] + 90 + Math.random() * 110); D[k4 + 3] = 255; } if (rain === 1) for (let k = 0; k < n * 0.5; k++) { const i = Math.floor(Math.random() * W * H); this.dirtF[i] *= 0.985; } this.dirtyTex = true; }
    if ((this.dry = (this.dry || 0) + dt) > 0.12) { const q = this.dry; this.dry = 0; let any = 0; for (let i = 0; i < W * H; i++) { const k = i * 4; if (!rain && D[k]) D[k] = Math.max(0, D[k] - q * (this.washT > 0 ? 8 : 95 + v * 2)); if (D[k + 3]) D[k + 3] = Math.max(0, D[k + 3] - q * (this.wetT > 0 ? 45 : 90)); const g = Math.min(255, this.dirtF[i] * 255); if (D[k + 1] !== (g | 0)) { D[k + 1] = g; any = 1; } } if (any || !rain) this.dirtyTex = true; if (this.wetT > 0) this.runDown(); }
    this.washT = Math.max(0, this.washT - dt); this.wetT = Math.max(0, (this.wetT || 0) - dt);
    // modes: interval ~4 s, 42 and 62 strokes a minute like the real relay; auto picks by the weather and speed
    let m = this.mode; if (m === 'auto') m = id === 'rain' ? (v > 24 ? 'high' : 'low') : id === 'snow' ? 'int' : 'off'; this.active = m; const per = m === 'high' ? 0.97 : 1.43;
    if (!this.moving) { this.pause -= dt; if (m === 'low' || m === 'high' || (m === 'int' && this.pause <= 0) || this.extra > 0) this.start(); }
    if (this.moving) {
      const dryness = rain || this.washT > 0 ? 0 : this.wetT > 0 ? Math.max(0, 1 - this.wetT / 3) * 1.35 : 1;   // friction: lowest on water, highest on nearly dried glass, high on dry glass
      const st = 1 - 0.13 * dryness * (0.6 + 0.4 * Math.sin(u0(this) * 95)); const ph0 = this.phase; this.phase += dt / per * st; const f = 0.5 - 0.5 * Math.cos(Math.min(1, this.phase) * Math.PI * 2), was = this.arms.map(A => A.ang); this.pose(f); this.arms.forEach((A, i) => this.sweep(A, was[i], A.ang)); if (ph0 < 0.5 && this.phase >= 0.5) onTurn && onTurn(0.6, this.isDry(rain));
      if (this.phase >= 1) { this.moving = false; this.passes++; this.pause = 3.6; if (this.extra > 0) this.extra--; onTurn && onTurn(1, this.isDry(rain)); }
    }
    if (this.dirtyTex) { for (let i = 0; i < W * H; i++) D[i * 4 + 1] = Math.min(255, this.dirtF[i] * 255); this.tex.needsUpdate = true; this.dirtyTex = false; }
    const u = this.mat.uniforms; u.uT.value += dt; u.uFlow.value = Math.min(1.6, 0.15 + v * 0.03); u.uSnow.value = id === 'snow' ? 1 : 0; u.uLit.value = night ? 0.10 : 0.62; u.uSky.value.setHex(night ? 0x2a2f38 : 0xb9c4cf); u.uGnd.value.setHex(night ? 0x040506 : 0x23272c);
  }
  stats() { let w = 0, d = 0, s = 0, n = 0; for (let i = 0; i < W * H; i++) { const A = this.arms[0], a = A.polar[i * 4], r = A.polar[i * 4 + 1], r0 = A.polar[i * 4 + 2], r1 = A.polar[i * 4 + 3]; if (a < A.rest + 0.05 || a > A.end - 0.05 || r < r0 + 0.01 || r > r1 - 0.01) continue; w += this.data[i * 4]; d += this.dirtF[i] * 255; s += this.data[i * 4 + 2]; n++; } return { drops: w / n / 255, film: d / n / 255, smear: s / n / 255 }; }
}
