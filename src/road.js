// Endless procedural road: centreline generated ahead of the car, built in 100 m chunks, recycled behind.
import * as THREE from 'three';

export const ROAD_W = 9.0, SHOULDER = 1.4;
const STEP = 2.0, CHUNK = 50;          // centreline sample step (m), samples per chunk -> 100 m

function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function roadTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#4b4f55'; g.fillRect(0, 0, 256, 512);
  const img = g.getImageData(0, 0, 256, 512);
  for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 26; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  g.putImageData(img, 0, 0);
  // tyre wear bands
  g.fillStyle = 'rgba(30,32,36,0.18)';
  for (const x of [52, 88, 168, 204]) g.fillRect(x - 10, 0, 20, 512);
  // edge lines (0.15 m of 9 m width -> 4.3 px of 256) and dashed centre (3 m dash, 9 m gap over a 12 m tile)
  g.fillStyle = '#eceff2';
  g.fillRect(6, 0, 5, 512); g.fillRect(245, 0, 5, 512);
  g.fillRect(126, 0, 4.5, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Road {
  constructor(scene, seed = 210) {
    this.scene = scene; this.rand = mulberry(seed);
    this.pts = [];                 // {x, y, h, s}  (physics plane: x forward, y left)
    this.kappa = 0; this.kTarget = 0; this.segLeft = 300;
    this.chunks = new Map();
    this.tex = roadTexture();
    this.matRoad = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.92, metalness: 0 });
    this.matShoulder = new THREE.MeshStandardMaterial({ color: 0x6f716c, roughness: 1 });
    this.matPost = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 });
    this.matBand = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });
    this.matRefl = new THREE.MeshStandardMaterial({ color: 0xff8a1a, emissive: 0xff6a00, emissiveIntensity: 0.0, roughness: 0.3 });
    this.matTree = new THREE.MeshStandardMaterial({ color: 0x3d5a33, roughness: 1, flatShading: true });
    this.matTree2 = new THREE.MeshStandardMaterial({ color: 0x4f6b38, roughness: 1, flatShading: true });
    this.matTrunk = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 });
    this.matPole = new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.6, metalness: 0.5 });
    this.matLamp = new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.4 });
    this.matSign = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    this.geoPost = new THREE.CylinderGeometry(0.06, 0.07, 1.0, 6).translate(0, 0.5, 0);
    this.geoBand = new THREE.CylinderGeometry(0.072, 0.072, 0.12, 6).translate(0, 0.78, 0);
    this.geoRefl = new THREE.BoxGeometry(0.03, 0.08, 0.05).translate(0, 0.9, 0);
    this.geoTree = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0);
    this.geoTrunk = new THREE.CylinderGeometry(0.15, 0.2, 1, 6).translate(0, 0.5, 0);
    this.geoPole = new THREE.CylinderGeometry(0.07, 0.1, 8, 6).translate(0, 4, 0);
    this.geoArm = new THREE.BoxGeometry(0.1, 0.1, 2.2).translate(0, 8, 1.0);
    this.geoLamp = new THREE.BoxGeometry(0.5, 0.12, 0.25).translate(0, 7.92, 2.0);
    this.night = 0;
    this.pts.push({ x: -120, y: 0, h: 0, s: 0 });
    this.extendTo(1600);
  }
  extendTo(sMax) {
    while (this.pts[this.pts.length - 1].s < sMax) {
      const p = this.pts[this.pts.length - 1];
      // first 600 m straight (launch area), then random gentle curves / straights
      if (p.s > 600) {
        this.segLeft -= STEP;
        if (this.segLeft <= 0) {
          const r = this.rand();
          this.kTarget = r < 0.35 ? 0 : (this.rand() < 0.5 ? -1 : 1) / (220 + this.rand() * 600);
          this.segLeft = 150 + this.rand() * 350;
        }
      }
      this.kappa += Math.max(-0.00004 * STEP, Math.min(0.00004 * STEP, this.kTarget - this.kappa));
      const h = p.h + this.kappa * STEP;
      this.pts.push({ x: p.x + Math.cos(h) * STEP, y: p.y + Math.sin(h) * STEP, h, s: p.s + STEP });
    }
  }
  // nearest centreline sample to (x, y); uses a hint index for speed
  nearest(x, y, hint = 0) {
    let best = hint, bd = Infinity;
    const lo = Math.max(0, hint - 60), hi = Math.min(this.pts.length - 1, hint + 60);
    for (let i = lo; i <= hi; i++) { const p = this.pts[i]; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = i; } }
    if (bd > 400) {           // lost (e.g. far off-road): global search
      for (let i = 0; i < this.pts.length; i++) { const p = this.pts[i]; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    const p = this.pts[best];
    const lat = -(x - p.x) * Math.sin(p.h) + (y - p.y) * Math.cos(p.h);
    return { i: best, lat, p };
  }
  update(sCar) {
    this.extendTo(sCar + 1400);
    const first = Math.max(0, Math.floor((sCar - 250) / (STEP * CHUNK)));
    const last = Math.floor((sCar + 1200) / (STEP * CHUNK));
    for (const [k, ch] of this.chunks) if (k < first || k > last) { this.scene.remove(ch); ch.traverse(o => { if (o.geometry && o.userData.own) o.geometry.dispose(); }); this.chunks.delete(k); }
    for (let k = first; k <= last; k++) if (!this.chunks.has(k)) { const ch = this.buildChunk(k); this.chunks.set(k, ch); this.scene.add(ch); }
  }
  // physics (x, y) -> three (x, h, -y)
  ribbon(i0, i1, w, off, vScale, uv = true) {
    const pos = [], uvs = [], idx = [];
    for (let i = i0; i <= i1; i++) {
      const p = this.pts[i]; const nx = -Math.sin(p.h), ny = Math.cos(p.h);
      const cx = p.x + nx * off, cy = p.y + ny * off;
      pos.push(cx + nx * w / 2, 0, -(cy + ny * w / 2), cx - nx * w / 2, 0, -(cy - ny * w / 2));
      uvs.push(0, p.s / vScale, 1, p.s / vScale);
    }
    for (let k = 0; k < i1 - i0; k++) { const a = 2 * k; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  buildChunk(k) {
    const grp = new THREE.Group();
    const i0 = k * CHUNK, i1 = Math.min((k + 1) * CHUNK, this.pts.length - 1);
    const road = new THREE.Mesh(this.ribbon(i0, i1, ROAD_W, 0, 12), this.matRoad); road.receiveShadow = true; road.position.y = 0.0; road.userData.own = true;
    const shL = new THREE.Mesh(this.ribbon(i0, i1, SHOULDER, ROAD_W / 2 + SHOULDER / 2, 12), this.matShoulder); shL.position.y = -0.01; shL.userData.own = true;
    const shR = new THREE.Mesh(this.ribbon(i0, i1, SHOULDER, -ROAD_W / 2 - SHOULDER / 2, 12), this.matShoulder); shR.position.y = -0.01; shR.userData.own = true;
    shL.receiveShadow = shR.receiveShadow = true;
    grp.add(road, shL, shR);
    const rnd = mulberry(k * 7919 + 13);
    const posts = [], trees = [], lamps = [];
    for (let i = i0; i < i1; i++) {
      const p = this.pts[i];
      const nx = -Math.sin(p.h), ny = Math.cos(p.h);
      if (Math.round(p.s) % 50 === 0) for (const side of [1, -1]) posts.push([p.x + nx * 6.6 * side, p.y + ny * 6.6 * side, p.h]);
      if (Math.round(p.s) % 60 === 0) lamps.push([p.x + nx * -7.4, p.y + ny * -7.4, p.h]);
      if (rnd() < 0.42) {
        const side = rnd() < 0.5 ? 1 : -1, off = (13 + rnd() * 45) * side;
        trees.push([p.x + nx * off + Math.cos(p.h) * (rnd() - 0.5) * 3, p.y + ny * off + Math.sin(p.h) * (rnd() - 0.5) * 3, 4 + rnd() * 6, 1.4 + rnd() * 1.6, rnd()]);
      }
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const inst = (geo, mat, n, fn, shadow = false) => {
      if (!n) return; const im = new THREE.InstancedMesh(geo, mat, n);
      for (let j = 0; j < n; j++) { fn(j); im.setMatrixAt(j, m4); }
      im.castShadow = shadow; grp.add(im); return im;
    };
    const setM = (x, y, rot, sx, sy, sz) => { q.setFromAxisAngle(up, rot); pv.set(x, 0, -y); sv.set(sx, sy, sz); m4.compose(pv, q, sv); };
    inst(this.geoPost, this.matPost, posts.length, j => setM(posts[j][0], posts[j][1], posts[j][2], 1, 1, 1));
    inst(this.geoBand, this.matBand, posts.length, j => setM(posts[j][0], posts[j][1], posts[j][2], 1, 1, 1));
    inst(this.geoRefl, this.matRefl, posts.length, j => setM(posts[j][0], posts[j][1], posts[j][2], 1, 1, 1));
    const tA = trees.filter(t => t[4] < 0.5), tB = trees.filter(t => t[4] >= 0.5);
    inst(this.geoTree, this.matTree, tA.length, j => { const t = tA[j]; setM(t[0], t[1], 0, t[3], t[2], t[3]); m4.elements[13] += t[2] * 0.22; });
    inst(this.geoTree, this.matTree2, tB.length, j => { const t = tB[j]; setM(t[0], t[1], 0, t[3] * 1.1, t[2] * 0.9, t[3] * 1.1); m4.elements[13] += t[2] * 0.2; });
    inst(this.geoTrunk, this.matTrunk, trees.length, j => { const t = trees[j]; setM(t[0], t[1], 0, 1, t[2] * 0.3, 1); });
    // street lights on the right side (arm reaches over the road)
    inst(this.geoPole, this.matPole, lamps.length, j => setM(lamps[j][0], lamps[j][1], lamps[j][2] + Math.PI, 1, 1, 1));
    inst(this.geoArm, this.matPole, lamps.length, j => setM(lamps[j][0], lamps[j][1], lamps[j][2] + Math.PI, 1, 1, 1));
    inst(this.geoLamp, this.matLamp, lamps.length, j => setM(lamps[j][0], lamps[j][1], lamps[j][2] + Math.PI, 1, 1, 1));
    // kilometre sign
    for (let i = i0; i < i1; i++) {
      const p = this.pts[i];
      if (p.s > 100 && Math.round(p.s) % 1000 === 0) {
        const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
        g.fillStyle = '#1d5fbf'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(4, 4, 120, 56);
        g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${Math.round(p.s / 1000)} км`, 64, 34);
        const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 }));
        const nx = -Math.sin(p.h), ny = Math.cos(p.h);
        sign.position.set(p.x - nx * 6.4, 1.55, -(p.y - ny * 6.4)); sign.rotation.y = p.h - Math.PI / 2; sign.userData.own = true;
        const pole = new THREE.Mesh(this.geoPost, this.matPole); pole.scale.set(0.8, 1.35, 0.8); pole.position.set(sign.position.x, 0, sign.position.z);
        grp.add(sign, pole);
      }
    }
    return grp;
  }
  setNight(n) { this.night = n; this.matLamp.emissiveIntensity = n ? 3.0 : 0; }
}
