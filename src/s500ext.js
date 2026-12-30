// Mercedes S 500 (W220), the outside parts its model lacks: the plastic cowl between bonnet and windscreen, the twin exhaust with silencers and oval chrome tips.
import * as THREE from 'three';
export const PIPE_W220 = { x: -2.590, y: 0.290, z: 0.545 };
export function extS500(vis) {
  const S = THREE.MeshStandardMaterial, ws = vis.ws, own = m => { m.userData.own = true; m.castShadow = m.receiveShadow = true; return m; };
  // cowl: starts just under the lower edge of the glass, follows its curve and dives below the bonnet
  if (ws && ws.ok) {
    const hold = ws.hold, n = 49, rows = [[0.030, -0.006], [-0.004, -0.004], [-0.030, -0.012], [-0.075, -0.026], [-0.130, -0.060], [-0.150, -0.150]], pos = [], ix = [], N = ws.NRM, m = rows.length;
    for (let i = 0; i < n; i++) { const z = ws.Z0 - 0.015 + (ws.Z1 - ws.Z0 + 0.03) * i / (n - 1), e = ws.edgeAt(z); rows.forEach(([l, d]) => { const p = ws.at(z, e + l); p.addScaledVector(N, d); pos.push(p.x, p.y, z); }); if (i) for (let j = 0; j < m - 1; j++) { const a = (i - 1) * m + j, b = i * m + j; ix.push(a, a + 1, b, b, a + 1, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); hold.add(own(new THREE.Mesh(g, new S({ color: 0x0d0e10, roughness: 0.78, envMapIntensity: 0.45, side: THREE.DoubleSide }))));
  }
  // exhaust: a pipe on each side from the middle of the car, a silencer behind the axle, an oval polished tip under the bumper
  const G = new THREE.Group(); G.name = 'Exhaust'; vis.parts.Body.updateMatrixWorld(true); vis.root.updateMatrixWorld(true); vis.parts.Body.add(G); G.applyMatrix4(vis.parts.Body.matrixWorld.clone().invert().multiply(vis.root.matrixWorld));
  const steel = new S({ color: 0x43464a, metalness: 0.75, roughness: 0.58, envMapIntensity: 0.35 }), chrome = new S({ color: 0xd4d8dc, metalness: 1, roughness: 0.12, envMapIntensity: 0.9 }), soot = new S({ color: 0x0a0a0a, roughness: 1, envMapIntensity: 0.1, side: THREE.DoubleSide }); vis.metalMats.push(chrome);
  const add = (g, m) => { const q = own(new THREE.Mesh(g, m)); G.add(q); return q; }, { x, y, z } = PIPE_W220, V = (a, b, c) => new THREE.Vector3(a, b, c);
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(-0.6, 0.20, s * 0.12), V(-1.05, 0.20, s * 0.14), V(-1.45, 0.29, s * 0.20), V(-1.80, 0.27, s * 0.34), V(-2.00, 0.262, s * 0.46)]); add(new THREE.TubeGeometry(c, 40, 0.030, 12), steel);
    const mu = new THREE.CapsuleGeometry(0.080, 0.22, 8, 24); mu.rotateZ(Math.PI / 2); mu.scale(1, 0.72, 1.45); add(mu, steel).position.set(-2.12, 0.290, s * 0.50);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-2.24, 0.280, s * z), V(-2.36, 0.286, s * z), V(-2.47, y, s * z)]), 14, 0.026, 12), steel);
    // the tip: a rolled lip, polished outside, black with soot inside
    const pr = [[0.0290, 0.000], [0.0325, -0.012], [0.0340, -0.030], [0.0345, -0.118], [0.0338, -0.1225], [0.0318, -0.124], [0.0300, -0.1215], [0.0292, -0.116]].map(([r, h]) => new THREE.Vector2(r, -h)), t = new THREE.LatheGeometry(pr, 40); t.rotateZ(Math.PI / 2); t.scale(1, 0.80, 1.42);
    add(t, chrome).position.set(x + 0.124, y, s * z); chrome.side = THREE.DoubleSide;
    const inn = new THREE.CylinderGeometry(0.0293, 0.026, 0.105, 32, 1, true); inn.rotateZ(Math.PI / 2); inn.scale(1, 0.80, 1.42); add(inn, soot).position.set(x + 0.060, y, s * z); const e = new THREE.CircleGeometry(0.0285, 32); e.rotateY(-Math.PI / 2); e.scale(1, 0.80, 1.42); add(e, soot).position.set(x + 0.105, y, s * z);
  }
  G.traverse(o => { if (o.isMesh) o.name = 'exhaust220'; });
}
