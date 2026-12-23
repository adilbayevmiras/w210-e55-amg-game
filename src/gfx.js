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
  medium: { label: 'Средняя', pr: 2.0, shadow: 1024, shadowBox: 28, bloom: 0, smaa: false, grade: false },
  low: { label: 'Телефон', pr: 2.0, shadow: 0, shadowBox: 20, bloom: 0, smaa: false, grade: false, low: true },   // phones: no shadows or post-processing, short draw distance, light LOD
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
    // a single NaN / infinite pixel would spread over the whole picture through the bloom: test the bits, compilers drop x != x
    bool bad(float x){ return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }
    vec3 safe(vec3 c){ if (bad(c.r) || bad(c.g) || bad(c.b)) return vec3(0.0); return clamp(c, 0.0, 16.0); }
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
    // never below 1.25 device pixels per CSS pixel (or the full screen resolution if that is lower): under that phones show blocks
    const full = Math.min(window.devicePixelRatio || 1, this.Q.pr), low = Math.max(0.6, Math.min(1, 1.25 / full)); s = Math.max(low, Math.min(1, s)); this.atFloor = s <= low + 0.01; if (Math.abs(s - (this.scale || 1)) < 0.01) return; this.scale = s;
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
// Facade shader for instanced buildings. Windows are laid out from each wall's own edge (whole bays, no cut windows at the corners).
// aStyle = (seed, glassiness, floor height, bay width). Kinds by seed: panel block with balconies, brick with piers, ribbed offices, curtain wall.
export function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.0 }); m.userData.night = { value: 0 }; const atlas = signAtlas();
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = m.userData.night; sh.uniforms.uSigns = { value: atlas };
    sh.vertexShader = 'attribute vec4 aStyle; varying vec4 vStyle; varying vec4 vUW; varying vec3 vFN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), lp = position * sc; vStyle = aStyle; vFN = normal; float base = instanceMatrix[3][1];
      if (abs(normal.x) > 0.5) vUW = vec4((normal.x > 0.0 ? -lp.z : lp.z) + sc.z * 0.5, lp.y + base, sc.z, sc.y + base); else vUW = vec4((normal.z > 0.0 ? lp.x : -lp.x) + sc.x * 0.5, lp.y + base, sc.x, sc.y + base);
      if (base > 1.0) vStyle.x = -vStyle.x - 1.0;`);
    sh.fragmentShader = 'uniform float uNight; uniform sampler2D uSigns; varying vec4 vStyle; varying vec4 vUW; varying vec3 vFN;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float side = step(abs(vFN.y), 0.5), up = step(0.5, vFN.y), topPart = step(vStyle.x, -0.5), seed = floor(abs(vStyle.x) * 32.0 + 0.5) / 32.0;
        float glassy = step(0.55, vStyle.y), kind = floor(fract(seed * 0.377) * 3.0), H = vUW.w, y = vUW.y, u = vUW.x, W = vUW.z;
        vec2 dSx = vec2(dFdx(vUW.x) / 23.5, dFdx(vUW.y) / 6.6), dSy = vec2(dFdy(vUW.x) / 23.5, dFdy(vUW.y) / 6.6);
        float shop = (1.0 - topPart) * step(0.42, fract(seed * 0.731) + glassy * 0.35), g0 = mix(1.2, 4.6, shop) * (1.0 - topPart);
        float nb = max(1.0, floor(W / vStyle.w + 0.5)), bw = W / nb, fh = vStyle.z, top = H - 1.1; float nf = max(1.0, floor((top - g0) / fh)); fh = (top - g0) / nf;
        vec2 cell = vec2(floor(u / bw), floor((y - g0) / fh)), f = vec2(fract(u / bw), fract((y - g0) / fh));
        float body = side * step(g0, y) * step(y, top);
        vec2 px = vec2(fwidth(u / bw), fwidth(y / fh)); float aa = clamp(1.6 - max(px.x, px.y) * 2.2, 0.0, 1.0);
        float mx = mix(0.20, 0.05, glassy), my0 = mix(0.26, 0.04, glassy), my1 = mix(0.86, 0.93, glassy);
        #define BOX(v, a, b, p) (smoothstep(a - p, a + p, v) * (1.0 - smoothstep(b - p, b + p, v)))
        float win = body * BOX(f.x, mx, 1.0 - mx, px.x * 0.7) * BOX(f.y, my0, my1, px.y * 0.7);
        vec3 wall = diffuseColor.rgb; float n1 = h21(floor(vec2(u, y) * 2.0) + seed), balc = 0.0, frame = 0.0;
        // wall relief painted as light and shade: panel joints, piers, floor bands, cornice, plinth
        if (glassy < 0.5) {
          wall *= 0.97 + 0.05 * n1;
          if (kind < 0.5) { wall *= 1.0 - 0.16 * body * aa * max(1.0 - smoothstep(0.0, 0.02 + px.x, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.0, 0.025 + px.y, min(f.y, 1.0 - f.y))); balc = body * step(0.60, h21(vec2(cell.x, floor(seed * 7.0)))) * step(1.5, nf); }
          else if (kind < 1.5) { float pier = 1.0 - smoothstep(0.08, 0.10 + px.x, min(f.x, 1.0 - f.x)); wall *= mix(0.90, 1.08, pier * body); wall *= 1.0 - 0.10 * body * aa * step(0.5, fract(y * 3.2)) * (1.0 - pier); }
          else { wall *= 1.0 - 0.14 * body * (1.0 - smoothstep(0.10, 0.13 + px.y, f.y)); balc = body * step(0.75, h21(vec2(cell.x, floor(seed * 5.0)))); }
          if (balc > 0.5) { float slab = BOX(f.y, 0.0, 0.07, px.y), rail = BOX(f.y, 0.07, 0.40, px.y); wall = mix(wall * 0.55, wall * 1.12, max(slab, 0.0)); vec3 rc = mix(vec3(0.80), diffuseColor.rgb * 0.8 + 0.1, step(0.5, fract(seed * 3.1))); wall = mix(wall, rc * (0.86 + 0.14 * step(0.5, fract(u * 5.0))), rail * aa); win = body * BOX(f.x, 0.08, 0.92, px.x) * BOX(f.y, 0.40, 0.94, px.y); }
        }
        // window: frame, central mullion, sill shadow, sky gradient on the pane
        float in1 = win * BOX(f.x, mx + 0.035, 1.0 - mx - 0.035, px.x) * BOX(f.y, my0 + 0.03, my1 - 0.03, px.y); frame = clamp(win - in1, 0.0, 1.0) * (1.0 - glassy * 0.4); float mull = (1.0 - glassy) * in1 * (1.0 - smoothstep(0.015, 0.02 + px.x, abs(f.x - 0.5))) * aa;
        vec3 glass = mix(vec3(0.10, 0.14, 0.18), vec3(0.30, 0.40, 0.48), 0.25 + 0.5 * f.y * h21(cell + seed) + 0.25 * glassy); glass = mix(glass, glass * diffuseColor.rgb * 1.7, glassy * 0.6);
        float curt = (1.0 - glassy) * step(0.55, h21(cell * 1.7 + seed)) * step(f.y, my1) * step(mix(0.5, 0.8, h21(cell + 9.1)), abs(f.x - 0.5) * 2.0 + 0.25); glass = mix(glass, vec3(0.55, 0.53, 0.48), curt * 0.6);
        glass *= 1.0 - 0.45 * smoothstep(my1 - 0.14, my1, f.y) * (1.0 - glassy);
        vec3 fc = mix(vec3(0.86, 0.87, 0.88), vec3(0.20, 0.22, 0.25), max(glassy, step(0.6, fract(seed * 1.9)))); vec3 c1 = mix(wall, fc, max(frame, mull)); c1 = mix(c1, glass, in1 * (1.0 - mull)); float winA = in1 * (1.0 - mull) * aa;
        vec3 mean = mix(wall, glass, (1.0 - 2.0 * mx) * (my1 - my0) * 0.8); vec3 col = mix(mean, c1, aa); col = mix(wall, col, body);
        // ground floor: glazed shop fronts with doors and signs, or a dark plinth with entrances
        float gnd = side * (1.0 - topPart) * step(y, g0), sw = W / max(1.0, floor(W / 7.0 + 0.5)); vec2 sc2 = vec2(floor(u / sw), 0.0); float su = fract(u / sw), hs = h21(sc2 + seed); float shopGlass = 0.0; vec3 signE = vec3(0.0);
        if (gnd > 0.5) {
          if (shop > 0.5) { float pil = 1.0 - smoothstep(0.05, 0.06, min(su, 1.0 - su)); vec3 b = diffuseColor.rgb * 0.62; shopGlass = (1.0 - pil) * step(0.45, y) * step(y, 3.2); float mul = step(0.94, fract(su * 4.0)) + step(3.12, y); vec3 gl = mix(vec3(0.10, 0.12, 0.14), vec3(0.34, 0.33, 0.30), smoothstep(0.4, 2.6, y) * h21(sc2 + 3.0)); b = mix(b, mix(gl, vec3(0.15), min(1.0, mul)), shopGlass); shopGlass *= 1.0 - min(1.0, mul); float door = step(abs(su - 0.62), 0.09) * step(y, 2.5); b = mix(b, vec3(0.20, 0.23, 0.26) + 0.10 * step(0.02, abs(su - 0.62)), door * (1.0 - pil));
            if (hs > 0.22 && y > 3.35 && y < 4.45 && su > 0.08 && su < 0.92) { float id = floor(h21(sc2 + seed * 1.3) * 24.0); vec2 uv = vec2((su - 0.08) / 0.84, (y - 3.35) / 1.1); vec3 s = textureGrad(uSigns, (vec2(mod(id, 4.0), 5.0 - floor(id / 4.0)) + clamp(uv, 0.02, 0.98)) / vec2(4.0, 6.0), dSx, dSy).rgb; b = s; signE = s; } col = b; }
          else { col = diffuseColor.rgb * 0.55 * (0.92 + 0.1 * n1); }
        }
        col = mix(col, wall * 1.10, side * step(top, y)); col *= 1.0 - 0.35 * side * BOX(y, top - 0.35, top, 0.05);
        if (up > 0.5) col = vec3(0.33, 0.34, 0.35) * (0.85 + 0.3 * h21(floor(vUW.xy * 1.5)));
        diffuseColor.rgb = col; win = max(winA * body, shopGlass * gnd);
        float lit = winA * body * step(0.62, h21(cell * 1.37 + seed * 7.1)) * uNight * (1.0 - 0.6 * glassy), litFar = body * (1.0 - aa) * uNight * 0.06; vec3 litCol = mix(vec3(1.0, 0.74, 0.42), vec3(0.85, 0.92, 1.0), step(0.7, h21(cell + 3.3)));
        vec3 litG = (signE * 1.1 + vec3(1.0, 0.86, 0.64) * shopGlass * gnd * step(0.3, hs) * 0.8) * uNight;
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.10, win);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, mix(0.55, 0.85, step(0.55, vStyle.y)), win);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += litCol * lit * 0.75 + vec3(1.0, 0.84, 0.6) * litFar + litG;');
  };
  return m;
}
