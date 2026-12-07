// Graphics pipeline: physical sky + sky reflections, bloom, SMAA, colour grade / vignette, quality presets.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';

export const QUALITY = {
  ultra: { label: 'Ультра', pr: 2.0, shadow: 4096, shadowBox: 70, bloom: 1.0, smaa: true, grade: true },
  high: { label: 'Высокая', pr: 1.5, shadow: 2048, shadowBox: 45, bloom: 0.5, smaa: false, grade: true },
  medium: { label: 'Средняя', pr: 1.0, shadow: 1024, shadowBox: 28, bloom: 0, smaa: false, grade: false },
  low: { label: 'Телефон', pr: 1.0, shadow: 0, shadowBox: 20, bloom: 0, smaa: false, grade: false, low: true },   // phones: no shadows or post-processing, short draw distance, light LOD
};

// cinematic grade: slight contrast S-curve, warm highlights / cool shadows, vignette (runs before tone mapping, in linear HDR)
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0.32 }, warm: { value: 1.0 }, night: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float vignette; uniform float warm; uniform float night; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = mix(vec3(0.96, 1.0, 1.06), vec3(0.9, 0.96, 1.12), night);
      vec3 hiTint = mix(vec3(1.05, 1.0, 0.94), vec3(1.0, 0.98, 0.95), night);
      float t = smoothstep(0.05, 1.2, l);
      c.rgb *= mix(shadowTint, hiTint, t * warm);
      c.rgb = mix(vec3(l), c.rgb, 1.08);                           // a touch more saturation
      vec2 d = vUv - 0.5; float v = 1.0 - dot(d, d) * vignette * 2.2;
      c.rgb *= clamp(v, 0.0, 1.0);
      gl_FragColor = c;
    }`,
};

const PrepShader = {
  uniforms: { tDiffuse: { value: null }, speed: { value: 0 }, ca: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float speed; uniform float ca; varying vec2 vUv;
    vec3 safe(vec3 c){ c = max(c, vec3(0.0)); c = min(c, vec3(16.0)); if (!(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b)) c = vec3(0.0); return c; }
    void main(){
      vec2 d = vUv - 0.5; float r = length(d);
      vec3 c = safe(texture2D(tDiffuse, vUv).rgb);
      if (ca > 0.0) { vec2 o = d * r * ca; c.r = safe(texture2D(tDiffuse, vUv + o).rgb).r; c.b = safe(texture2D(tDiffuse, vUv - o).rgb).b; }
      if (speed > 0.01) {                              // radial speed blur, strongest at the screen edges
        vec3 acc = c; float w = 1.0;
        for (int i = 1; i <= 6; i++) { float t = float(i) / 6.0 * speed * 0.045 * smoothstep(0.12, 0.6, r); acc += safe(texture2D(tDiffuse, vUv - d * t).rgb); w += 1.0; }
        c = acc / w;
      }
      gl_FragColor = vec4(c, 1.0);
    }`,
};
// procedural cloud layer on a dome: fbm noise drifting with the wind, lit from the sun side
export function cloudDome(radius) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
    uniforms: { uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uCover: { value: 0.46 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime; uniform vec3 uSun; uniform float uCover; varying vec3 vDir;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * n(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
      void main(){
        if (vDir.y < 0.02) discard;
        vec2 uv = vDir.xz / (vDir.y + 0.12) * 1.6 + vec2(uTime * 0.006, uTime * 0.002);
        float d = fbm(uv); float d2 = fbm(uv + uSun.xz * 0.06);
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
    this.sky = new Sky(); this.sky.scale.setScalar(9000); this.sky.frustumCulled = false;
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
  setQuality(q) {
    this.q = q; const Q = QUALITY[q] || QUALITY.high; this.Q = Q;
    this.scale = this.scale || 1; this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pr) * this.scale);
    if (this.composer) { this.composer.dispose?.(); this.composer = null; }
    const w = innerWidth, h = innerHeight;
    if (Q.bloom > 0 || Q.grade || Q.smaa) {
      const ext = this.renderer.extensions, floatOK = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
      const rt = new THREE.WebGLRenderTarget(w, h, { type: floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: (Q.smaa || !floatOK) ? 0 : 4 });
      const c = new EffectComposer(this.renderer, rt); c.setPixelRatio(this.renderer.getPixelRatio()); c.setSize(w, h);
      c.addPass(new RenderPass(this.scene, this.camera));
      this.prep = new ShaderPass(PrepShader); this.prep.uniforms.ca.value = 0; c.addPass(this.prep);
      if (Q.bloom > 0) { this.bloom = new UnrealBloomPass(new THREE.Vector2(w * Q.bloom, h * Q.bloom), 0.45, 0.55, 0.9); c.addPass(this.bloom); } else this.bloom = null;
      if (Q.grade) { this.grade = new ShaderPass(GradeShader); c.addPass(this.grade); } else this.grade = null;
      c.addPass(new OutputPass());
      if (Q.smaa) c.addPass(new SMAAPass(w * this.renderer.getPixelRatio(), h * this.renderer.getPixelRatio()));
      this.composer = c;
    } else { this.bloom = null; this.grade = null; this.prep = null; }
    this.blackFrames = 0; this.checkN = 0;
    this.setNight(this.night || false);
  }
  setNight(n) {
    this.night = n;
    if (this.bloom) { this.bloom.strength = n ? 0.5 : 0.18; this.bloom.threshold = n ? 1.5 : 4.5; this.bloom.radius = n ? 0.45 : 0.3; }   // only real light sources bloom, never sunlit paint or glass
    if (this.grade) { this.grade.uniforms.night.value = n ? 1 : 0; this.grade.uniforms.vignette.value = n ? 0.42 : 0.3; }
  }
  resize(w, h) {
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); if (this.bloom) this.bloom.resolution.set(w * this.Q.bloom, h * this.Q.bloom); }
  }
  // dynamic resolution: drop the render scale when frames get slow, raise it again when there is headroom
  setScale(s) {
    s = Math.max(0.65, Math.min(1, s)); if (Math.abs(s - (this.scale || 1)) < 0.01) return; this.scale = s;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.Q.pr) * s); this.resize(innerWidth, innerHeight);
  }
  setSpeed(v) { if (this.prep) this.prep.uniforms.speed.value = this.Q.grade ? v : 0; }
  render() {
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    // safety net: if the post-processing chain outputs a black screen on this GPU, fall back to direct rendering
    if (this.composer && this.checkN < 400 && (++this.checkN % 10 === 0)) {
      const gl = this.renderer.getContext(), px = new Uint8Array(4); let lit = 0;
      for (const [fx, fy] of [[0.5, 0.75], [0.25, 0.5], [0.75, 0.5], [0.5, 0.3]]) { gl.readPixels(Math.floor(gl.drawingBufferWidth * fx), Math.floor(gl.drawingBufferHeight * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (px[0] + px[1] + px[2] > 6) lit++; }
      this.blackFrames = lit ? 0 : this.blackFrames + 1;
      if (this.blackFrames >= 4) { this.fallback = true; this.setQuality('medium'); this.onFallback?.(); }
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
  m.userData.time = { value: 0 };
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
export function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.0 });
  m.userData.night = { value: 0 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = m.userData.night;
    sh.vertexShader = 'attribute vec4 aStyle; varying vec4 vStyle; varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 wp4 = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vWP = wp4.xyz; vStyle = aStyle;
      vWN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);`);
    sh.fragmentShader = 'uniform float uNight; varying vec4 vStyle; varying vec3 vWP; varying vec3 vWN;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float side = step(abs(vWN.y), 0.5);
        float u = abs(vWN.x) > abs(vWN.z) ? vWP.z : vWP.x;
        float fh = vStyle.z, bw = vStyle.w;
        vec2 cell = vec2(floor(u / bw), floor((vWP.y - 1.0) / fh));
        vec2 f = vec2(fract(u / bw), fract((vWP.y - 1.0) / fh));
        float ground = step(vWP.y, 4.2);
        float win = side * (1.0 - ground) * step(0.12 + 0.18 * (1.0 - vStyle.y), f.x) * step(f.x, 0.88 + 0.1 * vStyle.y) * step(0.22, f.y) * step(f.y, 0.9);
        float spandrel = side * (1.0 - win) * step(fract(vWP.y / fh), 0.06) * 0.25;
        vec3 glass = mix(vec3(0.16, 0.22, 0.27), vec3(0.32, 0.42, 0.5), h21(cell + vStyle.x) * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - spandrel), glass, win);
        diffuseColor.rgb *= mix(1.0, 0.82, ground * side);
        // fade the window grid out where cells get smaller than a couple of pixels (no shimmer at distance)
        float aa = clamp(1.6 - max(fwidth(u / bw), fwidth(vWP.y / fh)) * 2.2, 0.0, 1.0);
        float far = side * (1.0 - ground) * (1.0 - aa);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, glass, 0.5), far);
        win *= aa;
        float lit = win * step(0.58, h21(cell * 1.37 + vStyle.x * 7.1)) * uNight;
        float litFar = far * uNight * 0.05;
        vec3 litCol = mix(vec3(1.0, 0.78, 0.48), vec3(0.85, 0.92, 1.0), h21(cell + 3.3));
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.08, win);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 0.85, win);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += litCol * lit * 0.9 + vec3(1.0, 0.84, 0.6) * litFar;');
  };
  return m;
}
