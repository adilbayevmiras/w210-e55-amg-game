// The city is thousands of separate still objects. Here they are joined per material into one buffer cut into tiles; every frame only the tiles
// in view are drawn, with one call per material. Also: the sun's shadow of still things is kept and copied, not drawn again every frame.
import * as THREE from 'three';
import { SHELLS } from './slim.js';
import { LOD, clusterIndex } from './lod.js';
const M4 = new THREE.Matrix4(), N3 = new THREE.Matrix3(), V = new THREE.Vector3(), F = new THREE.Frustum(), E = new THREE.Vector3();
let cur = null, md = null, gl0 = null;
export function installMultiDraw(renderer) {
  const gl = renderer.getContext(); if (gl0 === gl) return; gl0 = gl; md = gl.getExtension('WEBGL_multi_draw'); const de = gl.drawElements.bind(gl);
  gl.drawElements = (mode, n, type, off) => { const b = cur; if (!b) return de(mode, n, type, off); if (!b.n) return;
    if (md && b.n > 1) md.multiDrawElementsWEBGL(mode, b.counts, 0, type, b.starts, 0, b.n); else for (let i = 0; i < b.n; i++) de(mode, b.counts[i], type, b.starts[i]); };
}
class Tile { constructor(s, c, x, y, z, r, flat) { this.s = s; this.c = c; this.x = x; this.y = y; this.z = z; this.r = r; this.flat = flat; this.visible = true; } }
function pick(b, cam, h) {
  const K = h ? 0.5 * h * cam.projectionMatrix.elements[5] : 1, px = LOD.px;
  F.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); E.setFromMatrixPosition(cam.matrixWorld); const P = F.planes, persp = cam.isPerspectiveCamera; let n = 0, end = -1;
  for (const t of b.tiles) {
    if (!t.visible) continue; let out = false; for (let i = 0; i < 6; i++) { const p = P[i], q = p.normal; if (q.x * t.x + q.y * t.y + q.z * t.z + p.constant < -t.r) { out = true; break; } } if (out) continue;
    if (persp) { const d = Math.hypot(t.x - E.x, t.y - E.y, t.z - E.z) - t.r; if (d > t.r * Math.min(LOD.cut, K * 1.1) || (t.flat && d > 3200) || d > LOD.far) continue;
      if (t.lod && d > 0) { let q = null; for (const L of t.lod) if (L.cell * K < d * px) q = L; if (q) { b.starts[n] = q.s * b.bytes; b.counts[n] = q.c; n++; end = -1; continue; } } }   // under two pixels, or a thin strip of ground far away
    if (t.s === end) b.counts[n - 1] += t.c; else { b.starts[n] = t.s * b.bytes; b.counts[n] = t.c; n++; } end = t.s + t.c;
  }
  b.n = n;
}
export function batchCity(group, keep = []) {
  group.updateMatrixWorld(true); const sets = new Map(), map = new Map(), K = new Set(keep);
  group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || K.has(o) || !o.visible || o.children.length || o.userData.dyn) return; const m = o.material, g = o.geometry; if (m.transparent || !g.attributes.position || !g.attributes.normal || g.drawRange.count !== Infinity || Object.keys(g.morphAttributes).length || Object.values(g.attributes).some(a => a.isInterleavedBufferAttribute)) return;
    const at = Object.entries(g.attributes).map(([k, a]) => k + a.itemSize + a.array.constructor.name + a.normalized).sort().join(), k = [m.uuid, o.castShadow, o.receiveShadow, o.renderOrder, o.frustumCulled, at].join(); (sets.get(k) || sets.set(k, []).get(k)).push(o);
  });
  let before = 0, after = 0;
  for (const L of sets.values()) {
    if (L.length < 2 && !(L[0].geometry.index ? L[0].geometry.index.count > 5400 : L[0].geometry.attributes.position.count > 5400)) continue; before += L.length; after++; const f = L[0]; let nv = 0, ni = 0; for (const o of L) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const G = new THREE.BufferGeometry(), A = {}; for (const [k, a] of Object.entries(f.geometry.attributes)) A[k] = new THREE.BufferAttribute(new a.array.constructor(nv * a.itemSize), a.itemSize, a.normalized);
    const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), tiles = []; let v0 = 0, i0 = 0;
    // neighbours next to each other in the buffer, so what is in view falls into few pieces
    for (const o of L) { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); o._c = V.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld).clone(); } L.sort((a, b) => Math.floor(a._c.x / 800) - Math.floor(b._c.x / 800) || a._c.z - b._c.z);
    for (const o of L) {
      const g = o.geometry, W = o.matrixWorld, n = g.attributes.position.count, ident = W.elements.every((e, i) => Math.abs(e - (i % 5 ? 0 : 1)) < 1e-9), flip = W.determinant() < 0; N3.getNormalMatrix(W); let lo = 1e9, hi = -1e9;
      for (const [k, a] of Object.entries(g.attributes)) { const T = A[k].array, s = a.itemSize; T.set(a.array.subarray(0, n * s), v0 * s); if (!ident && (k === 'position' || k === 'normal')) for (let i = 0; i < n; i++) { V.fromBufferAttribute(a, i); if (k === 'position') V.applyMatrix4(W); else V.applyMatrix3(N3).normalize(); A[k].setXYZ(v0 + i, V.x, V.y, V.z); } }
      const P = A.position.array; for (let i = v0; i < v0 + n; i++) { const y = P[i * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; }
      const J = g.index, c = J ? J.count : n; for (let i = 0; i < c; i++) I[i0 + i] = (J ? J.getX(i) : i) + v0; if (flip) for (let i = i0; i < i0 + c; i += 3) { const q = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = q; }
      const S = g.boundingSphere, t = new Tile(i0, c, o._c.x, o._c.y, o._c.z, S.radius * W.getMaxScaleOnAxis(), hi - lo < 0.8); tiles.push(t); map.set(o, t); v0 += n; i0 += c;
    }
    for (const [k, a] of Object.entries(A)) G.setAttribute(k, a); { // far away the big detailed things are drawn from a shorter list of triangles
      const more = []; let add = 0; if (!G.attributes.color && !Object.keys(A).some(k => !/^(position|normal|uv)$/.test(k))) for (const t of tiles) if (t.c > 5400) { let last = t.c; for (const f of [90, 34]) { const cell = Math.max(0.12, t.r / f), J = clusterIndex(A.position, A.normal, I, t.s, t.c, cell); if (J.length < last * 0.65) { (t.lod = t.lod || []).push({ s: ni + add, c: J.length, cell }); more.push(J); add += J.length; last = J.length; } } }
      if (add) { const Q = new I.constructor(ni + add); Q.set(I); let o = ni; for (const J of more) { Q.set(J, o); o += J.length; } G.setIndex(new THREE.BufferAttribute(Q, 1)); } else G.setIndex(new THREE.BufferAttribute(I, 1)); } G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const b = { tiles, n: 0, bytes: I.BYTES_PER_ELEMENT, starts: new Int32Array(tiles.length), counts: new Int32Array(tiles.length) }, m = new THREE.Mesh(G, f.material);
    m.name = f.name || 'batch'; m.castShadow = f.castShadow; m.receiveShadow = f.receiveShadow; m.renderOrder = f.renderOrder; m.frustumCulled = false; m.userData.batch = b;
    m.onBeforeRender = (r, s, cam) => { { const T = r.getRenderTarget(); pick(b, cam, T ? T.height : LOD.h); } cur = b; }; m.onAfterRender = r => { cur = null; let t = 0; for (let i = 0; i < b.n; i++) t += b.counts[i]; r.info.render.triangles -= (G.index.count - t) / 3; }; m.onBeforeShadow = (r, o, cam, sc) => { pick(b, sc); cur = b; }; m.onAfterShadow = r => m.onAfterRender(r);
    for (const a of Object.values(A)) a.onUpload(function () { this.array = EMPTY; }); G.index.onUpload(function () { this.array = new this.array.constructor(0); });
    for (const o of L) { o.removeFromParent(); o.geometry.dispose(); delete o._c; } group.add(m);
  }
  group.userData.batched = [before, after]; return map;
}
const EMPTY = new Float32Array(0);
// instanced things get their own shadow materials: one material serving both kinds would be looked up again at every switch
const depthI = [0, 1].map(() => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
export function instShadow(o) { if (o.isInstancedMesh && o.castShadow && !Array.isArray(o.material) && !o.material.alphaTest && !o.customDepthMaterial) o.customDepthMaterial = depthI[o.instanceColor ? 1 : 0]; }
// nothing in the city moves as an object: its matrices are worked out once
export function freeze(group, moving = []) { group.updateMatrixWorld(true); group.traverse(o => { o.matrixAutoUpdate = false; instShadow(o); }); for (const o of moving) if (o) o.matrixAutoUpdate = true; group.updateMatrixWorld = function (force) { for (const o of moving) if (o && o.visible) o.updateMatrixWorld(true); }; }

// Sun shadow in two layers. The map stays fixed over the street while the car drives a few metres; buildings and trees are drawn into it only when it moves.
export class SunShadow {
  constructor(renderer, sun, scene) {
    this.r = renderer; this.sun = sun; this.scene = scene; this.dirty = true; this.C = new THREE.Vector3(1e9, 0, 0); this.A = this.B = null; this.age = 0; this.draws = 0; this.city = () => null; const sm = renderer.shadowMap, orig = sm.render; this.orig = (...a) => orig.apply(sm, a);
    sm.render = (lights, sc, cam) => { if (!sm.needsUpdate) return; if (!lights.length) { sm.needsUpdate = false; return; } for (const m of SHELLS) m.visible = true; const rest = lights.filter(l => l !== sun); if (rest.length) this.orig(rest, sc, cam); if (rest.length !== lights.length) this.draw(sc, cam); for (const m of SHELLS) m.visible = false; sm.needsUpdate = false; };
  }
  place(x, z, dir) {
    const box = this.sun.shadow.camera.right, C = this.C; if (Math.hypot(x - C.x, z - C.z) > box * 0.13 || !this.dir || this.dir.distanceToSquared(dir) > 1e-8) { C.set(x, 0, z); this.dir = dir.clone(); this.dirty = true; }
    this.sun.position.set(C.x + dir.x * 160, dir.y * 160, C.z + dir.z * 160); this.sun.target.position.copy(C);
  }
  drop() { for (const t of [this.A, this.B]) t?.dispose(); this.A = this.B = null; this.sun.shadow.map = null; this.dirty = true; }
  draw(sc, cam) {
    const r = this.r, sun = this.sun, S = sun.shadow, city = this.city(), sm = r.shadowMap, n = S.mapSize.x; if (!city || city.parent !== sc) { S.map = this.B; this.orig([sun], sc, cam); this.B = S.map; return; }
    if (!this.A || this.A.width !== n) { this.A?.dispose(); this.B?.dispose(); const mk = () => new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.A = mk(); this.B = mk(); this.dirty = true; S.camera.updateProjectionMatrix(); }
    if (this.dirty) { const hid = []; for (const o of sc.children) if (o !== city && o.visible && !o.isLight && !o.isCamera) { hid.push(o); o.visible = false; } S.map = this.A; sm.needsUpdate = true; this.orig([sun], sc, cam); for (const o of hid) o.visible = true; this.dirty = false; this.draws++; }
    const gl = r.getContext(), st = r.state, clear = r.clear, P = r.properties, v = city.visible; S.map = this.B; sm.needsUpdate = true; city.visible = false;
    r.clear = () => { const a = P.get(this.A).__webglFramebuffer, b = P.get(this.B).__webglFramebuffer; st.bindFramebuffer(gl.READ_FRAMEBUFFER, a); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b); gl.blitFramebuffer(0, 0, n, n, 0, 0, n, n, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); st.bindFramebuffer(gl.READ_FRAMEBUFFER, null); st.bindFramebuffer(gl.FRAMEBUFFER, b); };
    try { this.orig([sun], sc, cam); } finally { r.clear = clear; city.visible = v; }
  }
}
