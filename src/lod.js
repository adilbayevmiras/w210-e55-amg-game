// Cheaper copies of what is drawn. Three.js draws every triangle of a model however small it is on the screen; on a phone that is most of the work.
//  - clusterIndex: joins the corners that fall into one small cell. The points stay the same, only a shorter list of triangles is added.
//  - liteCar: a car seen from outside, joined into a few pieces with the colours of its textures baked into the corners.
import * as THREE from 'three';
import { MeshoptSimplifier as MS } from 'meshoptimizer/simplifier';
const V = new THREE.Vector3(), W = new THREE.Vector3();
// what the city may leave out: detail in pixels, the picture height and where the haze hides everything
export const LOD = { h: 480, px: 1.1, cut: 420, far: Infinity };

export function clusterIndex(pos, nor, idx, start, count, cell) {
  const map = new Map(), rep = new Map(), out = []; let P = pos.array, N = nor && nor.array; const ps = pos.itemSize, ns = nor ? nor.itemSize : 0, k1 = 1 / cell, nk = nor && nor.normalized ? 1 / 127 : 1;
  const of = v => { let r = rep.get(v); if (r !== undefined) return r; const x = Math.round(P[v * ps] * k1), y = Math.round(P[v * ps + 1] * k1), z = Math.round(P[v * ps + 2] * k1); let q = 0; if (N) q = (Math.round(N[v * ns] * nk * 1.2) + 1) * 9 + (Math.round(N[v * ns + 1] * nk * 1.2) + 1) * 3 + Math.round(N[v * ns + 2] * nk * 1.2) + 1;
    const key = ((x & 0x3fff) * 0x4000 + (z & 0x3fff)) * 0x20000 + (y & 0xfff) * 32 + q; r = map.get(key); if (r === undefined) { r = v; map.set(key, v); cells.set(v, (x & 0x3fff) * 0x4000000 + (z & 0x3fff) * 0x1000 + (y & 0xfff)); } rep.set(v, r); return r; };
  const cells = new Map(), end = start + count;
  for (let i = start; i < end; i += 3) { const a = of(idx[i]), b = of(idx[i + 1]), c = of(idx[i + 2]); const A = cells.get(a), B = cells.get(b), C = cells.get(c); if (A === B || B === C || A === C) continue; out.push(a, b, c); }
  return out;
}

// the good way (meshoptimizer, MIT): edges are folded one by one where the shape does not change by more than err metres, curves and shading stay.
// where a page may not run WebAssembly, the cells above are used, fine enough not to be seen
let ok = false; try { MS.ready.then(() => { ok = MS.supported; }, () => {}); } catch (e) { /* cells */ }
export function reduce(pos, nor, idx, err, W = 2) {
  if (!ok) return clusterIndex(pos, nor, idx, 0, idx.length, err * 2.2);
  // only the corners in use go in: leftovers lying on the same spot would lock everything
  const map = new Map(), use = [], I = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) { let q = map.get(idx[i]); if (q === undefined) { q = use.length; map.set(idx[i], q); use.push(idx[i]); } I[i] = q; }
  const n = use.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3); use.forEach((j, i) => { P[i * 3] = pos.getX(j); P[i * 3 + 1] = pos.getY(j); P[i * 3 + 2] = pos.getZ(j); if (nor) { N[i * 3] = nor.getX(j); N[i * 3 + 1] = nor.getY(j); N[i * 3 + 2] = nor.getZ(j); } });
  try { const J = MS.simplifyWithAttributes(I, P, 3, N, 3, [W * err, W * err, W * err], null, 0, err, ['ErrorAbsolute', 'Prune'])[0]; for (let i = 0; i < J.length; i++) J[i] = use[J[i]]; return J; } catch (e) { return clusterIndex(pos, nor, idx, 0, idx.length, err * 2.2); }
}

// ---------- cars ----------
const sampled = new WeakMap();
function sampler(tex) {   // a small copy of a picture that can be read
  if (!tex || !tex.image) return null; if (sampled.has(tex.source)) return sampled.get(tex.source); let r = null;
  try { const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(tex.image, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data; r = (u, v, flip) => { const x = Math.min(n - 1, (u - Math.floor(u)) * n | 0); let y = v - Math.floor(v); if (flip) y = 1 - y; y = Math.min(n - 1, y * n | 0); const o = (y * n + x) * 4; return [d[o] / 255, d[o + 1] / 255, d[o + 2] / 255]; }; } catch (e) { r = null; }
  sampled.set(tex.source, r); return r;
}
const restMat = side => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: 1, metalness: 1 }); m.name = 'carLite';
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRM;\nvarying vec2 vRM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = aRM;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
  }; m.customProgramCacheKey = () => 'carLite'; return m;
};
const REST = [restMat(THREE.FrontSide), restMat(THREE.DoubleSide)];

function build(vis, cell) {
  const root = vis.root, P = vis.parts; root.updateMatrixWorld(true);
  const move = new Set([root]); for (const [k, o] of Object.entries(P)) if (/^(Body|Door_|Trunk|Hood|Steer$|Wheel_)/.test(k) && !o.isMesh) move.add(o);
  if (vis.bumpers) for (const b of Object.values(vis.bumpers)) move.add(b.g); if (vis.bootBox) move.add(vis.bootBox); for (const k of ['FL', 'FR', 'RL', 'RR']) { const t = P[`Wheel_${k}_spin`]?.userData; if (t?.turn) move.add(t.turn); }
  const stop = new Set(vis.mirrorParts || []); if (vis.ws?.hold) stop.add(vis.ws.hold);
  const live = new Set([vis.paint, ...Object.values(vis.L || {}).flat(), ...(vis.drlMats || []), ...(vis.plateMats || []), ...(vis.gaugeMats || []), ...(vis.glassMats || []), vis.mirrorChrome, vis.mirrorLive, vis.ambient, vis.windowGlass]);
  const sets = new Map(), hide = [], swap = [], add = [];
  const walk = (o, own) => {
    if (!o.visible || stop.has(o) || o.userData.keep || /^(shell|blob)$/.test(o.name)) return; if (move.has(o)) own = o;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry.attributes.position) {
      const ms = [].concat(o.material), m = ms[0], g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count;
      const plain = ms.every(q => q.isMeshStandardMaterial && !q.transparent && !q.alphaTest && !live.has(q) && q.name !== 'Screen' && !q.map?.isCanvasTexture && !(q.emissiveIntensity > 0 && q.emissive.getHex())) && g.attributes.normal, pic = n > 240 && ms.some(q => q.map);   // a picture on a part stays a picture: baked into the corners it turns to mush
      if (plain && !pic) { const k = own.uuid + (ms.some(q => q.side === THREE.DoubleSide) ? 1 : 0) + (o.userData.own ? 'c' : ''); (sets.get(k) || sets.set(k, { own, in: !!o.userData.own, two: ms.some(q => q.side === THREE.DoubleSide), list: [] }).get(k)).list.push(o); hide.push(o); }
      else if (ms.length === 1 && n > 900 && g.index && g.attributes.normal) swap.push(o);
    }
    for (const c of o.children) walk(c, own);
  };
  walk(root, root);
  for (const S of sets.values()) {
    const inv = new THREE.Matrix4().copy(S.own.matrixWorld).invert(), pos = [], nor = [], col = [], rm = [], idx = [], C = new THREE.Color(), T = new THREE.Vector2(); let base = 0;
    for (const o of S.list) {
      const g = o.geometry, p = g.attributes.position, nn = g.attributes.normal, u = g.attributes.uv, vc = g.attributes.color, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), N = new THREE.Matrix3().getNormalMatrix(M), flip = M.determinant() < 0, I = g.index, total = I ? I.count : p.count;
      const ms = [].concat(o.material), parts = ms.length > 1 ? g.groups.map(q => [q.start, Math.min(q.count, total - q.start), ms[q.materialIndex]]) : [[0, total, ms[0]]];
      for (const [s, n, m] of parts) {
        if (!m) continue; const map = m.map && u ? sampler(m.map) : null, mr = m.roughnessMap && u ? sampler(m.roughnessMap) : null, mm = m.metalnessMap && u ? sampler(m.metalnessMap) : null, at = new Map(); if (m.map) m.map.updateMatrix();
        for (let t = s; t + 2 < s + n; t += 3) for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
          const j = I ? I.getX(t + k) : t + k; let q = at.get(j);
          if (q === undefined) {
            q = base++; at.set(j, q); V.fromBufferAttribute(p, j).applyMatrix4(M); pos.push(V.x, V.y, V.z); W.fromBufferAttribute(nn, j).applyMatrix3(N).normalize(); nor.push(W.x, W.y, W.z); C.copy(m.color); let R = m.roughness, E = m.metalness;
            if (map) { T.set(u.getX(j), u.getY(j)); T.applyMatrix3(m.map.matrix); const c = map(T.x, T.y, m.map.flipY), D = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); C.multiply(D); } if (m.vertexColors && vc) { C.r *= vc.getX(j); C.g *= vc.getY(j); C.b *= vc.getZ(j); }
            if (mr) R *= mr(u.getX(j), u.getY(j), m.roughnessMap.flipY)[1]; if (mm) E *= mm(u.getX(j), u.getY(j), m.metalnessMap.flipY)[2]; col.push(C.r, C.g, C.b); rm.push(Math.max(0.05, R), E);
          } idx.push(q);
        }
      }
    }
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); A('position', pos, 3); A('normal', nor, 3); A('color', col, 3); A('aRM', rm, 2);
    { const seen = new Map(), r = x => Math.round(x * 20), to = new Uint32Array(base); for (let i = 0; i < base; i++) { const a = i * 3, k = Math.round(pos[a] * 2e4) + '_' + Math.round(pos[a + 1] * 2e4) + '_' + Math.round(pos[a + 2] * 2e4) + '_' + r(nor[a]) + '_' + r(nor[a + 1]) + '_' + r(nor[a + 2]) + '_' + r(col[a]) + '_' + r(col[a + 1]) + '_' + r(col[a + 2]); const q = seen.get(k); if (q === undefined) { seen.set(k, i); to[i] = i; } else to[i] = q; } for (let i = 0; i < idx.length; i++) idx[i] = to[idx[i]]; }   // corners that are the same are made one, else nothing can be folded
    const sc = S.own.matrixWorld.getMaxScaleOnAxis(), J = Array.from(reduce(g.attributes.position, g.attributes.normal, idx, cell * (S.in ? 2.2 : 1) / sc, S.in ? 0.4 : 2))   /* cabin fittings seen through the glass need less */; if (!J.length) continue;
    // keep only the corners still in use
    const m2 = new Map(), keep = []; for (let i = 0; i < J.length; i++) { let q = m2.get(J[i]); if (q === undefined) { q = keep.length; m2.set(J[i], q); keep.push(J[i]); } J[i] = q; }
    for (const [k, a] of Object.entries(g.attributes)) { const s = a.itemSize, B = new Float32Array(keep.length * s); keep.forEach((j, i) => { for (let c = 0; c < s; c++) B[i * s + c] = a.array[j * s + c]; }); g.setAttribute(k, new THREE.BufferAttribute(B, s)); }
    g.setIndex(keep.length > 65535 ? new THREE.Uint32BufferAttribute(J, 1) : new THREE.Uint16BufferAttribute(J, 1)); g.computeBoundingSphere();
    const q = new THREE.Mesh(g, REST[S.two ? 1 : 0]); q.name = 'lite'; q.userData.keep = true; q.userData.nodent = true; q.receiveShadow = true; q.raycast = () => {}; S.own.add(q); add.push(q);
  }
  const sw = []; for (const o of swap) { const g = o.geometry, J = Array.from(reduce(g.attributes.position, g.attributes.normal, g.index.array, cell * (vis.kind === 'w220' && o.material === vis.paint && cell < 0.002 ? 0.22 : 0.6) / o.matrixWorld.getMaxScaleOnAxis(), 9)); if (J.length > g.index.count * 0.8) continue; const h = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) h.setAttribute(k, a); h.setIndex(g.attributes.position.count > 65535 ? new THREE.Uint32BufferAttribute(J, 1) : new THREE.Uint16BufferAttribute(J, 1)); h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; sw.push({ o, full: g, lite: h }); }
  return { hide, add, sw, on: false, rim: vis.rimId };
}
// made ahead of the drive, so that the first metres do not stutter
export function prepLite(vis, cell) { if (vis.lite && vis.lite.cell === cell && vis.lite.rim === vis.rimId) return; const t = performance.now(); setLite(vis, true, cell); setLite(vis, false, cell); vis.lite.ms = performance.now() - t; }
export function setLite(vis, on, cell = 0.002) {
  let L = vis.lite; if (L && (L.rim !== vis.rimId || (on && L.cell !== cell))) { apply(L, false); for (const q of L.add) { q.removeFromParent(); q.geometry.dispose(); } L = vis.lite = null; }
  if (!L) { if (!on) return; L = vis.lite = build(vis, cell); L.cell = cell; } if (L.on !== on) apply(L, on);
}
// crash damage changes the real parts themselves: the copy goes away first and is made anew once the car is whole again
export function dropLite(vis) { const L = vis.lite; if (!L) return 0; apply(L, false); for (const q of L.add) { q.removeFromParent(); q.geometry.dispose(); } vis.lite = null; return L.cell; }
function apply(L, on) { L.on = on; for (const o of L.hide) o.layers.mask = on ? 0 : 1; for (const q of L.add) q.visible = on; for (const s of L.sw) { if (on && s.o.geometry !== s.full) continue; s.o.geometry = on ? s.lite : s.full; } }
