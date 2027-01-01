// Snow that remembers: a deformable layer around the car.
//  - depth map: how much loose snow lies in every place (lawns, banks at the kerbs, the thin film on the road), from the same function the physics reads;
//  - marks: every piece of a wheel's path is one record (place, direction, tyre width, how hard it was pressed, spin, tread). The records are drawn into two textures
//    that scroll with the car: a fine one (tread blocks, torn edges) and a wide one (ruts up to 50 m away). What scrolls back into view is drawn again from the records;
//  - a mesh whose vertices read both, so ruts, heaps and the trough under the belly are real relief, and the same relief is used by the thin snow on asphalt;
//  - clods: lumps torn out by the wheels fly, fall and stay.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const SF = { tNear: { value: null }, tFar: { value: null }, tDep: { value: null }, uNr: { value: new THREE.Vector4(0, 0, 0, 1) }, uFr: { value: new THREE.Vector4(0, 0, 0, 1) }, uDp: { value: new THREE.Vector4(0, 0, 0, 1) }, uFine: { value: 1 } };
const DMAX = 0.7, RIM = 0.32;
// r: how much of the layer is pressed away, g: thrown-up snow, b: torn down to the ground, a: polished
export const SNOW_GLSL = `uniform sampler2D tNear, tFar, tDep; uniform vec4 uNr, uFr, uDp; uniform float uFine;
  vec4 sfMark(vec2 p, vec2 gx, vec2 gy){ vec2 a = abs(p - uNr.xy), b = abs(p - uFr.xy); float n = 1.0 - smoothstep(uNr.z * 0.86, uNr.z * 0.98, max(a.x, a.y)), f = 1.0 - smoothstep(uFr.z * 0.80, uFr.z * 0.97, max(b.x, b.y)); vec4 r = vec4(0.0);
    if (n > 0.0) r = textureGrad(tNear, p * uNr.w, gx * uNr.w, gy * uNr.w); if (n < 1.0 && f > 0.0) r = mix(textureGrad(tFar, p * uFr.w, gx * uFr.w, gy * uFr.w) * f, r, n); return r; }
  float sfDepth(vec2 p){ vec2 b = abs(p - uDp.xy); return textureLod(tDep, p * uDp.w, 0.0).r * ${DMAX.toFixed(2)} * (1.0 - smoothstep(uDp.z * 0.80, uDp.z * 0.96, max(b.x, b.y))); }
  float sfLump(vec2 p, float D){ float k = smoothstep(0.02, 0.12, D); return k * ((wxN(p * 0.55) - 0.5) * 0.30 * D + (wxN(p * 1.9 + 7.0) - 0.5) * 0.030); }
  float sfH(vec4 m, float D, float lump){ return (D + lump) * (1.0 - m.r) + m.g * ${RIM.toFixed(2)} * (1.0 - m.r); }
`;
const CAP = 12000, F = 12;
const stampMat = () => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uO: { value: new THREE.Vector2() }, uL: { value: 1 }, uTex: { value: 0.02 } },
  vertexShader: `in vec4 iA, iB, iC; uniform vec2 uO; uniform float uL; out vec2 q; out vec2 wp; flat out vec4 vB; flat out vec4 vC;
    void main(){ vec2 h = vec2(iA.w, iC.w); q = position.xy * h; float c = cos(iA.z), s = sin(iA.z); wp = iA.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y); vB = iB; vC = iC; gl_Position = vec4((wp - uO) / uL * 2.0 - 1.0, 0.0, 1.0); }`,
  // iA: x, z, angle, half length | iB: half width, press, churn, way along the track | iC: kind (0 tyre, 1 heap, 2 belly) + tread, smear, rim, half size across
  fragmentShader: `precision highp float; in vec2 q; in vec2 wp; flat in vec4 vB; flat in vec4 vC; uniform float uTex; out vec4 o;
    float H(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 97.31); } float N(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(H(i), H(i + vec2(1, 0)), f.x), mix(H(i + vec2(0, 1)), H(i + vec2(1, 1)), f.x), f.y); }
    void main(){
      float n1 = N(wp * 9.0), n2 = N(wp * 31.0), n3 = N(wp * 70.0), kind = floor(vC.x / 10.0), tr = vC.x - kind * 10.0, e = max(0.012, uTex * 1.2), hl = abs(q.x);
      if (kind > 0.5 && kind < 1.5) { float r = length(q / vec2(vB.x * 1.35, vB.x)) + (n1 - 0.5) * 0.45, h = vB.y * smoothstep(1.0, 0.15, r) * (0.62 + 0.38 * n1) * (0.78 + 0.30 * n2); o = vec4(0.0, h, 0.0, 0.0); return; }
      if (kind > 1.5) { float k = smoothstep(vB.x + 0.10, vB.x - 0.12, abs(q.y) + (n1 - 0.5) * 0.14) * smoothstep(0.0, 0.02, vC.w - hl * 0.0); o = vec4(vB.y * k * (0.90 + 0.10 * n1), 0.0, 0.0, 0.25 * k); return; }
      float hw = vB.x, u = abs(q.y), s = vB.w + q.x, edge = u + (n1 - 0.5) * 0.030 + (n2 - 0.5) * 0.014, in_ = 1.0 - smoothstep(hw - e, hw + e * 0.5, edge), un = u / hw, smear = vC.y, tex = 0.0;
      if (uTex < 0.05 && in_ > 0.0) {   // the tread leaves small walls of snow between the blocks
        float w = fwidth(s) + 1e-5, k, sg = sign(q.y);
        if (tr < 0.5) { k = 0.052; float t = abs(fract((s + u * 0.95 * (1.0 + 0.25 * un)) / k + (sg > 0.0 ? 0.0 : 0.5)) - 0.5) * k; tex = 1.0 - smoothstep(0.0045, 0.0045 + max(w, 0.004), t); tex = max(tex, 1.0 - smoothstep(0.005, 0.011, abs(u - hw * 0.22))); tex = max(tex, 1.0 - smoothstep(0.005, 0.011, abs(u - hw * 0.64))); }
        else if (tr < 1.5) { k = 0.085; float row = step(0.48, un), t = abs(fract((s + (row > 0.5 ? 0.030 : 0.0) + q.y * 0.35) / k) - 0.5) * k; tex = 1.0 - smoothstep(0.008, 0.008 + max(w, 0.005), t); tex = max(tex, 1.0 - smoothstep(0.007, 0.015, abs(u - hw * 0.48 + 0.006 * sin(s * 74.0)))); }
        else { float a = min(abs(u - hw * 0.18), min(abs(u - hw * 0.50), abs(u - hw * 0.78))); tex = 1.0 - smoothstep(0.004, 0.009, a); k = 0.11; tex = max(tex, (1.0 - smoothstep(0.003, 0.008, abs(fract((s + u * 1.6) / k) - 0.5) * k)) * step(0.5, un)); }
        tex *= (1.0 - smear) * (0.65 + 0.5 * n2); }
      float churn = vB.z * in_ * smoothstep(0.18, 0.62, n1 * 0.6 + n2 * 0.4 + vB.z * 0.35), press = in_ * vB.y * (1.0 - 0.30 * tex) * (0.95 + 0.05 * n3); press = mix(press, 0.985, churn);
      float out_ = smoothstep(hw - 0.005, hw + 0.030, edge) * (1.0 - smoothstep(hw + 0.045, hw + 0.06 + 0.13 * (0.4 + n1), u)), clod = smoothstep(0.42, 0.75, n2) * 0.55 + 0.45 * n1, rim = out_ * vC.z * (0.35 + 0.95 * clod);
      rim = max(rim, smoothstep(0.86, 0.95, n2 * 0.55 + n1 * 0.45 + 0.10 * vC.z) * vC.z * 0.9 * step(hw, u) * (1.0 - smoothstep(vC.w * 0.6, vC.w, u)));
      o = vec4(press, rim, churn, in_ * smear * 0.8);
    }` });

class Field {
  constructor(n, texel) { this.n = n; this.texel = texel; this.L = n * texel; this.half = this.L / 2; this.step = texel * 32; this.cx = this.cy = NaN;
    this.rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: texel < 0.05 ? 4 : 1 }); }
  dispose() { this.rt.dispose(); }
}
// lumps of snow: a ball with a broken surface
function clodGeometry() { const g = mergeVertices(new THREE.IcosahedronGeometry(1, 2).deleteAttribute('uv').deleteAttribute('normal')), P = g.attributes.position, h = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.80 + 0.13 * Math.sin(x * 4.1 + y * 2.3) + 0.11 * Math.sin(z * 5.3 - x * 3.1) + 0.20 * (h(Math.round(x * 9), Math.round(y * 9), Math.round(z * 9)) - 0.5); P.setXYZ(i, x * k, y * k * 0.8, z * k * 1.1); } g.computeVertexNormals(); return g; }

export class Snow {
  constructor(scene, renderer) {
    this.scene = scene; this.r = renderer; this.on = false; this.q = ''; this.S = new Float32Array(CAP * F); this.head = 0; this.count = 0; this.fresh = []; this.depthAt = null; this.grid = new Map();
    const g = this.ig = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.ib = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * F), F, 1); this.ib.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4)));
    this.sm = new THREE.Mesh(g, stampMat()); this.sm.frustumCulled = false; this.ss = new THREE.Scene(); this.ss.add(this.sm); this.cam = new THREE.Camera();
    this.DN = 256; this.dt = 0.5; this.dd = new Uint8Array(this.DN * this.DN); this.dtex = new THREE.DataTexture(this.dd, this.DN, this.DN, THREE.RedFormat, THREE.UnsignedByteType); Object.assign(this.dtex, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, unpackAlignment: 1 }); this.dcx = this.dcy = NaN; SF.tDep.value = this.dtex; SF.uDp.value.w = 1 / (this.DN * this.dt);
    this.CN = 700; this.ci = 0; this.C = Array.from({ length: this.CN }, () => ({ t: 0 })); this.cm = new THREE.InstancedMesh(clodGeometry(), new THREE.MeshStandardMaterial({ color: 0xe8edf3, roughness: 0.95 }), this.CN); this.cm.material.userData.wx = true; this.cm.frustumCulled = false; this.cm.castShadow = true; this.cm.receiveShadow = true; this.cm.visible = false; this.cm.userData.own = true; scene.add(this.cm);
    this.m4 = new THREE.Matrix4(); this.qt = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.e = new THREE.Euler(); this.sv = new THREE.Vector3(); const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.CN; i++) this.cm.setMatrixAt(i, z);
  }
  setQuality(q) {
    if (this.q === q && this.near) return; this.q = q; this.near?.dispose(); this.far?.dispose(); const K = { ultra: [2048, 0.0125, 220], high: [2048, 0.0125, 200], medium: [1024, 0.022, 150], low: [1024, 0.024, 108] }[q] || [1024, 0.022, 150];
    this.near = new Field(K[0], K[1]); this.far = new Field(q === 'low' ? 512 : 1024, q === 'low' ? 0.16 : 0.10); this.CN1 = { ultra: 700, high: 600, medium: 380, low: 200 }[q] || 380; SF.uFine.value = q === 'low' ? 0 : q === 'medium' ? 0.5 : 1;
    SF.tNear.value = this.near.rt.texture; SF.tFar.value = this.far.rt.texture; if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); } else this.mat = this.material(); this.mesh = new THREE.Mesh(this.grid2(K[2]), this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = -2; this.mesh.visible = false; this.mesh.userData.own = true; this.scene.add(this.mesh);
  }
  // dense in the middle, wide at the border: 8 cm by the wheels, metres at the horizon of the patch
  grid2(N) { const R = this.far.half * 0.92, a = N * 0.040, P = new Float32Array((N + 1) * (N + 1) * 3), I = new Uint32Array(N * N * 6), f = i => { const t = i / N * 2 - 1, k = Math.abs(t); return Math.sign(t) * (a * k + (R - a) * Math.pow(k, 4)); }; let p = 0, q = 0; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { P[p++] = f(i); P[p++] = 0; P[p++] = f(j); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const b = j * (N + 1) + i; I.set([b, b + N + 1, b + 1, b + 1, b + N + 1, b + N + 2], q); q += 6; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; }
  material() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93 }); m.userData.wx = true; const H = 'float wxH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 97.31); }\nfloat wxN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wxH(i), wxH(i + vec2(1, 0)), f.x), mix(wxH(i + vec2(0, 1)), wxH(i + vec2(1, 1)), f.x), f.y); }\n';
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, SF); this.sh = sh;
      sh.vertexShader = H + SNOW_GLSL + 'varying vec2 vP; varying float vD;\n' + sh.vertexShader.replace('#include <begin_vertex>', `vec2 wp = (modelMatrix * vec4(position, 1.0)).xz; vP = wp; float D = sfDepth(wp); vD = D; float cell = 0.08 + 0.02 * length(position.xz); vec4 mk = sfMark(wp, vec2(cell, 0.0), vec2(0.0, cell)); float hh = sfH(mk, D, sfLump(wp, D)); vec3 transformed = position; transformed.y += mix(-0.25, 0.05 + hh, smoothstep(0.012, 0.024, D));   // paving slabs and paths stand up to 6 cm over the zero level`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
      sh.fragmentShader = H + SNOW_GLSL + 'varying vec2 vP; varying float vD;\n' + sh.fragmentShader.replace('#include <lights_physical_fragment>', `
        { if (vD < 0.014) discard; float dist = length(vViewPosition), D = sfDepth(vP), e = clamp(dist * 0.0022, 0.010, 0.25); vec2 gx = dFdx(vP), gy = dFdy(vP); vec4 mk = sfMark(vP, gx, gy);
          float L0 = sfLump(vP, D), h0 = sfH(mk, D, L0); vec2 px = vP + vec2(e, 0.0), pz = vP + vec2(0.0, e);
          float fine = (1.0 - smoothstep(8.0, 26.0, dist)) * (1.0 - 0.75 * mk.r), g0 = wxN(vP * 26.0) * 0.006 + wxN(vP * 60.0) * 0.003 * uFine, gX = wxN(px * 26.0) * 0.006 + wxN(px * 60.0) * 0.003 * uFine, gZ = wxN(pz * 26.0) * 0.006 + wxN(pz * 60.0) * 0.003 * uFine;
          float hx = sfH(sfMark(px, gx, gy), sfDepth(px), sfLump(px, D)) + gX * fine, hz = sfH(sfMark(pz, gx, gy), sfDepth(pz), sfLump(pz, D)) + gZ * fine; h0 += g0 * fine;
          vec2 sl = clamp(vec2(hx - h0, hz - h0) / e, -2.6, 2.6) * (1.0 - 0.55 * smoothstep(15.0, 50.0, dist)); vec3 nw = normalize(vec3(-sl.x, 1.0, -sl.y)); normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
          // snow lets light in: hollows turn blue instead of black, torn lumps are bright on top, the packed bottom is greyer and a little shiny
          vec4 wide = sfMark(vP, vec2(0.34, 0.0), vec2(0.0, 0.34)); float hole = clamp((mk.r - wide.r) * 1.25, 0.0, 1.0) * smoothstep(0.02, 0.14, D), packd = smoothstep(0.25, 0.7, mk.r);
          vec3 c = mix(vec3(0.885, 0.872, 0.862), vec3(0.985, 0.960, 0.935), 0.30 + 0.40 * wxN(vP * 1.3) + 0.30 * wxN(vP * 11.0)); c *= mix(vec3(1.0), vec3(0.70, 0.78, 0.87), hole * 0.75 * smoothstep(0.03, 0.16, D)); c = mix(c, c * vec3(0.84, 0.885, 0.935), packd); c *= 1.0 + 0.05 * clamp(mk.g * 3.0, 0.0, 1.0);
          float torn = smoothstep(0.25, 0.75, mk.b); c = mix(c, mix(vec3(0.16, 0.135, 0.105), vec3(0.33, 0.30, 0.27), wxN(vP * 17.0)), torn * 0.86);
          float dirt = packd * 0.10 * wxN(vP * 2.3); c *= 1.0 - dirt;
          diffuseColor.rgb = c * vec3(1.07, 1.0, 0.92); roughnessFactor = mix(0.95, 0.60, max(packd * 0.45, mk.a)); metalnessFactor = 0.0;
          if (uFine > 0.4 && dist < 16.0) { vec2 id = floor(vP * 85.0); float a = wxH(id), b = wxH(id + 17.0); vec3 fn = normalize(vec3(a - 0.5, 0.75, b - 0.5)), V = normalize((vec4(normalize(vViewPosition), 0.0) * viewMatrix).xyz); float s = pow(max(0.0, dot(reflect(-V, fn), normalize(vec3(0.35, 0.72, 0.28)))), 90.0) * step(0.55, wxH(id + 5.0)); totalEmissiveRadiance += vec3(0.50, 0.56, 0.66) * s * (1.0 - smoothstep(6.0, 16.0, dist)) * (1.0 - packd) * sfGl; }
        }
        #include <lights_physical_fragment>`); sh.uniforms.sfGl = this.gl = { value: 0.8 }; sh.fragmentShader = 'uniform float sfGl;\n' + sh.fragmentShader; };
    return m;
  }
  clear() { this.head = this.count = 0; this.grid.clear(); this.fresh.length = 0; for (const f of [this.near, this.far]) if (f) f.cx = NaN; this.dcx = NaN; this.job = null; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.CN; i++) { this.C[i].t = 0; this.cm.setMatrixAt(i, z); } this.cm.instanceMatrix.needsUpdate = true; }
  // x, y: world of the physics (y to the left); the textures live in x / z = -y
  stamp(x, y, yaw, hl, hw, press, churn, way, kind, smear, rim, across) {
    const k = this.head; this.head = (this.head + 1) % CAP; this.count = Math.min(CAP, this.count + 1); const s = this.S, o = k * F; s[o] = x; s[o + 1] = -y; s[o + 2] = -yaw; s[o + 3] = hl; s[o + 4] = hw; s[o + 5] = press; s[o + 6] = churn; s[o + 7] = way; s[o + 8] = kind; s[o + 9] = smear; s[o + 10] = rim; s[o + 11] = across; this.fresh.push(k); return k;
  }
  key(x, y) { return (Math.round(x * 5) + 5e5) * 2e6 + Math.round(y * 5) + 1e6; }
  // how far the snow in this place is already pressed by earlier wheels (0 .. 1)
  pressed(x, y) { const g = this.grid.get(this.key(x, y)); return g === undefined ? 0 : g; }
  press(x0, y0, x1, y1, p) { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.15)); for (let i = 0; i <= n; i++) { const k = this.key(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n), o = this.grid.get(k) || 0; if (p > o) this.grid.set(k, p); } if (this.grid.size > 60000) { let d = 15000; for (const k of this.grid.keys()) { this.grid.delete(k); if (--d < 0) break; } } }
  // ---- lumps
  clod(x, y, h, vx, vy, vh, s) { const c = this.C[this.ci], i = this.ci; this.ci = (this.ci + 1) % this.CN1; Object.assign(c, { t: 3, x, y, h, vx, vy, vh, s, a: Math.random() * 6, b: Math.random() * 6, w: (Math.random() - 0.5) * 22, i }); }
  moveClods(dt) { let ch = false; for (const c of this.C) { if (!(c.t > 0)) continue; ch = true; c.t -= dt; c.vh -= 9.81 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.h += c.vh * dt; c.a += c.w * dt; const d = this.depthAt ? this.depthAt(c.x, c.y) * (1 - 0.8 * this.pressed(c.x, c.y)) : 0, fl = d + c.s * 0.35; if (c.h < fl && c.vh < 0) { const v = Math.hypot(c.vx, c.vy); if (v > 1.2 && d < 0.05 && c.s > 0.012) { c.h = fl; c.vh *= -0.22; c.vx *= 0.55; c.vy *= 0.55; c.w *= 0.6; } else { c.t = 0; c.h = d > 0.05 ? d + c.s * 0.1 : fl; } }
      this.e.set(c.a, c.b, c.a * 0.7); this.qt.setFromEuler(this.e); this.v.set(c.x, c.h, -c.y); this.sv.setScalar(c.s); this.m4.compose(this.v, this.qt, this.sv); this.cm.setMatrixAt(c.i, this.m4); } if (ch) this.cm.instanceMatrix.needsUpdate = true; }
  // ---- textures
  draw(f, list, tx, ty, X0, Z0, X1, Z1, wipe) {   // one tile of the repeating plane, only inside the given rectangle (metres)
    const L = f.L, n = f.n, ox = tx * L, oz = ty * L, a = Math.max(0, Math.round((X0 - ox) / f.texel)), b = Math.max(0, Math.round((Z0 - oz) / f.texel)), c = Math.min(n, Math.round((X1 - ox) / f.texel)), d = Math.min(n, Math.round((Z1 - oz) / f.texel)); if (c <= a || d <= b) return false;
    f.rt.scissor.set(a, b, c - a, d - b); f.rt.scissorTest = true; this.r.setRenderTarget(f.rt); if (wipe) this.r.clear(true, false, false); let m = 0; const A = this.ib.array, S = this.S; for (const k of list) { const o = k * F, x = S[o], z = S[o + 1], r = Math.max(S[o + 3], S[o + 11]) * 1.45; if (x + r < ox + a * f.texel || x - r > ox + c * f.texel || z + r < oz + b * f.texel || z - r > oz + d * f.texel) continue; A.set(S.subarray(o, o + F), m * F); m++; }
    if (m) { this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, m * F); this.ib.needsUpdate = true; this.ig.instanceCount = m; const u = this.sm.material.uniforms; u.uO.value.set(ox, oz); u.uL.value = L; u.uTex.value = f.texel; this.r.render(this.ss, this.cam); } return true;
  }
  paint(f, list, X0, Z0, X1, Z1, wipe) { let any = false; for (let i = Math.floor(X0 / f.L); i * f.L < X1; i++) for (let j = Math.floor(Z0 / f.L); j * f.L < Z1; j++) any = this.draw(f, list, i, j, X0, Z0, X1, Z1, wipe) || any; return any; }
  follow(f, x, z) {
    const q = f.step, nx = Math.round(x / q) * q, nz = Math.round(z / q) * q, h = f.half, all = () => this.all ??= Array.from({ length: this.count }, (_, i) => i); let ch = false;
    if (!(Math.abs(nx - f.cx) < h && Math.abs(nz - f.cy) < h)) { f.cx = nx; f.cy = nz; return this.paint(f, all(), nx - h, nz - h, nx + h, nz + h, true); }
    if (nx !== f.cx) { const a = nx > f.cx ? [f.cx + h, nx + h] : [nx - h, f.cx - h]; this.paint(f, all(), a[0], f.cy - h, a[1], f.cy + h, true); f.cx = nx; ch = true; }
    if (nz !== f.cy) { const a = nz > f.cy ? [f.cy + h, nz + h] : [nz - h, f.cy - h]; this.paint(f, all(), f.cx - h, a[0], f.cx + h, a[1], true); f.cy = nz; ch = true; }
    if (this.fresh.length) ch = this.paint(f, this.fresh, f.cx - h, f.cy - h, f.cx + h, f.cy + h, false) || ch; return ch;
  }
  // the map of the untouched layer follows in small steps: new places lie 60 m away, so they may come a few frames later
  depthMap(x, z) {
    const n = this.DN, s = this.dt, q = 8, h = n / 2, put = (i, j) => { this.dd[((j % n + n) % n) * n + (i % n + n) % n] = Math.min(255, Math.round(this.depthAt((i + 0.5) * s, -(j + 0.5) * s) / DMAX * 255)); }, done = () => { SF.uDp.value.set(this.dcx * s, this.dcy * s, h * s, 1 / (n * s)); this.dtex.needsUpdate = true; };
    const cx = Math.round(x / s / q) * q, cz = Math.round(z / s / q) * q; if (!(Math.abs(cx - this.dcx) < h && Math.abs(cz - this.dcy) < h)) { this.job = null; this.dcx = cx; this.dcy = cz; for (let j = cz - h; j < cz + h; j++) for (let i = cx - h; i < cx + h; i++) put(i, j); return done(); }
    if (!this.job && (cx !== this.dcx || cz !== this.dcy)) { const ax = cx !== this.dcx, d = Math.sign(ax ? cx - this.dcx : cz - this.dcy) * q; this.job = { ax, d, k: 0 }; }
    const J = this.job; if (!J) return; const N = n * q, lag = Math.max(Math.abs(cx - this.dcx), Math.abs(cz - this.dcy)) / q, to = Math.min(N, J.k + 260 * Math.max(1, lag)), o = (J.ax ? this.dcx : this.dcy) + (J.d > 0 ? h : -h - q);
    for (; J.k < to; J.k++) { const a = o + J.k % q, b = (J.ax ? this.dcy : this.dcx) - h + Math.floor(J.k / q); J.ax ? put(a, b) : put(b, a); } if (J.k >= N) { if (J.ax) this.dcx += J.d; else this.dcy += J.d; this.job = null; done(); }
  }
  update(dt, x, y, on) {   // x, y of the player's car
    this.on = on; if (!on || !this.near) { if (this.mesh) this.mesh.visible = this.cm.visible = false; SF.uNr.value.z = SF.uFr.value.z = SF.uDp.value.z = 0; this.fresh.length = 0; return; }
    const z = -y, r = this.r; this.depthMap(x, z); this.moveClods(dt); this.all = null; const rt0 = r.getRenderTarget(), ac = r.autoClear, cc = r.getClearColor(this.cc ??= new THREE.Color()), ca = r.getClearAlpha(), sh = r.shadowMap.autoUpdate, sn = r.shadowMap.needsUpdate; r.autoClear = false; r.setClearColor(0, 0); r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    for (const f of [this.near, this.far]) { f.rt.texture.generateMipmaps = false; const ch = this.follow(f, x, z); f.rt.texture.generateMipmaps = true; if (ch) { const gl = r.getContext(), p = r.properties.get(f.rt.texture); r.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); r.state.unbindTexture(); } }
    this.fresh.length = 0; r.setRenderTarget(rt0); r.autoClear = ac; r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sh; r.shadowMap.needsUpdate = sn;
    SF.uNr.value.set(this.near.cx, this.near.cy, this.near.half, 1 / this.near.L); SF.uFr.value.set(this.far.cx, this.far.cy, this.far.half, 1 / this.far.L); this.mesh.visible = this.cm.visible = true; this.mesh.position.set(Math.round(x / 0.08) * 0.08, 0, Math.round(z / 0.08) * 0.08);
  }
}
