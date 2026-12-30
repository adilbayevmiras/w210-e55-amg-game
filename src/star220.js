// The AMG 18-inch five-spoke wheel of the W220, drawn after photos: one flat, slightly dished star that runs flush into the lip, spokes narrowing outwards, five deep trapezoid windows.
import * as THREE from 'three';
const S36 = Math.PI / 5, C = Math.cos(S36), S = Math.sin(S36), D = 0.1163, W0 = 0.0391, KW = 0.095, X0 = 0.1372, RT = 0.2370, BEV = 0.0040;
// face height (measured on straightened photos, 0.254 = edge of the rim): flat hub, the arms rise a little, a soft crease at 0.92 of the radius and a bevelled tip that falls to the lip
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const starZ = (h, r) => { const c = 0.2325, k = 0.0045, q = r - c, ramp = q < -k ? 0 : q > k ? q : (q + k) * (q + k) / (4 * k); return h - 0.0030 + 0.0075 * sm(0.072, 0.205, r) - 0.0012 * sm(0.205, c, r) - 0.265 * ramp; };
const dz = (h, r) => (starZ(h, r + 1e-4) - starZ(h, r - 1e-4)) / 2e-4;
// half a window edge in the frame of a spoke lying along +x: from the middle of the inner edge round the corner and out along the spoke. Returns [x, y, nx, ny], n looks into the window
function contour() {
  const m = [C, S], q = [-KW, -1].map(v => v / Math.hypot(KW, 1)), n2 = [-q[0], -q[1]];   // n2: out of the spoke into the window
  const c2 = n2[0] * X0 + n2[1] * W0, det = m[0] * n2[1] - m[1] * n2[0], at = (a, b) => [(a * n2[1] - m[1] * b) / det, (m[0] * b - a * n2[0]) / det], rf = 0.0180, F = at(D + rf, c2 + rf), out = [];
  const M = [m[0] * D, m[1] * D], T1 = [F[0] - m[0] * rf, F[1] - m[1] * rf], T2 = [F[0] - n2[0] * rf, F[1] - n2[1] * rf]; for (let i = 0; i < 8; i++) { const t = i / 8; out.push([M[0] + (T1[0] - M[0]) * t, M[1] + (T1[1] - M[1]) * t, ...m]); }
  const a1 = Math.atan2(-m[1], -m[0]), a2 = Math.atan2(-n2[1], -n2[0]); let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; for (let i = 0; i <= 14; i++) { const a = a1 + da * i / 14, c = Math.cos(a), s = Math.sin(a); out.push([F[0] + c * rf, F[1] + s * rf, -c, -s]); }
  const dir = [n2[1], -n2[0]], end = 0.2520; let L = 0; while (Math.hypot(T2[0] + dir[0] * L, T2[1] + dir[1] * L) < end) L += 0.0005; for (let i = 1; i <= 30; i++) { const t = L * i / 30; let p = [T2[0] + dir[0] * t, T2[1] + dir[1] * t]; const g = Math.max(0, Math.hypot(...p) - (RT - 0.004)) / 0.014, f = 0.0012 * g * g; out.push([p[0] + n2[0] * f, p[1] + n2[1] * f, ...n2]); }
  return out;
}
export function starFace(h) {
  const E = contour(), NU = 12, pos = [], nor = [], col = [], idx = [];
  const add = (x, y, z, a, b, c, k) => { const l = Math.hypot(a, b, c) || 1; pos.push(x, y, z); nor.push(a / l, b / l, c / l); col.push(k, k, k); }, top = (x, y) => { const r = Math.hypot(x, y) || 1e-6, d = dz(h, r); return [-d * x / r, -d * y / r, 1]; };
  for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
    const A = k * Math.PI * 0.4 + Math.PI / 2, ca = Math.cos(A), sa = Math.sin(A), R = (x, y) => [ca * x - sa * y * s, sa * x + ca * y * s], put = (x, y, z, n, sh) => { const p = R(x, y), q = R(n[0], n[1]); add(p[0], p[1], z, q[0], q[1], n[2], sh); }, b0 = pos.length / 3; let row = 0;
    // centre of the star: rings of equal angle up to the inner edge of the window, then the rows follow the window edge
    const rings = []; const r0 = D - BEV; for (let i = 0; i <= 10; i++) rings.push(0.028 + (r0 - 0.028) * i / 10);
    const ROW = NU + 1 + 5 + 3; for (const r of rings) { for (let u = 0; u <= NU; u++) { const a = S36 * u / NU, x = Math.cos(a) * r, y = Math.sin(a) * r; put(x, y, starZ(h, r), top(x, y), 1); } for (let j = 0; j < 8; j++) { const x = C * r, y = S * r; put(x, y, starZ(h, r), top(x, y), 1); } row++; }
    for (const [px, py, nx, ny] of E) {
      const cx = px - nx * BEV, cy = py - ny * BEV, r = Math.hypot(cx, cy), be = Math.atan2(cy, cx), z = starZ(h, r); for (let u = 0; u <= NU; u++) { const a = be * u / NU, x = Math.cos(a) * r, y = Math.sin(a) * r; put(x, y, z, top(x, y), 1); }
      const T = top(cx, cy); for (let j = 1; j <= 5; j++) { const a = j / 5 * Math.PI / 2, sn = Math.sin(a), cs = Math.cos(a); put(cx + nx * BEV * sn, cy + ny * BEV * sn, z - BEV * (1 - cs), [T[0] * cs + nx * sn, T[1] * cs + ny * sn, cs], 1 - 0.10 * j / 5); }
      for (const [g, d, k2, lim] of [[0.0016, 0.013, 0.80, 0.2358], [0.0034, 0.026, 0.60, 0.2330], [0.0052, 0.040, 0.34, 0.2305]]) { const wx = px + nx * g, wy = py + ny * g, q = Math.min(1, lim / Math.hypot(wx, wy)); put(wx * q, wy * q, z - d, [nx, ny, 0.12], k2); } row++;
    }
    for (let i = 0; i < row - 1; i++) for (let j = 0; j < ROW - 1; j++) { const a = b0 + i * ROW + j, b = a + ROW; if (s > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g.toNonIndexed();
}
// small engraved letters on one spoke: four slanted bars and AMG, about 70 mm long
export function starMark(h) {
  const tri = [], st = (x0, y0, x1, y1, w = 0.00055) => { const l = Math.hypot(x1 - x0, y1 - y0), a = -(y1 - y0) / l * w, b = (x1 - x0) / l * w; tri.push([x0 + a, y0 + b], [x0 - a, y0 - b], [x1 + a, y1 + b], [x1 + a, y1 + b], [x0 - a, y0 - b], [x1 - a, y1 - b]); };
  const H = 0.0052, sl = 0.0020, P = (x, u) => [x + sl * u, H * u], L = (x0, u0, x1, u1, w) => st(...P(x0, u0), ...P(x1, u1), w); for (let i = 0; i < 4; i++) L(i * 0.0020, 0, i * 0.0020 + 0.0008, 1, 0.0004 + i * 0.00010);
  let x = 0.0100; L(x, 0, x + 0.0030, 1); L(x + 0.0030, 1, x + 0.0052, 0); L(x + 0.0014, 0.35, x + 0.0045, 0.35); x += 0.0072; L(x, 0, x, 1); L(x, 1, x + 0.0028, 0.25); L(x + 0.0028, 0.25, x + 0.0056, 1); L(x + 0.0056, 1, x + 0.0056, 0); x += 0.0076; L(x + 0.0052, 1, x, 1); L(x, 1, x, 0); L(x, 0, x + 0.0052, 0); L(x + 0.0052, 0, x + 0.0052, 0.5); L(x + 0.0052, 0.5, x + 0.0026, 0.5);
  const A = Math.PI / 2 - Math.PI * 0.4, ca = Math.cos(A), sa = Math.sin(A), pos = [], nor = [], col = [], hx = 0.138, G = 2.05; tri.forEach(([a, b]) => { const u = hx + a * G, v = (b - H / 2) * G * 0.92, X = ca * u - sa * v, Y = sa * u + ca * v; pos.push(X, Y, starZ(h, Math.hypot(X, Y)) + 0.00035); nor.push(0, 0, 1); col.push(1.5, 1.5, 1.5); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
