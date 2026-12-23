// Tyre smoke: soft billboard particles born where the tyre slides; amount ~ sliding speed at the contact patch.
// Each puff starts small and dense at the wheel, drifts with the wheel's ground velocity + a little lift,
// grows, slows down by air drag and fades out — the way burnout smoke behaves.
import * as THREE from 'three';

function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.45, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  // a little cloudy structure
  for (let i = 0; i < 40; i++) { const x = 30 + Math.random() * 68, y = 30 + Math.random() * 68, r = 6 + Math.random() * 16; const gg = g.createRadialGradient(x, y, 0, x, y, r); gg.addColorStop(0, 'rgba(255,255,255,0.18)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gg; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  const t = new THREE.CanvasTexture(c); return t;
}

export class Smoke {
  constructor(scene, max = 1100) {
    this.max = max; this.n = 0; this.head = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.age = new Float32Array(max).fill(1e9); this.life = new Float32Array(max);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.rot = new Float32Array(max);
    // camera-facing instanced quads (not GL points: phones clamp point size, which cut big puffs into squares)
    const g = new THREE.InstancedBufferGeometry(); const base = new THREE.PlaneGeometry(1, 1);
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    const ia = (arr, n) => new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ipos', ia(this.p, 3)); g.setAttribute('isize', ia(this.size, 1)); g.setAttribute('ialpha', ia(this.alpha, 1)); g.setAttribute('irot', ia(this.rot, 1));
    g.instanceCount = max;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puffTexture() }, tint: { value: new THREE.Color(0x9ea3a9) }, light: { value: 1.0 } },
      vertexShader: `attribute vec3 ipos; attribute float isize; attribute float ialpha; attribute float irot; varying float vA; varying vec2 vUv; varying float vShade;
        void main(){ vec4 mv = modelViewMatrix * vec4(ipos, 1.0); float s = sin(irot), c = cos(irot);
          vec2 q = mat2(c, -s, s, c) * position.xy * isize; mv.xy += q;
          float d = -mv.z; vA = ialpha * smoothstep(0.8, 4.0, d);          // fade puffs at the lens so smoke never whites out the screen
          vShade = 0.72 + 0.3 * clamp(position.y + 0.5, 0.0, 1.0);          // lit from above, darker underneath
          vUv = uv; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform float light; varying float vA; varying vec2 vUv; varying float vShade;
        void main(){ vec4 t = texture2D(map, vUv); float a = t.a * vA; if (a < 0.004) discard; gl_FragColor = vec4(tint * vShade * light, a); }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Mesh(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
    this.acc = new Float32Array(16);
  }
  setNight(n) { this.night = n; const s = this.spray; this.mat.uniforms.tint.value.set(s === 'snow' ? (n ? 0x4a5564 : 0xe6ecf3) : s === 'rain' ? (n ? 0x2a3038 : 0xaab4be) : n ? 0x2c3036 : 0x9ea3a9); }
  setSpray(s) { this.spray = s; this.setNight(this.night); }   // the same puffs serve as snow dust and water spray
  setViewport() {}
  // emit for wheel k (0..): rate in puffs/s, at world pos (x,y,z three coords) with ground velocity (vx,vz)
  emit(key, dt, rate, x, z, vx, vz) {
    this.acc[key] += rate * dt;
    while (this.acc[key] >= 1) {
      this.acc[key] -= 1;
      const i = this.head; this.head = (this.head + 1) % this.max;
      this.p[i * 3] = x + (Math.random() - 0.5) * 0.25; this.p[i * 3 + 1] = 0.15 + Math.random() * 0.1; this.p[i * 3 + 2] = z + (Math.random() - 0.5) * 0.25;
      this.v[i * 3] = vx * 0.35 + (Math.random() - 0.5) * 1.2; this.v[i * 3 + 1] = 0.35 + Math.random() * 0.5; this.v[i * 3 + 2] = vz * 0.35 + (Math.random() - 0.5) * 1.2;
      this.age[i] = 0; this.life[i] = 2.6 + Math.random() * 1.8; this.rot[i] = Math.random() * 6.28;
    }
  }
  update(dt) {
    let live = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] > this.life[i]) { this.size[i] = 0; this.alpha[i] = 0; continue; }
      live++;
      this.age[i] += dt; const t = Math.min(1, this.age[i] / this.life[i]);   // t > 1 made pow(1 - t, 1.6) NaN: NaN alpha painted black squares
      const drag = Math.exp(-1.6 * dt);
      this.v[i * 3] *= drag; this.v[i * 3 + 2] *= drag; this.v[i * 3 + 1] = this.v[i * 3 + 1] * Math.exp(-0.8 * dt) + 0.05 * dt;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      this.size[i] = 0.7 + 4.6 * Math.sqrt(t);
      this.alpha[i] = 0.5 * Math.min(1, t * 6) * Math.pow(1 - t, 1.6);
      this.rot[i] += dt * 0.3;
    }
    this.live = live;
    const g = this.points.geometry;
    g.attributes.ipos.needsUpdate = g.attributes.isize.needsUpdate = g.attributes.ialpha.needsUpdate = g.attributes.irot.needsUpdate = true;
  }
  clear() { this.age.fill(1e9); }
}
