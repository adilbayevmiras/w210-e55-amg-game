// Astana: drivable city map. Real landmark positions, the Esil river with embankments and bridges, avenues,
// the Nurzhol boulevard, generated city blocks with a facade shader, trees, street lamps and static colliders.
import * as THREE from 'three';
import { clusterIndex } from '../lod.js';
import { LM, AXIS, EXTRA, PARKS, PLAZAS, BOUNDS } from './geo.js';
import { OSM } from './osm.js';
import * as L from './landmarks.js';
import { landmarkMaterials } from './landmarks.js';
import { waterMaterial, facadeMaterial } from '../gfx.js';
import { District, GARDEN } from './district.js';
import { T } from './textures.js';
import { REAL, SHAPES } from './real.js';
import * as ST from './street.js';
import { WashStation, BAY } from '../wash.js';
import { batchCity, freeze } from '../batch.js';
import { readHouses, raise, flat, polys, lines, streets, treeNodes, inPoly, boards, SHAPE_AT, ZONE_Y } from './houses.js';
import { tileMesh } from '../slim.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const PX = 4;                                   // surface raster resolution, m per pixel
const C = { grass: 40, park: 70, plaza: 100, walk: 130, road: 160, water: 220 };
const CODES = [40, 70, 100, 130, 160, 220];
const MU = { 40: 0.62, 70: 0.62, 100: 0.95, 130: 0.95, 160: 1.0, 220: 0.35 };
const rnd = (() => { let s = 20111216; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();

// open Catmull-Rom through control points, resampled every `step` metres -> [{x,y,h}]
function smooth(ctrl, step = 4, closed = false) {
  const P = closed ? ctrl : [[2 * ctrl[0][0] - ctrl[1][0], 2 * ctrl[0][1] - ctrl[1][1]], ...ctrl, [2 * ctrl.at(-1)[0] - ctrl.at(-2)[0], 2 * ctrl.at(-1)[1] - ctrl.at(-2)[1]]];
  const n = P.length, dense = [];
  const segs = closed ? n : n - 3;
  for (let i = 0; i < segs; i++) {
    const p0 = P[(i + (closed ? n - 1 : 0)) % n], p1 = P[(i + (closed ? 0 : 1)) % n], p2 = P[(i + (closed ? 1 : 2)) % n], p3 = P[(i + (closed ? 2 : 3)) % n];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), K = Math.max(2, Math.ceil(len / 2));
    for (let k = 0; k < K; k++) { const t = k / K, t2 = t * t, t3 = t2 * t; const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); }
  }
  dense.push(closed ? dense[0] : P[n - 2]);
  const out = [dense[0]]; let acc = 0;
  for (let i = 1; i < dense.length; i++) { const a = dense[i - 1], b = dense[i]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); let t0 = 0; while (acc + d * (1 - t0) >= step) { const t = t0 + (step - acc) / d; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); t0 = t; acc = 0; } acc += d * (1 - t0); }
  if (!closed && Math.hypot(out.at(-1)[0] - dense.at(-1)[0], out.at(-1)[1] - dense.at(-1)[1]) > 0.5) out.push(dense.at(-1));
  return out.map((p, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]; const ai = closed ? out[(i - 1 + out.length) % out.length] : a, bi = closed ? out[(i + 1) % out.length] : b; return { x: p[0], y: p[1], h: Math.atan2(bi[1] - ai[1], bi[0] - ai[0]) }; });
}
// linear resample of a polyline every `step` metres (OSM geometry is already detailed)
function resample(xy, step = 4) {
  const out = [[xy[0][0], xy[0][1]]]; let acc = 0;
  for (let i = 1; i < xy.length; i++) { const a = xy[i - 1], b = xy[i]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 1e-6) continue; let t0 = 0; while (acc + d * (1 - t0) >= step) { const t = t0 + (step - acc) / d; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); t0 = t; acc = 0; } acc += d * (1 - t0); }
  const last = xy.at(-1); if (Math.hypot(out.at(-1)[0] - last[0], out.at(-1)[1] - last[1]) > 0.8) out.push([last[0], last[1]]);
  return out.map((p, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]; return { x: p[0], y: p[1], h: Math.atan2(b[1] - a[1], b[0] - a[0]) }; });
}
const pairs = flat => { const o = []; for (let i = 0; i < flat.length; i += 2) o.push([flat[i], flat[i + 1]]); return o; };
function ribbonGeo(pts, w, y, vScale, closed = false, uMeters = false) {
  const pos = [], uv = [], idx = []; let s = 0;
  const list = closed ? [...pts, pts[0]] : pts;
  list.forEach((p, k) => {
    if (k) s += Math.hypot(p.x - list[k - 1].x, p.y - list[k - 1].y);
    const nx = -Math.sin(p.h), ny = Math.cos(p.h);
    pos.push(p.x + nx * w / 2, y, -(p.y + ny * w / 2), p.x - nx * w / 2, y, -(p.y - ny * w / 2)); uv.push(0, s / vScale, uMeters ? w / vScale : 1, s / vScale);
  });
  for (let k = 0; k < list.length - 1; k++) { const a = 2 * k; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function roadTexture(lanes, oneway = false) {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#5b5853'; g.fillRect(0, 0, W, H);
  const d = g.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 22; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n + 1; } g.putImageData(d, 0, 0);
  // wheel-track darkening
  const nl = oneway ? lanes : lanes, width = nl * 3.5 + 1, mpx = W / width;
  g.fillStyle = 'rgba(20,20,22,0.11)'; for (let l = 0; l < nl; l++) { const x0 = (0.5 + l * 3.5) * mpx; g.fillRect(x0 + 0.7 * mpx, 0, 0.6 * mpx, H); g.fillRect(x0 + 2.2 * mpx, 0, 0.6 * mpx, H); }
  g.fillStyle = '#e9e9e4';
  g.fillRect(0.25 * mpx, 0, 0.15 * mpx, H); g.fillRect(W - 0.4 * mpx, 0, 0.15 * mpx, H);
  if (!oneway && nl >= 2) { g.fillRect(W / 2 - 0.25 * mpx, 0, 0.12 * mpx, H); g.fillRect(W / 2 + 0.13 * mpx, 0, 0.12 * mpx, H); }
  for (let l = 1; l < nl; l++) { if (!oneway && l * 2 === nl) continue; const x = (0.5 + l * 3.5) * mpx; g.fillRect(x - 0.06 * mpx, 0, 0.12 * mpx, H * 0.25); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// asphalt micro-surface: world-space grain bump + roughness that varies (polished wheel tracks, rough patches), painted
// markings smoother so they catch the headlights; gives headlamp pools and street-lamp glints a real asphalt sheen
export function asphaltShading(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vAW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vAW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vAW;
      float aH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float aN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(aH(i), aH(i + vec2(1, 0)), f.x), mix(aH(i + vec2(0, 1)), aH(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float aLum = dot(diffuseColor.rgb, vec3(0.333)); float aMark = smoothstep(0.33, 0.55, aLum);
        float aR = 0.72 + 0.2 * aN(vAW.xz * 0.35) + 0.08 * aN(vAW.xz * 6.0);
        roughnessFactor = mix(clamp(aR, 0.55, 0.97), 0.45, aMark);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float aG = aN(vAW.xz * 18.0) * 0.6 + aN(vAW.xz * 47.0) * 0.4;
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(aG), hy = dFdy(aG);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 grad = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - 0.012 * (1.0 - aMark) * grad); }`);
  };
  mat.defines = Object.assign(mat.defines || {}, { WX_ROAD: '' }); mat.customProgramCacheKey = () => 'asphalt1';
  return mat;
}
function asphaltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#5b5853'; g.fillRect(0, 0, 256, 256);
  const d = g.getImageData(0, 0, 256, 256); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 22; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n + 1; } g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function grainTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const n = 128 + (Math.random() - 0.5) * 70; d.data[i] = d.data[i + 1] = d.data[i + 2] = n; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); g.globalAlpha = 0.25; for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 6, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// split instances into 500 m tiles so frustum and shadow-camera culling skip what is out of view
function tiled(group, geo, mat, items, fill, { shadow = true, receive = true, perGeo = null, lod = 0, lodList = null, ts = 1200 } = {}) {
  const tiles = new Map(), TS = ts;
  items.forEach(it => { const k = Math.floor(it.x / TS) * 1000 + Math.floor(it.y / TS); (tiles.get(k) || tiles.set(k, []).get(k)).push(it); });
  const meshes = [];
  for (const list of tiles.values()) {
    const g = perGeo ? geo.clone() : geo; const im = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((it, i) => fill(im, i, it)); if (perGeo) perGeo(g, list);
    im.castShadow = shadow; im.receiveShadow = receive; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); group.add(im); meshes.push(im);
    if (lod && lodList) { const c = im.boundingSphere.center; lodList.push({ m: im, x: c.x, y: -c.z, r: lod + im.boundingSphere.radius }); }
  }
  return meshes;
}
const segDist = (px, py, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy; const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2)) : 0; const cx = ax + vx * t, cy = ay + vy * t; return [Math.hypot(px - cx, py - cy), cx, cy, t]; };

export class AstanaTrack {
  constructor(scene) {
    const T0 = performance.now(); this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.closed = false; this.length = 0; this.city = true; this.ownGround = true; this.name = 'Астана';
    this.view = { far: 9000, fogNear: 450, fogFar: 7000 };
    this.colliders = []; this.cgrid = new Map(); this.CELL = 40;
    this.mats = { night: [] }; this.t0 = performance.now();
    this.buildRiver(); this.buildRoads(); this.buildRaster(); this.buildGround(); this.buildRoadMeshes();
    this.buildLandmarks(); this.buildPaving(); this.buildFountains(); this.buildEmbankments(); this.buildMalls(); this.buildDistrict(); this.buildWash(); this.buildReal(); this.buildBuildings(); this.buildStreet(); this.buildTrees(); this.buildLamps(); this.buildParkedCars(); this.district.finish();
    this.tileAll(); this.buildMinimapCanvas(); this.buildMarker();
    this.batch(); this.buildMs = performance.now() - T0;
    this.pts = this.roadPts; // used by generic code for respawn fallbacks
  }
  // everything that lies along all the streets at once (kerbs alone are 700 000 triangles) is cut into tiles
  tileAll() {
    this.lodT = []; const big = []; this.group.updateMatrixWorld(true);
    this.group.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; g.computeBoundingSphere(); if (n > 1500 && g.boundingSphere.radius > 900 && o.parent === this.group) big.push(o); });
    for (const o of big) { const u = o.userData; tileMesh(o, u.cell || 520, u.far || 0, this.lodT); }
  }
  batch() {
    const M = batchCity(this.group, [this.marker, this.water?.isMesh ? this.water : null]), sw = L => { if (L) for (const l of L) if (M.has(l.m)) l.m = M.get(l.m); };
    for (const L of [this.lod, this.lodB, this.lodT, this.lodP, this.lodD]) sw(L); for (const q of this.district.parts || []) if (M.has(q.o)) q.o = M.get(q.o); for (const [, im] of this.district.trainM || []) im.castShadow = false;
    this.lods = [[this.lod, 0], [this.lodT, 0.55], [this.lodP, 0.55], [this.lodD, 0]]; freeze(this.group, [this.marker]);
  }
  // which tiles are near enough: worked out again after a few metres, not every frame
  cullFar(car) {
    const k = this.lodK || 1, q = this.lq; if (q && Math.hypot(car.x - q[0], car.y - q[1]) < 5 && q[2] === k && q[3] === this.viewDist) return; this.lq = [car.x, car.y, k, this.viewDist]; const x = car.x, y = car.y;
    this.district?.cull(x, y); if (this.parked) { const R = 0.6 * (this.nearTrees || 150); for (const l of this.parked.list) l.m.geometry = Math.hypot(l.x - x, l.y - y) < l.r - 700 + R ? this.parked.near : this.parked.far; } if (this.lodN) { const R = this.nearTrees || 150; this.treeR.value = R; for (const l of this.lodN) l.m.visible = Math.hypot(l.x - x, l.y - y) < l.r - 150 + R + 5; } for (const [L, lo] of this.lods) if (L) { const f = Math.max(lo, k); for (const l of L) l.m.visible = Math.hypot(l.x - x, l.y - y) < l.r * f + 5; }
    if (this.lodB) for (const l of this.lodB) l.m.visible = Math.hypot(l.x - x, l.y - y) < l.r + (this.viewDist || 7000);
  }
  // ---------------------------------------------------------------- data
  buildRiver() {
    const inB = p => p.x > BOUNDS.x0 + 40 && p.x < BOUNDS.x1 - 40 && p.y > BOUNDS.y0 + 40 && p.y < BOUNDS.y1 - 40;
    const mainR = OSM.rivers.find(r => r[1] === 55);
    const c = resample(pairs(mainR.slice(3)), 10);
    // longest contiguous stretch inside the map
    let best = [], cur = []; for (const p of c) { if (inB(p)) cur.push(p); else { if (cur.length > best.length) best = cur; cur = []; } } if (cur.length > best.length) best = cur;
    this.riverC = best.map(p => ({ ...p, w: 55 }));
    this.bankL = this.riverC.map(p => [p.x - Math.sin(p.h) * p.w, p.y + Math.cos(p.h) * p.w]);
    this.bankR = this.riverC.map(p => [p.x + Math.sin(p.h) * p.w, p.y - Math.cos(p.h) * p.w]);
    this.riverPoly = [...this.bankL, ...this.bankR.slice().reverse()];
    this.streams = OSM.rivers.filter(r => r[1] !== 55).map(r => ({ name: r[0], hw: r[1], pts: resample(pairs(r.slice(3)), 6).filter(inB) })).filter(r => r.pts.length > 2);
  }
  inRiver(x, y) { const R = this.riverC; for (let i = 0; i < R.length - 1; i += 1) { const a = R[i], b = R[i + 1]; if (Math.abs(a.x - x) > 260 && Math.abs(b.x - x) > 260) continue; const [d, , , t] = segDist(x, y, a.x, a.y, b.x, b.y); if (d < a.w + (b.w - a.w) * t) return true; } return false; }
  buildRoads() {
    this.roads = [];
    for (const r of OSM.roads) {
      const [cls, lanes, one, ni, bridge] = r; const pts = resample(pairs(r.slice(5)), 4); if (pts.length < 2) continue;
      const ped = cls === 3; const w = ped ? 7 : lanes * 3.5 + 1;
      this.roads.push({ name: OSM.names[ni] || '', cls, lanes, one: !!one, ped, w, pts, closed: false });
    }
    for (const r of streets()) { const pts = resample(r.p, 4); if (pts.length < 3) continue; this.roads.push({ name: r.name, cls: r.cls, lanes: r.lanes, one: !!r.one, ped: false, side: true, w: r.lanes * 3.5 + 1, pts, closed: false }); }
    this.yards = lines('lanes').map(l => ({ w: l.w, pts: resample(l.p, 4) })).filter(l => l.pts.length > 1); this.foot = lines('foot').map(l => ({ w: l.w, pts: resample(l.p, 5) })).filter(l => l.pts.length > 1);
    this.yg = new Map(); for (const l of this.yards) for (const p of l.pts) { const k = this.key(p.x, p.y, 12); (this.yg.get(k) || this.yg.set(k, []).get(k)).push([p.x, p.y, l.w / 2]); }
    this.houses = readHouses(); this.lawns = polys('lawn'); this.woods = polys('wood'); this.ponds = polys('water').filter(P => !P.some(q => this.inRiver(q[0], q[1])));
    this.roadPts = []; this.rgrid = new Map();
    this.roads.forEach((r, ri) => { if (r.ped) return; r.pts.forEach((p, i) => { const q = { ...p, ri, i }; this.roadPts.push(q); const k = this.key(p.x, p.y, 50); (this.rgrid.get(k) || this.rgrid.set(k, []).get(k)).push(q); }); });
  }
  addMerged(geos, mat, { receive = true, cast = false, y = 0 } = {}) {
    if (!geos.length) return null; const g = mergeGeometries(geos, false); const m = new THREE.Mesh(g, mat); m.position.y = y; m.receiveShadow = receive; m.castShadow = cast; this.group.add(m); return m;
  }
  key(x, y, cell) { return Math.floor(x / cell) * 100000 + Math.floor(y / cell); }
  // a yard road meets the kerb here: the stone is lowered
  yardNear(x, y, m = 0) { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of this.yg.get(this.key(x + a * 12, y + b * 12, 12)) || []) if (Math.hypot(q[0] - x, q[1] - y) < q[2] + 1.6 + m) return true; return false; }
  occAt(x, y) { const i = Math.floor((x - BOUNDS.x0) / PX), j = Math.floor((BOUNDS.y1 - y) / PX); return i >= 0 && j >= 0 && i < this.W && j < this.H && !!this.occ[j * this.W + i]; }
  // ---------------------------------------------------------------- surface raster (physics + building mask)
  buildRaster() {
    const B = BOUNDS; this.W = Math.ceil((B.x1 - B.x0) / PX); this.H = Math.ceil((B.y1 - B.y0) / PX);
    const c = document.createElement('canvas'); c.width = this.W; c.height = this.H; const g = c.getContext('2d');
    const tf = (x, y) => [(x - B.x0) / PX, (B.y1 - y) / PX];
    const poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach((p, i) => { const [x, y] = tf(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); };
    const line = (pts, w, col, closed) => { g.strokeStyle = col; g.lineWidth = w / PX; g.lineJoin = g.lineCap = 'round'; g.beginPath(); pts.forEach((p, i) => { const [x, y] = tf(p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); }); if (closed) g.closePath(); g.stroke(); };
    const circ = (p, r, col) => { const [x, y] = tf(p[0], p[1]); g.fillStyle = col; g.beginPath(); g.arc(x, y, r / PX, 0, 7); g.fill(); };
    const col = v => `rgb(${v},${v},${v})`;
    g.fillStyle = col(C.grass); g.fillRect(0, 0, this.W, this.H);
    for (const p of PARKS) poly(p, col(C.park));
    for (const [x, y] of OSM.parks) circ([x, y], 75, col(C.park));
    for (const p of PLAZAS) poly(p, col(C.plaza));
    for (const b of this.houses) if (b.k !== 1 && b.lo < 3) { g.strokeStyle = g.fillStyle = col(C.plaza); g.lineWidth = 22 / PX; g.lineJoin = 'round'; poly(b.rings[0], col(C.plaza)); g.stroke(); }
    for (const l of this.yards) line(l.pts, l.w + 5, col(C.plaza), false);
    for (const P of this.lawns) poly(P, col(C.grass)); for (const P of this.woods) poly(P, col(C.park)); for (const P of polys('park')) poly(P, col(C.park)); for (const P of polys('bed')) poly(P, col(C.park));
    for (const l of this.yards) line(l.pts, l.w, col(C.road), false); for (const P of this.ponds) poly(P, col(C.water));
    this.lmGround = { arch: 0, baiterek: 64, khanShatyr: 125, akorda: 110, pyramid: 85, kazakhEli: 0, mosque: 105, nurAlem: 125 };
    for (const [k, r] of Object.entries(this.lmGround)) if (r) circ(LM[k].p, r, col(C.plaza));
    poly(this.riverPoly, col(C.water));
    for (const st of this.streams) line(st.pts, st.hw * 2, col(C.water), false);
    circ(LM.arch.p, 24, col(C.plaza));
    for (const r of this.roads) if (!r.ped) line(r.pts, r.w + 14, col(C.walk), false);
    for (const r of this.roads) if (r.ped) line(r.pts, r.w, col(C.plaza), false);
    for (const r of this.roads) if (!r.ped) line(r.pts, r.w, col(C.road), false);
    const d = g.getImageData(0, 0, this.W, this.H).data; this.cls = new Uint8Array(this.W * this.H);
    for (let i = 0; i < this.cls.length; i++) { const v = d[i * 4]; let best = 40, bd = 999; for (const cc of CODES) { const dd = Math.abs(cc - v); if (dd < bd) { bd = dd; best = cc; } } this.cls[i] = best; }
    this.occ = new Uint8Array(this.W * this.H);
    g.fillStyle = '#000'; g.fillRect(0, 0, this.W, this.H); for (const b of this.houses) if (b.lo < 3 && b.k !== 6) { poly(b.rings[0], '#fff'); g.strokeStyle = '#fff'; g.lineWidth = 0.9; g.stroke(); }
    { const o = g.getImageData(0, 0, this.W, this.H).data; for (let i = 0; i < this.occ.length; i++) if (o[i * 4] > 110) this.occ[i] = 1; }
  }
  clsAt(x, y) { const i = Math.floor((x - BOUNDS.x0) / PX), j = Math.floor((BOUNDS.y1 - y) / PX); if (i < 0 || j < 0 || i >= this.W || j >= this.H) return C.grass; return this.cls[j * this.W + i]; }
  surfaceAt(x, y) { if (this.washSt && Math.hypot(x - this.washSt.x, y - this.washSt.y) < 12) return 0.95; return MU[this.clsAt(x, y)] || 0.62; }
  isWater(x, y) { return this.clsAt(x, y) === C.water; }
  // ---------------------------------------------------------------- ground, river, roads
  buildGround() {
    const B = BOUNDS, Wm = B.x1 - B.x0, Hm = B.y1 - B.y0;
    // colour map of the whole city at ~3.7 m / px
    const TW = 2048, TH = Math.round(2048 * Hm / Wm), c = document.createElement('canvas'); c.width = TW; c.height = TH; const g = c.getContext('2d');
    const sx = TW / Wm, tf = (x, y) => [(x - B.x0) * sx, (B.y1 - y) * sx];
    const poly = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach((p, i) => { const [x, y] = tf(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); };
    const line = (pts, w, s, closed) => { g.strokeStyle = s; g.lineWidth = w * sx; g.lineJoin = g.lineCap = 'round'; g.beginPath(); pts.forEach((p, i) => { const [x, y] = tf(p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); }); if (closed) g.closePath(); g.stroke(); };
    g.fillStyle = '#7b8f52'; g.fillRect(0, 0, TW, TH);
    for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(70,90,45,0.35)' : 'rgba(150,150,95,0.25)'; g.fillRect(rnd() * TW, rnd() * TH, 2 + rnd() * 6, 2 + rnd() * 6); }
    const ring = (P, w, c) => { g.strokeStyle = g.fillStyle = c; g.lineWidth = w * sx; g.lineJoin = 'round'; g.beginPath(); P.forEach((p, i) => { const [x, y] = tf(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); g.stroke(); };
    for (const b of this.houses) if (b.k === 1) ring(b.rings[0], 30, '#a08f70'); for (const b of this.houses) if (b.k !== 1 && b.lo < 3) ring(b.rings[0], 26, '#a29f97');
    for (const l of this.yards) line(l.pts, l.w + 7, '#a29f97', false); for (const l of this.foot) line(l.pts, l.w + 1, '#b9b3a7', false);
    for (const P of this.woods) poly(P, '#57743a'); for (const P of polys('park')) poly(P, '#6a8a48'); for (const P of this.lawns) poly(P, '#6c8f46'); for (const l of this.yards) line(l.pts, l.w, '#6f6d69', false);
    for (const p of PARKS) poly(p, '#5f7f3f');
    for (const [x, y] of OSM.parks) { const [cx, cy] = tf(x, y); g.fillStyle = '#5f7f3f'; g.beginPath(); g.arc(cx, cy, 75 * sx, 0, 7); g.fill(); }
    for (const p of PLAZAS) poly(p, '#cfc9bd');
    for (const [k, r] of Object.entries(this.lmGround)) if (r) { const [x, y] = tf(...LM[k].p); g.fillStyle = '#d3cdc1'; g.beginPath(); g.arc(x, y, r * sx, 0, 7); g.fill(); }
    // boulevard flower beds and lawns down the middle of Nurzhol
    for (let t = 120; t < 2900; t += 150) { if (Math.abs(t - 1140) < 90) continue; const q = (u, v) => [AXIS.a[0] + AXIS.d[0] * u + AXIS.n[0] * v, AXIS.a[1] + AXIS.d[1] * u + AXIS.n[1] * v]; poly([q(t, -28), q(t + 110, -28), q(t + 110, 28), q(t, 28)], '#6c8f46'); }
    for (const st of this.streams) line(st.pts, st.hw * 2 + 4, '#3c5a52', false);
    { const [x, y] = tf(...LM.arch.p); g.fillStyle = '#d6cfc1'; g.beginPath(); g.arc(x, y, 24 * sx, 0, 7); g.fill(); }
    for (const r of this.roads) if (!r.ped) line(r.pts, r.w + 14, '#b3afa7', false);
    for (const r of this.roads) if (r.ped) line(r.pts, r.w + 2, '#c9c3b6', false);
    for (const r of this.roads) if (!r.ped) line(r.pts, r.w + 1.2, '#8f8b84', false);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    // ground with the river cut out (the water sits 2 m lower, between granite embankments)
    const shape = new THREE.Shape([new THREE.Vector2(B.x0, B.y0), new THREE.Vector2(B.x1, B.y0), new THREE.Vector2(B.x1, B.y1), new THREE.Vector2(B.x0, B.y1)]);
    shape.holes.push(new THREE.Path(this.riverPoly.map(p => new THREE.Vector2(p[0], p[1]))));
    const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
    { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - B.x0) / Wm, (-p.getZ(i) - B.y0) / Hm); }
    const grain = grainTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
    mat.onBeforeCompile = sh => {
      sh.uniforms.tGrain = { value: grain }; sh.uniforms.uRep = { value: new THREE.Vector2(Wm / 3, Hm / 3) };
      sh.fragmentShader = 'uniform sampler2D tGrain; uniform vec2 uRep;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float gr = texture2D(tGrain, vMapUv * uRep).r * 0.6 + texture2D(tGrain, vMapUv * uRep * 0.13).r * 0.4;
        diffuseColor.rgb *= 0.78 + gr * 0.44;
        { vec3 gc = texture2D(map, vMapUv).rgb; float gry = 1.0 - smoothstep(0.10, 0.22, (max(gc.r, max(gc.g, gc.b)) - min(gc.r, min(gc.g, gc.b))) / max(0.02, max(gc.r, max(gc.g, gc.b)))); if (gry > 0.01) {   // paved yards: rows of concrete blocks, each a little different, warm grey
          vec2 w = vMapUv * uRep * 3.0 / vec2(0.40, 0.20); w.x += 0.5 * step(0.5, fract(w.y * 0.5)); vec2 fw = fwidth(w); float aa = 1.0 - smoothstep(0.25, 0.8, max(fw.x, fw.y)); vec2 e = abs(fract(w) - 0.5); vec2 ln = smoothstep(0.5 - vec2(0.03, 0.06) - fw, 0.5 - vec2(0.03, 0.06) + fw, e); vec2 id = floor(w); float v = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 1.0, 0.92) * (1.0 + (v - 0.5) * 0.22) * (1.0 - 0.38 * max(ln.x, ln.y)), gry * aa); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.04, 1.0, 0.94), gry * (1.0 - aa)); } }`);
    };
    const ground = new THREE.Mesh(geo, mat); ground.receiveShadow = true; this.group.add(ground);
    // steppe beyond the city
    const outer = new THREE.Shape([new THREE.Vector2(-30000, -30000), new THREE.Vector2(30000, -30000), new THREE.Vector2(30000, 30000), new THREE.Vector2(-30000, 30000)]);
    outer.holes.push(new THREE.Path([new THREE.Vector2(B.x0, B.y0), new THREE.Vector2(B.x0, B.y1), new THREE.Vector2(B.x1, B.y1), new THREE.Vector2(B.x1, B.y0)]));
    const og = new THREE.ShapeGeometry(outer); og.rotateX(-Math.PI / 2);
    const om = new THREE.Mesh(og, new THREE.MeshStandardMaterial({ color: 0x8a9658, roughness: 1 })); om.position.y = -0.02; this.group.add(om);
    // water
    const ws = new THREE.Shape(this.riverPoly.map(p => new THREE.Vector2(p[0], p[1]))); const wg = new THREE.ShapeGeometry(ws); wg.rotateX(-Math.PI / 2);
    { const p = wg.attributes.position, uv = wg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 400, -p.getZ(i) / 400); }
    this.water = waterMaterial(); this.water.normalMap.repeat.set(4, 4);
    const wm = new THREE.Mesh(wg, this.water); wm.position.y = -2.0; wm.receiveShadow = true; this.group.add(wm);
    // river bed under the water so the depth looks right
    const bed = new THREE.Mesh(wg.clone(), new THREE.MeshStandardMaterial({ color: 0x24302a })); bed.position.y = -3.4; this.group.add(bed);
  }
  buildRoadMeshes() {
    const texCache = {}; const asph = asphaltTexture();
    const roadMat = (lanes, one) => texCache[lanes + (one ? 'o' : 't')] || (texCache[lanes + (one ? 'o' : 't')] = asphaltShading(new THREE.MeshStandardMaterial({ map: roadTexture(lanes, one), roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
    const walkTex = T.paving().clone(); walkTex.needsUpdate = true; walkTex.repeat.set(1, 1);
    const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, color: 0xd4d0c8, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const pedMat = new THREE.MeshStandardMaterial({ map: walkTex, color: 0xe2dccf, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 });
    const roadGeos = {}, walkGeos = [], pedGeos = [];
    for (const r of this.roads) {
      if (r.ped) { pedGeos.push(ribbonGeo(r.pts, r.w, 0.03, 2.0, false, true)); continue; }
      const k = r.lanes + (r.one ? 'o' : 't'); (roadGeos[k] = roadGeos[k] || { l: r.lanes, o: r.one, g: [] }).g.push(ribbonGeo(r.pts, r.w, 0.04, 12));
      walkGeos.push(ribbonGeo(r.pts, r.w + 13, 0.02, 2.0, false, true));
      this.buildBridges(r);
    }
    { const am = asphaltShading(new THREE.MeshStandardMaterial({ map: asph, color: 0xe4e0d8, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1.7, polygonOffsetUnits: -3 }));
      const ym = this.addMerged(this.yards.map(l => ribbonGeo(l.pts, l.w, 0.035, 5, false, true)), am), fm = this.addMerged(this.foot.map(l => ribbonGeo(l.pts, l.w, 0.028, 2.0, false, true)), pedMat); if (ym) ym.userData = { cell: 420, far: 1100 }; if (fm) fm.userData = { cell: 420, far: 700 };
      const grainy = (m, amp) => { m.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vFw;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vFw = (modelMatrix * vec4(transformed, 1.0)).xyz;'); sh.fragmentShader = `varying vec3 vFw; float fH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 97.31); } float fN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fH(i), fH(i + vec2(1, 0)), f.x), mix(fH(i + vec2(0, 1)), fH(i + vec2(1, 1)), f.x), f.y); }\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n { float d = length(vViewPosition), n1 = fN(vFw.xz * 0.35), n2 = mix(0.5, fN(vFw.xz * 5.0), 1.0 - smoothstep(15.0, 60.0, d)), n3 = mix(0.5, fN(vFw.xz * 22.0), 1.0 - smoothstep(5.0, 22.0, d)); diffuseColor.rgb *= 1.0 + ${amp.toFixed(2)} * (n1 * 0.7 + n2 * 0.8 + n3 * 0.9 - 1.2); }`); }; m.customProgramCacheKey = () => 'flat' + amp; return m; };
      const put = (list, y, colour, o, far = 1200, amp = 0.55) => { if (!list.length) return; const m = new THREE.Mesh(flat(list, y, colour), grainy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1.2, polygonOffsetUnits: -2, ...o }), amp)); m.receiveShadow = true; m.userData = { cell: 420, far }; this.group.add(m); };
      const kerbless = P => { let bad = 0; for (const q of P) { const c = this.clsAt(q[0], q[1]); if (c === C.road) bad++; } return bad < P.length * 0.5; };
      put(this.lawns.filter(kerbless), 0.022, k => [0x6f9447, 0x688c42, 0x769a4c][k % 3], {}); put(polys('bed'), 0.05, k => [0x93615c, 0x9a8450, 0x7d6a80, 0x7f8f4a][k % 4], {}, 500, 0.5); put(polys('play'), 0.026, k => [0x9a5a44, 0x4f7f8f, 0xb08a55][k % 3], {}, 500);
      put(polys('pitch'), 0.03, (k, P) => { let A = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) A += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return Math.abs(A / 2) > 1500 ? 0x4c8a3e : [0x2f6f8f, 0x9c4f3c, 0x3f7a55][k % 3]; }, { roughness: 0.8 }, 700, 0.25);
      if (this.ponds.length) { const wm = new THREE.Mesh(flat(this.ponds, 0.02, () => 0xffffff), this.water); wm.receiveShadow = true; wm.renderOrder = 1; this.group.add(wm); } }
    for (const v of Object.values(roadGeos)) this.addMerged(v.g, roadMat(v.l, v.o));
    for (const m of [this.addMerged(walkGeos, walkMat), this.addMerged(pedGeos, pedMat)]) if (m) m.userData = { cell: 450, far: 1700 };
    if (this.bridgeGeos) {
      this.addMerged(this.bridgeGeos.deck, new THREE.MeshStandardMaterial({ color: 0xa9a59d, roughness: 0.85 }));
      this.addMerged(this.bridgeGeos.beam, new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.6, side: THREE.DoubleSide }), { cast: true });
      this.addMerged(this.bridgeGeos.rail, new THREE.MeshStandardMaterial({ color: 0x8d969e, metalness: 0.7, roughness: 0.35 }));
    }
    // streams (Akbulak, Sarybulak and side channels): water ribbons with stone edges
    const sg = [], eg = [];
    for (const st of this.streams) { const pts = st.pts.filter(p => !this.inRiver(p.x, p.y)); if (pts.length < 2) continue; sg.push(ribbonGeo(pts, st.hw * 2, -0.25, 40)); eg.push(ribbonGeo(pts, st.hw * 2 + 3, 0.005, 4)); }
    this.addMerged(eg, new THREE.MeshStandardMaterial({ map: T.stone(1, 1), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -1 }));
    if (sg.length) { const wm = this.addMerged(sg, this.water); if (wm) wm.renderOrder = 1; }
    // junction patches hide crossing lane markings
    const patches = this.patchList = []; this.pg = new Map(); const grid = new Map();
    const drv = this.roads.filter(r => !r.ped);
    drv.forEach((r, ri) => r.pts.forEach((p, i) => { if (i % 2) return; const k = this.key(p.x, p.y, 25); (grid.get(k) || grid.set(k, []).get(k)).push([ri, p, r.w]); }));
    drv.forEach((r, ri) => r.pts.forEach((p, i) => {
      if (i % 2) return; const cx = Math.floor(p.x / 25), cy = Math.floor(p.y / 25);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [rj, q, w] of grid.get((cx + a) * 100000 + cy + b) || []) {
        if (rj <= ri) continue; const d = Math.hypot(p.x - q.x, p.y - q.y); const cross = Math.abs(Math.sin(p.h - q.h));
        if (cross > 0.35 && d < Math.min(r.w, w) * 0.5 && !this.patchNear((p.x + q.x) / 2, (p.y + q.y) / 2, Math.max(r.w, w) > 12 ? 22 : 9)) { const z = [(p.x + q.x) / 2, (p.y + q.y) / 2, Math.max(r.w, w) * 0.62 + 1.5]; patches.push(z); this.addPatch(z); }
      }
    }));
    const pm = new THREE.MeshStandardMaterial({ map: asph, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); asph.repeat.set(4, 4);
    this.addMerged(patches.map(([x, y, r]) => new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2).translate(x, 0.06, -y)), pm);
    this.patchCount = patches.length; this.patchList = patches;
  }
  buildBridges(r) {
    // spans where the road crosses the river: deck edge beams, parapets, piers and railing colliders
    const runs = []; let cur = null;
    r.pts.forEach(p => { const w = this.inRiver(p.x, p.y); if (w) { if (!cur) runs.push(cur = []); cur.push(p); } else cur = null; });
    if (!runs.length) return;
    const B = this.bridgeGeos || (this.bridgeGeos = { deck: [], beam: [], rail: [] });
    for (const run0 of runs) {
      // extend a little onto the banks
      const i0 = Math.max(0, r.pts.indexOf(run0[0]) - 4), i1 = Math.min(r.pts.length - 1, r.pts.indexOf(run0.at(-1)) + 4); const run = r.pts.slice(i0, i1 + 1);
      const W = r.w + 6;
      B.deck.push(ribbonGeo(run, W, -0.02, 12)); B.beam.push(ribbonGeo(run, W, -1.5, 12));
      for (const sd of [-1, 1]) {
        const off = sd * W / 2, pos = [], idx = [];
        run.forEach((p, k) => { const nx = -Math.sin(p.h), ny = Math.cos(p.h); const x = p.x + nx * off, y = p.y + ny * off; pos.push(x, 1.05, -y, x, -1.5, -y); if (k) { const a = 2 * k - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); B.beam.push(g);
        B.rail.push(ribbonGeo(run.map(p => ({ ...p, x: p.x - Math.sin(p.h) * off, y: p.y + Math.cos(p.h) * off })), 0.5, 1.1, 4));
        for (let k = 0; k < run.length - 1; k++) { const a = run[k], b = run[k + 1]; const nx = -Math.sin(a.h), ny = Math.cos(a.h), mx = -Math.sin(b.h), my = Math.cos(b.h); this.addCollider({ t: 's', ax: a.x + nx * off, ay: a.y + ny * off, bx: b.x + mx * off, by: b.y + my * off, r: 0.35 }); }
      }
      for (let k = 6; k < run.length - 6; k += 9) { const p = run[k]; B.beam.push(new THREE.BoxGeometry(3.2, 2.2, W - 4).rotateY(p.h).translate(p.x, -2.6, -p.y)); }
    }
  }
  // ---------------------------------------------------------------- landmarks
  buildLandmarks() {
    const axisYaw = Math.atan2(AXIS.d[1], AXIS.d[0]);
    let avenueYaw = 1.142, bd = Infinity;
    for (const q of this.roadPts) { if (!/Мәңгілік/.test(this.roads[q.ri].name)) continue; const d = Math.hypot(q.x - LM.arch.p[0], q.y - LM.arch.p[1]); if (d < bd) { bd = d; avenueYaw = q.h; } }
    const list = [
      ['arch', L.buildArch, LM.arch.p, avenueYaw], ['baiterek', L.buildBaiterek, LM.baiterek.p, axisYaw], ['khanShatyr', L.buildKhanShatyr, LM.khanShatyr.p, axisYaw + Math.PI],
      ['akorda', L.buildAkorda, LM.akorda.p, axisYaw], ['pyramid', L.buildPyramid, LM.pyramid.p, Math.PI], ['kazakhEli', L.buildKazakhEli, LM.kazakhEli.p, Math.PI],
      ['mosque', L.buildMosque, LM.mosque.p, Math.PI], ['nurAlem', L.buildNurAlem, LM.nurAlem.p, 0],
      ['goldenN', L.buildGoldenTower, EXTRA.goldenN, 0], ['goldenS', L.buildGoldenTower, EXTRA.goldenS, 0], ['kmg', L.buildKMG, EXTRA.kmg, axisYaw],
      ['transport', L.buildTransportTower, EXTRA.transport, axisYaw], ['concert', L.buildConcertHall, EXTRA.concert, 0],
    ];
    this.landmarks = {}; this.glowMats = new Set();
    for (const [id, fn, p, yaw] of list) {
      const r = fn(); r.group.position.set(p[0], 0, -p[1]); r.group.rotation.y = yaw; this.group.add(r.group);
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (const c of r.colliders) {
        const gx = p[0] + c.x * cy + c.z * sy, gy = p[1] + c.x * sy - c.z * cy;
        if (c.t === 'c') this.addCollider({ t: 'c', x: gx, y: gy, r: c.r });
        else this.addCollider({ t: 'b', x: gx, y: gy, hx: c.hx, hz: c.hz, a: yaw + c.a });
      }
      (r.glow || []).forEach(k => this.glowMats.add(k));
      this.landmarks[id] = { p, yaw };
    }
    // exclusion radii for generated buildings
    this.exclude = [[LM.arch.p, 130], [LM.baiterek.p, 95], [LM.khanShatyr.p, 170], [LM.akorda.p, 150], [LM.pyramid.p, 175], [LM.kazakhEli.p, 60], [LM.mosque.p, 200], [LM.nurAlem.p, 235],
      [EXTRA.goldenN, 32], [EXTRA.goldenS, 32], [EXTRA.kmg, 110], [EXTRA.transport, 60], [EXTRA.concert, 75]];
  }
  buildPaving() {
    // crisp stone paving on the squares and the boulevard (the ground texture alone is too coarse up close)
    const tex = T.paving().clone(); tex.needsUpdate = true; tex.repeat.set(1, 1);
    const mat = new THREE.MeshStandardMaterial({ map: tex, color: 0xe6e1d7, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const geos = [];
    const shapeGeo = pts => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])))); g.rotateX(-Math.PI / 2); return g; };
    const q = (u, v) => [AXIS.a[0] + AXIS.d[0] * u + AXIS.n[0] * v, AXIS.a[1] + AXIS.d[1] * u + AXIS.n[1] * v];
    for (const sd of [-1, 1]) geos.push(shapeGeo([q(70, sd * 28), q(2930, sd * 28), q(2930, sd * 62), q(70, sd * 62)]));
    let t0 = 70; for (let t = 120; t < 2930; t += 150) { if (Math.abs(t - 1140) < 90) continue; geos.push(shapeGeo([q(t0, -28), q(t, -28), q(t, 28), q(t0, 28)])); t0 = t + 110; } geos.push(shapeGeo([q(t0, -28), q(2930, -28), q(2930, 28), q(t0, 28)]));
    for (const p of PLAZAS.slice(1)) geos.push(shapeGeo(p));
    const circle = (c, r) => { const pts = []; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } return pts; };
    for (const [k, r] of Object.entries(this.lmGround)) if (r) geos.push(shapeGeo(circle(LM[k].p, r)));
    geos.push(shapeGeo(circle(LM.arch.p, 75)));
    for (const g of geos) { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6); }
    this.addMerged(geos, mat, { y: 0.012 });
  }
  buildFountains() {
    const rim = new THREE.MeshStandardMaterial({ color: 0xece8df, roughness: 0.45 }), jetM = new THREE.MeshStandardMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.55, roughness: 0.1, emissive: 0x9fd8ff, emissiveIntensity: 0 });
    this.jetMat = jetM;
    const rims = [], waters = [], jets = [];
    for (const t of [640, 1500, 1820, 2180]) {
      const c = [AXIS.a[0] + AXIS.d[0] * t, AXIS.a[1] + AXIS.d[1] * t], yaw = Math.atan2(AXIS.d[1], AXIS.d[0]), L2 = 70, W2 = 12;
      const M4 = new THREE.Matrix4().compose(new THREE.Vector3(c[0], 0, -c[1]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
      rims.push(new THREE.BoxGeometry(L2 + 1.2, 0.55, W2 + 1.2).translate(0, 0.275, 0).applyMatrix4(M4));
      waters.push(new THREE.PlaneGeometry(L2, W2).rotateX(-Math.PI / 2).translate(0, 0.58, 0).applyMatrix4(M4));
      for (let i = 0; i < 9; i++) jets.push(new THREE.CylinderGeometry(0.08, 0.3, 3.5 + (i % 3) * 1.5, 8, 1, true).translate(-L2 / 2 + 4 + i * (L2 - 8) / 8, 2, 0).applyMatrix4(M4));
      this.addCollider({ t: 'b', x: c[0], y: c[1], hx: L2 / 2 + 0.6, hz: W2 / 2 + 0.6, a: yaw });
    }
    this.addMerged(rims, rim, { cast: true }); this.addMerged(waters, this.water); this.addMerged(jets, jetM, { receive: false });
  }
  buildEmbankments() {
    // granite walls down to the water and a railing along both banks (except where a road meets the bank)
    const stone = new THREE.MeshStandardMaterial({ map: T.stone(40, 1), roughness: 0.75 });
    const railM = new THREE.MeshStandardMaterial({ color: 0x59626b, metalness: 0.75, roughness: 0.35 });
    const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.0, 5).translate(0, 0.5, 0);
    const posts = []; const railPos = [], railIdx = [];
    for (const bank of [this.bankL, this.bankR]) {
      const pos = [], uv = [], idx = []; let s = 0;
      bank.forEach((p, k) => { if (k) s += Math.hypot(p[0] - bank[k - 1][0], p[1] - bank[k - 1][1]); pos.push(p[0], 0.02, -p[1], p[0], -3.4, -p[1]); uv.push(s / 8, 1, s / 8, 0); if (k) { const a = 2 * k - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, stone); m.material.side = THREE.DoubleSide; m.receiveShadow = true; this.group.add(m);
      for (let k = 0; k < bank.length - 1; k++) {
        const a = bank[k], b = bank[k + 1]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const c = this.clsAt(mx + (mx - this.riverC[k].x) * 0.02, my + (my - this.riverC[k].y) * 0.02);
        const nearRoad = [-6, 0, 6].some(o => { const nx = (mx - this.riverC[k].x), ny = (my - this.riverC[k].y), l = Math.hypot(nx, ny) || 1; const cc = this.clsAt(mx + nx / l * (3 + Math.abs(o)), my + ny / l * (3 + Math.abs(o))); return cc === C.road || cc === C.walk; });
        if (nearRoad || c === C.road) continue;
        this.addCollider({ t: 's', ax: a[0], ay: a[1], bx: b[0], by: b[1], r: 0.4 });
        posts.push(a); const i0 = railPos.length / 3; railPos.push(a[0], 1.0, -a[1], b[0], 1.0, -b[1], a[0], 0.92, -a[1], b[0], 0.92, -b[1]); railIdx.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
      }
    }
    const m4 = new THREE.Matrix4(); this.lodP = []; tiled(this.group, postGeo, railM, posts.map(p => ({ x: p[0], y: p[1] })), (im, i, p) => { m4.makeTranslation(p.x, 0, -p.y); im.setMatrixAt(i, m4); }, { shadow: false, lod: 350, lodList: this.lodP, ts: 400 });
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3)); rg.setIndex(railIdx); rg.computeVertexNormals();
    const rm = new THREE.Mesh(rg, railM); rm.material = railM.clone(); rm.material.side = THREE.DoubleSide; rm.userData = { cell: 400, far: 700 }; this.group.add(rm);
  }
  // real buildings at their real places: a plan that would touch a road or water is shifted by the smallest step that clears it
  buildReal() {
    this.realBoxes = []; this.realPlaced = []; const badAt = (x, y) => { const c = this.clsAt(x, y); return c === C.road || c === C.water; };
    const clash = (x, y, r) => this.exclude.some(([p, rr]) => Math.hypot(p[0] - x, p[1] - y) < rr * 0.8 + r * 0.7);
    const seat = (p, hx, hy, a, r) => { const c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < 170; k++) { const d = 7 * Math.sqrt(k), t = k * 2.4, x = p[0] + Math.cos(t) * d, y = p[1] + Math.sin(t) * d; if (clash(x, y, r)) continue; let ok = true; for (let u = -1; u <= 1 && ok; u += 0.25) for (let v = -1; v <= 1 && ok; v += 0.25) if (badAt(x + u * hx * c - v * hy * s, y + u * hx * s + v * hy * c)) ok = false; if (ok) return [x, y]; } return null; };
    for (const b of REAL) {
      if (b.p[1] < ZONE_Y) continue;
      if (this.exclude.some(([p, rr]) => Math.hypot(p[0] - b.p[0], p[1] - b.p[1]) < rr * 0.7)) {   // the podium is already here as an exact OSM outline: only the towers rise out of it
        const q0 = this.nearestRoad(b.p[0], b.p[1]), a0 = q0 ? q0.h : 0, c0 = Math.cos(a0), s0 = Math.sin(a0); for (const [dx, dy, w, d, h, gl, col] of b.parts) if (h > 40) this.realBoxes.push({ x: b.p[0] + dx * c0 - dy * s0, y: b.p[1] + dx * s0 + dy * c0, w, d, h, a: a0, glass: gl, fix: col }); this.realPlaced.push([b.name + ' (башни)', 0]); continue;
      }
      const q = this.nearestRoad(b.p[0], b.p[1]), a = q ? q.h : 0, hx = Math.max(...b.parts.map(k => Math.abs(k[0]) + k[2] / 2)), hy = Math.max(...b.parts.map(k => Math.abs(k[1]) + k[3] / 2)), at = seat(b.p, hx + 3, hy + 3, a, b.r * 0.6); if (!at) continue;
      const c = Math.cos(a), s = Math.sin(a); for (const [dx, dy, w, d, h, gl, col] of b.parts) this.realBoxes.push({ x: at[0] + dx * c - dy * s, y: at[1] + dx * s + dy * c, w, d, h, a, glass: gl, fix: col });
      this.exclude.push([at, b.r]); this.realPlaced.push([b.name, Math.round(Math.hypot(at[0] - b.p[0], at[1] - b.p[1]))]);
    }
    const sm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), gm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.7, side: THREE.DoubleSide });
    for (const d of SHAPES) {
      const X0 = SHAPE_AT[d.name], q = this.nearestRoad(d.p[0], d.p[1]), a = X0 ? X0[2] : q ? q.h : 0, hx = d.a || d.r * 0.85, hy = d.b || d.r * 0.7, X = SHAPE_AT[d.name], at = X ? [X[0], X[1]] : seat(d.p, hx, hy, a, d.r * 0.6); if (!at) continue; const g = ST.shape(d);
      for (const [geo, m] of [[g.solid, sm], [g.glass, gm]]) if (geo) { const me = new THREE.Mesh(geo, m); me.position.set(at[0], 0, -at[1]); me.rotation.y = a; me.castShadow = me.receiveShadow = true; this.group.add(me); }
      this.addCollider({ t: 'b', x: at[0], y: at[1], hx: d.a ? d.a * 0.9 : d.r * 0.66, hz: d.b ? d.b * 0.9 : d.r * 0.5, a }); this.exclude.push([at, d.r]); this.realPlaced.push([d.name, Math.round(Math.hypot(at[0] - d.p[0], at[1] - d.p[1]))]);
    }
  }
  // signed distance outside the nearest carriageway edge that has a kerb stone, and the direction away from the road
  kerbAt(x, y) { let best = 99, nx = 0, ny = 0, gap = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of this.rgrid.get(this.key(x + a * 12, y + b * 12, 50)) || []) { const dx = x - q.x, dy = y - q.y, co = Math.cos(q.h), si = Math.sin(q.h), al = dx * co + dy * si; if (Math.abs(al) > 3) continue; const l = -dx * si + dy * co, w = this.roads[q.ri].w, e = Math.abs(l) - w / 2; if (e < best) { best = e; nx = -si * Math.sign(l); ny = co * Math.sign(l); if (Math.abs(e) < 0.8) gap = this.patchNear(q.x, q.y, w * 0.62 + 5) || this.yardNear(x, y); } } return best > 20 ? null : { d: best, nx, ny, gap }; }
  onStreet(x, y, m = 0) { const L = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of this.rgrid.get(this.key(x + a * 50, y + b * 50, 50)) || []) { if (Math.hypot(q.x - x, q.y - y) < this.roads[q.ri].w / 2 + m) return true; } return false; }
  // collision ring segment as a fan of boxes
  addSector(c, r0, r1, a0, a1) { const n = Math.ceil((a1 - a0) * r1 / 9), w = (a1 - a0) / n; for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5) * w, R = (r0 + r1) / 2; this.addCollider({ t: 'b', x: c[0] + Math.cos(a) * R, y: c[1] + Math.sin(a) * R, hx: (r1 - r0) / 2, hz: r1 * Math.tan(w / 2), a }); } }
  buildDistrict() {
    const D = this.district = new District(this, T.paving()), m = OSM.malls.find(q => OSM.names[q[0]] === 'Mega Silk Way'); D.arch(this.landmarks.arch.yaw); D.garden(); D.ulyDala(); if (m) D.mega(pairs(m.slice(3))); D.expo(); D.lrt(); this.exclude.push(...D.keep); this.paveCls();
  }
  // the paved plots of those places are hard ground for tyres, snow and planting alike
  paveCls() { this.hard = new Set();
    for (const k of ['tarpave', 'pave', 'path']) for (const g of this.district.bag.p[k] || []) { const P = g.attributes.position; if (!P) continue;
      for (let t = 0; t + 2 < P.count; t += 3) { const x = [0, 1, 2].map(q => (P.getX(t + q) - BOUNDS.x0) / PX), y = [0, 1, 2].map(q => (BOUNDS.y1 + P.getZ(t + q)) / PX), D = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(D) < 1e-6 || P.getY(t) > 0.2) continue;
        for (let j = Math.max(0, Math.floor(Math.min(...y))); j <= Math.min(this.H - 1, Math.ceil(Math.max(...y))); j++) for (let i = Math.max(0, Math.floor(Math.min(...x))); i <= Math.min(this.W - 1, Math.ceil(Math.max(...x))); i++) { const u = ((i + 0.5 - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j + 0.5 - y[0])) / D, v = ((x[1] - x[0]) * (j + 0.5 - y[0]) - (i + 0.5 - x[0]) * (y[1] - y[0])) / D; if (u < -0.02 || v < -0.02 || u + v > 1.02) continue; const n = j * this.W + i, c = this.cls[n]; this.hard.add(n); if (c === C.grass || c === C.park) this.cls[n] = C.plaza; } } }
  }
  // self-service wash on the free plot nearest to the start, driving in straight off the street
  buildWash() {
    const s0 = this.startPose(0), W = BAY.w * BAY.n / 2 + 1; let best = null, bd = 1e9;
    for (const q of this.roadPts) { const r = this.roads[q.ri], d = Math.hypot(q.x - s0.x, q.y - s0.y); if (d < 40 || d > bd || d > 900 || r.cls > 2) continue;
      for (const sd of [-1, 1]) { const nx = -Math.sin(q.h) * sd, ny = Math.cos(q.h) * sd, tx = Math.cos(q.h), ty = Math.sin(q.h); let ok = true;
        for (let a = 5; a <= 28 && ok; a += 3) for (let b = -W; b <= W && ok; b += 3) { const x = q.x + nx * (r.w / 2 + a) + tx * b, y = q.y + ny * (r.w / 2 + a) + ty * b, c = this.clsAt(x, y); if (this.occAt(x, y) || c === C.road || c === C.water || (a > 9 && c !== C.grass && c !== C.walk && c !== C.plaza)) ok = false; }
        if (ok) for (const [p, rr] of this.exclude) if (Math.hypot(q.x + nx * 20 - p[0], q.y + ny * 20 - p[1]) < rr + 16) { ok = false; break; }
        if (ok) { bd = d; best = { x: q.x + nx * (r.w / 2 + 15.5), y: q.y + ny * (r.w / 2 + 15.5), yaw: Math.atan2(ny, nx) }; break; } }
    }
    if (!best) return; this.washSt = new WashStation(best.x, best.y, best.yaw); this.group.add(this.washSt.group); this.exclude.push([[best.x, best.y], 17]); for (const c of this.washSt.colliders()) this.addCollider(c);
  }
  // ---------------------------------------------------------------- generated city blocks
  bankSide(x, y) {
    // +1 on the left bank (the new centre: Ak Orda, Baiterek, Khan Shatyr), -1 on the right bank (the older city)
    let best = 0, bd = Infinity; const R = this.riverC; for (let i = 0; i < R.length; i += 3) { const d = (R[i].x - x) ** 2 + (R[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } }
    const c = R[best], s = Math.sign(Math.cos(c.h) * (y - c.y) - Math.sin(c.h) * (x - c.x));
    if (this.leftSign === undefined) { const a = LM.akorda.p, R2 = R.reduce((m, p) => ((p.x - a[0]) ** 2 + (p.y - a[1]) ** 2 < (m.x - a[0]) ** 2 + (m.y - a[1]) ** 2 ? p : m), R[0]); this.leftSign = Math.sign(Math.cos(R2.h) * (a[1] - R2.y) - Math.sin(R2.h) * (a[0] - R2.x)); }
    return s === this.leftSign ? 1 : -1;
  }
  heightAt(x, y) {
    const ax = x - AXIS.a[0], ay = y - AXIS.a[1]; const t = ax * AXIS.d[0] + ay * AXIS.d[1], off = Math.abs(ax * AXIS.n[0] + ay * AXIS.n[1]);
    const r = rnd(), left = this.bankSide(x, y) > 0;
    if (left && t > -150 && t < 3300 && off < 1100) return { h: 30 + Math.pow(r, 1.7) * (off < 500 ? 160 : 100), glass: 0.55 + rnd() * 0.45 };
    if (left && Math.hypot(x - LM.nurAlem.p[0], y - LM.nurAlem.p[1]) < 900) return { h: 22 + Math.pow(r, 1.4) * 80, glass: 0.5 + rnd() * 0.5 };
    if (left) return { h: 20 + Math.pow(r, 1.5) * 85, glass: 0.25 + rnd() * 0.6 };
    return { h: 12 + Math.pow(r, 1.3) * 36, glass: 0.05 + rnd() * 0.3 };          // right bank: older mid-rise housing
  }
  buildBuildings() {
    const boxes = [];
    const free = (cx, cy, w, d, h) => {
      if (cy < ZONE_Y + 25) return false;   // the real houses stand there
      const c = Math.cos(h), s = Math.sin(h);
      for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const lx = u * (w / 2 + 6), ly = v * (d / 2 + 6); const x = cx + lx * c - ly * s, y = cy + lx * s + ly * c;
        if (this.clsAt(x, y) !== C.grass) return false;
        const i = Math.floor((x - BOUNDS.x0) / PX), j = Math.floor((BOUNDS.y1 - y) / PX); if (this.occ[j * this.W + i]) return false;
      }
      for (const [p, r] of this.exclude) if (Math.hypot(cx - p[0], cy - p[1]) < r + Math.max(w, d) / 2) return false;
      return true;
    };
    const mark = (cx, cy, w, d, h) => {
      const c = Math.cos(h), s = Math.sin(h), R = Math.hypot(w, d) / 2 + 6;
      for (let y = cy - R; y <= cy + R; y += PX) for (let x = cx - R; x <= cx + R; x += PX) { const lx = (x - cx) * c + (y - cy) * s, ly = -(x - cx) * s + (y - cy) * c; if (Math.abs(lx) < w / 2 + 5 && Math.abs(ly) < d / 2 + 5) { const i = Math.floor((x - BOUNDS.x0) / PX), j = Math.floor((BOUNDS.y1 - y) / PX); if (i >= 0 && j >= 0 && i < this.W && j < this.H) this.occ[j * this.W + i] = 1; } }
    };
    for (const r of this.roads) {
      if (r.ped || r.cls > 2) continue;
      for (const side of [-1, 1]) {
        let s = rnd() * 20;
        while (s < r.pts.length * 4 - 10) {
          const p = r.pts[Math.min(r.pts.length - 1, Math.floor(s / 4))];
          for (let row = 0; row < 2; row++) {
            const w = 16 + rnd() * 30, d = 14 + rnd() * 22; const set = r.w / 2 + 10 + rnd() * 12 + row * (d + 26 + rnd() * 20);
            const nx = -Math.sin(p.h) * side, ny = Math.cos(p.h) * side; const cx = p.x + nx * (set + d / 2), cy = p.y + ny * (set + d / 2);
            if (!free(cx, cy, w, d, p.h)) continue;
            const z = this.heightAt(cx, cy); mark(cx, cy, w, d, p.h);
            boxes.push({ x: cx, y: cy, w, d, h: z.h * (row ? 0.75 : 1), a: p.h, glass: z.glass, front: row ? null : [Math.max(2, set - r.w / 2 - 6), -side] });
          }
          s += (r.cls === 0 ? 26 : 34) + rnd() * 30;
        }
      }
    }
    // fill the inside of the blocks with courtyard housing, oriented to the nearest street
    for (let y = BOUNDS.y0 + 60; y < BOUNDS.y1 - 60; y += 46) for (let x = BOUNDS.x0 + 60; x < BOUNDS.x1 - 60; x += 46) {
      const cx = x + (rnd() - 0.5) * 18, cy = y + (rnd() - 0.5) * 18; if (this.clsAt(cx, cy) !== C.grass) continue;
      const q = this.nearestRoad(cx, cy); if (!q || Math.hypot(q.x - cx, q.y - cy) < 45) continue;
      const w = 16 + rnd() * 40, d = 12 + rnd() * 14, a = q.h + (rnd() < 0.35 ? Math.PI / 2 : 0);
      if (!free(cx, cy, w, d, a)) continue;
      const z = this.heightAt(cx, cy); mark(cx, cy, w, d, a); boxes.push({ x: cx, y: cy, w, d, h: z.h * 0.7, a, glass: z.glass * 0.6 });
    }
    // no house may stand on a carriageway
    const S = 60, grid = new Map(); for (const p of this.roadPts) { const k = Math.floor(p.x / S) * 10007 + Math.floor(p.y / S); (grid.get(k) || grid.set(k, []).get(k)).push(p); }
    const onRoad = b => { const c = Math.cos(b.a), s = Math.sin(b.a); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of grid.get((Math.floor(b.x / S) + i) * 10007 + Math.floor(b.y / S) + j) || []) { if (this.roads[p.ri].side) continue; const m = this.roads[p.ri].w / 2 + 4.5, X = p.x - b.x, Y = p.y - b.y; if (Math.abs(X * c + Y * s) < b.w / 2 + m && Math.abs(-X * s + Y * c) < b.d / 2 + m) return true; } return false; };
    for (let i = boxes.length - 1; i >= 0; i--) if (onRoad(boxes[i])) boxes.splice(i, 1);
    this.boxes = boxes; const plan = this.district.boxes.filter(b => !b.riser && !onRoad(b)), solid = [...boxes, ...this.realBoxes, ...plan], extra = [], riser = [], crown = [], seed = () => Math.floor(rnd() * 3200) / 32, pick = L => L[Math.floor(rnd() * L.length)];
    const glassCols = [0x6f8fa6, 0x6a8f99, 0x8ba0ad, 0x9a8d70, 0x5d7f99, 0x7e9c9a, 0x50667a], wallCols = [0xd9d2c4, 0xe2ddd2, 0xc9b79c, 0xd6cbb8, 0xb9bfc4, 0xd9c9a4, 0xc49a84, 0xe6e3dc, 0xc9bca6, 0xd5d8d8], brickCols = [0xa5796a, 0x96695a, 0xb59377, 0xc4ae94, 0xcfc5b6, 0x86604f], stoneCols = [0xe4dccb, 0xdccfb6, 0xe8e5de];
    for (const b of solid) {
      const g = b.glass, h = b.h; b.kind = b.plan ? b.kind : b.fix ? (g > 0.55 ? pick([6, 6, 7, 5]) : pick([8, 9, 4])) : g > 0.55 ? (h > 45 ? pick([5, 5, 6, 6, 7, 7, 8, 2]) : pick([4, 5, 6, 8, 9])) : g > 0.3 ? pick([2, 2, 3, 3, 1, 1, 0, 8, 4]) : pick([0, 0, 0, 1, 1, 3, 2]);
      const K = b.kind; b.glassy = K > 4 && K < 8; b.col = b.fix || pick(b.glassy ? glassCols : K === 1 ? brickCols : K > 7 ? stoneCols : wallCols); if (b.fix && K < 8 && K > 4) b.glassy = true;
      b.st = [seed(), K, K > 3 ? 3.5 + rnd() * 0.4 : 2.95 + rnd() * 0.2, K === 5 ? 3.4 : K > 3 ? 3.0 + rnd() * 0.6 : 3.1 + rnd() * 0.5]; this.addCollider({ t: 'b', x: b.x, y: b.y, hx: b.w / 2, hz: b.d / 2, a: b.a });
      const at = (u, v) => { const c = Math.cos(b.a), s = Math.sin(b.a); return { x: b.x + u * c - v * s, y: b.y + u * s + v * c, a: b.a }; }, o = K === 9 ? 1.3 : b.glassy ? 0.24 : 0.6;
      crown.push({ ...b, z: h - (K === 9 ? 0.7 : 0.35), s: [b.w + o, K === 9 ? 1.1 : b.glassy ? 0.9 : 0.75, b.d + o], cc: b.glassy ? 0x59626a : K === 1 ? 0xd9d3c8 : b.col }); if (K === 9 || K === 8) crown.push({ ...b, z: 3.9, s: [b.w + 0.5, 0.35, b.d + 0.5], cc: b.col });
      // stacks of loggias standing out of the wall, a podium under the towers, a set-back top
      if (!b.plan && K < 4 && h > 14 && b.w > 20) { const n = Math.min(3, Math.floor(b.w / 13)), bw = b.st[3]; for (const sd of [-1, 1]) for (let k = 0; k < n; k++) { const u = ((k + 0.5) / n - 0.5) * b.w; riser.push({ ...at(u, sd * b.d / 2), w: bw * (n < 2 ? 2 : 1), d: 1.9, h: h - 4.6, base: 4.0, col: b.col, st: [b.st[0] + k * 0.5, K < 2 ? 10 : 11, b.st[2] * (h - 4.6) / (h - 4.25), bw] }); } }
      if (!b.fix && b.glassy && h > 48) extra.push({ ...at(0, 0), w: b.w + 7, d: b.d + 7, h: 8 + rnd() * 4.5, base: 0, col: pick(stoneCols), st: [seed(), pick([4, 8, 5]), 3.8, 3.4], pod: true });
      if (!b.fix && h > 70 && rnd() < 0.6) { const t = { ...b, base: h, w: b.w * 0.72, d: b.d * 0.72, h: 8 + rnd() * 20, st: [...b.st] }; extra.push(t); crown.push({ ...t, z: h + t.h - 0.3, s: [t.w + 0.24, 0.8, t.d + 0.24], cc: 0x59626a }); }
    }
    const hs = this.houses.filter(b => { for (const [p, r, poly] of this.exclude) if (poly) { if (b.h < 32 && inPoly(poly, b.x, b.y)) return false; } else if (r > 20 && Math.hypot(b.x - p[0], b.y - p[1]) < r * 0.82) return false; if (b.lo > 3.5) return true; let n = 0, bad = 0; const P = b.rings[0]; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; for (const t of [0, 0.5]) { n++; if (this.onStreet(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, -0.8)) bad++; } } if (bad >= n * 0.2 || this.onStreet(b.x, b.y, -1)) return false;
      const o = b.o, R = Math.hypot(o.w, o.d) / 2 + 50; for (let x = o.x - R; x <= o.x + R; x += 50) for (let y = o.y - R; y <= o.y + R; y += 50) for (const q of this.rgrid.get(this.key(x, y, 50)) || []) if (inPoly(P, q.x, q.y)) return false; return true; });   // a street runs right through it: an archway we cannot build
    for (const m of boards(hs)) { this.group.add(m); (this.signs = this.signs || []).push(m.material); }
    this.hs = hs; this.realHouses = hs.length; const up = raise(hs, rnd); this.wallItems = up.wall; riser.push(...up.riser); crown.push(...up.crown);
    for (const b of hs) if (b.lo < 3 && b.k !== 6) for (const Q of b.rings) for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; this.addCollider({ t: 's', ax: p[0], ay: p[1], bx: q[0], by: q[1], r: 0.15 }); }
    { const m = new THREE.Mesh(up.roof, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.userData = { cell: 520 }; this.group.add(m); }
    for (const e of extra) if (e.pod) crown.push({ ...e, z: e.h - 0.35, s: [e.w + 0.4, 0.8, e.d + 0.4], cc: e.col });
    for (const e of this.district.boxes) if (e.riser) riser.push({ ...e, st: [seed(), e.kind, 3.3, e.w / Math.max(1, Math.round(e.w / 4))] });
    const all = [...solid, ...extra], geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat = facadeMaterial(); this.facade = mat;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0); this.lodB = [];
    const put = (im, i, b) => { q.setFromAxisAngle(Y, b.a); m4.compose(new THREE.Vector3(b.x, b.base || 0, -b.y), q, new THREE.Vector3(b.w, b.h, b.d)); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHex(b.col)); }, perGeo = (g, list) => { const st = new Float32Array(list.length * 4); list.forEach((b, i) => st.set(b.st, i * 4)); g.setAttribute('aStyle', new THREE.InstancedBufferAttribute(st, 4)); };
    tiled(this.group, geo, mat, all, put, { lod: 1, lodList: this.lodB, perGeo }); tiled(this.group, new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mat, this.wallItems, (im, i, b) => { q.setFromAxisAngle(Y, b.a); m4.compose(new THREE.Vector3(b.x, b.base, -b.y), q, new THREE.Vector3(b.w, b.h, 1)); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHex(b.col)); }, { lod: 1, lodList: this.lodB, perGeo, ts: 900 }); tiled(this.group, geo, mat, riser, put, { shadow: false, lod: 600, lodList: this.lodP, perGeo, ts: 600 });
    tiled(this.group, geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), crown, (im, i, b) => { q.setFromAxisAngle(Y, b.a); m4.compose(new THREE.Vector3(b.x, b.z, -b.y), q, new THREE.Vector3(...b.s)); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHex(b.cc)); }, { shadow: false, lod: 700, lodList: this.lodP, ts: 800 });
    this.buildingCount = all.length;
    // paving round every house with a path to the pavement, entrances with canopies, plant rooms on the roofs
    const pave = { p: [], u: [], i: [] }, quad = (cx, cy, a, hw, hd, y) => { const c = Math.cos(a), s = Math.sin(a), n = pave.p.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = cx + u * hw * c - v * hd * s, yy = cy + u * hw * s + v * hd * c; pave.p.push(x, y, -yy); pave.u.push(x / 3, yy / 3); } pave.i.push(n, n + 1, n + 2, n, n + 2, n + 3); }, porch = [], plant = [];
    for (const b of [...boxes, ...this.realBoxes, ...plan]) { quad(b.x, b.y, b.a, b.w / 2 + 3.2, b.d / 2 + 3.2, 0.014); const c = Math.cos(b.a), s = Math.sin(b.a), q = b.front; if (q) { const L = q[0]; quad(b.x + -s * q[1] * (b.d / 2 + L / 2), b.y + c * q[1] * (b.d / 2 + L / 2), b.a, 1.7, L / 2 + 1, 0.016); }
      const sd = q ? q[1] : 1, n = Math.max(1, Math.round(b.w / 24)); for (let k = 0; k < n; k++) { const u = (k + 0.5) / n * b.w - b.w / 2; porch.push({ x: b.x + u * c - s * sd * (b.d / 2 + 0.9), y: b.y + u * s + c * sd * (b.d / 2 + 0.9), a: b.a + (sd > 0 ? 0 : Math.PI) }); }
      if (b.h < 100) for (let k = 0; k < 1 + (b.w > 26 ? 1 : 0); k++) { const u = (rnd() - 0.5) * b.w * 0.6, v = (rnd() - 0.5) * b.d * 0.4; plant.push({ x: b.x + u * c - v * s, y: b.y + u * s + v * c, z: b.h, a: b.a, s: [2.5 + rnd() * 3, 1.8 + rnd() * 1.6, 2.2 + rnd() * 1.6] }); } }
    for (const b of hs) { if (b.lo > 1 || b.k === 5 || b.k === 6) continue; if (b.k === 0 || b.k === 3 || b.k === 2) { const P = b.rings[0]; let L = 0, e = null; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > L) { L = l; e = [p, q]; } }
        const a = Math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0]), nx = Math.sin(a), ny = -Math.cos(a), n = Math.max(1, Math.round(L / 24)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; porch.push({ x: e[0][0] + (e[1][0] - e[0][0]) * t + nx * 0.9, y: e[0][1] + (e[1][1] - e[0][1]) * t + ny * 0.9, a }); } }
      if (b.k !== 1 && b.A > 250 && b.h < 130) for (let k = 0; k < (b.A > 900 ? 3 : 1); k++) { const x = b.x + (rnd() - 0.5) * b.o.w * 0.5, y = b.y + (rnd() - 0.5) * b.o.d * 0.4; if (inPoly(b.rings[0], x, y)) plant.push({ x, y, z: b.h - 0.3, a: b.a, s: [2.5 + rnd() * 3, 1.8 + rnd() * 1.4, 2.2 + rnd() * 1.6] }); } }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pave.p, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(pave.u, 2)); pg.setIndex(pave.i); pg.computeVertexNormals(); const pt = T.paving().clone(); pt.needsUpdate = true; pt.repeat.set(1, 1); const pmesh = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: pt, color: 0xbdbab2, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -0.6, polygonOffsetUnits: -1 })); pmesh.receiveShadow = true; pmesh.userData = { cell: 420, far: 750 }; this.group.add(pmesh);
    this.lodD = []; const gm = new THREE.MeshStandardMaterial({ color: 0xb9bcbe, roughness: 0.6, metalness: 0.2 }), set2 = (im, i, t) => { q.setFromAxisAngle(Y, t.a); m4.compose(new THREE.Vector3(t.x, t.z || 0, -t.y), q, t.s ? new THREE.Vector3(...t.s) : new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m4); };
    const part = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    // entrance: steps, a steel door in a frame with a glazed leaf, side screens, a canopy with a fascia, a lamp and a bin
    const porchG = mergeGeometries([part(3.4, 0.15, 2.0, 0, 0.075, 0.1, 0x8d8b86), part(3.0, 0.08, 0.35, 0, 0.04, -1.05, 0x7b7974), part(3.6, 0.14, 2.2, 0, 2.78, 0.0, 0x3c4248), part(3.66, 0.26, 0.07, 0, 2.76, -1.1, 0x59626a), part(0.09, 2.6, 0.09, -1.62, 1.45, -0.95, 0x3c4248), part(0.09, 2.6, 0.09, 1.62, 1.45, -0.95, 0x3c4248),
      part(2.5, 2.55, 0.10, 0, 1.4, 0.88, 0x4a4f54), part(1.15, 2.15, 0.08, -0.45, 1.23, 0.82, 0x2b3036), part(0.75, 1.0, 0.03, -0.45, 1.6, 0.77, 0x7d97a6), part(0.85, 2.15, 0.06, 0.68, 1.23, 0.82, 0x6f8896), part(0.05, 0.5, 0.05, 0.02, 1.2, 0.76, 0xc9ced2), part(0.16, 0.24, 0.03, 1.3, 1.45, 0.81, 0xb4b9bd),
      part(0.05, 1.1, 1.5, -1.62, 0.72, -0.15, 0x8ea6b2), part(0.05, 1.1, 1.5, 1.62, 0.72, -0.15, 0x8ea6b2), part(0.34, 0.07, 0.34, 0, 2.67, 0.1, 0xfff4dc), part(0.32, 0.6, 0.32, 1.25, 0.45, -0.6, 0x3f5a48)]), porchM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
    tiled(this.group, porchG, porchM, porch, set2, { lod: 260, lodList: this.lodD, ts: 220 }); tiled(this.group, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), gm, plant, set2, { lod: 900, lodList: this.lodD });
  }
  buildTrees() {
    const spots = [];
    const ax = (t, o) => [AXIS.a[0] + AXIS.d[0] * t + AXIS.n[0] * o, AXIS.a[1] + AXIS.d[1] * t + AXIS.n[1] * o];
    for (let t = 90; t < 2920; t += 9) for (const o of [-56, -48, 48, 56]) { const p = ax(t, o); if (Math.hypot(p[0] - LM.baiterek.p[0], p[1] - LM.baiterek.p[1]) > 70 && Math.hypot(p[0] - EXTRA.kmg[0], p[1] - EXTRA.kmg[1]) > 50) spots.push(p); }
    for (const r of this.roads) { if (r.cls > 1) continue; const off = r.ped ? r.w / 2 + 2.5 : r.w / 2 + 4.5, step = r.ped ? 3 : 4; for (let i = 0; i < r.pts.length; i += step) for (const sd of [-1, 1]) { const p = r.pts[i]; const o = sd * off; const x = p.x - Math.sin(p.h) * o, y = p.y + Math.cos(p.h) * o; const c = this.clsAt(x, y); if (c === C.walk || (r.ped && (c === C.grass || c === C.park || c === C.plaza))) spots.push([x, y]); } }
    for (const r of this.roads) { if (!r.ped) continue; for (let i = 0; i < r.pts.length; i += 3) for (const sd of [-1, 1]) { const p = r.pts[i]; const o = sd * (r.w / 2 + 2.5); const x = p.x - Math.sin(p.h) * o, y = p.y + Math.cos(p.h) * o; const c = this.clsAt(x, y); if (c === C.grass || c === C.park) spots.push([x, y]); } }
    for (const [px, py] of OSM.parks) for (let k = 0; k < 26; k++) { const a = rnd() * 6.28, rr = Math.sqrt(rnd()) * 70; const x = px + Math.cos(a) * rr, y = py + Math.sin(a) * rr; if (this.clsAt(x, y) === C.park) spots.push([x, y]); }
    for (const poly of PARKS) { const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); for (let k = 0; k < (x1 - x0) * (y1 - y0) / 700; k++) { const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0); if (this.clsAt(x, y) === C.park) spots.push([x, y]); } }
    // keep every trunk and crown off the carriageway: the trunk cell must be walk / grass / park / plaza and no road or water within the crown radius
    const okCls = new Set([C.walk, C.grass, C.park, C.plaza]);
    const ws = this.washSt, clear = ([x, y]) => { if (this.occAt(x, y) || this.occAt(x + 2.5, y) || this.occAt(x - 2.5, y) || this.occAt(x, y + 2.5) || this.occAt(x, y - 2.5)) return false; if (ws && Math.hypot(x - ws.x, y - ws.y) < 17) return false; if (this.district.paths(x, y) || this.hard.has(Math.floor((BOUNDS.y1 - y) / PX) * this.W + Math.floor((x - BOUNDS.x0) / PX)) || this.contact(x, y, 1.2)) return false; if (!okCls.has(this.clsAt(x, y))) return false; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; for (const r of [1.6, 3.0]) { const c = this.clsAt(x + Math.cos(a) * r, y + Math.sin(a) * r); if (c === C.road || c === C.water) return false; } } return true; };
    // yards: a few trees by every house
    for (const b of this.houses) if (b.k !== 6 && b.lo < 1 && (b.k !== 1 || rnd() < 0.5) && b.A > 100) this.boxes.push(b.o);
    const yard = []; for (const b of this.boxes) { const c = Math.cos(b.a), s = Math.sin(b.a), n = 2 + Math.floor(rnd() * 4); for (let k = 0; k < n; k++) { const sd = rnd() < 0.5 ? -1 : 1, end = rnd() < 0.3, u = end ? sd * (b.w / 2 + 6 + rnd() * 2) : (rnd() - 0.5) * b.w, v = end ? (rnd() - 0.5) * b.d : sd * (b.d / 2 + (b.glassy ? 8 : 6) + rnd() * 3); yard.push([b.x + u * c - v * s, b.y + u * s + v * c]); } }
    const before = spots.length; for (let i = spots.length - 1; i >= 0; i--) if (!clear(spots[i])) spots.splice(i, 1); this.treesRejected = before - spots.length;
    for (let i = yard.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [yard[i], yard[j]] = [yard[j], yard[i]]; } spots.length = Math.min(spots.length, 9000); for (const q of this.district.trees) if (clear(q)) spots.push(q); for (const q of this.mapTrees()) if (spots.length < 34000 && clear(q)) spots.push(q); for (const q of yard) if (spots.length < 46000 && this.clsAt(q[0], q[1]) === C.grass && clear(q)) spots.push(q);
    const N = spots.length, items = spots.map(([x, y, grove]) => ({ x, y, grove, s: 0.8 + rnd() * 0.6, sy: 0.9 + rnd() * 0.4, a: rnd() * 6.28, h: 0.24 + rnd() * 0.06, sat: 0.38 + rnd() * 0.2, l: 0.24 + rnd() * 0.1 }));
const crownMat = new THREE.MeshStandardMaterial({ map: ST.leafTexture(rnd), alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true, roughness: 0.88, envMapIntensity: 0.35 }); crownMat.userData.time = { value: 0 }; crownMat.defines = Object.assign(crownMat.defines || {}, { WX_TREE: '' });
    crownMat.onBeforeCompile = sh => { sh.uniforms.uTime = crownMat.userData.time; sh.vertexShader = 'uniform float uTime; varying float vTr;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vTr = fract(instanceMatrix[3][0] * 0.371 + instanceMatrix[3][2] * 0.593);
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]); float sw = sin(uTime * 1.3 + ip.x * 0.11 + ip.z * 0.07) * 0.05 * max(position.y - 2.5, 0.0) + sin(uTime * 3.7 + position.x * 3.0 + ip.x) * 0.02 * max(position.y - 3.0, 0.0);
      transformed.x += sw; transformed.z += sw * 0.6;`); };
    this.crownMat = crownMat; this.leafMap = crownMat.map; this.twigMap = ST.twigTexture(rnd); this.setSeason(this.seasonId || 'summer'); const firMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.25 });
    const m4 = new THREE.Matrix4(), col = new THREE.Color(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    const set = (im, i, t) => { q.setFromAxisAngle(Y, t.a); m4.compose(new THREE.Vector3(t.x, 0, -t.y), q, new THREE.Vector3(t.s, t.s * t.sy, t.s)); im.setMatrixAt(i, m4); };
    items.forEach(t => { const k = Math.sin(t.x * 0.013) + Math.sin(t.y * 0.017) + rnd() * 0.9; t.kind = t.grove !== undefined ? [0, 2, 1, 0, 2, 1, 1][t.grove % 7] : k > 1.35 ? 2 : k > 0.2 ? 1 : 0; });   // species come in stretches, like real street planting
    this.lod = []; const kinds = [ST.treeGeometry(rnd, { h: 7.2, r: 1.9, ry: 2.3 }), ST.treeGeometry(rnd, { h: 8.6, r: 1.35, ry: 3.1, cards: 24, size: 2.0 }), ST.spruceGeometry()];
    // near trees in full, far ones as a few big cards: each tree switches by itself at 150 m, in the vertex shader
    this.eye = { value: new THREE.Vector3() }; this.treeR = { value: 150 }; const half = (m, far) => { const c = far ? m.clone() : m, prev = m.onBeforeCompile; if (far) { c.userData = { time: m.userData.time }; c.defines = Object.assign({}, m.defines); } const eye = this.eye, tr = this.treeR;
      c.onBeforeCompile = sh => { prev?.call(c, sh); sh.uniforms.uEye = eye; sh.uniforms.uTreeR = tr; sh.vertexShader = 'uniform vec3 uEye;\nuniform float uTreeR;\n' + sh.vertexShader.replace('#include <project_vertex>', `if (${far ? 'distance(instanceMatrix[3].xz, uEye.xz) < uTreeR' : 'distance(instanceMatrix[3].xz, uEye.xz) >= uTreeR'}) transformed = vec3(0.0);\n#include <project_vertex>`); }; c.customProgramCacheKey = () => (m === firMat ? 'fir' : 'crown') + far; return c; };
    const farCrown = half(crownMat, true), farFir = half(firMat, true); half(crownMat, false); half(firMat, false); this.crownFar = farCrown; this.setSeason(this.seasonId);
    const paint = (im, i, t) => { set(im, i, t); const v = 0.85 + t.l * 0.6; im.setColorAt(i, col.setRGB(v * (0.92 + t.sat * 0.25), v, v * 0.95)); }, farG = [ST.treeGeometry(rnd, { h: 7.2, r: 1.5, ry: 2.0, cards: 7, size: 3.7 }), ST.treeGeometry(rnd, { h: 8.6, r: 1.0, ry: 2.8, cards: 8, size: 3.1 }), ST.spruceGeometry(true)];
    kinds.forEach((g, k) => { const L = items.filter(t => t.kind === k); tiled(this.group, g, k === 2 ? firMat : crownMat, L, paint, { lod: 150, lodList: this.lodN = this.lodN || [], ts: 130 }); tiled(this.group, farG[k], k === 2 ? farFir : farCrown, L, paint, { shadow: false, lod: 850, lodList: this.lod, ts: 420 }); });
    items.forEach(t => this.addCollider({ t: 'c', x: t.x, y: t.y, r: 0.35 }));
    this.treeCount = N;
  }
  // trees that are on the map: single ones, rows and groves
  mapTrees() { const o = treeNodes(); for (const l of polys('rows')) for (const p of resample(l, 7)) o.push([p.x, p.y]); for (const P of this.woods) { let A = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); const n = Math.min(260, Math.abs(A) / 2 / 75); for (let k = 0, g = 0; k < n && g < n * 6; g++) { const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0); if (inPoly(P, x, y)) { o.push([x, y]); k++; } } } return o; }
  setSeason(id) { this.seasonId = id; const m = this.crownMat; if (!m) return; const w = id === 'winter'; for (const c of [m, this.crownFar]) if (c) { c.map = w ? this.twigMap : this.leafMap; c.alphaTest = w ? 0.30 : 0.42; } }
  buildLamps() {
    const spots = [];
    for (const r of this.roads) { if (r.ped || r.cls > 1) continue; for (let i = 5; i < r.pts.length; i += 10) for (const sd of (r.one ? [-1] : [-1, 1])) { const p = r.pts[i]; const o = sd * (r.w / 2 + 1.2); const lx = p.x - Math.sin(p.h) * o, ly = p.y + Math.cos(p.h) * o; if (Math.hypot(lx - LM.arch.p[0], ly - LM.arch.p[1]) < 30 || this.clsAt(lx, ly) === C.road || (this.washSt && Math.hypot(lx - this.washSt.x, ly - this.washSt.y) < 18)) continue; spots.push([lx, ly, p.h + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)]); } }
    const N = spots.length, items = spots.map(([x, y, a]) => ({ x, y, a }));
    const poleM = new THREE.MeshStandardMaterial({ color: 0x7c858d, metalness: 0.6, roughness: 0.4 });
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0xffd49a, emissiveIntensity: 0, roughness: 0.4 });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    const set = (im, i, t) => { q.setFromAxisAngle(Y, t.a); m4.compose(new THREE.Vector3(t.x, 0, -t.y), q, one); im.setMatrixAt(i, m4); };
    const poleG = mergeGeometries([new THREE.CylinderGeometry(0.08, 0.13, 10, 6).translate(0, 5, 0).toNonIndexed(), new THREE.BoxGeometry(2.6, 0.12, 0.12).translate(1.3, 9.9, 0).toNonIndexed()], false);
    tiled(this.group, poleG, poleM, items, set, { receive: false, lod: 1100, lodList: this.lod });
    tiled(this.group, new THREE.BoxGeometry(0.9, 0.18, 0.4).translate(2.5, 9.8, 0), this.lampMat, items, set, { shadow: false, receive: false, lod: 2500, lodList: this.lod });
    items.forEach(t => this.addCollider({ t: 'c', x: t.x, y: t.y, r: 0.2 }));
    const pc = document.createElement('canvas'); pc.width = pc.height = 128; const pg = pc.getContext('2d'); const gr = pg.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 16; i++) { const t = i / 16, v = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * t), 1.35); gr.addColorStop(t, `rgba(255,232,200,${v})`); } pg.fillStyle = '#000'; pg.fillRect(0, 0, 128, 128); pg.fillStyle = gr; pg.fillRect(0, 0, 128, 128);
    this.poolMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), color: new THREE.Color(5, 5, 5), transparent: true, opacity: 1, fog: false, toneMapped: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });   // brightens the asphalt itself (texture and markings stay visible) instead of painting a flat patch over it
    this.poolMat.map.colorSpace = THREE.SRGBColorSpace; this.poolMat.visible = false; this.pools = [];
    tiled(this.group, new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2).translate(3.2, 0.08, 0), this.poolMat, items, set, { shadow: false, receive: false, lod: 900, lodList: this.lod });
    this.lampCount = N;
  }
  buildMalls() {
    // real footprints of malls, the House of Ministries, the National Museum and stations from OSM, with name signs
    const wallTex = T.blueGlass().clone(); wallTex.needsUpdate = true;
    const glass = new THREE.MeshStandardMaterial({ map: wallTex, metalness: 0.8, roughness: 0.14 }), stone = new THREE.MeshStandardMaterial({ map: T.stone(1, 1), roughness: 0.7 });
    const wallG = [], roofG = [];
    for (const m of OSM.malls) {
      const name = OSM.names[m[0]] || '', pts = pairs(m.slice(3)), own = name === 'Mega Silk Way';
      const gov = /Министрлік|Мұражай|Театр/.test(name); if (gov && pts[0][1] < ZONE_Y) continue; const h = gov ? 34 : m[1] === 'station' ? 18 : 16 + (m[2] > 30000 ? 10 : 4);
      const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
      const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
      { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const hor = Math.abs(n.getY(i)) > 0.5; uv.setXY(i, hor ? p.getX(i) / 20 : (Math.abs(n.getX(i)) > Math.abs(n.getZ(i)) ? p.getZ(i) : p.getX(i)) / 8, hor ? p.getZ(i) / 20 : p.getY(i) / 8); } }
      if (!own) (gov ? roofG : wallG).push(g);
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.addCollider({ t: 's', ax: a[0], ay: a[1], bx: b[0], by: b[1], r: 0.4 }); }
      // sign on the longest wall
      if (name && !gov && !own) {
        let bi = 0, bl = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl) { bl = l; bi = i; } }
        const a = pts[bi], b = pts[(bi + 1) % pts.length], cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        // outward normal (polygon may be either winding)
        let nx = Math.sin(ang), ny = -Math.cos(ang); const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length; if ((cx - mx) * nx + (cy - my) * ny < 0) { nx = -nx; ny = -ny; }
        const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const gg = c.getContext('2d'); gg.font = 'bold 110px Montserrat, Arial, sans-serif'; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillStyle = '#ffffff'; gg.fillText(name.replace(/"/g, ''), 512, 84);
        const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
        const sw = Math.min(bl * 0.7, 46), sm = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 160 / 1024), new THREE.MeshStandardMaterial({ map: tex, transparent: true, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.4, depthWrite: false }));
        sm.position.set(cx + nx * 0.25, h - 4, -(cy + ny * 0.25)); sm.rotation.y = Math.atan2(nx, -ny); this.group.add(sm); (this.signs = this.signs || []).push(sm.material);
      }
      for (const p of pts) { const i = Math.floor((p[0] - BOUNDS.x0) / PX), j = Math.floor((BOUNDS.y1 - p[1]) / PX); if (i >= 0 && j >= 0 && i < this.W && j < this.H) this.occ[j * this.W + i] = 1; }
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); this.exclude.push([[(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 8, pts]);
    }
    this.addMerged(wallG, glass, { cast: true }); this.addMerged(roofG, stone, { cast: true });
  }
  buildStreet() {
    const kp = [], ki = [], zeb = { p: [], u: [], i: [] }, sig = [], stops = [], blocked = (x, y) => { const c = this.clsAt(x, y); return c === C.road || c === C.water; };
    for (const r of this.roads) {
      if (r.ped) continue;
      for (const sd of [-1, 1]) { let prev = null; r.pts.forEach(p => {   // kerb stones along the free edges
        const nx = -Math.sin(p.h) * sd, ny = Math.cos(p.h) * sd, e = r.w / 2 + 0.05, ox = p.x + nx * (e + 2.6), oy = p.y + ny * (e + 2.6); if (blocked(ox, oy) || this.patchNear(p.x, p.y, r.w * 0.62 + 5) || this.yardNear(p.x + nx * e, p.y + ny * e)) { prev = null; return; }
        const n = kp.length / 3; for (const [o, y] of [[e, 0.03], [e + 0.02, 0.15], [e + 0.24, 0.15], [e + 0.26, 0.02]]) kp.push(p.x + nx * o, y, -(p.y + ny * o)); if (prev !== null) for (let k = 0; k < 3; k++) { const a = prev + k, b = n + k; if (sd > 0) ki.push(a, b, a + 1, b, b + 1, a + 1); else ki.push(a, a + 1, b, b, a + 1, b + 1); } prev = n; }); }
      if (r.cls > 1) continue; let inside = false, since = 99;
      r.pts.forEach((p, i) => { since++; const hit = this.patchNear(p.x, p.y, r.w * 0.6 + 6);
        for (const dir of [1, -1]) { const enter = dir > 0 ? hit && !inside : !hit && inside; if (!enter || (r.one && dir < 0) || (dir > 0 && since < 6)) continue; const o = r.pts[Math.max(0, Math.min(r.pts.length - 1, i - (dir > 0 ? 2 : -1)))], h = o.h, sx = Math.cos(h), sy = Math.sin(h), nx = -sy, ny = sx;
          const n = zeb.p.length / 3, W = r.w / 2 - 0.4; for (const [u, v] of [[-1.9, -W], [1.9, -W], [1.9, W], [-1.9, W]]) { zeb.p.push(o.x + sx * u + nx * v, 0.066, -(o.y + sy * u + ny * v)); zeb.u.push((v + W) / 1.1, u > 0 ? 1 : 0); } zeb.i.push(n, n + 1, n + 2, n, n + 2, n + 3);
          const sd = -dir, e = r.w / 2 + 1.0, x = o.x + nx * sd * e - sx * dir * 2.6, y = o.y + ny * sd * e - sy * dir * 2.6; if (!blocked(x, y)) sig.push({ x, y, a: h + (dir > 0 ? 0 : Math.PI), g: Math.abs(Math.cos(h)) > 0.7 ? 0 : 1 }); since = 0; }
        inside = hit; if (i % 95 === 60 && !hit && r.pts.length > 100) { const sd = -1, e = r.w / 2 + 3.0, x = p.x - Math.sin(p.h) * sd * e, y = p.y + Math.cos(p.h) * sd * e; if (!blocked(x, y) && !blocked(x + 3, y) && !blocked(x, y + 3)) stops.push({ x, y, a: p.h }); } });
    }
    const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3)); kg.setIndex(ki); kg.computeVertexNormals(); const km = new THREE.Mesh(kg, new THREE.MeshStandardMaterial({ color: 0x9a9995, roughness: 0.95, envMapIntensity: 0.3, side: THREE.DoubleSide, flatShading: true })); km.receiveShadow = true; km.userData = { cell: 300, far: 230 }; this.group.add(km); this.kerbs = km;
    const zg = new THREE.BufferGeometry(); zg.setAttribute('position', new THREE.Float32BufferAttribute(zeb.p, 3)); zg.setAttribute('uv', new THREE.Float32BufferAttribute(zeb.u, 2)); zg.setIndex(zeb.i); zg.computeVertexNormals(); const zm = new THREE.Mesh(zg, new THREE.MeshStandardMaterial({ map: ST.stripeTexture(), transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); zm.receiveShadow = true; zm.renderOrder = 1; zm.userData = { cell: 350, far: 450 }; this.group.add(zm);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), set = (im, i, t) => { q.setFromAxisAngle(Y, t.a); m4.compose(new THREE.Vector3(t.x, 0, -t.y), q, one); im.setMatrixAt(i, m4); };
    const steel = new THREE.MeshStandardMaterial({ color: 0x5b6268, metalness: 0.5, roughness: 0.45 }), pole = mergeGeometries([new THREE.CylinderGeometry(0.07, 0.09, 5.6, 8).translate(0, 2.8, 0).toNonIndexed(), new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6).rotateX(Math.PI / 2).translate(0, 5.5, -1.7).toNonIndexed(), new THREE.BoxGeometry(0.24, 1.02, 0.34).translate(0, 5.3, -3.2).toNonIndexed(), new THREE.BoxGeometry(0.24, 1.02, 0.34).translate(0, 3.0, -0.22).toNonIndexed()]);   // arm reaches over the road; lamps face the oncoming driver
    tiled(this.group, pole, steel, sig, set, { lod: 420, lodList: this.lodD }); this.sigM = [];
    for (const g of [0, 1]) for (const [k, c, dy] of [['r', 0xff2a1c, 0.32], ['y', 0xffb01c, 0], ['g', 0x1fff6a, -0.32]]) { const m = new THREE.MeshStandardMaterial({ color: 0x15171a, emissive: c, emissiveIntensity: 0, roughness: 0.4 }); this.sigM.push([g, k, m]); tiled(this.group, mergeGeometries([new THREE.CircleGeometry(0.115, 14).rotateY(-Math.PI / 2).translate(-0.125, 5.3 + dy, -3.2), new THREE.CircleGeometry(0.115, 14).rotateY(-Math.PI / 2).translate(-0.125, 3.0 + dy, -0.22)]), m, sig.filter(t => t.g === g), set, { shadow: false, receive: false, lod: 420, lodList: this.lodD }); }
    this.sigList = sig; sig.forEach(t => this.addCollider({ t: 'c', x: t.x, y: t.y, r: 0.15 }));
    const gls = new THREE.MeshStandardMaterial({ color: 0x9fb8c6, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide }), sh = mergeGeometries([new THREE.BoxGeometry(5.2, 0.12, 1.9).translate(0, 2.55, 0.2), new THREE.BoxGeometry(0.09, 2.5, 0.09).translate(-2.45, 1.25, 1.0), new THREE.BoxGeometry(0.09, 2.5, 0.09).translate(2.45, 1.25, 1.0), new THREE.BoxGeometry(0.09, 2.5, 0.09).translate(-2.45, 1.25, -0.5), new THREE.BoxGeometry(0.09, 2.5, 0.09).translate(2.45, 1.25, -0.5), new THREE.BoxGeometry(3.4, 0.08, 0.42).translate(-0.3, 0.48, 0.7), new THREE.BoxGeometry(0.07, 0.45, 0.35).translate(-1.7, 0.22, 0.7), new THREE.BoxGeometry(0.07, 0.45, 0.35).translate(1.1, 0.22, 0.7), new THREE.CylinderGeometry(0.04, 0.04, 3.0, 6).translate(3.4, 1.5, -0.6), new THREE.BoxGeometry(0.06, 0.6, 0.6).translate(3.4, 2.9, -0.6)]);
    tiled(this.group, sh, new THREE.MeshStandardMaterial({ color: 0x2f6fa8, roughness: 0.45, metalness: 0.3 }), stops, set, { lod: 420, lodList: this.lodD }); tiled(this.group, mergeGeometries([new THREE.PlaneGeometry(4.9, 2.1).translate(0, 1.4, 1.0), new THREE.PlaneGeometry(1.4, 2.1).rotateY(Math.PI / 2).translate(-2.45, 1.4, 0.25)]), gls, stops, set, { shadow: false, lod: 300, lodList: this.lodD });
    stops.forEach(t => this.addCollider({ t: 'b', x: t.x - Math.sin(t.a) * -0.9, y: t.y + Math.cos(t.a) * -0.9, hx: 2.5, hz: 0.25, a: t.a })); this.streetStat = { signals: sig.length, stops: stops.length, crossings: zeb.i.length / 6 };
  }
  buildParkedCars() {
    // parked cars along the kerb of two-way side streets
    const items = [];
    for (const r of this.roads) {
      if (r.ped || r.one || r.cls < 1) continue;
      for (let i = 6; i < r.pts.length - 6; i += 2) for (const sd of [-1, 1]) {
        if (rnd() > 0.28) continue; const p = r.pts[i]; const o = sd * (r.w / 2 - 1.2); const x = p.x - Math.sin(p.h) * o, y = p.y + Math.cos(p.h) * o;
        const ahead = this.clsAt(x + Math.cos(p.h) * 14, y + Math.sin(p.h) * 14), behind = this.clsAt(x - Math.cos(p.h) * 14, y - Math.sin(p.h) * 14);
        if (this.patchNear(x, y, 28)) continue;
        items.push({ x, y, a: p.h + (sd > 0 ? Math.PI : 0), c: [0xd9dde2, 0x1b1d22, 0x6d7278, 0xf2f2f0, 0x7a1a1a, 0x22344f, 0xb8b2a4, 0x3d4a3a][Math.floor(rnd() * 8)] });
      }
      if (items.length > 1400) break;
    }
    for (const q of this.district.parks) if (!this.onStreet(q.p[0], q.p[1], 1)) items.push({ x: q.p[0], y: q.p[1], a: q.a, c: [0xd9dde2, 0x1b1d22, 0x6d7278, 0xf2f2f0, 0x7a1a1a, 0x22344f, 0xb8b2a4][Math.floor(rnd() * 7)] });
    const carG = ST.parkedCarGeometry();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.45, roughness: 0.32 });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
    tiled(this.group, carG, mat, items, (im, i, t) => { q.setFromAxisAngle(Y, t.a); m4.compose(new THREE.Vector3(t.x, 0, -t.y), q, one); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHex(t.c)); }, { lod: 700, lodList: this.lod, ts: 170 });
    { const J = clusterIndex(carG.attributes.position, carG.attributes.normal, carG.index ? carG.index.array : Uint32Array.from({ length: carG.attributes.position.count }, (_, i) => i), 0, carG.index ? carG.index.count : carG.attributes.position.count, 0.24), h = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(carG.attributes)) h.setAttribute(k, a); h.setIndex(J); h.boundingSphere = carG.boundingSphere; this.parked = { near: carG, far: h, list: this.lod.filter(l => l.m.material === mat) }; }
    for (const t of items) this.addCollider({ t: 'b', x: t.x, y: t.y, hx: 2.3, hz: 0.9, a: t.a });
    this.parkedCount = items.length;
  }
  addPatch(z) { const k = this.key(z[0], z[1], 40); (this.pg.get(k) || this.pg.set(k, []).get(k)).push(z); }
  patchNear(x, y, r) { if (!this.pg) return false; const n = Math.ceil(r / 40); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const p of this.pg.get(this.key(x + a * 40, y + b * 40, 40)) || []) if (Math.hypot(p[0] - x, p[1] - y) < r) return true; return false; }
  nameAt(x, y) {
    let best = null, bd = 900; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of this.rgrid.get((Math.floor(x / 50) + a) * 100000 + Math.floor(y / 50) + b) || []) { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = q; } }
    return best ? this.roads[best.ri].name : '';
  }
  // ---------------------------------------------------------------- minimap
  buildMinimapCanvas() {
    const S = 0.12, c = document.createElement('canvas'); c.width = Math.round(this.W * PX * S); c.height = Math.round(this.H * PX * S); const g = c.getContext('2d');
    const img = g.createImageData(c.width, c.height);
    const colr = { 40: [44, 52, 40, 200], 70: [52, 84, 46, 220], 100: [150, 148, 140, 230], 130: [110, 112, 112, 230], 160: [236, 236, 236, 255], 220: [54, 108, 160, 255] };
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const x = BOUNDS.x0 + i / S, y = BOUNDS.y1 - j / S; const cc = colr[this.clsAt(x, y)]; const k = (j * c.width + i) * 4; img.data[k] = cc[0]; img.data[k + 1] = cc[1]; img.data[k + 2] = cc[2]; img.data[k + 3] = cc[3]; }
    g.putImageData(img, 0, 0); this.mm = { c, S };
  }
  drawMinimap(g, ents, size, next) {
    const P = ents[0].car, span = 1300, sc = size / span, { c, S } = this.mm;
    g.save(); g.clearRect(0, 0, size, size); g.beginPath(); g.roundRect?.(0, 0, size, size, 12); g.clip();
    const sx = (P.x - span / 2 - BOUNDS.x0) * S, sy = (BOUNDS.y1 - P.y - span / 2) * S;
    g.drawImage(c, sx, sy, span * S, span * S, 0, 0, size, size);
    const tf = (x, y) => [(x - P.x) * sc + size / 2, -(y - P.y) * sc + size / 2];
    for (const [id, l] of Object.entries(LM)) { const [x, y] = tf(...l.p); if (x < -10 || y < -10 || x > size + 10 || y > size + 10) continue; g.fillStyle = id === next ? '#ffb020' : '#f2d27a'; g.beginPath(); g.arc(x, y, id === next ? 5 : 3.2, 0, 7); g.fill(); }
    if (next) { const p = LM[next].p; const dx = p[0] - P.x, dy = p[1] - P.y, d = Math.hypot(dx, dy); if (d > span / 2) { const a = Math.atan2(-dy, dx); g.fillStyle = '#ffb020'; g.save(); g.translate(size / 2 + Math.cos(a) * (size / 2 - 9), size / 2 + Math.sin(a) * (size / 2 - 9)); g.rotate(a); g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -5); g.lineTo(-5, 5); g.fill(); g.restore(); } }
    g.translate(size / 2, size / 2); g.rotate(-P.yaw); g.fillStyle = '#e3262f'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(8, 0); g.lineTo(-6, -5.5); g.lineTo(-3, 0); g.lineTo(-6, 5.5); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  buildMarker() {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 400, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    m.position.y = 200; m.visible = false; this.marker = m; this.group.add(m);
  }
  setMarker(id) { if (!id) { this.marker.visible = false; return; } const p = LM[id].p; this.marker.position.set(p[0], 200, -p[1]); this.marker.visible = true; }
  // ---------------------------------------------------------------- colliders
  addCollider(c) {
    let x0, x1, y0, y1;
    if (c.t === 'c') { x0 = c.x - c.r; x1 = c.x + c.r; y0 = c.y - c.r; y1 = c.y + c.r; }
    else if (c.t === 'b') { const R = Math.hypot(c.hx, c.hz); x0 = c.x - R; x1 = c.x + R; y0 = c.y - R; y1 = c.y + R; }
    else { x0 = Math.min(c.ax, c.bx) - c.r; x1 = Math.max(c.ax, c.bx) + c.r; y0 = Math.min(c.ay, c.by) - c.r; y1 = Math.max(c.ay, c.by) + c.r; }
    const S = this.CELL; for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++) for (let j = Math.floor(y0 / S); j <= Math.floor(y1 / S); j++) { const k = i * 100000 + j; (this.cgrid.get(k) || this.cgrid.set(k, []).get(k)).push(c); }
    this.colliders.push(c);
  }
  // push a circle (x,y,R) out of static geometry: returns [nx, ny, depth] of the deepest contact or null
  contact(x, y, R) {
    const list = this.cgrid.get(Math.floor(x / this.CELL) * 100000 + Math.floor(y / this.CELL)); if (!list) return null;
    let best = null;
    for (const c of list) {
      let nx, ny, pen;
      if (c.t === 'c') { const dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy); pen = c.r + R - d; if (pen <= 0) continue; nx = d > 1e-6 ? dx / d : 1; ny = d > 1e-6 ? dy / d : 0; }
      else if (c.t === 'b') {
        const ca = Math.cos(c.a), sa = Math.sin(c.a), dx = x - c.x, dy = y - c.y; const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
        const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qy = Math.max(-c.hz, Math.min(c.hz, ly));
        if (qx === lx && qy === ly) { const ox = c.hx - Math.abs(lx), oy = c.hz - Math.abs(ly); let mx, my; if (ox < oy) { mx = Math.sign(lx) || 1; my = 0; pen = ox + R; } else { mx = 0; my = Math.sign(ly) || 1; pen = oy + R; } nx = mx * ca - my * sa; ny = mx * sa + my * ca; }
        else { const ex = lx - qx, ey = ly - qy, d = Math.hypot(ex, ey); pen = R - d; if (pen <= 0) continue; const mx = ex / d, my = ey / d; nx = mx * ca - my * sa; ny = mx * sa + my * ca; }
      } else { const [d, cx, cy] = segDist(x, y, c.ax, c.ay, c.bx, c.by); pen = c.r + R - d; if (pen <= 0) continue; nx = d > 1e-6 ? (x - cx) / d : 1; ny = d > 1e-6 ? (y - cy) / d : 0; }
      if (!best || pen > best[2]) best = [nx, ny, pen];
    }
    return best;
  }
  // ---------------------------------------------------------------- game interface
  nearest(x, y) { return { i: 0, lat: 0, s: 0, p: { x, y, h: 0 } }; }
  surfaceMu() { return 1; }
  nearestRoad(x, y) {
    let best = null, bd = Infinity;
    for (let rad = 0; rad < 6 && !best; rad++) for (let a = -rad; a <= rad; a++) for (let b = -rad; b <= rad; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== rad) continue; for (const q of this.rgrid.get((Math.floor(x / 50) + a) * 100000 + Math.floor(y / 50) + b) || []) { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = q; } } }
    return best || this.roadPts[0];
  }
  respawnPose(x, y, yaw) {
    const q = this.nearestRoad(x, y); const r = this.roads[q.ri];
    let h = q.h, flip = false; if (!r.one && Math.cos(h - yaw) < 0) { h += Math.PI; flip = true; }
    // right-hand traffic: rightmost lane (one-way: right lane of the carriageway, two-way: right half)
    const off = r.one ? (r.w / 2 - 2.3) : Math.min(r.w / 2 - 2.3, (r.lanes / 2 - 0.5) * 3.5 + 0.5);
    return { x: q.x + Math.sin(h) * off, y: q.y - Math.cos(h) * off, yaw: h };
  }
  startPose(slot = 0) {
    // southbound of the arch on Mangilik El, heading north: the arch ahead, Baiterek on the horizon
    const A = LM.arch.p; let best = null, bd = Infinity;
    for (const q of this.roadPts) { const r = this.roads[q.ri]; if (!/Мәңгілік/.test(r.name) || !r.one) continue; const dx = A[0] - q.x, dy = A[1] - q.y, d = Math.hypot(dx, dy); if (d < 380 || d > 520) continue; if ((Math.cos(q.h) * dx + Math.sin(q.h) * dy) / d < 0.9) continue; if (d < bd) { bd = d; best = q; } }
    if (!best) best = this.roadPts[0];
    const r = this.roads[best.ri], off = r.w / 2 - 2.3 - slot * 3.5; return { x: best.x + Math.sin(best.h) * off, y: best.y - Math.cos(best.h) * off, yaw: best.h };
  }
  setNight(n) {
    this.night = n;
    if (this.facade) this.facade.userData.night.value = n ? 1 : 0;
    if (this.lampMat) this.lampMat.emissiveIntensity = n ? 4.5 : 0;
    if (this.poolMat) { this.poolMat.visible = n; } this.district?.setNight(n);
    if (this.jetMat) this.jetMat.emissiveIntensity = n ? 1.2 : 0;
    for (const m of this.signs || []) m.emissiveIntensity = n ? 2.2 : 0.4;
    const M = landmarkMaterials();
    const glow = { goldGlass: 1.3, etfe: 0.85, sphere: 2.2, stained: 1.8, nightGlowWhite: 4, steelWhite: 0.22, akordaWall: 0.22, pyrStone: 0.12, marble: 0.16, white: 0.16, mosqueWall: 0.14, drum: 0.2, mosqueDome: 0.18, stone: 0.16, stoneFine: 0.16, inscription: 0.3 };
    for (const [k, v] of Object.entries(glow)) { const m = M[k]; if (!m) continue; if (!m.userData.emSet) { if (!['goldGlass', 'etfe', 'sphere', 'stained', 'nightGlowWhite', 'steelWhite', 'akordaWall', 'pyrStone'].includes(k)) { m.emissive = new THREE.Color(0xfff1dc); if (m.map) m.emissiveMap = m.map; } m.userData.emSet = true; m.needsUpdate = true; } m.emissiveIntensity = n ? v : (k === 'stained' ? 0.15 : 0); }
  }
  update(s, car) {
    const t = (performance.now() - this.t0) / 1000;
    if (this.eye) this.eye.value.set(car ? car.x : 0, 0, car ? -car.y : 0); if (car) this.cullFar(car);
    if (this.water) this.water.userData.time.value = t;
    if (this.crownMat) this.crownMat.userData.time.value = t; if (this.facade) this.facade.userData.time.value = t;
    if (this.district) this.district.update(t);
    if (this.sigM) { const c = t % 44, st = [c < 18 ? 'g' : c < 21 ? 'y' : 'r', c < 22 ? 'r' : c < 40 ? 'g' : c < 43 ? 'y' : 'r']; for (const [g, k, m] of this.sigM) m.emissiveIntensity = st[g] === k ? (this.night ? 2.2 : 3.2) : 0; }
    if (this.marker.visible) this.marker.material.opacity = 0.16 + Math.sin(t * 3) * 0.06;
  }
  dispose() { this.scene.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
}
