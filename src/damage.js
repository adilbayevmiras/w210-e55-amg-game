// Crash damage: dents the body mesh around the contact point, keeps a 0..1 damage value per side, tears bumpers off in hard hits.
import * as THREE from 'three';
import { dropLite, prepLite } from './lod.js';
const R = 0.62, RY = 0.55, MAXD = 0.36;
const h3 = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
// a number plate is one flat rectangle: cut into small squares it bends together with the bumper
function finer(g) {
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; if (p.count !== 4 || !n || !u || !g.index) return null; const us = [0, 1, 2, 3].map(i => u.getX(i)), vs = [0, 1, 2, 3].map(i => u.getY(i)), um = (Math.min(...us) + Math.max(...us)) / 2, vm = (Math.min(...vs) + Math.max(...vs)) / 2, C = {};
  for (let i = 0; i < 4; i++) C[(us[i] > um ? 1 : 0) + (vs[i] > vm ? 2 : 0)] = i; if (Object.keys(C).length !== 4) return null; const NX = 20, NY = 5, P = [], N = [], T = [], I = [], V = (a, i) => [a.getX(i), a.getY(i), a.itemSize > 2 ? a.getZ(i) : 0];
  const mix = (a, s, t) => { const q = [0, 1, 2, 3].map(k => V(a, C[k])); return [0, 1, 2].map(k => (q[0][k] * (1 - s) + q[1][k] * s) * (1 - t) + (q[2][k] * (1 - s) + q[3][k] * s) * t); };
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { P.push(...mix(p, i / NX, j / NY)); N.push(...mix(n, i / NX, j / NY)); T.push(...mix(u, i / NX, j / NY).slice(0, 2)); }
  const face = (a, b, c, at) => { const A = new THREE.Vector3().fromArray(at(a)), B = new THREE.Vector3().fromArray(at(b)).sub(A), D = new THREE.Vector3().fromArray(at(c)).sub(A); return B.cross(D); }, w = face(g.index.getX(0), g.index.getX(1), g.index.getX(2), i => V(p, i)).dot(face(0, 1, NX + 1, i => P.slice(i * 3, i * 3 + 3))) > 0;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; w ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); }
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); h.setIndex(I); h.userData.plate = true; return h;
}
export class Damage {
  constructor(vis) { this.vis = vis; this.state = { front: 0, rear: 0, left: 0, right: 0 }; this.pull = 0; this.meshes = null; this.hits = 0; }
  skips(o) { return !!o.userData.nodent || !!o.userData.own || (this.vis.det ? /Wheel_|Engine|Suspension|Cabin_Leather|Cabin_Grid|Dashboard|_TMI_Cabin_|steer/i : /interior|steering|chassis0(02|2|1[1-2])|wheel/i).test(o.name); }
  collect() {
    this.meshes = []; const inv = new THREE.Matrix4(), root = this.vis.root; root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
    for (const p of [this.vis.parts.Body, ...['Door_LF', 'Door_LR', 'Door_RF', 'Door_RR', 'Trunk', 'Hood'].map(k => this.vis.parts[k])]) p && p.traverse(o => {
      if (!o.isMesh || !o.visible || this.skips(o) || this.meshes.some(m => m.o === o)) return; const g = o.geometry = finer(o.geometry) || o.geometry.clone(), a = g.attributes.position, n = g.attributes.normal; if (!a || !n) return;
      const P = new Float32Array(a.count * 3), N = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { P[i * 3] = a.getX(i); P[i * 3 + 1] = a.getY(i); P[i * 3 + 2] = a.getZ(i); N[i * 3] = n.getX(i); N[i * 3 + 1] = n.getY(i); N[i * 3 + 2] = n.getZ(i); }
      g.setAttribute('position', new THREE.BufferAttribute(P.slice(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N.slice(), 3)); this.meshes.push({ o, P, N });
    });
  }
  // x, z: contact point; dx, dz: direction the metal is pushed (car frame: x forward, z right); dv: impact speed m/s
  hit(x, z, dx, dz, dv, scrape = false) {
    if (dv < 1.8) return 0; this.liteCell = dropLite(this.vis) || this.liteCell || 0; if (!this.meshes) this.collect();
    const sev = Math.min(1, (dv - 1.5) / 15), depth = Math.min(0.30, 0.02 + sev * 0.34) * (scrape ? 0.4 : 1), y0 = this.vis.det ? Math.min(0.80, this.vis.meta.box[3] * 0.40) : 0.58; this.hits++;
    const root = this.vis.root; root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Vector3(), o0 = new THREE.Vector3(), c = new THREE.Vector3();
    let moved = 0;
    for (const { o, P, N } of this.meshes) {
      M.multiplyMatrices(inv, o.matrixWorld); Mi.copy(M).invert(); const pa = o.geometry.attributes.position, touched = [];
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(M); const ex = (v.x - x) / R, ey = (v.y - y0) / RY, ez = (v.z - z) / R, e = ex * ex + ey * ey + ez * ez; if (e >= 1) continue;
        const w = (1 - e) * (1 - e), k = depth * w * (o.geometry.userData.plate ? 0.80 : 1) * (0.72 + 0.56 * h3(Math.round(v.x * 14), Math.round(v.y * 14), Math.round(v.z * 14)));
        o0.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(M); q.set(v.x + dx * k, v.y - k * 0.10 * (v.y > 0.75 ? -1 : 1), v.z + dz * k); c.subVectors(q, o0); if (c.length() > MAXD) q.copy(o0).add(c.setLength(MAXD));
        q.applyMatrix4(Mi); pa.setXYZ(i, q.x, q.y, q.z); touched.push(i);
      }
      if (!touched.length) continue; moved += touched.length; pa.needsUpdate = true;
      const na = o.geometry.attributes.normal, keep = na.array.slice(); o.geometry.computeVertexNormals(); const nn = o.geometry.attributes.normal.array; const set = new Uint8Array(pa.count); for (const i of touched) set[i] = 1; for (let i = 0; i < pa.count; i++) if (!set[i]) { nn[i * 3] = keep[i * 3]; nn[i * 3 + 1] = keep[i * 3 + 1]; nn[i * 3 + 2] = keep[i * 3 + 2]; } o.geometry.attributes.normal.needsUpdate = true; o.geometry.computeBoundingSphere();
    }
    const S = this.state, add = sev * (scrape ? 0.3 : 0.9); const side = Math.abs(dx) > Math.abs(dz) ? (x > 0 ? 'front' : 'rear') : (z > 0 ? 'right' : 'left'); S[side] = Math.min(1, S[side] + add);
    if (side === 'front' && Math.abs(z) > 0.25) this.pull = Math.max(-0.035, Math.min(0.035, this.pull - Math.sign(z) * sev * 0.03));   // a bent front corner pulls the car to that side
    return moved ? sev : 0;
  }
  repair() { this.liteCell = dropLite(this.vis) || this.liteCell; this.state = { front: 0, rear: 0, left: 0, right: 0 }; this.pull = 0; if (this.meshes) for (const { o, P, N } of this.meshes) { o.geometry.attributes.position.array.set(P); o.geometry.attributes.normal.array.set(N); o.geometry.attributes.position.needsUpdate = o.geometry.attributes.normal.needsUpdate = true; o.geometry.computeBoundingSphere(); } if (this.liteCell) { prepLite(this.vis, this.liteCell); this.liteCell = 0; } }
}
