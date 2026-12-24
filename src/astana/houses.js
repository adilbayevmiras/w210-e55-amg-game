// The real houses of central Astana: OpenStreetMap outlines (see tools/osm_city2.py) raised to their storeys. Every wall is one flat piece that the
// facade shader fills with windows, balconies and shops; roofs, parapets and house numbers of storeys follow the outline.
import * as THREE from 'three';
import { OSM2 } from './osm2.js';
const V2 = THREE.Vector2;
const rows = s => s ? s.split(';').map(r => r.split(',').map(Number)) : [];
const path = (r, k, n) => { const p = []; let x = 0, y = 0; for (let i = 0; i < n; i++) { x += r[k++]; y += r[k++]; p.push([x / 2, y / 2]); } return p; };
export const polys = key => rows(OSM2[key]).map(r => path(r, 0, r.length / 2));
export const lines = key => rows(OSM2[key]).map(r => ({ w: r[0] / 2, p: path(r, 1, (r.length - 1) / 2) }));
export const streets = () => rows(OSM2.roads).map(r => { const p = path(r, 5, (r.length - 5) / 2); return { cls: r[0], lanes: r[1], one: r[2], name: OSM2.names[r[3]] || '', p }; });
export const treeNodes = () => { const t = OSM2.trees.split(',').map(Number), o = []; for (let i = 0; i < t.length; i += 2) o.push([t[i], t[i + 1]]); return o; };
export const SHAPE_AT = OSM2.shapes, ZONE_Y = OSM2.zy;
export const inPoly = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
export function readHouses() {
  const L = rows(OSM2.houses).map(r => {
    const b = { k: r[0], h: r[1] / 10, lo: r[2] / 10, lv: r[3], col: r[4], roof: r[5], rings: [] }; let i = 7; for (let n = 0; n < r[6]; n++) { const c = r[i++]; b.rings.push(path(r, i, c)); i += c * 2; }
    const P = b.rings[0]; let A = 0, cx = 0, cy = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const q = P[j][0] * P[i][1] - P[i][0] * P[j][1]; A += q; cx += (P[i][0] + P[j][0]) * q; cy += (P[i][1] + P[j][1]) * q; } b.A = A / 2; b.x = cx / 3 / A; b.y = cy / 3 / A;
    let best = 0; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > best) { best = l; b.a = Math.atan2(c[1] - a[1], c[0] - a[0]); } }
    const c = Math.cos(b.a), s = Math.sin(b.a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, y] of P) { const u = x * c + y * s, v = -x * s + y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2; b.o = { x: u * c - v * s, y: u * s + v * c, w: u1 - u0, d: v1 - v0, a: b.a }; return b;
  }); for (const [i, n] of OSM2.hn) if (L[i]) L[i].name = n; return L;
}
const PAL = { R: [0xe4dccb, 0xd9d2c4, 0xe9e4d8, 0xd9c9a4, 0xcdb592, 0xc49a84, 0xb9bfc4, 0xe0d2b4, 0xd3c0a0, 0xece9e2], B: [0xa5796a, 0x96695a, 0xb59377, 0x86604f], H: [0xe6ddc9, 0xd8c7a6, 0xc9a183, 0xb98e70, 0xefe9dc, 0xcfd2cd, 0xdcc59a], O: [0x6f8fa6, 0x6a8f99, 0x8ba0ad, 0x5d7f99, 0x7e9c9a, 0x50667a], P: [0xe4dccb, 0xdccfb6, 0xe8e5de, 0xd8d3c6], S: [0xc9ced2, 0xb9c3cb, 0xd8d5cc, 0xa9b3bb], I: [0xb7b6b0, 0xa9a89f, 0x9fa7ad, 0xc4bda9] };
const ROOF = [0x7c3f34, 0x6b4a3a, 0x5a6b5a, 0x46586b, 0x8a4a38, 0x55524e, 0x7a6a58];
// parts for the caller: walls, riser (loggias), crown (parapets) as instances, plus one roof mesh
export function raise(list, rnd) {
  const pick = L => L[Math.floor(rnd() * L.length)], wall = [], riser = [], crown = [], hood = { p: [], n: [], c: [], i: [] }, C = new THREE.Color();
  const tri = (a, b, c, col) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, n = hood.p.length / 3; nx /= l; ny /= l; nz /= l; C.setHex(col); for (const q of [a, b, c]) { hood.p.push(q[0], q[1], q[2]); hood.n.push(nx, ny, nz); hood.c.push(C.r, C.g, C.b); } hood.i.push(n, n + 1, n + 2); };
  for (const b of list) {
    const kind = 'RHOPSIC'[b.k], seed = Math.floor(rnd() * 3200) / 32, h = b.h, low = h < 5.2 || kind === 'H' || kind === 'I';
    const brick = kind === 'R' && rnd() < 0.22, K = kind === 'O' ? (h > 45 ? pick([5, 6, 6, 7, 7]) : pick([4, 5, 6, 8])) : kind === 'P' ? pick([8, 9, 4, 8]) : kind === 'S' ? pick([4, 5, 6, 4]) : kind === 'I' ? 12 : kind === 'H' ? (rnd() < 0.3 ? 1 : 0) : brick ? 1 : pick([0, 0, 0, 2, 3, 3]);
    const col = b.col >= 0 ? b.col : pick(brick ? PAL.B : PAL[kind] || PAL.I), fh = Math.max(2.7, (h - b.lo) / Math.max(1, b.lv)), glassy = K > 4 && K < 8, ext = kind === 'C';
    b.K = K; b.fc = col;
    if (!ext) for (const R of b.rings) for (let i = 0; i < R.length; i++) {
      const p = R[i], q = R[(i + 1) % R.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); if (l < 0.25) continue; const a = Math.atan2(dy, dx), x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2, nx = dy / l, ny = -dx / l;
      wall.push({ x, y, a, w: l, h: h - b.lo, base: b.lo, col, st: [low ? -seed - 1 : seed, l < 1.9 ? 12 : K, K === 12 ? 3 : Math.min(fh, 4.4), K > 3 ? 3.2 : kind === 'H' ? 3.4 : 3.2] });
      if (h > 8 && l > 2.4) { const o = K === 9 ? 0.9 : 0.36; crown.push({ x: x + nx * o * 0.25, y: y + ny * o * 0.25, a, z: h - 0.4, s: [l + o * 0.5, glassy ? 0.9 : 0.75, o], cc: glassy ? 0x59626a : brick ? 0xd9d3c8 : col }); }
      if (kind === 'R' && b.lv > 4 && b.lo < 1 && l > 15) { const n = Math.min(4, Math.floor(l / 13)), bw = 3.2; for (let k = 0; k < n; k++) { const u = ((k + 0.5) / n - 0.5) * l; riser.push({ x: x + dx / l * u, y: y + dy / l * u, a, w: bw * (n < 2 ? 2 : 1), d: 1.9, h: h - 4.6, base: 4.0, col, st: [seed + k * 0.5, K < 2 ? 10 : 11, fh * (h - 4.6) / (h - 4.25), bw] }); } }
    }
    const P = b.rings[0], O = b.o, c = Math.cos(O.a), s = Math.sin(O.a), at = (u, v, z) => { const x = O.x + u * c - v * s, y = O.y + u * s + v * c; return [x, z, -y]; };
    if (b.roof === 1 || b.roof === 2) {   // hipped or gabled, over the bounding rectangle, with eaves
      const W = O.w / 2 + 0.45, D = O.d / 2 + 0.45, r = Math.min(3.6, O.d * 0.24), z = h - 0.12, e = b.roof === 1 ? Math.max(0, W - D * 0.95) : W, rc = pick(ROOF), A = at(-W, -D, z), B = at(W, -D, z), Q = at(W, D, z), E = at(-W, D, z), r0 = at(-e, 0, z + r), r1 = at(e, 0, z + r);
      tri(A, B, r1, rc); tri(A, r1, r0, rc); tri(Q, E, r0, rc); tri(Q, r0, r1, rc); tri(B, Q, r1, b.roof === 1 ? rc : col); tri(E, A, r0, b.roof === 1 ? rc : col);
    } else {
      const rc = kind === 'I' ? 0x7d8387 : kind === 'S' ? 0x9b9d9c : glassy ? 0x6f767b : 0x86847f, z = h - (h > 8 ? 0.3 : 0.02);
      if (b.roof === 4) for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; tri([p[0], h, -p[1]], [q[0], h, -q[1]], [b.x, h + Math.sqrt(b.A) * 0.42, -b.y], pick([0x3f5369, 0x55524e])); }
      else if (b.roof === 3) { const R = Math.sqrt(b.A / Math.PI), q = (i, j) => { const t = i / 12 * Math.PI * 2, f = j / 4 * Math.PI / 2; return [b.x + Math.cos(t) * Math.cos(f) * R, h + Math.sin(f) * R, -(b.y + Math.sin(t) * Math.cos(f) * R)]; }, dc = b.col >= 0 ? b.col : 0x9db4bd; for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) { tri(q(i, j), q(i + 1, j), q(i + 1, j + 1), dc); if (j < 3) tri(q(i, j), q(i + 1, j + 1), q(i, j + 1), dc); } }
      else { const ct = P.map(p => new V2(p[0], p[1])), hs = b.rings.slice(1).map(r => r.map(p => new V2(p[0], p[1]))); let F = []; try { F = THREE.ShapeUtils.triangulateShape(ct, hs); } catch { /* a crossed outline has no roof */ } const all = [...ct, ...hs.flat()]; for (const f of F) { const [p, q, r] = f.map(i => all[i]); if (!p || !q || !r) continue; const up = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0, a = [p.x, z, -p.y], b2 = [q.x, z, -q.y], c2 = [r.x, z, -r.y]; up ? tri(a, b2, c2, rc) : tri(a, c2, b2, rc); } }
      if (ext) for (const p of P) crown.push({ x: p[0], y: p[1], a: 0, z: 0, s: [0.3, h, 0.3], cc: 0x9aa3aa });
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(hood.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(hood.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(hood.c, 3)); g.setIndex(hood.i);
  return { wall, riser, crown, roof: g };
}
// flat polygons on the ground (lawns, sports grounds, ponds) as one mesh
export function flat(list, y, colour) {
  const p = [], c = [], u = [], I = [], C = new THREE.Color();
  list.forEach((P, k) => { const ct = P.map(q => new V2(q[0], q[1])); let F = []; try { F = THREE.ShapeUtils.triangulateShape(ct, []); } catch { return; } const n = p.length / 3; C.setHex(colour(k, P)); for (const q of P) { p.push(q[0], y, -q[1]); c.push(C.r, C.g, C.b); u.push(q[0] / 3, q[1] / 3); } for (const [a, b, d] of F) { const A = P[a], B = P[b], D = P[d]; if (!A || !B || !D) continue; const up = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]) > 0; I.push(n + a, n + (up ? b : d), n + (up ? d : b)); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const nn = new Float32Array(p.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(I); return g;
}

// name boards on the houses that have a name on the map: all in a couple of shared textures
export function boards(list) {
  const N = list.filter(b => b.name), out = [], CW = 512, CH = 64, per = 128;
  for (let k = 0; k * per < N.length; k++) {
    const L = N.slice(k * per, (k + 1) * per), c = document.createElement('canvas'); c.width = 2048; c.height = 2048; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; const p = [], u = [], n = [], I = [];
    L.forEach((b, i) => {
      const cx = i % 4, cy = Math.floor(i / 4); let f = 50; do { g.font = `800 ${f}px Montserrat, Arial, sans-serif`; f -= 2; } while (g.measureText(b.name).width > CW - 20 && f > 16); const tw = Math.min(CW, g.measureText(b.name).width + 16); g.fillText(b.name, cx * CW + CW / 2, cy * CH + CH / 2 + 2);
      const P = b.rings[0]; let bl = 0, e = null; for (let i = 0; i < P.length; i++) { const a = P[i], q = P[(i + 1) % P.length], l = Math.hypot(q[0] - a[0], q[1] - a[1]); if (l > bl) { bl = l; e = [a, q]; } }
      const nx = (e[1][1] - e[0][1]) / bl, ny = -(e[1][0] - e[0][0]) / bl, tx = (e[1][0] - e[0][0]) / bl, ty = (e[1][1] - e[0][1]) / bl, high = b.k !== 0 && b.h < 45 && b.h > 7, H = Math.min(high ? 2.6 : 1.5, bl * 0.8 * CH / tw), W = H * tw / CH, z = high ? b.h - 0.6 - H : Math.min(b.h - H - 0.2, 4.45), mx = (e[0][0] + e[1][0]) / 2 + nx * 0.42, my = (e[0][1] + e[1][1]) / 2 + ny * 0.42, v = p.length / 3, u0 = (cx * CW + (CW - tw) / 2) / 2048, u1 = (cx * CW + (CW + tw) / 2) / 2048, v1 = 1 - cy * CH / 2048, v0 = 1 - (cy + 1) * CH / 2048;
      for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(mx + tx * s * W / 2, z + t * H, -(my + ty * s * W / 2)); n.push(nx, 0, -ny); u.push(s < 0 ? u0 : u1, t ? v1 : v0); } I.push(v, v + 1, v + 2, v, v + 2, v + 3);
    });
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); G.setIndex(I); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    out.push(new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.4, transparent: true, depthWrite: false, roughness: 0.6 })));
  }
  return out;
}
