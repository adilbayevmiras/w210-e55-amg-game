// What comes out of the tailpipes: steam that hangs behind a cold car, a thin haze under load, soot on hard throttle, flames when a sporty engine is cut at high revs.
import * as THREE from 'three';
// outlets in the car's frame: y, z of each pipe, radius; fire = how willingly the engine pops
const PIPES = {
  w210: { p: [[0.315, -0.365], [0.315, -0.455]], r: 0.036, fire: 0.35, n: 0.9 }, maybach: { p: [[0.30, -0.60], [0.30, 0.60]], r: 0.050, fire: 0, n: 0.8 }, camry: { p: [[0.27, -0.55]], r: 0.030, fire: 0, n: 0.7 },
  tucson: { p: [[0.36, -0.55], [0.36, 0.55]], r: 0.035, fire: 0, n: 0.7 }, lc300: { p: [[0.42, -0.62]], r: 0.036, fire: 0, n: 1.0 }, x7: { p: [[0.40, -0.66], [0.40, 0.66]], r: 0.055, fire: 0.45, n: 0.9 },
  w220: { p: [[0.290, -0.545], [0.290, 0.545]], x: -2.60, r: 0.036, fire: 0, n: 0.85 },
  m5e39: { p: [[0.24, -0.46], [0.24, -0.39], [0.24, 0.39], [0.24, 0.46]], r: 0.036, fire: 0.45, n: 0.9 },
  gt3: { p: [[0.30, -0.42], [0.30, 0.42]], r: 0.050, fire: 1, n: 1.1 }, huracan: { p: [[0.595, -0.295], [0.595, 0.295]], r: 0.055, fire: 0.85, n: 1.0 },
};
let mat = null;
export class ExhaustFx {
  constructor(vis) {
    const K = this.cfg = PIPES[vis.kind] || PIPES.w210; this.vis = vis; this.thr = 0; this.fl = 0; this.pops = 0; this.next = 0; this.warm = 0; this.t = 0;
    vis.root.updateMatrixWorld(true); const rc = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(-1, 0, 0), inv = vis.root.matrixWorld.clone().invert(), meshes = []; vis.root.traverse(m => { if (m.isMesh && m.visible && m.geometry.attributes.position && !/ontact|beam/.test(m.name) && !m.material.isShaderMaterial && !m.material.transparent) meshes.push(m); });
    this.out = K.x ? K.p.map(([y, z]) => new THREE.Vector3(K.x, y, z)) : K.p.map(([y, z]) => { let x = -2.4; o.set(-4.5, y, z).applyMatrix4(vis.root.matrixWorld); rc.set(o, new THREE.Vector3(1, 0, 0).transformDirection(vis.root.matrixWorld)); rc.far = 3.2; let best = 9; for (const q of [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]]) { o.set(-4.5, y + q[0], z + q[1]).applyMatrix4(vis.root.matrixWorld); rc.ray.origin.copy(o); const h = rc.intersectObjects(meshes, false)[0]; if (h && h.distance < best) { best = h.distance; x = h.point.applyMatrix4(inv).x; } } return new THREE.Vector3(x - 0.01, y, z); });
    mat = mat || new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uI: { value: 0 } },
      vertexShader: 'varying vec2 q; varying vec3 vN; varying vec3 vV; uniform float uT, uI; void main(){ q = uv; vec3 p = position; float w = 1.0 - uv.y; p.x += (sin(uT * 71.0 + w * 9.0) * 0.012 + sin(uT * 113.0 + w * 17.0) * 0.008) * w; p.z += sin(uT * 91.0 + w * 13.0) * 0.012 * w; vec4 m = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec2 q; varying vec3 vN; varying vec3 vV; uniform float uT, uI; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); } void main(){ float w = 1.0 - q.y, e = pow(abs(dot(normalize(vN), normalize(vV))), 1.4), k = n(vec2(q.x * 9.0, w * 5.0 - uT * 22.0)); float a = (1.0 - smoothstep(0.25, 1.05, w + k * 0.5)) * (0.25 + 0.75 * e) * uI; vec3 c = mix(vec3(0.35, 0.55, 1.0), mix(vec3(1.0, 0.72, 0.28), vec3(1.0, 0.28, 0.05), smoothstep(0.35, 0.95, w)), smoothstep(0.02, 0.22, w)); gl_FragColor = vec4(c * a * 3.4, a); }' });
    this.fire = K.fire ? this.out.map(p => { const g = new THREE.CylinderGeometry(K.r * 0.95, K.r * 0.35, 1, 14, 6, true); g.translate(0, -0.5, 0); const m = new THREE.Mesh(g, mat.clone()); m.rotation.z = -Math.PI / 2; m.position.copy(p); m.visible = false; m.renderOrder = 6; m.frustumCulled = false; m.userData.own = true; m.raycast = () => {}; vis.root.add(m); return m; }) : [];
  }
  update(dt, car, ctl, env, smoke, low) {
    if (dt <= 0) return; const K = this.cfg, S = car.spec, rn = Math.min(1.1, car.rpm / S.limit), th = ctl.thr || 0; this.t += dt; this.warm = Math.min(1, this.warm + dt * (0.008 + 0.02 * th));
    // flames: throttle shut (or a full-throttle upshift) at high revs
    if (this.fire.length) {
      if (this.thr > 0.7 && th < 0.2 && rn > 0.52) this.pops = Math.round((1 + Math.random() * 4) * K.fire + (Math.random() < K.fire ? 1 : 0)); if (car.shiftT > 0 && !this.sh && th > 0.85 && rn > 0.7 && Math.random() < K.fire * 0.7) this.pops = Math.max(this.pops, 1); this.sh = car.shiftT > 0; this.thr += (th - this.thr) * Math.min(1, dt * 9);
      this.next -= dt; if (this.pops > 0 && this.next <= 0) { this.pops--; this.next = 0.05 + Math.random() * 0.16; this.fl = 0.6 + Math.random() * 0.4; this.len = (0.16 + 0.42 * Math.random()) * (0.5 + 0.5 * K.fire); if (!low) this.puff(smoke, car, 1, 0.8, 0.10, 1.6); }
      this.fl = Math.max(0, this.fl - dt * 9); this.fire.forEach((m, i) => { m.visible = this.fl > 0.03; if (m.visible) { const u = m.material.uniforms; u.uT.value = this.t + i * 3.1; u.uI.value = Math.min(1, this.fl * 1.6); m.scale.set(1, this.len * (0.5 + 0.6 * this.fl), 1); } });
    }
    if (low || !smoke) return;
    const T = env.temp ?? 22, cold = T < -2 ? 1 : T < 8 ? 0.55 : env.id === 'rain' ? 0.22 : 0.16 * (1 - this.warm), load = 0.25 + 0.75 * th * rn, v = car.speed, thin = 1 / (1 + v * 0.10);
    if (cold > 0.02) this.puff(smoke, car, dt * (7 + 26 * load) * K.n * (0.35 + 0.65 * cold), 0, 0.105 + 0.05 * load, (0.55 + 1.6 * cold) * (0.35 + 0.65 * thin), true);
    if (th > 0.75 && rn > 0.35) this.puff(smoke, car, dt * 16 * th * K.n, 0.55, 0.085, 0.75 * (0.4 + 0.6 * thin), true, 1);
  }
  puff(smoke, car, n, dark, sz, a, rate = false, slot = 0) {
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw), wx = car.vx * c - car.vy * s, wy = car.vx * s + car.vy * c, th = 1.0 + 3.0 * Math.min(1, car.rpm / 5000);
    this.out.forEach((p, i) => { this.acc = this.acc || [0, 0, 0, 0]; let k = n / (rate ? this.out.length : 1); if (rate) { const q = i * 2 + slot; this.acc[q] += k; k = Math.floor(this.acc[q]); this.acc[q] -= k; } for (let j = 0; j < k; j++) smoke.puff(car.x + p.x * c + p.z * s, p.y, -(car.y + p.x * s - p.z * c), wx * 0.55 - c * th, 0.10, -(wy * 0.55 - s * th), sz, a, dark, 1.1 + Math.random() * 1.0); });
  }
}
