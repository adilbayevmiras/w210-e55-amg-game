// Smart upscaling: the scene is drawn into a smaller image, then rebuilt at the screen's own resolution.
// 'full' path: edge-directed 12-tap reconstruction followed by contrast-adaptive sharpening, written after the public FSR 1 algorithm
// (AMD FidelityFX Super Resolution 1, MIT licence). 'lite' path for phones: one pass, bicubic in five reads plus the same sharpening.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const SHARP = `vec3 sharpen(vec3 e, vec3 b, vec3 d, vec3 f, vec3 h, float k){ vec3 mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h));
  vec3 lo = mn / max(4.0 * mx, 1e-4), hi = (1.0 - mx) / min(4.0 * mn - 4.0, -1e-4), l = max(-lo, hi); float lobe = max(-0.1875, min(max(l.r, max(l.g, l.b)), 0.0)) * k;
  return clamp((lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0), 0.0, 1.0); }`;
const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
const EASU = `uniform sampler2D t; uniform vec2 sz; varying vec2 vUv;
  vec3 T(vec2 p){ return clamp(texelFetch(t, ivec2(clamp(p, vec2(0.0), sz - 1.0)), 0).rgb, 0.0, 1.0); } float L(vec3 c){ return c.g + 0.5 * (c.r + c.b); }
  void st(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e){
    float dx = d - b, lx = clamp(abs(dx) / max(max(abs(d - c), abs(c - b)), 1e-5), 0.0, 1.0), dy = e - a, ly = clamp(abs(dy) / max(max(abs(e - c), abs(c - a)), 1e-5), 0.0, 1.0);
    dir += vec2(dx, dy) * w; len += (lx * lx + ly * ly) * w; }
  void tp(inout vec3 C, inout float W, vec2 o, vec2 dir, vec2 l2, float lob, float clp, vec3 c){
    vec2 v = vec2(dot(o, dir), dot(o, vec2(-dir.y, dir.x))) * l2; float d = min(dot(v, v), clp), B = 0.4 * d - 1.0, A = lob * d - 1.0; B = 1.5625 * B * B - 0.5625; A *= A; C += c * B * A; W += B * A; }
  void main(){
    vec2 pp = vUv * sz - 0.5, fp = floor(pp); pp -= fp;
    vec3 b = T(fp + vec2(0, -1)), c = T(fp + vec2(1, -1)), e = T(fp + vec2(-1, 0)), f = T(fp), g = T(fp + vec2(1, 0)), h = T(fp + vec2(2, 0)), i = T(fp + vec2(-1, 1)), j = T(fp + vec2(0, 1)), k = T(fp + vec2(1, 1)), l = T(fp + vec2(2, 1)), n = T(fp + vec2(0, 2)), o = T(fp + vec2(1, 2));
    float bL = L(b), cL = L(c), eL = L(e), fL = L(f), gL = L(g), hL = L(h), iL = L(i), jL = L(j), kL = L(k), lL = L(l), nL = L(n), oL = L(o); vec2 dir = vec2(0.0); float len = 0.0;
    st(dir, len, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL); st(dir, len, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL); st(dir, len, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL); st(dir, len, pp.x * pp.y, gL, jL, kL, lL, oL);
    float r = dot(dir, dir); dir = r < 3.05e-5 ? vec2(1.0, 0.0) : dir / sqrt(r); len *= 0.5; len *= len;
    float s = 1.0 / max(abs(dir.x), abs(dir.y)); vec2 l2 = vec2(1.0 + (s - 1.0) * len, 1.0 - 0.5 * len); float lob = 0.5 - 0.29 * len, clp = 1.0 / lob; vec3 C = vec3(0.0); float W = 0.0;
    tp(C, W, vec2(0, -1) - pp, dir, l2, lob, clp, b); tp(C, W, vec2(1, -1) - pp, dir, l2, lob, clp, c); tp(C, W, vec2(-1, 1) - pp, dir, l2, lob, clp, i); tp(C, W, vec2(0, 1) - pp, dir, l2, lob, clp, j);
    tp(C, W, -pp, dir, l2, lob, clp, f); tp(C, W, vec2(-1, 0) - pp, dir, l2, lob, clp, e); tp(C, W, vec2(1, 1) - pp, dir, l2, lob, clp, k); tp(C, W, vec2(2, 1) - pp, dir, l2, lob, clp, l);
    tp(C, W, vec2(2, 0) - pp, dir, l2, lob, clp, h); tp(C, W, vec2(1, 0) - pp, dir, l2, lob, clp, g); tp(C, W, vec2(1, 2) - pp, dir, l2, lob, clp, o); tp(C, W, vec2(0, 2) - pp, dir, l2, lob, clp, n);
    gl_FragColor = vec4(clamp(C / W, min(min(f, g), min(j, k)), max(max(f, g), max(j, k))), 1.0);
  }`;
const RCAS = `uniform sampler2D t; uniform vec2 sz; uniform float k; varying vec2 vUv; ${SHARP}
  void main(){ vec2 q = 1.0 / sz; vec3 e = texture2D(t, vUv).rgb; gl_FragColor = vec4(k > 0.0 ? sharpen(e, texture2D(t, vUv - vec2(0, q.y)).rgb, texture2D(t, vUv - vec2(q.x, 0)).rgb, texture2D(t, vUv + vec2(q.x, 0)).rgb, texture2D(t, vUv + vec2(0, q.y)).rgb, k) : e, 1.0); }`;
const LITE = `uniform sampler2D t; uniform vec2 sz; uniform float k; varying vec2 vUv; ${SHARP}
  void main(){
    vec2 p = vUv * sz, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
    vec2 a = (c - 1.0) / sz, m = (c + w2 / w12) / sz, z = (c + 2.0) / sz;
    vec3 up = texture2D(t, vec2(m.x, a.y)).rgb, lf = texture2D(t, vec2(a.x, m.y)).rgb, ce = texture2D(t, m).rgb, rt = texture2D(t, vec2(z.x, m.y)).rgb, dn = texture2D(t, vec2(m.x, z.y)).rgb;
    float wu = w12.x * w0.y, wl = w0.x * w12.y, wc = w12.x * w12.y, wr = w3.x * w12.y, wd = w12.x * w3.y; vec3 e = (up * wu + lf * wl + ce * wc + rt * wr + dn * wd) / (wu + wl + wc + wr + wd);
    e = clamp(e, min(ce, min(min(up, dn), min(lf, rt))), max(ce, max(max(up, dn), max(lf, rt)))); vec2 q = 0.75 / sz;
    gl_FragColor = vec4(sharpen(e, texture2D(t, vUv - vec2(0, q.y)).rgb, texture2D(t, vUv - vec2(q.x, 0)).rgb, texture2D(t, vUv + vec2(q.x, 0)).rgb, texture2D(t, vUv + vec2(0, q.y)).rgb, k), 1.0);
  }`;
export class Upscaler {
  constructor() {
    const u = () => ({ t: { value: null }, sz: { value: new THREE.Vector2() }, k: { value: 0.8 } });
    this.easu = new FullScreenQuad(mat(EASU, u())); this.rcas = new FullScreenQuad(mat(RCAS, u())); this.lite = new FullScreenQuad(mat(LITE, u())); this.mid = null;
  }
  // tex: finished picture in display colours, iw x ih; ow x oh: the canvas
  draw(r, tex, iw, ih, ow, oh, lite) {
    const run = (q, t, w, h, k, target) => { const u = q.material.uniforms; u.t.value = t; u.sz.value.set(w, h); u.k.value = k; r.setRenderTarget(target); q.render(r); };
    if (iw >= ow - 1 && ih >= oh - 1) { run(this.rcas, tex, iw, ih, 0, null); return; }
    if (lite) { run(this.lite, tex, iw, ih, 0.75, null); return; }
    if (!this.mid || this.mid.width !== ow || this.mid.height !== oh) { this.mid?.dispose(); this.mid = new THREE.WebGLRenderTarget(ow, oh, { depthBuffer: false }); }
    run(this.easu, tex, iw, ih, 0, this.mid); run(this.rcas, this.mid.texture, ow, oh, 0.55, null);
  }
}
export const UPSCALE = { live: ['Живая картинка', 0.77], quality: ['Качество', 0.77], balance: ['Баланс', 0.64], speed: ['Скорость', 0.5], off: ['Выкл', 1] };
