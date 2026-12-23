// Weather: clear, rain, snow, black ice. Looks: one shader patch shared by every ground / building / tree material, falling rain or snow,
// snow banks along the kerbs, tyre-tread tracks, spray. Grip itself lives in physics.js (ENV) and reads the snow depth under each wheel from here.
import * as THREE from 'three';
import { ENV } from './physics.js';

export const WEATHER = {
  clear: { name: 'Ясно', temp: 22 }, rain: { name: 'Дождь', temp: 11 }, snow: { name: 'Снег', temp: -14 }, ice: { name: 'Гололёд', temp: -3 },
};
export const ORDER = ['clear', 'rain', 'snow', 'ice'];
export const SEASONS = { summer: { name: 'Лето', k: 0, temp: 24 }, autumn: { name: 'Осень', k: 1, temp: 8 }, winter: { name: 'Зима', k: 2, temp: -12 }, spring: { name: 'Весна', k: 3, temp: 13 } };
export function seasonize(id) { const S = SEASONS[id] || SEASONS.summer; U.uSeas.value = S.k; WEATHER.clear.temp = ENV.clear.temp = S.temp; WEATHER.rain.temp = S.k === 0 ? 16 : 7; }
const U = { uSeas: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uIce: { value: 0 } };
const NOISE = 'float wxH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 97.31); }\nfloat wxN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wxH(i), wxH(i + vec2(1, 0)), f.x), mix(wxH(i + vec2(0, 1)), wxH(i + vec2(1, 1)), f.x), f.y); }\n';

// add snow / wetness / ice to a standard material; keeps whatever shader edits the material already had
export function weatherize(m) {
  if (!m || !m.isMeshStandardMaterial || m.userData.wx || m.transparent) return; m.userData.wx = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = function (sh, r) {
    prev && prev.call(this, sh, r); Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vWx; varying vec3 vWxN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q = vec4(transformed, 1.0); vec3 qn = objectNormal;
        #ifdef USE_INSTANCING
          q = instanceMatrix * q; qn = mat3(instanceMatrix) * qn;
        #endif
        vWx = (modelMatrix * q).xyz; vWxN = normalize(mat3(modelMatrix) * qn); }`);
    sh.fragmentShader = 'uniform float uSeas, uSnow, uWet, uIce; varying vec3 vWx; varying vec3 vWxN;\n#ifdef WX_TREE\nvarying float vTr;\n#endif\n' + NOISE + sh.fragmentShader.replace('#include <lights_physical_fragment>', `
      { float up = smoothstep(0.35, 0.8, normalize(vWxN).y), low = 1.0 - smoothstep(0.25, 0.6, vWx.y);
        #ifdef WX_ROAD
          float road = 1.0;
        #else
          float road = 0.0;
        #endif
        #ifdef WX_WATER
          up *= 0.0;
        #endif
        float grass = smoothstep(1.02, 1.18, diffuseColor.g / max(0.001, 0.5 * (diffuseColor.r + diffuseColor.b))) * (1.0 - road);
        if (grass > 0.01 && up > 0.01) {   // lawns: patches of different age and dryness, then the season
          float d = length(vViewPosition), g1 = wxN(vWx.xz * 0.045), g2 = wxN(vWx.xz * 0.55), g3 = mix(0.5, wxN(vWx.xz * 8.0), 1.0 - smoothstep(20.0, 70.0, d)), k = grass * up; vec3 c = vec3(0.120, 0.165, 0.050);
          if (uSeas < 0.5) c = mix(c, vec3(0.175, 0.170, 0.065), smoothstep(0.45, 0.85, g1 * 0.7 + g2 * 0.3) * 0.75);
          else if (uSeas < 1.5) { c = mix(vec3(0.225, 0.165, 0.060), vec3(0.130, 0.120, 0.042), smoothstep(0.3, 0.7, g1)); vec2 lc = floor(vWx.xz * 7.0); float lf = step(0.80 - 0.22 * g2, wxH(lc)) * (1.0 - smoothstep(18.0, 60.0, d)); c = mix(c, mix(vec3(0.52, 0.26, 0.035), vec3(0.42, 0.12, 0.030), wxH(lc + 7.0)), lf * 0.85); }
          else if (uSeas < 2.5) c = vec3(0.20, 0.17, 0.10);
          else c = mix(vec3(0.120, 0.200, 0.035), vec3(0.150, 0.115, 0.060), smoothstep(0.50, 0.78, g1 * 0.65 + g2 * 0.35) * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, c * (0.62 + 0.36 * g2 + 0.40 * g3), k * (vWx.y < 1.5 ? 0.92 : 0.5));
        }
        if (uSeas > 1.5 && uSeas < 2.5 && uSnow < 0.5) {   // a clear winter day: settled snow, swept roads and pavements
          float b = wxN(vWx.xz * 0.35), f = wxN(vWx.xz * 5.0), hi = step(1.5, vWx.y), lie = up * (1.0 - uSnow) * mix(max(grass, hi * 0.95), 0.0, road); lie = max(lie * (0.84 + 0.16 * smoothstep(0.1, 0.4, b)), up * (1.0 - road) * (1.0 - grass) * smoothstep(0.58, 0.80, b * 0.7 + f * 0.3) * 0.7);
          #ifdef WX_TREE
            lie *= 0.22;
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.80, 0.82, 0.85), vec3(0.93, 0.935, 0.945), 0.5 * b + 0.5 * f), lie); roughnessFactor = mix(roughnessFactor, 0.9, lie); metalnessFactor *= 1.0 - lie;
        }
        #ifdef WX_TREE
          { float leaf = smoothstep(1.03, 1.15, diffuseColor.g / max(0.001, diffuseColor.r)), lum = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)); vec3 t = diffuseColor.rgb;
            if (uSeas > 0.5 && uSeas < 1.5) { vec3 a = vTr < 0.40 ? vec3(2.9, 1.75, 0.22) : vTr < 0.68 ? vec3(2.9, 1.05, 0.16) : vTr < 0.82 ? vec3(2.2, 0.45, 0.18) : vec3(1.55, 1.45, 0.35); t = a * lum; }
            else if (uSeas > 2.5) t = vTr < 0.26 ? vec3(4.3, 3.7, 3.9) * lum : vec3(1.35, 1.85, 0.50) * lum;
            diffuseColor.rgb = mix(diffuseColor.rgb, t, leaf); }
          { float hoar = clamp(uSnow * 0.82 + uIce * 0.45, 0.0, 1.0) * step(0.75, 1.0); vec3 fr = vec3(0.72, 0.76, 0.82) * (0.55 + 0.6 * dot(diffuseColor.rgb, vec3(0.8))); diffuseColor.rgb = mix(diffuseColor.rgb, fr, hoar); }
        #endif
        if (uSnow > 0.001) {
          float big = wxN(vWx.xz * 0.22), mid = wxN(vWx.xz * 1.3), fine = wxN(vWx.xz * 9.0);
          float cover = mix(1.0, smoothstep(0.22, 0.58, big * 0.45 + mid * 0.35 + wxN(vWx.xz * vec2(3.1, 3.7)) * 0.2) * 0.62 + 0.28, road) * up * uSnow;
          vec3 sc = mix(vec3(0.82, 0.835, 0.86), vec3(0.95, 0.953, 0.96), 0.35 + 0.4 * mid + 0.25 * fine); sc *= mix(1.0, 0.78, road);
          diffuseColor.rgb = mix(diffuseColor.rgb, sc, cover); roughnessFactor = mix(roughnessFactor, mix(0.93, 0.62, road), cover); metalnessFactor *= 1.0 - cover;
          float h = (mid * 0.16 + fine * 0.012 + big * 0.35) * cover * (1.0 - 0.75 * road);
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          float fadeN = 1.0 - smoothstep(25.0, 90.0, length(vViewPosition));
          normal = normalize(mix(normal, normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * 0.8), fadeN));
        }
        if (uWet > 0.001) {
          float pud = smoothstep(0.56, 0.70, wxN(vWx.xz * 0.35) * 0.7 + wxN(vWx.xz * 1.7) * 0.3) * up * low * uWet * (1.0 - grass) * (1.0 - 0.8 * smoothstep(25.0, 120.0, length(vViewPosition)));
          diffuseColor.rgb *= mix(1.0, 0.62, uWet * max(up, 0.35)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6, pud);
          roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.34), up * low * uWet * (1.0 - grass)); roughnessFactor = mix(roughnessFactor, 0.05, pud);
          normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), pud));
        }
        if (uIce > 0.001) {
          float sheet = smoothstep(0.30, 0.58, wxN(vWx.xz * 0.30) * 0.65 + wxN(vWx.xz * 1.1) * 0.35) * up * low * uIce * (1.0 - grass), frost = up * uIce * (0.32 + 0.38 * grass) * (0.6 + 0.8 * wxN(vWx.xz * 3.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.83, 0.88), frost * (1.0 - 0.5 * road)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.75 + vec3(0.09, 0.125, 0.16), sheet);
          roughnessFactor = mix(roughnessFactor, 0.10 + 0.12 * wxN(vWx.xz * 5.0), sheet); normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), sheet * 0.8));
        }
      }
      #include <lights_physical_fragment>`);
  };
  m.customProgramCacheKey = () => key + '|wx' + (m.defines && m.defines.WX_ROAD !== undefined ? 'r' : m.defines && m.defines.WX_TREE !== undefined ? 't' : ''); m.needsUpdate = true;
}

const noise1 = (x, y) => { const s = Math.sin(x * 0.61 + y * 0.37) + Math.sin(x * 0.23 - y * 0.71 + 1.7) + 0.6 * Math.sin(x * 1.7 + y * 1.3); return 0.5 + s / 5.2; };

// a rut: two pressed ridges with the tread between them, 0.62 m long
function rutGeometry() { const X = [[-0.30, 0, 0.0], [-0.21, 0.050, 0.01], [-0.150, 0.006, 0.05], [0.150, 0.006, 0.95], [0.21, 0.050, 0.99], [0.30, 0, 1]], P = [], U = [], I = []; for (const z of [-0.33, 0.33]) for (const [x, y, u] of X) { P.push(x, y, z); U.push(u, z > 0 ? 0 : 1); } for (let k = 0; k < 5; k++) I.push(k, k + 6, k + 1, k + 1, k + 6, k + 7); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const q = g.toNonIndexed(); q.computeVertexNormals(); return q; }
// a lumpy drift, 1 m across and 0.34 m high at full size
function heapGeometry() { const g = new THREE.SphereGeometry(0.62, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.16 * Math.sin(x * 9 + z * 5) + 0.12 * Math.sin(z * 13 - x * 4); P.setXYZ(i, x * (1 + 0.1 * Math.sin(z * 8)), y * 0.52 * k - 0.01, z); } g.computeVertexNormals(); return g; }

export class Weather {
  constructor(scene) {
    this.scene = scene; this.id = 'clear'; this.k = 0; this.patched = new WeakSet();
    // falling rain (streaks) and snow (flakes): a box of particles that wraps around the camera, moved in the shader
    const N = 9000, mk = (lines) => {
      const g = new THREE.BufferGeometry(), n = lines ? N : N, seed = new Float32Array(n * 3 * (lines ? 2 : 1)), end = new Float32Array(n * (lines ? 2 : 1));
      for (let i = 0; i < n; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); if (lines) { seed.set([a, b, c, a, b, c], i * 6); end[i * 2 + 1] = 1; } else seed.set([a, b, c], i * 3); }
      g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('end', new THREE.BufferAttribute(end, 1)); return g;
    };
    const vs = lines => `attribute float end; uniform float uT; uniform vec3 uCam; uniform vec3 uVel; uniform vec3 uRel; uniform float uNear; uniform float uPx; varying float vA;
      void main(){ vec3 box = vec3(${lines ? '34.0, 16.0, 34.0' : '40.0, 18.0, 40.0'}); vec3 p = position * box + uVel * uT;
        ${lines ? '' : 'p.xz += vec2(sin(uT * 1.1 + position.x * 40.0), cos(uT * 0.9 + position.z * 40.0)) * 0.6;'}
        p = mod(p - uCam, box) - box * 0.5; p.y += 2.0; float d = length(p); vA = smoothstep(uNear, uNear + 1.2, d) * (1.0 - smoothstep(box.x * 0.38, box.x * 0.5, d)) * step(0.02, p.y + uCam.y);
        ${lines ? 'p += (uVel - uRel) * end * 0.022;' : ''}
        vec4 mv = viewMatrix * vec4(p + uCam, 1.0); gl_Position = projectionMatrix * mv; ${lines ? '' : 'gl_PointSize = clamp(uPx * (0.018 + 0.022 * position.y) / -mv.z, 1.0, 14.0);'} }`;
    const un = () => ({ uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3() }, uNear: { value: 0.6 }, uPx: { value: 900 }, uCol: { value: new THREE.Color(0xffffff) }, uO: { value: 0 } });
    const mat = (lines, fs) => new THREE.ShaderMaterial({ uniforms: un(), vertexShader: vs(lines), fragmentShader: fs, transparent: true, depthWrite: false, fog: false });
    this.rain = new THREE.LineSegments(mk(true), mat(true, 'uniform vec3 uCol; uniform float uO; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA * uO); }'));
    this.flakes = new THREE.Points(mk(false), mat(false, 'uniform vec3 uCol; uniform float uO; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.15, length(q)); gl_FragColor = vec4(uCol, a * vA * uO); }'));
    this.rain.material.uniforms.uVel.value.set(1.5, -11, 0.8); this.flakes.material.uniforms.uVel.value.set(0.9, -1.5, 0.5);
    for (const o of [this.rain, this.flakes]) { o.frustumCulled = false; o.renderOrder = 6; o.visible = false; scene.add(o); }
    // tread tracks pressed into the snow
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
    g.fillStyle = 'rgba(70,84,104,0.62)'; g.fillRect(4, 0, 56, 128); g.strokeStyle = 'rgba(232,240,250,0.75)'; g.lineWidth = 4;
    for (let y = -32; y < 160; y += 16) { g.beginPath(); g.moveTo(5, y + 14); g.lineTo(28, y); g.moveTo(59, y + 14); g.lineTo(36, y); g.stroke(); }
    g.fillStyle = 'rgba(38,48,64,0.7)'; g.fillRect(20, 0, 4, 128); g.fillRect(40, 0, 4, 128); g.fillStyle = 'rgba(245,249,255,0.9)'; g.fillRect(0, 0, 4, 128); g.fillRect(60, 0, 4, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    this.TN = 14000; this.ti = 0; this.tracks = new THREE.InstancedMesh(rutGeometry(), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), this.TN);
    this.HN = 420; this.hi = 0; this.heaps = []; this.heapM = new THREE.InstancedMesh(heapGeometry(), new THREE.MeshStandardMaterial({ color: 0xe9eef4, roughness: 0.95, flatShading: false }), this.HN); this.heapM.userData.own = true; this.digM = new THREE.InstancedMesh(new THREE.CircleGeometry(0.36, 14).rotateX(-Math.PI / 2).scale(1.35, 1, 0.62), new THREE.MeshStandardMaterial({ color: 0x4c5046, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -9 }), 90); this.di = 0; for (const o of [this.heapM, this.digM]) { o.count = 0; o.frustumCulled = false; o.receiveShadow = true; o.material.userData.wx = true; scene.add(o); } this.heapM.castShadow = true;
    this.tracks.frustumCulled = false; this.tracks.renderOrder = 2; this.tracks.receiveShadow = true; scene.add(this.tracks); this.clearTracks();
    this.banks = null; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s1 = new THREE.Vector3(1, 1, 1); this.Y = new THREE.Vector3(0, 1, 0);
  }
  // snow thrown back by a spinning wheel piles up behind it and stays there; the wheel digs down to the ground
  throwSnow(e, i, wx, wy, yaw, spin, dir, dt) {
    const bx = wx - Math.cos(yaw) * dir * 0.95, by = wy - Math.sin(yaw) * dir * 0.95; let h = this.heaps.find(q => Math.hypot(q.x - bx, q.y - by) < 0.55);
    if (!h) { h = { x: bx, y: by, s: 0.12, a: yaw + (Math.random() - 0.5), i: this.hi }; this.hi = (this.hi + 1) % this.HN; this.heaps[h.i] = h; this.heapM.count = Math.min(this.HN, Math.max(this.heapM.count, h.i + 1)); }
    h.s = Math.min(1, h.s + dt * 0.16 * Math.min(2, spin / 5)); this.q.setFromAxisAngle(this.Y, h.a); this.v.set(h.x, 0, -h.y); this.m4.compose(this.v, this.q, new THREE.Vector3(0.45 + h.s * 0.55, h.s, 0.42 + h.s * 0.5)); this.heapM.setMatrixAt(h.i, this.m4); this.heapM.instanceMatrix.needsUpdate = true;
    e.dg = e.dg || [null, null, null, null]; const g = e.dg[i]; if (!g || Math.hypot(g.x - wx, g.y - wy) > 0.5) { e.dg[i] = { x: wx, y: wy, s: 0.3, k: this.di }; this.di = (this.di + 1) % 90; this.digM.count = Math.min(90, Math.max(this.digM.count, e.dg[i].k + 1)); } else g.s = Math.min(1, g.s + dt * 0.5);
    { const g2 = e.dg[i]; this.q.setFromAxisAngle(this.Y, yaw); this.v.set(g2.x, 0.062, -g2.y); this.m4.compose(this.v, this.q, new THREE.Vector3(g2.s, 1, g2.s)); this.digM.setMatrixAt(g2.k, this.m4); this.digM.instanceMatrix.needsUpdate = true; }
  }
  heapAt(x, y) { let d = 0; for (const h of this.heaps) if (h) { const r = Math.hypot(h.x - x, h.y - y); if (r < 0.62) d = Math.max(d, h.s * 0.10 * (1 - r / 0.62)); } return d; }
  clearTracks() { this.heaps = []; this.hi = this.di = 0; if (this.heapM) this.heapM.count = this.digM.count = 0; const m = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.TN; i++) this.tracks.setMatrixAt(i, m); this.tracks.instanceMatrix.needsUpdate = true; }
  get env() { return this._env; }
  set(id) { this.id = WEATHER[id] ? id : 'clear'; this._env = Object.assign({}, ENV[this.id], { temp: WEATHER[this.id].temp }); this._env.base = ENV[this.id]; this.k = 0; this.clearTracks(); if (this.id === 'clear') this._env = ENV.clear; ENV.clear.temp = WEATHER.clear.temp; }
  // after a map is built: patch its materials and (city) lay the banks
  attach(track, skip) {
    this.track = track; this.clearTracks(); if (this.banks) { this.scene.remove(this.banks); this.banks.traverse(o => o.geometry?.dispose()); this.banks = null; }
    this.skip = skip; this.patchScene(); if (this.id === 'snow') this.buildBanks();
  }
  patchScene() { const skip = new Set(this.skip || []); const walk = o => { if (skip.has(o) || o === this.tracks) return; if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(weatherize); o.children.forEach(walk); }; walk(this.scene); }
  // metres outside the nearest carriageway edge (negative = on a road); city only
  edge(x, y) {
    const T = this.track; let best = 99; const ci = Math.floor(x / 50), cj = Math.floor(y / 50);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of T.rgrid.get(T.key((ci + a) * 50 + 1, (cj + b) * 50 + 1, 50)) || []) {
      const dx = x - q.x, dy = y - q.y, al = dx * Math.cos(q.h) + dy * Math.sin(q.h); if (Math.abs(al) > 4.5) continue; const lat = Math.abs(-dx * Math.sin(q.h) + dy * Math.cos(q.h)) - T.roads[q.ri].w / 2; if (lat < best) best = lat;
    }
    return best;
  }
  bankH(d, x, y) { if (d < 0.15 || d > 3.0) return 0; const u = (d - 0.15) / 2.85; return Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 1.2) * (0.20 + 0.22 * noise1(x, y)); }
  // loose snow under a wheel, m
  depthAt(x, y, mu) {
    if (this.id !== 'snow') return 0; const T = this.track; if (this.heaps.length) { const h = this.heapAt(x, y); if (h > 0.02) return h + (mu < 0.9 ? 0.12 : 0.02); }
    if (!T.city) return mu < 0.9 ? 0.15 + 0.09 * noise1(x * 0.4, y * 0.4) : 0.012;
    const d = this.edge(x, y); if (d < 0.15) return 0.012; if (d < 3.0) return Math.max(0.05, this.bankH(d, x, y)); return mu < 0.9 ? 0.13 + 0.11 * noise1(x * 0.4, y * 0.4) : 0.06;
  }
  buildBanks() {
    const T = this.track; if (!T || !T.city || this.banks) return;
    this.banks = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: 0xe9eef5, roughness: 0.95 }); weatherize(mat);
    const OFF = [0.15, 0.7, 1.35, 2.1, 3.0], tiles = new Map(), TS = 400;
    for (const r of T.roads) {
      if (r.ped) continue;
      for (const sd of [-1, 1]) { let prev = null, tk = null;
        for (let i = 0; i < r.pts.length; i++) {
          const p = r.pts[i], nx = -Math.sin(p.h) * sd, ny = Math.cos(p.h) * sd, mx = p.x + nx * (r.w / 2 + 1.5), my = p.y + ny * (r.w / 2 + 1.5);
          if (this.edge(mx, my) < 1.0 || T.isWater(mx, my) || T.isWater(mx + nx * 5, my + ny * 5)) { prev = null; continue; }
          const k = Math.floor(p.x / TS) * 1000 + Math.floor(p.y / TS); const t = tiles.get(k) || tiles.set(k, { p: [], i: [] }).get(k); if (k !== tk) { prev = null; tk = k; }
          const base = t.p.length / 3, first = !prev && prev !== 0; const taper = first ? 0.15 : 1;
          for (const o of OFF) { const x = p.x + nx * (r.w / 2 + o), y = p.y + ny * (r.w / 2 + o); t.p.push(x, 0.02 + this.bankH(o, x, y) * taper * (o < 0.2 || o > 2.9 ? 0 : 1), -y); }
          if (prev !== null) for (let j = 0; j < OFF.length - 1; j++) { const a = prev + j, b = base + j; if (sd > 0) t.i.push(a, b, a + 1, b, b + 1, a + 1); else t.i.push(a, a + 1, b, b, a + 1, b + 1); }
          prev = base;
        } }
    }
    for (const t of tiles.values()) { if (!t.i.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setIndex(t.i); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.c = g.boundingSphere; this.banks.add(m); }
    this.scene.add(this.banks);
  }
  track1(e, i, wx, wy, yaw) {
    e.st = e.st || [null, null, null, null]; const lp = e.st[i]; if (lp && Math.hypot(wx - lp[0], wy - lp[1]) < 0.56) return;
    e.st[i] = [wx, wy]; const h = lp && Math.hypot(wx - lp[0], wy - lp[1]) < 3 ? Math.atan2(wy - lp[1], wx - lp[0]) : yaw;
    this.q.setFromAxisAngle(this.Y, h + Math.PI / 2); this.v.set(wx, 0.055, -wy); this.m4.compose(this.v, this.q, this.s1); this.tracks.setMatrixAt(this.ti, this.m4); this.ti = (this.ti + 1) % this.TN; this.tracks.instanceMatrix.needsUpdate = true;
  }
  update(dt, cam, vel, { interior = false, night = false, low = false, px = 900 } = {}) {
    if (this.k < 1) { this.k = Math.min(1, this.k + (dt || 0.016) / 1.5); }
    const id = this.id, a = this.k, mix = (u, on) => { u.value += ((on ? 1 : 0) - u.value) * (a >= 1 ? 1 : Math.min(1, dt * 3)); };
    mix(U.uSnow, id === 'snow'); mix(U.uWet, id === 'rain'); mix(U.uIce, id === 'ice');
    this.t = (this.t || 0) + dt;
    for (const [o, on, op] of [[this.rain, id === 'rain', night ? 0.20 : 0.34], [this.flakes, id === 'snow', night ? 0.7 : 0.95]]) {
      o.visible = on; if (!on) continue; const u = o.material.uniforms; u.uT.value = this.t; u.uCam.value.copy(cam); u.uRel.value.copy(vel); u.uNear.value = interior ? 2.6 : 0.8; u.uO.value = op; u.uPx.value = px; u.uCol.value.setHex(night ? 0x8a94a4 : id === 'rain' ? 0xc4d0dc : 0xffffff);
      o.geometry.setDrawRange(0, (low ? 2500 : 9000) * (o === this.rain ? 2 : 1));
    }
    this.tracks.visible = this.heapM.visible = this.digM.visible = id === 'snow'; { const c = this.heapM.material.color; c.setHex(night ? 0xb9c4d2 : 0xe9eef4); } if (this.banks) { this.banks.visible = id === 'snow'; for (const m of this.banks.children) { const c = m.userData.c.center; m.visible = Math.hypot(c.x - cam.x, c.z - cam.z) < (low ? 450 : 900); } }
  }
}
export const wxUniforms = U;
