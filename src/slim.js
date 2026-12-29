// Fewer draw calls: after a car is fully assembled, its static parts are joined per moving group (body, each door, boot, bumpers, wheels, steering wheel) and per material.
// Big flat city meshes are cut into tiles so that only what is near and in view is drawn.
import * as THREE from 'three';
const V = new THREE.Vector3(), V2 = new THREE.Vector3();

export function slimCar(vis) {
  const root = vis.root, P = vis.parts; root.updateMatrixWorld(true); const move = new Set([root]), stop = new Set(), before = count(root);
  for (const [k, o] of Object.entries(P)) if (/^(Body|Door_|Trunk|Hood|Steer$|Wheel_)/.test(k) && !o.isMesh) move.add(o);
  if (vis.bumpers) for (const b of Object.values(vis.bumpers)) { move.add(b.g); move.add(b.inner); } if (vis.bootBox) move.add(vis.bootBox); if (vis.engineBay) move.add(vis.engineBay);
  if (vis.ws && vis.ws.hold) stop.add(vis.ws.hold); for (const m of vis.mirrorParts || []) stop.add(m); if (vis.kind === 'w210' || vis.kind === 'm5e39' || vis.kind === 'w220') for (const k of ['FL', 'FR', 'RL', 'RR']) stop.add(P[`Wheel_${k}_steer`]);
  // materials: refraction makes the whole scene render twice (it is switched off, the glass stays see-through), and exact copies of one material become one
  const same = new Map(), special = new Set([vis.paint, ...Object.values(vis.L || {}).flat(), ...(vis.drlMats || []), ...(vis.plateMats || []), ...(vis.gaugeMats || []), ...(vis.glassMats || []), ...(vis.metalMats || []), ...Object.values(vis.tyreMats || {}).flat(), ...Object.values(vis.rimMats || {}), vis.mirrorChrome, vis.mirrorLive, vis.ambient, vis.windowGlass]);
  root.traverse(o => { if (!o.isMesh || Array.isArray(o.material)) return; const m = o.material; if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity, 0.35); m.depthWrite = false; m.needsUpdate = true; } if (special.has(m) || !m.isMeshStandardMaterial || m.name === 'Screen') return;
    const T = k => m[k] ? m[k].source.uuid + (m[k].repeat ? m[k].repeat.toArray().join() + m[k].offset.toArray().join() : '') : '', key = [m.type, m.color.getHex(), m.roughness.toFixed(2), m.metalness.toFixed(2), m.emissive.getHex(), m.emissiveIntensity, m.opacity, m.transparent, m.side, m.alphaTest, m.depthWrite, m.clearcoat || 0, m.envMapIntensity, m.vertexColors, m.normalScale.x, JSON.stringify(m.defines || {}), T('map'), T('normalMap'), T('roughnessMap'), T('metalnessMap'), T('aoMap'), T('emissiveMap'), T('bumpMap'), T('alphaMap')].join('|'), f = same.get(key); if (f) o.material = f; else same.set(key, m); });
  const groups = new Map();
  const walk = (o, own) => {
    if (stop.has(o) || o.userData.keep || (!o.visible && !move.has(o))) return; if (move.has(o)) own = o;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && o.material.name !== 'Screen' && !o.material.isShaderMaterial && !(o.material.aoMap && o.geometry.attributes.uv1) && !(vis.ws && vis.ws.glass === o)) {
      const dent = vis.dmg ? !vis.dmg.skips(o) : true, k = [own.uuid, o.material.uuid, o.renderOrder, o.castShadow ? 1 : 0, dent ? 1 : 0].join(); (groups.get(k) || groups.set(k, { own, mat: o.material, list: [], dent, ro: o.renderOrder, cs: o.castShadow }).get(k)).list.push(o);
    }
    for (const c of o.children) walk(c, own);
  };
  walk(root, root);
  for (const G of groups.values()) {
    if (G.list.length < 2 && !G.list.some(o => wasteful(o.geometry))) continue; const inv = new THREE.Matrix4().copy(G.own.matrixWorld).invert(), pos = [], nor = [], uv = [], col = [], idx = [], wantC = !!G.mat.vertexColors; let base = 0;
    for (const o of G.list) {
      const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, I = g.index, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), N = new THREE.Matrix3().getNormalMatrix(M), flip = M.determinant() < 0, map = new Int32Array(p.count).fill(-1), cnt = I ? I.count : p.count;
      for (let t = 0; t + 2 < cnt; t += 3) for (let k = 0; k < 3; k++) { const q = flip && k ? 3 - k : k, j = I ? I.getX(t + q) : t + q; if (map[j] < 0) { map[j] = base++; V.fromBufferAttribute(p, j).applyMatrix4(M); pos.push(V.x, V.y, V.z); if (n) { V2.fromBufferAttribute(n, j).applyMatrix3(N).normalize(); nor.push(V2.x, V2.y, V2.z); } else nor.push(0, 1, 0); if (u) uv.push(u.getX(j), u.getY(j)); else uv.push(0, 0); if (wantC) { if (c) col.push(c.getX(j), c.getY(j), c.getZ(j)); else col.push(1, 1, 1); } } idx.push(map[j]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (wantC) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, G.mat); m.name = 'slim'; m.castShadow = G.cs; m.receiveShadow = true; m.renderOrder = G.ro; m.userData.nodent = !G.dent; m.userData.own = G.list.every(o => o.userData.own); for (const o of G.list) { o.geometry = EMPTY; o.visible = false; if (!o.children.length) o.removeFromParent(); } G.own.add(m);
  }
  shadowShells(vis, root, move, stop);
  vis.slim = [before, count(root)];
}
// the shadow of a car is drawn from one joined shell per moving part instead of a hundred separate pieces; trim inside the cabin and small bits do not matter for it
export const SHELLS = new Set(); const shellMat = new THREE.MeshBasicMaterial();
function shadowShells(vis, root, move, stop) {
  root.updateMatrixWorld(true); const by = new Map(); vis.shells = [];
  // wheels: a plain disc is all their shadow needs
  for (const k of ['FL', 'FR', 'RL', 'RR']) { const w = vis.parts[`Wheel_${k}_steer`] || vis.parts[`Wheel_${k}_spin`]; if (!w) continue; const inv = new THREE.Matrix4().copy(w.matrixWorld).invert(), B = new THREE.Box3(), b = new THREE.Box3(); w.traverse(o => { if (!o.isMesh || !o.geometry.attributes.position) return; o.castShadow = false; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); B.union(b.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); }); if (B.isEmpty()) continue; const s = B.getSize(new THREE.Vector3()), c = B.getCenter(new THREE.Vector3()), r = Math.max(s.x, s.y) / 2 * 0.97, m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, s.z * 0.8, 20).rotateX(Math.PI / 2), shellMat); m.position.copy(c); m.name = 'shell'; m.castShadow = true; m.visible = false; m.userData.keep = true; m.raycast = () => {}; w.add(m); vis.shells.push(m); SHELLS.add(m); }
  const walk = (o, own) => { if (stop.has(o) || (!o.visible && !move.has(o))) return; if (move.has(o)) own = o; if (o.isMesh && o.castShadow && !o.isInstancedMesh && o.geometry.attributes.position && !o.material.map?.isCanvasTexture) (by.get(own) || by.set(own, []).get(own)).push(o); for (const c of o.children) walk(c, own); };
  walk(root, root);
  for (const [own, L] of by) {
    const inv = new THREE.Matrix4().copy(own.matrixWorld).invert(), pos = [], idx = [], tr = [], sc = 32 * own.matrixWorld.getMaxScaleOnAxis(); let base = 0;
    for (const o of L) { const g = o.geometry; o.castShadow = false; if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() < 0.13 || o.userData.own) continue; const M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), p = g.attributes.position, I = g.index, n = I ? I.count : p.count, map = new Map(), f = M.determinant() < 0;
      for (let t = 0; t + 2 < n; t += 3) for (const k of f ? [0, 2, 1] : [0, 1, 2]) { const j = I ? I.getX(t + k) : t + k; V.fromBufferAttribute(p, j).applyMatrix4(M); const key = Math.round(V.x * sc) * 4e8 + Math.round(V.y * sc) * 2e4 + Math.round(V.z * sc); let q = map.get(key); if (q === undefined) { q = base++; map.set(key, q); pos.push(V.x, V.y, V.z); } tr.push(q); if (tr.length === 3) { if (tr[0] !== tr[1] && tr[1] !== tr[2] && tr[0] !== tr[2]) idx.push(...tr); tr.length = 0; } } }
    if (!idx.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(base > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, shellMat); m.name = 'shell'; m.castShadow = true; m.visible = false; m.userData.keep = true; m.raycast = () => {}; own.add(m); vis.shells.push(m); SHELLS.add(m);
  }
}
const EMPTY = new THREE.BufferGeometry(); EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
const wasteful = g => g.index && g.attributes.position.count > g.index.count * 1.5;
function count(r) { let n = 0; r.traverseVisible(o => { if (o.isMesh) n++; }); return n; }

// cut one huge mesh into square tiles; far tiles are not drawn (list entries: { m, x, y, r })
export function tileMesh(mesh, size, radius, list) {
  const g = mesh.geometry, p = g.attributes.position, I = g.index, cnt = I ? I.count : p.count, cells = new Map(), out = [];
  for (let t = 0; t < cnt; t += 3) { const j = I ? I.getX(t) : t, k = Math.floor(p.getX(j) / size) * 10000 + Math.floor(p.getZ(j) / size); (cells.get(k) || cells.set(k, []).get(k)).push(t); }
  const at = Object.entries(g.attributes), map = new Int32Array(p.count);
  for (const T of cells.values()) {
    map.fill(-1); const src = [], idx = new Array(T.length * 3); let n = 0, q = 0; for (const t of T) for (let k = 0; k < 3; k++) { const j = I ? I.getX(t + k) : t + k; if (map[j] < 0) { map[j] = n++; src.push(j); } idx[q++] = map[j]; }
    const h = new THREE.BufferGeometry(); for (const [name, a] of at) { const s = a.itemSize, arr = new a.array.constructor(n * s); for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) arr[i * s + c] = a.array[src[i] * s + c]; h.setAttribute(name, new THREE.BufferAttribute(arr, s, a.normalized)); } h.setIndex(idx);
    const m = new THREE.Mesh(h, mesh.material); m.position.copy(mesh.position); m.receiveShadow = mesh.receiveShadow; m.castShadow = mesh.castShadow; m.renderOrder = mesh.renderOrder; h.computeBoundingSphere(); m.matrixAutoUpdate = false; m.updateMatrix(); mesh.parent.add(m); out.push(m); const c = h.boundingSphere.center; if (radius) list.push({ m, x: c.x, y: -c.z, r: radius + h.boundingSphere.radius });
  }
  mesh.removeFromParent(); g.dispose(); return out;
}
