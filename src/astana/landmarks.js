// Detailed procedural models of Astana's landmarks, built to their published dimensions.
// Each builder returns { group, colliders, glow } in a local frame (x forward, y up, z to the side, metres).
// Colliders: {t:'c', x, z, r} circles and {t:'b', x, z, hx, hz, a} oriented boxes, local x/z (z = three.js z).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { T } from './textures.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
const mats = {};
function M(key) {
  if (mats[key]) return mats[key];
  const S = THREE.MeshStandardMaterial, P = THREE.MeshPhysicalMaterial;
  const defs = {
    white: () => new S({ color: 0xf3f1ec, roughness: 0.55 }),
    marble: () => new S({ color: 0xf6f4ef, roughness: 0.35, metalness: 0.0 }),
    mosqueWall: () => new S({ map: T.mosqueWall(), roughness: 0.5 }),
    drum: () => new S({ map: T.drumWin(), roughness: 0.45 }),
    mosqueDome: () => new P({ map: T.mosqueDome(), roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    smallDome: () => new S({ map: T.smallDome(), roughness: 0.35 }),
    mosaic: () => new S({ map: T.mosaic(), roughness: 0.3, metalness: 0.15 }),
    arcade: () => new S({ map: T.arcade(), roughness: 0.5 }),
    gold: () => new S({ color: 0xe8b84e, map: T.gold(), metalness: 1.0, roughness: 0.22 }),
    bronze: () => new S({ color: 0x9c7440, metalness: 0.85, roughness: 0.4 }),
    stone: () => new S({ map: T.stone(2, 2), roughness: 0.7 }),
    stoneFine: () => new S({ color: 0xe8e0cf, roughness: 0.6 }),
    inscription: () => new S({ map: T.inscription(), roughness: 0.6 }),
    frieze: () => new S({ map: T.frieze(), roughness: 0.6 }),
    goldGlass: () => new P({ map: T.goldGlass(), color: 0xffffff, metalness: 0.95, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xffb84a, emissiveIntensity: 0 }),
    steelWhite: () => new S({ color: 0xf4f5f6, metalness: 0.35, roughness: 0.32, emissive: 0xffffff, emissiveIntensity: 0 }),
    darkGlass: () => new S({ color: 0x1d2b36, metalness: 0.9, roughness: 0.08 }),
    etfe: () => new S({ map: T.etfe(), roughness: 0.38, metalness: 0.08, emissive: 0xffd7a0, emissiveIntensity: 0, side: THREE.DoubleSide }),
    akordaWall: () => new S({ map: T.akordaWall(), roughness: 0.5, emissive: 0xdfe8ff, emissiveIntensity: 0 }),
    blueDome: () => new P({ map: T.blueDome(), metalness: 0.45, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }),
    pyrStone: () => new S({ map: T.pyramidStone(), roughness: 0.62, emissive: 0xffe2b0, emissiveIntensity: 0 }),
    stained: () => new S({ map: T.stainedGlass(), roughness: 0.15, metalness: 0.2, emissive: 0xffffff, emissiveMap: T.stainedGlass(), emissiveIntensity: 0.15 }),
    sphere: () => new P({ map: T.sphereGrid(), metalness: 0.85, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xffffff, emissiveMap: T.sphereGlow(), emissiveIntensity: 0 }),
    goldTower: () => new S({ map: T.goldBands(), color: 0xffffff, metalness: 0.95, roughness: 0.16 }),
    blueGlass: () => new S({ map: T.blueGlass(), metalness: 0.85, roughness: 0.1 }),
    paving: () => new S({ map: T.paving(), roughness: 0.85 }),
    grass: () => new S({ color: 0x5f7d3e, roughness: 1 }),
    water: () => new S({ color: 0x2a6c8a, metalness: 0.1, roughness: 0.05 }),
    doorWood: () => new S({ color: 0x5b3a1f, roughness: 0.6 }),
    nightGlowWhite: () => new S({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 0 }),
  };
  if (key.startsWith('relief')) { mats[key] = new S({ map: T.relief(+key.slice(6)), roughness: 0.75 }); mats[key].name = key; return mats[key]; }
  mats[key] = defs[key](); mats[key].name = key; return mats[key];
}
export function landmarkMaterials() { return mats; }

// part collector: geometry per material, merged at the end into one mesh per material
class Kit {
  constructor() { this.parts = {}; this.colliders = []; }
  add(geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = null) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), s ? new THREE.Vector3(...s) : new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    (this.parts[mat] = this.parts[mat] || []).push(g); return this;
  }
  box(w, h, d, mat, x, y, z, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, ry); }
  cyl(rt, rb, h, mat, x, y, z, seg = 24, open = false) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat, x, y + h / 2, z); }
  lathe(prof, mat, x, y, z, seg = 32, s = null) { return this.add(new THREE.LatheGeometry(prof.map(p => V2(p[0], p[1])), seg), mat, x, y, z, 0, 0, 0, s); }
  colC(x, z, r) { this.colliders.push({ t: 'c', x, z, r }); return this; }
  colB(x, z, hx, hz, a = 0) { this.colliders.push({ t: 'b', x, z, hx, hz, a }); return this; }
  build() {
    const group = new THREE.Group();
    for (const [k, list] of Object.entries(this.parts)) {
      const g = mergeGeometries(list, false); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, M(k)); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    }
    return { group, colliders: this.colliders };
  }
}
// dome profile: slightly pointed, r at the base, height h
const domeProf = (r, h, point = 0.12, n = 24) => { const p = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; p.push([Math.max(0.001, r * Math.cos(a) * (1 - point * Math.sin(a) ** 6)), h * Math.pow(Math.sin(a), 0.85)]); } return p; };
const crescent = (kit, x, y, z, s = 1) => {
  kit.add(new THREE.SphereGeometry(0.55 * s, 12, 8), 'gold', x, y, z).add(new THREE.SphereGeometry(0.38 * s, 12, 8), 'gold', x, y + 0.9 * s, z);
  kit.add(new THREE.CylinderGeometry(0.08 * s, 0.12 * s, 1.6 * s, 6), 'gold', x, y + 1.4 * s, z);
  kit.add(new THREE.TorusGeometry(0.75 * s, 0.13 * s, 8, 24, Math.PI * 1.45), 'gold', x, y + 2.75 * s, z, 0, 0, -Math.PI * 0.22);
};
function extrude(shape, depth, bevel = false) { return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1, curveSegments: 20 }); }
function arched(w, h, archW, springY, depthHole = true) {
  // rectangle w x h (x centred, y from 0) with an arched notch from the bottom: width archW, straight up to springY
  const s = new THREE.Shape(); const r = archW / 2;
  s.moveTo(-w / 2, 0); s.lineTo(-r, 0); s.lineTo(-r, springY); s.absarc(0, springY, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath(); return s;
}
// planar UVs for extruded faces: scale world metres -> texture repeats
function planarUV(geo, sx = 0.25, sy = 0.25) { const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), az = Math.abs(n.getZ(i)); const u = ax > az ? p.getZ(i) : p.getX(i); uv[i * 2] = u * sx; uv[i * 2 + 1] = (Math.abs(n.getY(i)) > 0.7 ? p.getZ(i) : p.getY(i)) * sy; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; }

// ---------------------------------------------------------------- Hazrat Sultan mosque
// central dome 28.1 m diameter, top 51 m; four minarets 77 m. Entrance faces local +x.
export function buildMosque() {
  const k = new Kit();
  k.box(150, 1.2, 120, 'paving', 10, 0, 0);
  // prayer hall 64 x 64 x 24 with arched-window bays
  const wall = planarUV(new THREE.BoxGeometry(64, 24, 64), 1 / 8, 1 / 24); k.add(wall, 'mosqueWall', -10, 13.2, 0);
  k.box(66, 1.4, 66, 'gold', -10, 25.2, 0);
  // corner turrets + small domes
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = -10 + sx * 30, z = sz * 30;
    k.add(planarUV(new THREE.BoxGeometry(10, 29, 10), 1 / 8, 1 / 24), 'mosqueWall', x, 15.7, z);
    k.cyl(4.6, 4.6, 2.2, 'drum', x, 30.2, z, 16);
    k.lathe(domeProf(4.6, 5.4, 0.15), 'smallDome', x, 32.4, z, 24); crescent(k, x, 37.6, z, 0.6);
  }
  // semi-domes on three sides of the central drum
  for (const [dx, dz, ry] of [[-1, 0, Math.PI], [0, 1, -Math.PI / 2], [0, -1, Math.PI / 2]]) {
    const g = new THREE.SphereGeometry(10, 28, 14, Math.PI / 2, Math.PI, 0, Math.PI / 2);
    k.add(g, 'smallDome', -10 + dx * 16, 26.4, dz * 16, ry);
    k.box(dx ? 2 : 20, 2, dz ? 2 : 20, 'white', -10 + dx * 16, 24.4, dz * 16);
  }
  // drum with 16 windows, gold band, main dome, finial crescent
  k.add(new THREE.CylinderGeometry(15.4, 15.8, 9.2, 32, 1, true), 'drum', -10, 31.0, 0);
  k.cyl(15.9, 15.9, 1.2, 'gold', -10, 35.4, 0, 48);
  k.lathe(domeProf(14.05, 14.3, 0.14, 32), 'mosqueDome', -10, 36.6, 0, 48);
  k.cyl(0.9, 1.6, 1.4, 'gold', -10, 50.6, 0, 16); crescent(k, -10, 51.5, 0, 1.25);
  // entrance portal (iwan): deep pointed arch with a mosaic back wall and gold frame
  const portal = extrude(arched(28, 32, 15, 19), 6); planarUV(portal, 1 / 8, 1 / 24);
  k.add(portal, 'mosqueWall', 22, 0, 0, Math.PI / 2);                     // local: depth along +x from 22 to 28
  k.box(29, 1.6, 7, 'gold', 25, 32, 0); k.box(3, 34, 3, 'mosqueWall', 25, 0, 15.5); k.box(3, 34, 3, 'mosqueWall', 25, 0, -15.5);
  crescent(k, 25, 34.2, 15.5, 0.5); crescent(k, 25, 34.2, -15.5, 0.5);
  const back = new THREE.PlaneGeometry(15, 26.5); k.add(back, 'mosaic', 22.1, 13.25, 0, Math.PI / 2);
  k.box(0.4, 6, 4.4, 'doorWood', 22.3, 0, 0);
  // courtyard arcade (U-shape) in front of the portal with a row of small domes
  const run = (len, mat) => { const s = new THREE.Shape(); s.moveTo(0, 0); const n = Math.round(len / 6); s.lineTo(len, 0); s.lineTo(len, 9); s.lineTo(0, 9); s.closePath(); for (let i = 0; i < n; i++) { const h = new THREE.Path(); const x0 = i * len / n + 1.1, w = len / n - 2.2; h.moveTo(x0, 0.01); h.lineTo(x0 + w, 0.01); h.lineTo(x0 + w, 4.6); h.absarc(x0 + w / 2, 4.6, w / 2, 0, Math.PI, false); h.lineTo(x0, 0.01); s.holes.push(h); } return extrude(s, 6); };
  const ar1 = run(66, 'arcade'); planarUV(ar1, 1 / 6, 1 / 9);
  k.add(ar1, 'arcade', 28, 0, 37, 0); k.add(ar1, 'arcade', 28, 0, -43, 0);
  const ar2 = run(80, 'arcade'); planarUV(ar2, 1 / 6, 1 / 9); k.add(ar2, 'arcade', 100, 0, 40, Math.PI / 2);
  for (let i = 0; i < 11; i++) { k.lathe(domeProf(2.3, 2.6), 'smallDome', 31 + i * 6, 9, 40, 16); k.lathe(domeProf(2.3, 2.6), 'smallDome', 31 + i * 6, 9, -40, 16); }
  for (let i = 0; i < 13; i++) k.lathe(domeProf(2.3, 2.6), 'smallDome', 103, 9, -36 + i * 6, 16);
  k.box(72, 0.6, 7, 'white', 61, 9, 40).box(72, 0.6, 7, 'white', 61, 9, -40).box(7, 0.6, 86, 'white', 103, 9, 0);
  // courtyard fountain
  k.cyl(5, 5, 0.8, 'marble', 62, 0.6, 0, 24).cyl(4.2, 4.2, 0.2, 'water', 62, 1.3, 0, 24).cyl(0.8, 1.2, 2.4, 'marble', 62, 1.3, 0, 12);
  // four minarets, 77 m: square base, three shafts, two balconies, gold-tipped cone + crescent
  for (const [x, z] of [[-48, 40], [-48, -40], [28, 52], [28, -52]]) {
    k.add(planarUV(new THREE.BoxGeometry(6.4, 12, 6.4), 1 / 6, 1 / 12), 'mosqueWall', x, 6.6, z);
    k.box(7, 0.9, 7, 'gold', x, 12.6, z);
    k.cyl(2.25, 2.6, 33, 'white', x, 13.5, z, 12);
    for (const [y, r] of [[46.5, 3.6], [62.5, 3.2]]) {
      k.cyl(r, 2.1, 1.6, 'white', x, y - 1.6, z, 16); k.cyl(r + 0.15, r + 0.15, 0.35, 'gold', x, y, z, 24);
      k.add(new THREE.TorusGeometry(r, 0.07, 6, 32), 'gold', x, y + 1.1, z, 0, Math.PI / 2);
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 4), 'gold', x + Math.cos(a) * r, y + 0.55, z + Math.sin(a) * r); }
    }
    k.cyl(2.0, 2.2, 14.5, 'white', x, 48.1, z, 12); k.cyl(1.75, 1.9, 7.5, 'white', x, 64.1, z, 12);
    k.cyl(2.0, 2.0, 0.6, 'gold', x, 71.6, z, 16);
    k.lathe([[2.0, 0], [1.9, 0.8], [1.4, 2.0], [0.7, 3.0], [0.02, 3.6]], 'gold', x, 72.2, z, 16); crescent(k, x, 75.6, z, 0.45);
    k.colC(x, z, 3.6);
  }
  k.colB(-10, 0, 35.5, 35.5).colB(25, 0, 3.5, 15).colB(61, 40, 36, 3.5).colB(61, -40, 36, 3.5).colB(103, 0, 3.5, 43);
  const r = k.build(); r.glow = ['marble', 'white', 'mosqueWall', 'drum', 'mosqueDome']; return r;
}

// ---------------------------------------------------------------- Mangilik El triumphal arch
// 20 m to the parapet (observation deck at 21.5 m), main passage along local x
export function buildArch() {
  const k = new Kit();
  const W = 18, D = 9.2, H = 20, mainW = 6.6, mainSpring = 8.8, sideW = 3.6, sideSpring = 5.0;
  for (let i = 0; i < 3; i++) k.box(W + 7 - i * 2, 0.35, D + 7 - i * 2, 'stoneFine', 0, i * 0.35, 0);
  const y0 = 1.05;
  // upper block (above the main arch springing line) with the semicircular main arch, extruded along x (the passage)
  { const r = mainW / 2, h = H - mainSpring, s = new THREE.Shape();
    s.moveTo(-W / 2, 0); s.lineTo(-r, 0); s.absarc(0, 0, r, Math.PI, 0, true); s.lineTo(W / 2, 0); s.lineTo(W / 2, h); s.lineTo(-W / 2, h); s.closePath();
    const up = extrude(s, D); up.translate(0, 0, -D / 2); planarUV(up, 0.5, 0.5); k.add(up, 'stone', 0, y0 + mainSpring, 0, Math.PI / 2); }
  // pillars below the springing line, each pierced by a side passage along z
  for (const sz of [-1, 1]) {
    const pil = extrude(arched(D, mainSpring, sideW, sideSpring), (W - mainW) / 2); planarUV(pil, 0.5, 0.5);
    pil.translate(0, 0, sz > 0 ? mainW / 2 : -W / 2); k.add(pil, 'stone', 0, y0, 0);
  }
  // cornices, impost band, frieze, attic with inscription, parapet
  k.box(D + 0.7, 0.5, W + 0.7, 'stoneFine', 0, y0 + 12.9, 0);
  k.box(D + 1.0, 0.7, W + 1.0, 'stoneFine', 0, y0 + 14.4, 0);
  k.box(D + 1.2, 0.55, W + 1.2, 'stoneFine', 0, y0 + 19.45, 0);
  for (const sx of [-1, 1]) {
    k.add(new THREE.PlaneGeometry(W - 1, 1.1), 'frieze', sx * (D / 2 + 0.03), y0 + 13.9, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
    k.add(new THREE.PlaneGeometry(14, 2.6), 'inscription', sx * (D / 2 + 0.03), y0 + 17.1, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
    // relief niches on the pillar faces
    for (const sz of [-1, 1]) {
      const kk = (sx > 0 ? 0 : 2) + (sz > 0 ? 0 : 1);
      k.add(new THREE.PlaneGeometry(3.6, 7.0), 'relief' + kk, sx * (D / 2 + 0.03), y0 + 4.2, sz * (mainW / 2 + (W - mainW) / 4), sx > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    // ornament pilasters at the corners
    for (const sz of [-1, 1]) k.box(0.5, 12.5, 0.9, 'bronze', sx * (D / 2 + 0.1), y0, sz * (W / 2 - 0.45));
  }
  for (const sz of [-1, 1]) k.add(new THREE.PlaneGeometry(D - 1, 1.1), 'frieze', 0, y0 + 13.9, sz * (W / 2 + 0.03), sz > 0 ? 0 : Math.PI);
  // arch archivolts (gold-bronze trim around the main arch)
  for (const sx of [-1, 1]) { const tor = new THREE.TorusGeometry(mainW / 2 + 0.25, 0.18, 8, 32, Math.PI); k.add(tor, 'bronze', sx * (D / 2 + 0.05), y0 + mainSpring, 0, Math.PI / 2); }
  // parapet balustrade around the deck
  const yp = y0 + H + 0.25;
  for (const [len, x, z, ry] of [[W + 1, D / 2 + 0.45, 0, 0], [W + 1, -D / 2 - 0.45, 0, 0], [D + 1, 0, W / 2 + 0.45, Math.PI / 2], [D + 1, 0, -W / 2 - 0.45, Math.PI / 2]]) {
    k.add(new THREE.BoxGeometry(0.25, 0.14, len), 'bronze', x, yp + 1.05, z, ry);
    const n = Math.round(len / 0.5); for (let i = 0; i <= n; i++) { const t = -len / 2 + i * len / n; k.add(new THREE.CylinderGeometry(0.06, 0.08, 1.0, 6), 'stoneFine', x + (ry ? t : 0), yp + 0.5, z + (ry ? 0 : t)); }
  }
  // flag-pole lamps on the corners of the plinth
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.cyl(0.18, 0.25, 6, 'bronze', sx * (D / 2 + 3), 1.05, sz * (W / 2 + 3), 8); k.add(new THREE.SphereGeometry(0.45, 12, 8), 'nightGlowWhite', sx * (D / 2 + 3), 7.4, sz * (W / 2 + 3)); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.colB(sx * (sideW / 2 + (D / 2 - sideW / 2) / 2), sz * (mainW / 2 + (W - mainW) / 4), (D / 2 - sideW / 2) / 2, (W - mainW) / 4);
  const r = k.build(); r.glow = ['stone', 'stoneFine', 'inscription', 'nightGlowWhite']; return r;
}

// ---------------------------------------------------------------- Baiterek
// 97 m steel structure, 22 m golden glass sphere, total 105 m
export function buildBaiterek() {
  const k = new Kit();
  k.cyl(62, 62, 0.25, 'paving', 0, 0, 0, 64);
  // pool ring and fountains around the base
  k.add(new THREE.RingGeometry(26, 34, 64), 'water', 0, 0.3, 0, 0, -Math.PI / 2); k.add(new THREE.RingGeometry(34, 34.8, 64), 'marble', 0, 0.32, 0, 0, -Math.PI / 2);
  // round glass pavilion at the foot
  k.cyl(13, 13, 4.6, 'darkGlass', 0, 0.25, 0, 48).cyl(13.6, 13.6, 0.8, 'steelWhite', 0, 4.85, 0, 48);
  // central core (lift shaft)
  k.cyl(2.3, 2.6, 80, 'steelWhite', 0, 5, 0, 20);
  // 20 white columns: flaring roots, slim trunk, crown flaring out and curling in around the sphere
  const prof = [[0, 9.6], [6, 7.4], [15, 4.6], [28, 3.1], [50, 2.9], [62, 3.4], [71, 5.6], [79, 9.0], [86, 11.6], [93, 12.4], [99, 11.0], [103.5, 8.0]];
  const N = 20;
  for (let i = 0; i < N; i++) {
    const a0 = i / N * Math.PI * 2;
    const pts = prof.map(([y, r]) => { const a = a0 + y * 0.0022; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); });
    const curve = new THREE.CatmullRomCurve3(pts);
    k.add(new THREE.TubeGeometry(curve, 64, i % 2 ? 0.42 : 0.55, 6), 'steelWhite');
  }
  for (const y of [15, 30, 50]) { const r = prof.reduce((acc, p, j) => (p[0] <= y ? j : acc), 0); const p0 = prof[r], p1 = prof[r + 1]; const rr = p0[1] + (p1[1] - p0[1]) * (y - p0[0]) / (p1[0] - p0[0]); k.add(new THREE.TorusGeometry(rr, 0.25, 6, 40), 'steelWhite', 0, y, 0, 0, Math.PI / 2); }
  // the golden "egg" of Samruk
  k.add(new THREE.SphereGeometry(11, 48, 32), 'goldGlass', 0, 92.5, 0);
  k.add(new THREE.TorusGeometry(11.15, 0.3, 8, 64), 'steelWhite', 0, 86, 0, 0, Math.PI / 2);
  k.cyl(0.15, 0.4, 3.0, 'steelWhite', 0, 103.4, 0, 8);
  k.colC(0, 0, 13.6);
  const r = k.build(); r.glow = ['goldGlass', 'steelWhite']; return r;
}

// ---------------------------------------------------------------- Khan Shatyr
// transparent ETFE tent, roof ~90-100 m, leaning mast to 150 m, oval base ~200 m
export function buildKhanShatyr() {
  const k = new Kit();
  const prof = []; for (let i = 0; i <= 40; i++) { const t = i / 40, y = t * 98; prof.push([Math.max(1.5, 100 * (Math.pow(1 - t, 1.32) * 0.97 + 0.015)), y]); }
  const tent = new THREE.LatheGeometry(prof.map(p => V2(p[0], p[1])), 72);
  // oval plan and a lean towards the apex
  const p = tent.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) * 0.82); p.setX(i, p.getX(i) + y * 0.13); }
  tent.computeVertexNormals(); k.add(tent, 'etfe', 0, 6, 0);
  // podium ring
  const pod = new THREE.CylinderGeometry(101, 102, 6, 72, 1, true); const pp = pod.attributes.position; for (let i = 0; i < pp.count; i++) pp.setZ(i, pp.getZ(i) * 0.82); pod.computeVertexNormals(); k.add(pod, 'darkGlass', 0, 3, 0);
  // leaning mast with spreaders and stays
  const top = new THREE.Vector3(98 * 0.13, 104, 0), tip = new THREE.Vector3(98 * 0.13 + 7, 150, 0);
  const mast = new THREE.TubeGeometry(new THREE.LineCurve3(top, tip), 4, 1.1, 10); k.add(mast, 'steelWhite');
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const b = new THREE.Vector3(top.x + Math.cos(a) * 9, 108, Math.sin(a) * 9); k.add(new THREE.TubeGeometry(new THREE.LineCurve3(b, tip), 2, 0.18, 4), 'steelWhite'); }
  k.colC(0, 0, 82).colC(40, 0, 62).colC(-40, 0, 62);
  const r = k.build(); r.glow = ['etfe']; return r;
}

// ---------------------------------------------------------------- Ak Orda presidential palace
// blue-and-gold dome with a spire to 80 m, colonnaded front facing local +x
export function buildAkorda() {
  const k = new Kit();
  k.box(120, 0.8, 190, 'paving', 10, 0, 0);
  const body = planarUV(new THREE.BoxGeometry(56, 24, 140), 1 / 16, 1 / 16); k.add(body, 'akordaWall', -4, 12.8, 0);
  for (const sz of [-1, 1]) { const w = planarUV(new THREE.BoxGeometry(40, 20, 24), 1 / 16, 1 / 16); k.add(w, 'akordaWall', -12, 10.8, sz * 80); }
  k.box(58, 1.2, 142, 'gold', -4, 24.8, 0);
  // portico: podium, 10 columns, entablature
  k.box(14, 4, 46, 'marble', 30, 0.8, 0);
  for (let i = 0; i < 10; i++) { const z = -20 + i * 40 / 9; k.cyl(1.0, 1.15, 17.5, 'marble', 33, 4.8, z, 16); k.box(2.6, 0.8, 2.6, 'marble', 33, 22.2, z); }
  k.box(10, 3.2, 46, 'marble', 31, 23, 0).box(10.4, 0.6, 46.4, 'gold', 31, 26.2, 0);
  // stairs
  for (let i = 0; i < 8; i++) k.box(6 - i * 0.6, 0.5, 30, 'marble', 40 - i * 0.3 + 1.8, 0.8 + i * 0.5, 0);
  // rotunda: drum with column ring, entablature, blue dome with gold ribs, lantern, spire
  k.cyl(15, 15, 14, 'akordaWall', -4, 25, 0, 40);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; k.cyl(0.6, 0.7, 12, 'marble', -4 + Math.cos(a) * 16.6, 26, Math.sin(a) * 16.6, 10); }
  k.cyl(17.6, 17.6, 1.6, 'marble', -4, 38, 0, 48).cyl(17.9, 17.9, 0.5, 'gold', -4, 39.6, 0, 48);
  k.lathe(domeProf(15.2, 16.5, 0.08, 32), 'blueDome', -4, 40, 0, 48);
  k.cyl(3.2, 3.2, 5, 'marble', -4, 55.8, 0, 16);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.cyl(0.25, 0.25, 4.4, 'gold', -4 + Math.cos(a) * 3.4, 56, Math.sin(a) * 3.4, 6); }
  k.lathe(domeProf(3.6, 3.6), 'gold', -4, 60.8, 0, 24);
  k.cyl(0.25, 0.9, 12, 'gold', -4, 64, 0, 8); k.add(new THREE.SphereGeometry(1.2, 16, 12), 'gold', -4, 70, 0);
  k.add(new THREE.TorusGeometry(2.2, 0.15, 6, 32), 'gold', -4, 74.5, 0, Math.PI / 2); k.cyl(0.05, 0.25, 6, 'gold', -4, 74, 0, 6);
  k.colB(-4, 0, 28.5, 70.5).colB(-12, 80, 20.5, 12.5).colB(-12, -80, 20.5, 12.5).colB(33, 0, 7.5, 23.5);
  const r = k.build(); r.glow = ['akordaWall', 'marble']; return r;
}

// ---------------------------------------------------------------- Palace of Peace and Reconciliation
// 62 m high on a 62 x 62 m base, stone body with a stained-glass apex
export function buildPyramid() {
  const k = new Kit();
  // landscaped mound
  k.add(new THREE.CylinderGeometry(60, 75, 5, 4, 1), 'grass', 0, 2.5, 0, Math.PI / 4);
  const half = (h) => 31 * (1 - h / 62) * Math.SQRT2;
  const body = new THREE.CylinderGeometry(half(46), half(0), 46, 4, 6); body.rotateY(Math.PI / 4);
  // UVs per face so the stone grid follows the slope
  { const p = body.attributes.position, uv = body.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); uv.setXY(i, (Math.abs(x) > Math.abs(z) ? z : x) / 16 + 0.5, (p.getY(i) + 23) / 16); } }
  k.add(body, 'pyrStone', 0, 23, 0);
  const apex = new THREE.CylinderGeometry(0, half(46), 16, 4, 1); apex.rotateY(Math.PI / 4); k.add(apex, 'stained', 0, 54, 0);
  k.colB(0, 0, 33, 33);
  const r = k.build(); r.glow = ['pyrStone', 'stained']; return r;
}

// ---------------------------------------------------------------- Kazakh Eli monument
// 91 m white stele crowned by the golden Samruk bird
export function buildKazakhEli() {
  const k = new Kit();
  k.cyl(16, 16, 0.6, 'marble', 0, 0, 0, 48);
  k.cyl(9, 9.6, 6, 'marble', 0, 0.6, 0, 32).cyl(9.2, 9.2, 1.4, 'bronze', 0, 3.2, 0, 32);
  k.cyl(2.0, 2.7, 78, 'marble', 0, 6.6, 0, 24);
  for (const y of [70, 76, 82]) k.cyl(2.2, 2.2, 0.6, 'gold', 0, y, 0, 24);
  k.cyl(2.6, 2.0, 2.4, 'gold', 0, 84.6, 0, 24);
  // Samruk: body, head, spread wings swept upward, tail
  k.add(new THREE.SphereGeometry(1, 20, 14), 'gold', 0, 88.2, 0, 0, 0, 0, [1.0, 1.0, 2.8]);
  k.add(new THREE.SphereGeometry(0.75, 16, 12), 'gold', 0, 89.6, 2.6);
  k.add(new THREE.ConeGeometry(0.25, 1.0, 8), 'gold', 0, 89.6, 3.5, 0, Math.PI / 2);
  const wing = new THREE.Shape(); wing.moveTo(0, 0); wing.bezierCurveTo(2, 1.5, 5, 3.8, 8.5, 5.2); wing.lineTo(7.8, 4.0); wing.lineTo(8.4, 3.4); wing.lineTo(7.2, 2.4); wing.lineTo(7.6, 1.7); wing.bezierCurveTo(5, 0.5, 2.5, -0.6, 0, -0.8); wing.closePath();
  const wg = extrude(wing, 0.3);
  k.add(wg, 'gold', 0.8, 88.4, 0.2, 0, 0, 0.25); k.add(wg, 'gold', -0.8, 88.4, -0.1, Math.PI, 0, 0.25);
  const tail = new THREE.Shape(); tail.moveTo(-0.6, 0); tail.lineTo(0.6, 0); tail.lineTo(1.6, -3.4); tail.lineTo(-1.6, -3.4); tail.closePath();
  k.add(extrude(tail, 0.2), 'gold', 0, 88.0, -2.2, 0, -Math.PI / 2 + 0.3);
  k.colC(0, 0, 9.8);
  const r = k.build(); r.glow = ['marble']; return r;
}

// ---------------------------------------------------------------- Nur Alem sphere (EXPO 2017)
// 80 m glass sphere, 100 m tall, with the ring of exhibition pavilions
export function buildNurAlem() {
  const k = new Kit();
  k.cyl(120, 120, 0.3, 'paving', 0, 0, 0, 72);
  k.cyl(46, 48, 6, 'darkGlass', 0, 0, 0, 64).cyl(48.5, 48.5, 0.6, 'steelWhite', 0, 6, 0, 64);
  k.cyl(24, 26, 16, 'darkGlass', 0, 6, 0, 48);
  k.add(new THREE.SphereGeometry(40, 72, 48), 'sphere', 0, 60, 0);
  // wind turbines on top
  for (const s of [-1, 1]) { k.cyl(0.6, 0.6, 6, 'steelWhite', s * 4, 99, 0, 8); k.add(new THREE.TorusGeometry(2.2, 0.15, 6, 20), 'steelWhite', s * 4, 104, 0); }
  // ring of curved pavilions
  for (let i = 0; i < 7; i++) {
    const a0 = i / 7 * Math.PI * 2 + 0.2, a1 = a0 + Math.PI * 2 / 7 - 0.28;
    const s = new THREE.Shape(); const R0 = 150, R1 = 190;
    s.absarc(0, 0, R1, a0, a1, false); s.absarc(0, 0, R0, a1, a0, true); s.closePath();
    const g = extrude(s, 16 + (i % 3) * 4); g.rotateX(-Math.PI / 2); planarUV(g, 1 / 8, 1 / 16); k.add(g, 'blueGlass', 0, 0, 0);
    for (let j = 0; j <= 4; j++) { const a = a0 + (a1 - a0) * j / 4; k.colC(Math.cos(a) * 170, -Math.sin(a) * 170, 21); }
  }
  k.colC(0, 0, 48);
  const r = k.build(); r.glow = ['sphere']; return r;
}

// ---------------------------------------------------------------- other skyline buildings
export function buildGoldenTower() {
  const k = new Kit();
  k.cyl(16, 16, 6, 'darkGlass', 0, 0, 0, 40);
  const g = new THREE.CylinderGeometry(14, 15, 100, 48, 1, true); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 22, uv.getY(i) * 6); k.add(g, 'goldTower', 0, 56, 0);
  k.cyl(14, 14, 0.5, 'gold', 0, 106, 0, 48).cyl(10, 13, 6, 'goldTower', 0, 106, 0, 48);
  k.colC(0, 0, 16);
  return k.build();
}
export function buildKMG() {
  // KazMunayGas HQ: two towers joined at the top, the boulevard runs through the arch (local x along the boulevard)
  const k = new Kit();
  for (const s of [-1, 1]) { const g = planarUV(new THREE.BoxGeometry(46, 64, 40), 1 / 4, 1 / 4); k.add(g, 'blueGlass', 0, 32, s * 60); k.box(48, 2, 42, 'stoneFine', 0, 64, s * 60); }
  const top = planarUV(new THREE.BoxGeometry(46, 22, 80), 1 / 4, 1 / 4); k.add(top, 'blueGlass', 0, 53, 0);
  k.box(48, 1.2, 162, 'stoneFine', 0, 41.6, 0);
  k.colB(0, 60, 23.5, 20.5).colB(0, -60, 23.5, 20.5);
  return k.build();
}
export function buildTransportTower() {
  const k = new Kit();
  k.box(70, 10, 50, 'blueGlass', 0, 0, 0);
  const g = new THREE.CylinderGeometry(15, 19, 132, 40, 1, true); const pp = g.attributes.position; for (let i = 0; i < pp.count; i++) pp.setZ(i, pp.getZ(i) * 0.72); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 16); g.computeVertexNormals();
  k.add(g, 'blueGlass', 0, 76, 0);
  const cap = new THREE.CylinderGeometry(9, 15, 18, 40, 1); const cp = cap.attributes.position; for (let i = 0; i < cp.count; i++) { cp.setZ(i, cp.getZ(i) * 0.72); cp.setY(i, cp.getY(i) + cp.getX(i) * 0.35); } cap.computeVertexNormals();
  k.add(cap, 'goldTower', 0, 151, 0);
  k.colB(0, 0, 35.5, 25.5);
  return k.build();
}
export function buildConcertHall() {
  // Central Concert Hall "Kazakhstan": petals of blue glass around the hall
  const k = new Kit();
  k.cyl(46, 48, 12, 'darkGlass', 0, 0, 0, 48);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, h = 46 + (i % 3) * 9; k.add(planarUV(new THREE.BoxGeometry(5, h, 22), 1 / 4, 1 / 4), 'blueGlass', Math.cos(a) * 36, h / 2, -Math.sin(a) * 36, a, 0, 0.12); }
  k.colC(0, 0, 48);
  return k.build();
}
