// Tyre smoke: soft billboard particles born where the tyre slides; amount ~ sliding speed at the contact patch.
// Each puff starts small and dense at the wheel, drifts with the wheel's ground velocity + a little lift,
// grows, slows down by air drag and fades out — the way burnout smoke behaves.
import * as THREE from 'three';

// billow texture: alpha = cloud density with ragged edges, red = light from above (thick underside is darker)
function puffTexture() {
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
  const G = 33, lat = new Float32Array(G * G).map(() => Math.random()), sm = t => t * t * (3 - 2 * t);
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi), L = (i, j) => lat[(((j % G) + G) % G) * G + (((i % G) + G) % G)]; return (L(xi, yi) * (1 - fx) + L(xi + 1, yi) * fx) * (1 - fy) + (L(xi, yi + 1) * (1 - fx) + L(xi + 1, yi + 1) * fx) * fy; };
  const fbm = (x, y) => 0.5 * vn(x, y) + 0.27 * vn(x * 2.1 + 5, y * 2.1) + 0.15 * vn(x * 4.3, y * 4.3 + 9) + 0.08 * vn(x * 8.7, y * 8.7);
  const den = (x, y) => { const r = Math.hypot(x - 0.5, y - 0.5) * 2, f = fbm(x * 4.5, y * 4.5); return Math.max(0, Math.min(1, (1 - r) * 1.5 + (f - 0.56) * 3.0)) * Math.max(0, Math.min(1, (1 - r) * 4)); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N, y = (j + 0.5) / N, d = den(x, y), lit = 0.62 + 1.5 * (d - den(x, Math.max(0, y - 0.07))) + 0.25 * (1 - y), k = (j * N + i) * 4;
    im.data[k] = im.data[k + 1] = im.data[k + 2] = 255 * Math.max(0.25, Math.min(1, lit)); im.data[k + 3] = 255 * d;
  }
  g.putImageData(im, 0, 0); return new THREE.CanvasTexture(c);
}

export class Smoke {
  constructor(scene, max = 1100) {
    this.max = max; this.n = 0; this.head = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.age = new Float32Array(max).fill(1e9); this.life = new Float32Array(max);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.rot = new Float32Array(max); this.dark = new Float32Array(max); this.sz = new Float32Array(max).fill(1); this.am = new Float32Array(max).fill(1);
    // camera-facing instanced quads (not GL points: phones clamp point size, which cut big puffs into squares)
    const g = new THREE.InstancedBufferGeometry(); const base = new THREE.PlaneGeometry(1, 1);
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    const ia = (arr, n) => new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ipos', ia(this.p, 3)); g.setAttribute('isize', ia(this.size, 1)); g.setAttribute('ialpha', ia(this.alpha, 1)); g.setAttribute('irot', ia(this.rot, 1)); g.setAttribute('idark', ia(this.dark, 1));
    g.instanceCount = max;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puffTexture() }, tint: { value: new THREE.Color(0xb9bdc2) }, light: { value: 1.0 }, uLive: { value: 0 }, uDep: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uPz: { value: new THREE.Vector2() } },
      vertexShader: `attribute vec3 ipos; attribute float isize; attribute float ialpha; attribute float irot; attribute float idark; varying float vD; varying float vA; varying vec2 vUv; varying float vShade; varying float vH; varying float vS;
        void main(){ vS = isize; vec4 mv = modelViewMatrix * vec4(ipos, 1.0); float s = sin(irot), c = cos(irot);
          vec2 q = mat2(c, -s, s, c) * position.xy * isize; mv.xy += q;
          float d = -mv.z; vA = min(1.0, ialpha) * (isize < 1.1 ? smoothstep(0.3, 1.2, d) : smoothstep(0.8, 4.0, d));          // fade puffs at the lens so smoke never whites out the screen
          vShade = (0.72 + 0.3 * clamp(position.y + 0.5, 0.0, 1.0)) * (0.80 + 0.42 * fract(float(gl_InstanceID) * 0.618));          // lit from above, darker underneath
          vD = idark; vH = ipos.y + q.y; vUv = uv; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map, uDep; uniform float uLive; uniform vec2 uRes, uPz; float lz(float d){ return uPz.y / (d * 2.0 - 1.0 + uPz.x); } uniform vec3 tint; uniform float light; varying float vD; varying float vA; varying vec2 vUv; varying float vShade; varying float vH; varying float vS;
        void main(){ vec4 t = texture2D(map, vUv); if (vS < 1.1) t = vec4(vec3(mix(0.8, t.r, 0.35)), smoothstep(1.0, 0.0, length(vUv - 0.5) * 2.0) * (0.55 + 0.45 * t.a));   // breath of the exhaust is round and soft, not a torn leaf
          float soft = 1.0; if (uLive > 0.5) soft = clamp((lz(texture2D(uDep, gl_FragCoord.xy / uRes).r) - lz(gl_FragCoord.z)) / (0.10 + 0.30 * vS), 0.0, 1.0);   // the cloud wraps a body instead of being cut by it
          float a = t.a * vA * soft * smoothstep(-0.05, vS < 1.1 ? 0.10 : 0.45, vH); if (a < 0.004) discard;   // fades into the ground instead of being cut by it
          gl_FragColor = vec4(mix(tint, vec3(0.028, 0.026, 0.024), vD) * vShade * light * (0.42 + 0.95 * t.r), min(1.0, a * (1.0 + vD * 0.9))); }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Mesh(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
    this.acc = new Float32Array(24);
  }
  setNight(n) { this.night = n; const s = this.spray; this.mat.uniforms.tint.value.set(s === 'snow' ? (n ? 0x4c5159 : 0xe2e9f1) : s === 'rain' ? (n ? 0x2a3038 : 0xaab4be) : n ? 0x2c3036 : 0xb9bdc2); }
  setSpray(s) { this.spray = s; this.setNight(this.night); }   // the same puffs serve as snow dust and water spray
  setViewport() {}
  // emit for wheel k (0..): rate in puffs/s, at world pos (x,y,z three coords) with ground velocity (vx,vz)
  emit(key, dt, rate, x, z, vx, vz, { dark = 0, y = 0, up = 0 } = {}) {
    this.acc[key] += rate * dt;
    while (this.acc[key] >= 1) {
      this.acc[key] -= 1;
      const i = this.head; this.head = (this.head + 1) % this.max;
      this.p[i * 3] = x + (Math.random() - 0.5) * 0.25; this.p[i * 3 + 1] = 0.15 + y + Math.random() * 0.1; this.dark[i] = dark; this.p[i * 3 + 2] = z + (Math.random() - 0.5) * 0.25;
      this.v[i * 3] = vx * 0.35 + (Math.random() - 0.5) * 1.2; this.v[i * 3 + 1] = 0.35 + up + Math.random() * 0.5; this.v[i * 3 + 2] = vz * 0.35 + (Math.random() - 0.5) * 1.2;
      this.sz[i] = this.am[i] = 1; this.age[i] = 0; this.life[i] = 2.6 + Math.random() * 1.8; this.rot[i] = (Math.random() - 0.5) * 1.6;
    }
  }
  // one small puff with its own size, density and life (exhaust)
  puff(x, y, z, vx, vy, vz, sz, a, dark, life) { const i = this.head; this.head = (this.head + 1) % this.max; const r = () => Math.random() - 0.5; this.p[i * 3] = x + r() * 0.03; this.p[i * 3 + 1] = y + r() * 0.02; this.p[i * 3 + 2] = z + r() * 0.03; this.v[i * 3] = vx + r() * 0.35; this.v[i * 3 + 1] = vy + r() * 0.15; this.v[i * 3 + 2] = vz + r() * 0.35; this.dark[i] = dark; this.sz[i] = sz; this.am[i] = a; this.age[i] = 0; this.life[i] = life; this.rot[i] = r() * 6; }
  // cars: [x, z, cos, sin, half length, half width] - a puff born inside or under a body must not paint the body over
  update(dt, cars = []) {
    let live = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] > this.life[i]) { this.size[i] = 0; this.alpha[i] = 0; continue; }
      live++;
      this.age[i] += dt; const t = Math.min(1, this.age[i] / this.life[i]);   // t > 1 made pow(1 - t, 1.6) NaN: NaN alpha painted black squares
      const drag = Math.exp(-1.6 * dt);
      this.v[i * 3] *= drag; this.v[i * 3 + 2] *= drag; this.v[i * 3 + 1] = this.v[i * 3 + 1] * Math.exp(-0.8 * dt) + 0.05 * dt;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      this.size[i] = (0.7 + 4.6 * Math.sqrt(t)) * this.sz[i];
      this.alpha[i] = (this.spray === 'snow' ? 0.14 : this.spray ? 0.18 : 0.30) * Math.min(1, t * (this.sz[i] < 1 ? 14 : 6)) * Math.pow(1 - t, 1.5) * this.am[i] * (this.sz[i] < 1 && this.spray ? 1.6 : 1);
      if (this.sz[i] >= 1) for (const q of cars) { const dx = this.p[i * 3] - q[0], dz = this.p[i * 3 + 2] - q[1]; if (dx * dx + dz * dz > 40) continue; const u = Math.abs(dx * q[2] - dz * q[3]) - q[4], v = Math.abs(dx * q[3] + dz * q[2]) - q[5], o = Math.max(u, v); if (o < 1.0) this.alpha[i] *= 0.12 + 0.88 * Math.max(0, Math.min(1, (o + 0.15) / 1.15)); }
      this.rot[i] += dt * (i % 2 ? 0.22 : -0.22);
    }
    this.live = live;
    const g = this.points.geometry;
    g.attributes.ipos.needsUpdate = g.attributes.isize.needsUpdate = g.attributes.ialpha.needsUpdate = g.attributes.irot.needsUpdate = g.attributes.idark.needsUpdate = true;
  }
  clear() { this.age.fill(1e9); }
}
