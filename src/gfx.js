// Graphics pipeline: physical sky + sky reflections, bloom, SMAA, colour grade / vignette, quality presets.
import facCol from './facade/col.webp';
import facMask from './facade/mask.webp';
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { Upscaler, UPSCALE } from './upscale.js';
import { Temporal } from './temporal.js';

export const QUALITY = {
  ultra: { label: 'Ультра', pr: 2.0, mp: 6, shadow: 4096, shadowBox: 70, bloom: 0.5, grade: true },
  high: { label: 'Высокая', pr: 1.5, mp: 4.5, shadow: 1536, shadowBox: 36, bloom: 0.5, grade: true },
  medium: { label: 'Средняя', pr: 2.0, mp: 3.5, shadow: 1024, shadowBox: 28, bloom: 0, grade: false },
  low: { label: 'Телефон', pr: 2.0, mp: 3, shadow: 1024, shadowBox: 18, bloom: 0, grade: false, low: true },   // phones: a small shadow map around the car, no post-processing, shorter draw distance
};

// Film curve for every quality level. The stock one washes colours out towards white; this keeps the hue, warms the daylight a little
// and leaves saturation where the eye expects it.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 ACESFilmicToneMapping(', `vec3 filmC(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 ACESFilmicToneMapping(vec3 color) {
  float day = 1.0 - smoothstep(0.8, 1.0, toneMappingExposure); color *= toneMappingExposure * mix(vec3(1.0), vec3(1.012, 1.0, 0.972), day);
  float l = dot(color, vec3(0.2126, 0.7152, 0.0722)), hi = smoothstep(0.55, 2.2, l); color = max(vec3(0.0), mix(vec3(l), color, mix(1.12, 1.28, day) - 0.22 * hi));
  color *= mix(1.0, mix(0.80, 1.0, smoothstep(0.0, 0.30, l)), day); float p = max(color.r, max(color.g, color.b)) + 1e-5; return mix(filmC(color), color * (filmC(vec3(p)).x / p), 0.5);
}
vec3 stockACES(`);
// Everything after the 3D picture in one pass: speed blur, glow, grade (slight contrast S-curve, warm highlights / cool shadows, vignette), film curve, display colours.
// It used to be five full-screen passes through multisampled float buffers, the hottest part of the frame.
const finishMat = () => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
  uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, bloomK: { value: 0 }, speed: { value: 0 }, vignette: { value: 0.32 }, warm: { value: 1.0 }, night: { value: 0 }, toneMappingExposure: { value: 1 } },
  vertexShader: 'precision highp float; in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `precision highp float; precision highp sampler2D;
    uniform sampler2D tDiffuse, tBloom; uniform float bloomK, speed, vignette, warm, night; in vec2 vUv; out vec4 outC;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    // a broken (NaN / infinite) pixel becomes black: test the bits, compilers drop x != x
    bool bad(float x){ return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }
    vec3 safe(vec3 c){ if (bad(c.r) || bad(c.g) || bad(c.b)) return vec3(0.0); return clamp(c, 0.0, 16.0); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d); vec3 c = safe(texture(tDiffuse, vUv).rgb);
      if (speed > 0.01) { float e = smoothstep(0.12, 0.6, sqrt(r2)); if (e > 0.0) { vec3 a = c; for (int i = 1; i <= 5; i++) a += safe(texture(tDiffuse, vUv - d * (float(i) * 0.2 * speed * 0.045 * e)).rgb); c = a / 6.0; } }
      if (bloomK > 0.0) c += texture(tBloom, vUv).rgb * bloomK;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), t = smoothstep(0.05, 1.2, l);
      c *= mix(mix(vec3(0.99, 1.0, 1.015), vec3(0.9, 0.96, 1.12), night), mix(vec3(1.05, 1.0, 0.94), vec3(1.0, 0.98, 0.95), night), t * warm);
      c = mix(vec3(l), c, 1.08); c *= clamp(1.0 - r2 * vignette * 2.2, 0.0, 1.0);
      outC = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0));
    }` });
// the stock bloom without its last step (drawing itself back into the big multisampled picture)
class Glow extends UnrealBloomPass {
  make(r, tex) {
    if (!this.capped) { this.capped = true; const h = this.materialHighPassFilter; h.fragmentShader = h.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = min(texture2D( tDiffuse, vUv ), vec4(4.0));'); h.needsUpdate = true; for (const m of this.separableBlurMaterials) { const c = m.uniforms.gaussianCoefficients; if (c) { const n = c.value.length, sg = n / 2.7; c.value = c.value.map((_, i) => Math.exp(-0.5 * i * i / (sg * sg)) / sg * 0.399); } } }   // the stock blur is cut off at one sigma: every lamp got a square halo
    const Q = this.fsQuad, ac = r.autoClear; r.autoClear = false; const run = (m, t) => { Q.material = m; r.setRenderTarget(t); Q.render(r); };
    this.highPassUniforms.tDiffuse.value = tex; this.highPassUniforms.luminosityThreshold.value = this.threshold; run(this.materialHighPassFilter, this.renderTargetBright); let src = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) { const m = this.separableBlurMaterials[i], u = m.uniforms; u.colorTexture.value = src.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; run(m, this.renderTargetsHorizontal[i]); u.colorTexture.value = this.renderTargetsHorizontal[i].texture; u.direction.value = UnrealBloomPass.BlurDirectionY; run(m, this.renderTargetsVertical[i]); src = this.renderTargetsVertical[i]; }
    const u = this.compositeMaterial.uniforms; u.bloomStrength.value = this.strength; u.bloomRadius.value = this.radius; u.bloomTintColors.value = this.bloomTintColors; run(this.compositeMaterial, this.renderTargetsHorizontal[0]); r.autoClear = ac; return this.renderTargetsHorizontal[0].texture;
  }
}

// procedural cloud layer on a dome: fbm noise drifting with the wind, lit from the sun side
// the noise is drawn once into a texture that repeats; per pixel the sky then needs two reads instead of forty noise steps
function cloudTexture(renderer) {
  const N = 1024, rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  const q = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 vUv;
    float h(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 97.31); }
    float n(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 a = mod(i, w), b = mod(i + 1.0, w); return mix(mix(h(a), h(vec2(b.x, a.y)), f.x), mix(h(vec2(a.x, b.y)), h(b), f.x), f.y); }
    void main(){ float v = 0.0, a = 0.5, w = 16.0; for (int i = 0; i < 5; i++) { v += a * n(vUv * w + vec2(float(i) * 3.0), w); w *= 2.0; a *= 0.5; } gl_FragColor = vec4(v, v, v, 1.0); }` }));
  const p = renderer.getRenderTarget(); renderer.setRenderTarget(rt); q.render(renderer); renderer.setRenderTarget(p); q.dispose(); return rt.texture;
}
export function cloudDome(radius, renderer) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
    uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uCover: { value: 0.46 }, tN: { value: cloudTexture(renderer) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime; uniform vec3 uSun; uniform float uCover; uniform sampler2D tN; varying vec3 vDir;
      void main(){
        if (vDir.y < 0.02) discard;
        vec2 uv = vDir.xz / (vDir.y + 0.12) * 1.6 + vec2(uTime * 0.006, uTime * 0.002);
        float d = texture2D(tN, uv / 16.0).r, d2 = texture2D(tN, (uv + uSun.xz * 0.06) / 16.0).r;
        float a = smoothstep(uCover, uCover + 0.28, d);
        float light = clamp(0.6 + (d - d2) * 4.0, 0.25, 1.15);
        vec3 col = mix(vec3(0.62, 0.66, 0.74), vec3(1.0, 0.97, 0.92), light);
        float horizon = smoothstep(0.02, 0.22, vDir.y);
        gl_FragColor = vec4(col * 1.6, a * horizon * 0.92);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), m); mesh.frustumCulled = false; mesh.renderOrder = -1;
  return mesh;
}

export class Graphics {
  constructor(renderer, scene, camera, quality = 'high') {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    // physical (Preetham) sky; rendered into a PMREM so paint, glass and water reflect the real sky
    this.sky = new Sky(); this.sky.scale.setScalar(9000); this.sky.frustumCulled = false; this.sky.renderOrder = 50;   // after the city: only the open sky is worked out
    const u = this.sky.material.uniforms; u.turbidity.value = 5.5; u.rayleigh.value = 1.35; u.mieCoefficient.value = 0.0035; u.mieDirectionalG.value = 0.86;
    this.sunDir = new THREE.Vector3(); this.setSun(28, 215);
    this.skyScene = new THREE.Scene(); this.envRT = null;
    this.setQuality(quality);
  }
  setSun(elevDeg, azDeg) {
    const phi = THREE.MathUtils.degToRad(90 - elevDeg), th = THREE.MathUtils.degToRad(azDeg);
    this.sunDir.setFromSphericalCoords(1, phi, th); this.sky.material.uniforms.sunPosition.value.copy(this.sunDir);
  }
  bakeEnv() {
    // sky only -> PMREM environment
    const s = this.sky; const parent = s.parent; this.skyScene.add(s);
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(this.skyScene, 0, 1, 20000); if (parent) parent.add(s); else this.skyScene.remove(s);
    return this.envRT.texture;
  }
  // device pixels per CSS pixel: limited by the preset, by a total pixel budget (big Retina windows) and on computers a bit lower for the light presets
  ratio() {
    const d = window.devicePixelRatio || 1, desk = !matchMedia('(pointer: coarse)').matches, top = Math.min(d, desk && this.Q.bloom === 0 ? 1.5 : this.Q.pr);
    return Math.max(Math.min(1, d), Math.min(top, Math.sqrt(this.Q.mp * (this.eco ? 0.6 : 1) * 1e6 / Math.max(1, innerWidth * innerHeight))));
  }
  get live() { return this.up === 'live' && !this.direct && !this.noLive; }
  k() { return (UPSCALE[this.up] || UPSCALE.off)[1]; }
  inner() { return this.ratio() * this.k() * (this.scale || 1); }   // what the 3D scene is drawn at
  outer() { if (this.direct || this.k() === 1) return this.inner(); return Math.max(this.inner(), Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((this.q === 'ultra' ? 6e6 : 2.2e6) / Math.max(1, innerWidth * innerHeight)))); }
  setQuality(q) {
    this.q = q; const Q = QUALITY[q] || QUALITY.high; this.Q = Q;
    this.scale = this.scale || 1; this.scaler = this.scaler || new Upscaler(); this.renderer.setPixelRatio(this.outer());
    const w = innerWidth, h = innerHeight; this.dropTargets();
    if (Q.grade) {
      const ext = this.renderer.extensions; this.float = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'); this.finish = this.finish || new FullScreenQuad(finishMat());
      this.bloom = Q.bloom > 0 && this.float ? new Glow(new THREE.Vector2(w * Q.bloom, h * Q.bloom), 0.45, 0.55, 0.9) : null; this.composer = true;
    } else { this.bloom = null; this.composer = false; }
    this.blackFrames = 0; this.checkN = 0;
    this.setNight(this.night || false);
  }
  setNight(n) {
    this.night = n;
    if (this.bloom) { this.bloom.strength = 0.5; this.bloom.threshold = 1.5; this.bloom.radius = 0.45; }   // only real light sources glow, and only at night
    if (this.finish) { const u = this.finish.material.uniforms; u.night.value = n ? 1 : 0; u.vignette.value = n ? 0.42 : 0.3; }
  }
  dropTargets() { this.temporal?.dispose(); for (const k of ['hdr', 'ldr', 'rt']) { this[k]?.dispose(); this[k] = null; } this.bloom?.dispose(); this.bloom = null; }
  resize(w, h) {
    const i = this.inner(); this.renderer.setPixelRatio(this.outer()); this.renderer.setSize(w, h, false); this.iw = Math.max(1, Math.floor(w * i)); this.ih = Math.max(1, Math.floor(h * i));
    if (this.composer) { this.hdr?.setSize(this.iw, this.ih); this.ldr?.setSize(this.iw, this.ih); this.bloom?.setSize(this.iw * this.Q.bloom, this.ih * this.Q.bloom); }
  }
  // dynamic resolution: drop the render scale when frames get slow, raise it again when there is headroom
  setScale(s) {
    // never below 1.6 (phones; 1.35 if the phone really cannot cope) or 1.25 device pixels per CSS pixel (or the full screen resolution if that is lower): under that phones show blocks
    const touch = matchMedia('(pointer: coarse)').matches, full = this.ratio(), low = Math.max(0.6, Math.min(1, (touch ? (this.dire ? 1.35 : 1.6) : this.k() < 1 ? 1.0 : 1.25) / (full * this.k()))); s = Math.max(low, Math.min(1, s)); this.atFloor = s <= low + 0.01; this.atMin = this.atFloor && (!touch || !!this.dire); if (Math.abs(s - (this.scale || 1)) < 0.01) return; this.scale = s;
    this.resize(innerWidth, innerHeight);
  }
  setSpeed(v) { if (this.finish) this.finish.material.uniforms.speed.value = v; }
  // every shader is prepared before the drive, not at the moment something first comes into view (that was a freeze in the middle of the road)
  prepare() { const r = this.renderer, p = r.getRenderTarget(); this.render(); r.setRenderTarget(this.direct ? null : this.composer ? this.hdr : this.rt); r.compile(this.scene, this.camera); r.setRenderTarget(p); }
  // how long the graphics chip really works on a frame (where the browser tells it): the resolution then follows the load, not only the frame rate
  timed(fn) {
    const gl = this.renderer.getContext(); if (this.tq === undefined) { this.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.tn = 0; this.gpu = 0; }
    const T = this.tq; if (!T) return fn();
    if (this.tw) { if (gl.getQueryParameter(this.tw, gl.QUERY_RESULT_AVAILABLE)) { const ms = gl.getQueryParameter(this.tw, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(T.GPU_DISJOINT_EXT) && ms > 0 && ms < 200) this.gpu = this.gpu ? this.gpu * 0.8 + ms * 0.2 : ms; gl.deleteQuery(this.tw); this.tw = null; } return fn(); }
    if (++this.tn % 10) return fn(); const q = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, q); try { fn(); } finally { gl.endQuery(T.TIME_ELAPSED_EXT); this.tw = q; }
  }
  render() {
    const r = this.renderer;
    if (this.direct) r.render(this.scene, this.camera);
    else {
      let tex; const live = this.live; if (live !== this.wasLive) { this.dropTargets(); this.wasLive = live; if (this.Q.bloom > 0 && this.float && this.composer) this.bloom = new Glow(new THREE.Vector2(this.iw * this.Q.bloom, this.ih * this.Q.bloom), 0.45, 0.55, 0.9); this.setNight(this.night); } if (live) { this.temporal = this.temporal || new Temporal(r); this.temporal.shift(this.camera, this.iw, this.ih); }
      const over = live ? (this.world?.over || []).filter(m => m.visible) : []; for (const m of over) m.visible = false;   // drops and flakes are finer than the memory of the filter: they are drawn on the finished picture
      if (this.composer) {
        if (!this.hdr) { this.hdr = new THREE.WebGLRenderTarget(this.iw, this.ih, { type: this.float ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: live ? 0 : 4 }); if (live) this.hdr.depthTexture = new THREE.DepthTexture(this.iw, this.ih, THREE.UnsignedIntType); this.ldr = new THREE.WebGLRenderTarget(this.iw, this.ih, { depthBuffer: false }); this.bloom?.setSize(this.iw * this.Q.bloom, this.ih * this.Q.bloom); }
        r.setRenderTarget(this.hdr); r.render(this.scene, this.camera); const u = this.finish.material.uniforms, glow = this.bloom && this.night; u.tBloom.value = glow ? this.bloom.make(r, this.hdr.texture) : null; u.bloomK.value = glow ? 1 : 0;
        u.tDiffuse.value = this.hdr.texture; u.toneMappingExposure.value = r.toneMappingExposure; r.setRenderTarget(this.ldr); this.finish.render(r); tex = this.ldr.texture;
      }
      else {
        // 8-bit picture in display colours, the same as drawing straight to the canvas (the flag makes three.js apply tone mapping and sRGB here too)
        if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(4, 4, { samples: live ? 0 : 4 }); if (live) this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.rt.texture.internalFormat = 'RGBA8'; this.rt.isXRRenderTarget = true; }
        if (this.rt.width !== this.iw || this.rt.height !== this.ih) this.rt.setSize(this.iw, this.ih);
        r.setRenderTarget(this.rt); r.render(this.scene, this.camera); tex = this.rt.texture;
      }
      if (live) { const W = this.world || {}, night = this.night ? 1 : 0, hi = this.q === 'high' || this.q === 'ultra'; this.temporal.draw(r, tex, (this.composer ? this.hdr : this.rt).depthTexture, this.camera, tex.image.width, tex.image.height, r.domElement.width, r.domElement.height, { light: this.q !== 'low' || W.wet > 0, rays: hi ? 9 : 6, ao: 0.85, shadow: night || W.dull ? 0 : 0.5, wet: hi || this.q === 'medium' ? 0.6 * (W.wet || 0) : 0, movers: W.movers, sun: this.sunDir, car: W.car, body: W.body, box: W.box, speed: W.speed || 0, cut: W.cut, sharp: 0.7, clar: this.q === 'low' ? 0 : 0.55 }); this.temporal.unshift(this.camera); if (over.length) { const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(null); for (const m of over) { const u = m.material.uniforms; u.uLive.value = 1; u.uDep.value = (this.composer ? this.hdr : this.rt).depthTexture; u.uRes.value.set(r.domElement.width, r.domElement.height); if (u.uPz) { const e = this.camera.projectionMatrix.elements; u.uPz.value.set(e[10], e[14]); } m.visible = true; r.render(m, this.camera); u.uLive.value = 0; } r.autoClear = ac; } }
      else this.scaler.draw(r, tex, tex.image.width, tex.image.height, r.domElement.width, r.domElement.height, this.q !== 'ultra');   // the full two-pass version took 40 % of the frame on a laptop: only for 'ultra'
    }
    // safety net: if the post-processing chain outputs a black screen on this GPU, fall back to direct rendering
    if (!this.direct && this.checkN < 200 && (++this.checkN % 25 === 0)) {
      const gl = this.renderer.getContext(), px = new Uint8Array(4); let lit = 0;
      for (const [fx, fy] of [[0.5, 0.75], [0.25, 0.5], [0.75, 0.5], [0.5, 0.3]]) { gl.readPixels(Math.floor(gl.drawingBufferWidth * fx), Math.floor(gl.drawingBufferHeight * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (px[0] + px[1] + px[2] > 6) lit++; }
      this.blackFrames = lit ? 0 : this.blackFrames + 1;
      if (this.blackFrames >= 4) { this.fallback = true; if (!this.composer) this.direct = true; this.setQuality('medium'); this.onFallback?.(); }
    }
  }
}

// Moving-water material: two scrolling procedural normal maps blended in the shader, sky reflections via the environment,
// fresnel darkening of the depths and a sun glitter term.
export function waterMaterial() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const img = g.createImageData(S, S);
  // tileable height field from a few sine octaves, converted to normals
  const H = new Float32Array(S * S);
  const waves = []; for (let k = 0; k < 24; k++) waves.push([1 + Math.floor(Math.random() * 6), Math.floor(Math.random() * 7) - 3, Math.random() * 6.28, 1 / (1 + k * 0.35)]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let h = 0; for (const [a, b, p, amp] of waves) h += Math.sin(6.2832 * (a * x + b * y) / S + p) * amp; H[y * S + x] = h; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = H[y * S + (x + 1) % S] - H[y * S + (x - 1 + S) % S], dy = H[((y + 1) % S) * S + x] - H[((y - 1 + S) % S) * S + x];
    const nx = -dx * 0.35, ny = -dy * 0.35, nz = 1, l = Math.hypot(nx, ny, nz); const i = (y * S + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const nt = new THREE.CanvasTexture(c); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(60, 60);
  const m = new THREE.MeshStandardMaterial({ color: 0x1b3f52, roughness: 0.06, metalness: 0.0, normalMap: nt, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.25 });
  m.defines = Object.assign(m.defines || {}, { WX_WATER: '' }); m.userData.time = { value: 0 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = m.userData.time;
    sh.fragmentShader = 'uniform float uTime;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec3 n1 = texture2D(normalMap, vNormalMapUv + vec2(uTime * 0.011, uTime * 0.004)).xyz * 2.0 - 1.0;
      vec3 n2 = texture2D(normalMap, vNormalMapUv * 1.9 + vec2(-uTime * 0.007, uTime * 0.013)).xyz * 2.0 - 1.0;
      vec3 mapN = normalize(vec3((n1.xy + n2.xy) * normalScale, n1.z * n2.z));
      normal = normalize(tbn * mapN);
    `).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
      diffuseColor.rgb *= mix(1.0, 0.55, fres);`);
  };
  return m;
}

// Facade shader for instanced buildings: per-instance floors / window grid from world position, glass vs wall
// roughness and metalness, randomly lit windows at night. aStyle = (seed, glassiness, floorH, bayW)
// shop signs: invented generic words (no brands), 4 x 6 atlas
function signAtlas() {
  const W = ['ДҮКЕН', 'ДӘРІХАНА', 'КОФЕ', 'НАН', 'АЗЫҚ-ТҮЛІК', 'ШАШТАРАЗ', 'ГҮЛДЕР', 'АСХАНА', 'ОПТИКА', 'КІТАП', 'ДОНЕР', 'СПОРТЗАЛ', 'СҰЛУЛЫҚ', 'КИІМ', 'БАЛАЛАР ӘЛЕМІ', 'ХИМЧИСТКА', 'РЕМОНТ', 'САЛАТ-БАР', 'ТОЙХАНА', 'ЕМХАНА', 'ТІЛ МЕКТЕБІ', 'ЗЕРГЕР', 'АВТОБӨЛШЕК', 'МАНТЫ'], K = ['#c2272d', '#14713f', '#4a2c1a', '#c9861a', '#1759a8', '#222428', '#a02563', '#c4501b', '#0f7f8c', '#3a3f86', '#b3261e', '#1b1c1f'];
  const c = document.createElement('canvas'); c.width = 1024; c.height = 768; const g = c.getContext('2d'); W.forEach((t, i) => { const x = i % 4 * 256, y = Math.floor(i / 4) * 128; g.fillStyle = K[(i * 5) % 12]; g.fillRect(x, y, 256, 128); g.fillStyle = '#fff'; let f = 62; do { g.font = `800 ${f}px Montserrat, Arial, sans-serif`; f -= 3; } while (g.measureText(t).width > 224); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 128, y + 66); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// Facades of the instanced buildings: every bay is a picture rendered from a 3D model (facade/mods.py), kept as layers of one mipmapped array texture.
// Alpha says what a pixel is: 1 tinted wall, 0.5 frames and trim, 0 glass. aStyle = (seed, kind, floor height, bay width).
// Kinds: 0 panel, 1 brick, 2 porcelain tiles, 3 render with timber, 4 ribbon windows, 5 fins, 6 curtain wall, 7 flush glass, 8 deep grid, 9 stone, 10 glazed loggias, 11 dark loggias.
const FAC = { n: 24, u: { value: null } };
function facadeTexture() {
  if (FAC.u.value) return FAC.u; const mk = (d, w, h, n) => { const t = new THREE.DataArrayTexture(d, w, h, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  FAC.u.value = mk(new Uint8Array(4 * FAC.n).fill(150), 1, 1, FAC.n);
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  Promise.all([load(facCol), load(facMask)]).then(([a, b]) => {   // sheets of 6 x 4 bays
    const S = a.width / 6, c = document.createElement('canvas'); c.width = a.width; c.height = a.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(a, 0, 0); const A = g.getImageData(0, 0, c.width, c.height).data; g.drawImage(b, 0, 0, c.width, c.height); const B = g.getImageData(0, 0, c.width, c.height).data, D = new Uint8Array(S * S * 4 * FAC.n);
    for (let l = 0; l < FAC.n; l++) { const ox = l % 6 * S, oy = (l / 6 | 0) * S; for (let y = 0; y < S; y++) for (let x = 0, p = (l * S * S + (S - 1 - y) * S) * 4, q = ((oy + y) * c.width + ox) * 4; x < S; x++, p += 4, q += 4) { D[p] = A[q]; D[p + 1] = A[q + 1]; D[p + 2] = A[q + 2]; D[p + 3] = B[q + 1]; } }
    const old = FAC.u.value; FAC.u.value = mk(D, S, S, FAC.n); old.dispose(); FAC.ready = true;
  }).catch(e => console.warn('facades', e));
  return FAC.u;
}
export const facadesReady = () => !!FAC.ready;
export function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.0 }); m.userData.night = { value: 0 }; m.userData.time = { value: 0 }; m.userData.room = { value: 100 }; const atlas = signAtlas(), fac = facadeTexture();
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = m.userData.night; sh.uniforms.uT = m.userData.time; sh.uniforms.uRoom = m.userData.room; sh.uniforms.uSigns = { value: atlas }; sh.uniforms.uFac = fac;
    sh.vertexShader = 'attribute vec4 aStyle; varying vec3 vVD; varying vec4 vStyle; varying vec4 vUW; varying vec3 vFN; varying float vTop;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), lp = position * sc; vStyle = vec4(abs(aStyle.x), aStyle.yzw); vFN = normal; float base = instanceMatrix[3][1]; vTop = max(step(1.0, base), step(aStyle.x, -0.5));
      if (abs(normal.x) > 0.5) vUW = vec4((normal.x > 0.0 ? -lp.z : lp.z) + sc.z * 0.5, lp.y, sc.z, sc.y); else vUW = vec4((normal.z > 0.0 ? lp.x : -lp.x) + sc.x * 0.5, lp.y, sc.x, sc.y);
      { vec3 ax = instanceMatrix[0].xyz / sc.x, az = instanceMatrix[2].xyz / sc.z, vd = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz - cameraPosition, T = abs(normal.x) > 0.5 ? (normal.x > 0.0 ? -az : az) : (normal.z > 0.0 ? ax : -ax); vVD = vec3(dot(vd, T), vd.y, -dot(vd, ax * normal.x + az * normal.z)); }`);
    sh.fragmentShader = `uniform float uNight; uniform float uT; uniform float uRoom; varying vec3 vVD; uniform sampler2D uSigns; uniform highp sampler2DArray uFac; varying vec4 vStyle; varying vec4 vUW; varying vec3 vFN; varying float vTop;
float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31 + p.y); }
float gGlass, gFlat; vec2 gTilt; vec3 gLit;
// a room behind the glass: the view ray is followed to the walls, floor or ceiling, then furniture, a person and curtains stand at their own depth
vec3 roomAt(vec2 p, vec2 s, float dep, vec3 d, vec2 id, float shop, out float tv){
  float a = h21(id + 1.1), b = h21(id + 5.7), e = h21(id + 9.3), g = h21(id + 13.9); vec3 iv = 1.0 / max(abs(d), vec3(1e-3));
  float tx = (d.x > 0.0 ? s.x - p.x : p.x) * iv.x, ty = (d.y > 0.0 ? s.y - p.y : p.y) * iv.y, tz = dep * iv.z, tm = min(tx, min(ty, tz)); vec3 h = vec3(p, 0.0) + d * tm;
  vec3 wall = mix(mix(vec3(0.80, 0.72, 0.60), vec3(0.62, 0.70, 0.68), step(0.5, a)), vec3(0.78, 0.76, 0.74), step(0.72, b)), c; tv = 0.0;
  if (tm == tz) { c = wall; vec2 q = h.xy - vec2(s.x * (0.25 + 0.5 * e), 1.75);
    if (shop > 0.5) { float sh = fract(h.y / 0.55); c = h.y < 2.5 ? mix(vec3(0.30, 0.26, 0.22), 0.35 + 0.6 * vec3(h21(floor(vec2(h.x * 5.0, h.y / 0.55)) + id), h21(floor(vec2(h.x * 5.0, h.y / 0.55)) + id + 3.0), h21(floor(vec2(h.x * 5.0, h.y / 0.55)) + id + 6.0)), step(0.16, sh) * step(sh, 0.82)) : wall; }
    else if (g > 0.45) { vec2 k = abs(q) - vec2(0.55, 0.36); if (max(k.x, k.y) < 0.0) c = max(k.x, k.y) > -0.05 ? vec3(0.22, 0.17, 0.12) : mix(vec3(0.25, 0.42, 0.50), vec3(0.72, 0.42, 0.24), fract(a * 7.0 + q.y)); }
    else { vec2 k = abs(q + vec2(0.0, 0.05)) - vec2(0.62, 0.38); tv = step(max(k.x, k.y), 0.0); c = mix(c, vec3(0.03), tv); } }
  else if (tm == ty) { if (d.y > 0.0) { float r = length(h.xz - vec2(s.x, dep) * 0.5); c = vec3(0.86) + vec3(1.6, 1.35, 1.0) * smoothstep(0.34, 0.24, r) + 0.35 * smoothstep(1.6, 0.2, r); } else c = mix(vec3(0.42, 0.29, 0.18), vec3(0.50, 0.46, 0.42), step(0.55, e)) * (0.85 + 0.2 * step(0.5, fract(h.x * 3.3))); }
  else c = wall * 0.82;
  c *= 1.0 - 0.38 * h.z / dep;
  float t1 = 0.68 * dep * iv.z; if (t1 < tm) { vec2 q = p + d.xy * t1; float x = abs(q.x - s.x * (0.3 + 0.4 * b)), w = 0.75 + 0.5 * a; vec3 f = mix(vec3(0.36, 0.20, 0.15), vec3(0.24, 0.32, 0.38), a) * (0.8 + 0.4 * e);
    if (x < w && q.y < (x > w - 0.16 ? 0.66 : 0.88)) { c = f * (q.y > 0.46 ? 1.0 : 0.72); tv = 0.0; } if (e > 0.55) { vec2 k = q - vec2(s.x * (b > 0.5 ? 0.14 : 0.86), 1.1); if (length(k * vec2(1.0, 0.75)) < 0.34 && k.y > -0.4) c = vec3(0.10, 0.27, 0.10) * (0.7 + 0.6 * h21(floor(k * 14.0))); else if (abs(k.x) < 0.13 && q.y < 0.72 && q.y > 0.4) c = vec3(0.62, 0.35, 0.22); } }
  if (h21(id + 21.0) > (shop > 0.5 ? 0.35 : 0.66)) { float t2 = 0.42 * dep * iv.z; if (t2 < tm) { vec2 q = p + d.xy * t2; float ph = uT * (0.10 + 0.12 * a) + g * 40.0, mv = sin(ph) * 0.62 + sin(ph * 0.37 + a) * 0.38; q.x -= s.x * (0.5 + 0.30 * mv); float st = abs(sin(uT * 3.2 + g * 9.0)) * min(1.0, abs(cos(ph)) * 1.4);
    float bd = abs(q.x) - (q.y > 0.82 ? 0.21 - 0.05 * smoothstep(1.25, 1.5, q.y) : 0.16); bool leg = q.y < 0.82 && abs(q.x) < 0.035 + 0.05 * st * (0.82 - q.y);
    if (length(q - vec2(0.0, 1.64)) < 0.125) c = q.y > 1.67 ? vec3(0.07, 0.05, 0.04) : vec3(0.72, 0.50, 0.38); else if (bd < 0.0 && q.y < 1.48 && q.y > 0.0 && !leg) c = q.y > 0.82 ? mix(vec3(0.60, 0.16, 0.14), vec3(0.16, 0.30, 0.52), step(0.5, b)) * (0.7 + 0.8 * e) : vec3(0.10, 0.11, 0.15); if (bd < 0.0) tv = 0.0; } }
  if (shop < 0.5 && g < 0.82) { float cw = s.x * (0.12 + 0.20 * a), x = p.x + d.x * 0.12 * iv.z, xe = min(x, s.x - x); if (xe < cw) { c = mix(vec3(0.84, 0.80, 0.72), mix(vec3(0.55, 0.32, 0.26), vec3(0.34, 0.44, 0.42), step(0.5, b)), step(0.55, e)) * (0.74 + 0.22 * sin(x * 38.0)); tv = 0.0; } }
  return c;
}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        gGlass = 0.0; gFlat = 0.0; gTilt = vec2(0.0); gLit = vec3(0.0); float seed = floor(vStyle.x * 32.0 + 0.5) / 32.0, K = floor(vStyle.y + 0.5), u = vUW.x, y = vUW.y, W = vUW.z, H = vUW.w;
        vec2 dUx = dFdx(vUW.xy), dUy = dFdy(vUW.xy);
        if (abs(vFN.y) > 0.5) { diffuseColor.rgb = vec3(0.34, 0.345, 0.35) * (0.88 + 0.24 * h21(floor(vUW.xy * 0.7) + 5.0)); if (vFN.y < 0.0) gLit = vec3(0.10, 0.105, 0.11) * (1.0 - uNight); }
        else {
          float g0 = vTop > 0.5 ? 0.0 : min(4.0, H * 0.5), top = H - 0.25, live = K > 3.5 && K < 9.5 ? 1.0 : 0.0, flush = K > 4.5 && K < 7.5 ? 1.0 : 0.0; bool gnd = y < g0, gable = K < 3.5 && abs(vFN.x) > 0.5 && W < 22.0 && fract(seed * 0.317) > 0.3;
          float bw = gnd ? 4.4 : vStyle.w, nb = max(1.0, floor(W / bw + 0.5)); bw = W / nb; float nf = max(1.0, floor((top - g0) / vStyle.z + 0.4)), fh = gnd ? g0 : (top - g0) / nf, yy = gnd ? clamp(y, 0.01, g0 - 0.01) : clamp(y - g0, 0.01, top - g0 - 0.01); u = clamp(u, 0.01, W - 0.01);
          vec2 q = vec2(u / bw, yy / fh), cell = clamp(floor(q), vec2(0.0), vec2(nb - 1.0, nf - 1.0)), gx = dUx / vec2(bw, fh), gy = dUy / vec2(bw, fh), px = abs(gx) + abs(gy); float aa = clamp(1.7 - max(px.x, px.y) * 3.0, 0.0, 1.0);
          float col = min(cell.x, nb - 1.0 - cell.x), ch = h21(vec2(col + 1.0, seed * 7.0)), rh = h21(cell + seed * 3.7 + 11.0), L; bool edge = col < 0.5 && nb > 2.5;
          if (K > 11.5) L = 22.0; else if (gnd) {
            float shop = step(0.40, fract(seed * 0.731));
            if (K > 8.5 && K < 9.5) L = 21.0; else if (flush > 0.5 || K == 8.0) L = shop > 0.5 && ch > 0.45 ? 16.0 : 18.0; else if (gable) L = 20.0; else if (shop > 0.5 || K == 4.0) L = rh > 0.5 ? 16.0 : 17.0; else L = mod(cell.x + floor(seed), 4.0) < 0.5 ? 19.0 : 20.0;
          } else if (gable && abs(cell.x - floor(nb * 0.5)) > 0.5) L = K == 1.0 ? 23.0 : K == 2.0 ? 7.0 : 22.0;
          else if (K < 0.5) L = edge ? 0.0 : ch < 0.34 ? 1.0 : ch < 0.58 ? 2.0 : rh < 0.10 ? 3.0 : 0.0;
          else if (K < 1.5) L = edge ? 4.0 : ch < 0.32 ? 6.0 : ch < 0.54 ? 5.0 : 4.0;
          else if (K < 2.5) L = !edge && ch < 0.42 ? 8.0 : 7.0;
          else if (K < 3.5) L = !edge && ch < 0.36 ? 8.0 : 9.0;
          else L = K < 9.5 ? K + 6.0 : K < 10.5 ? 1.0 : 8.0;
          bool flip = rh > 0.5 && !gnd && L < 9.5; vec2 uv = q; if (flip) { uv.x = -uv.x; gx.x = -gx.x; gy.x = -gy.x; }
          vec4 t = textureGrad(uFac, vec3(uv, L), gx, gy); float wall = clamp(t.a * 2.0 - 1.0, 0.0, 1.0), glass = clamp(1.0 - t.a * 2.0, 0.0, 1.0), rv = mix(0.5, h21(cell * 1.7 + seed + 3.0), aa); vec3 tint = diffuseColor.rgb, c = t.rgb;
          if (flush > 0.5 && !gnd) { vec3 pane = mix(c * 1.6, tint * (0.55 + 0.5 * rv), K == 7.0 ? 0.8 : 0.62); c = mix(c * mix(vec3(1.0), tint * 1.3, wall), pane, glass); }
          else { c = mix(c, c * tint * 1.22, wall); c = mix(c, c * mix(0.45, 1.25, rv) + vec3(0.02, 0.026, 0.032), glass); }
          if (L == 16.0 || L == 17.0) { vec2 su = vec2((fract(q.x) - 0.075) / 0.85, (y - 3.18) / 0.58); if (all(greaterThan(su, vec2(0.0))) && all(lessThan(su, vec2(1.0))) && rh > 0.12) { float id = floor(h21(vec2(cell.x + 3.0, seed)) * 24.0); vec2 k = vec2(0.85, 0.58) , r = vec2(4.0, 6.0); vec3 s = textureGrad(uSigns, (vec2(mod(id, 4.0), 5.0 - floor(id / 4.0)) + clamp(su, 0.03, 0.97)) / r, vec2(gx.x / 0.85, dUx.y / 0.58) / r, vec2(gy.x / 0.85, dUy.y / 0.58) / r).rgb; c = s; gLit += s * uNight * 1.1; } }
          c *= mix(0.72, 1.0, smoothstep(0.0, 3.0, y + vTop * 9.0)) * (1.0 - 0.22 * smoothstep(top - 0.9, top, y));
          diffuseColor.rgb = c; gGlass = glass; gFlat = flush * (gnd ? 0.0 : 1.0); gTilt = (vec2(h21(cell + seed + 1.3), h21(cell + seed + 7.9)) - 0.5) * 0.035 * aa * glass;
          float on = gnd ? step(0.15, rh) * (L == 20.0 ? 0.5 : 1.0) : mix(0.30, step(0.64, fract(h21(cell * 1.37 + seed * 7.1) + 0.29 * step(0.6, h21(cell + seed + 4.4)) * floor(uT / 34.0 + h21(cell + 8.2) * 5.0))), aa) * (1.0 - 0.45 * flush); vec3 lc = mix(vec3(1.0, 0.72, 0.42), vec3(0.86, 0.92, 1.0), step(0.72, h21(cell + 3.3)) * aa);
          vec3 inn = 0.16 + t.rgb * 1.5; float rm = glass * aa * (1.0 - smoothstep(uRoom * 0.55, uRoom, length(vVD)));
          if (rm > 0.01 && vVD.z > 0.0) { float tv, sh = gnd && L < 18.5 ? 1.0 : 0.0; vec3 r = roomAt(fract(q) * vec2(bw, fh), vec2(bw, fh), sh > 0.5 ? 6.5 : 4.2, normalize(vVD), cell + seed * 5.0, sh, tv);
            inn = mix(inn, r * r * 1.15 + r * 0.10, rm); diffuseColor.rgb = mix(c, r * mix(0.62, 0.05, uNight), rm * (gnd ? 0.85 : 0.72)); float fl = 0.6 + 0.4 * sin(uT * 7.0 + rh * 30.0) * sin(uT * 2.3 + rh * 9.0);
            gLit += rm * (tv * vec3(0.16, 0.27, 0.48) * fl * mix(0.25, 1.0, uNight) + (1.0 - on) * step(0.80, h21(cell + seed + 13.9 + 0.7)) * uNight * vec3(0.05, 0.085, 0.17) * r * fl); }
          gLit += lc * glass * on * uNight * inn * (gnd ? 1.5 : 1.0);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.07, gGlass);')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n if (!(dot(gl_FragColor.rgb, vec3(1.0)) < 1.0e4)) gl_FragColor = vec4(diffuse * 0.3, 1.0);')   // slivers seen edge-on give broken numbers
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, mix(0.28, 0.86, gFlat), gGlass);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + vec3(gTilt, 0.0));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += gLit;');
  };
  return m;
}
