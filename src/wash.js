// Self-service car wash: a row of open bays; inside one the player aims a lance with the mouse / finger and foams, rinses, waxes and dries the car.
import * as THREE from 'three';
export const TOOLS = [['foam', 'Пена'], ['water', 'Вода'], ['wax', 'Воск'], ['dry', 'Сушка']];
function sign() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#0b63c5'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#ffd21f'; g.fillRect(0, 112, 1024, 16); g.fillStyle = '#fff'; g.font = '900 60px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('САМОМОЙКА · КӨЛІК ЖУУ 24/7', 512, 58); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function tiles() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#e8eef2'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#b4c0c8'; g.lineWidth = 3; for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } g.fillStyle = '#0b63c5'; g.fillRect(0, 192, 256, 16); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export const BAY = { w: 5.4, l: 8.2, h: 3.5, n: 3 };
export class WashStation {
  // x, y: centre of the middle bay; yaw: driving-in direction
  constructor(x, y, yaw) {
    Object.assign(this, { x, y, yaw }); const G = this.group = new THREE.Group(), { w, l, h, n } = BAY, W = w * n; G.position.set(x, 0, -y); G.rotation.y = yaw;   // local x = drive-in direction, z = right
    const wall = new THREE.MeshStandardMaterial({ map: tiles(), roughness: 0.25, metalness: 0.05, side: THREE.DoubleSide }), steel = new THREE.MeshStandardMaterial({ color: 0x9aa6b0, metalness: 0.7, roughness: 0.35 }), roof = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, roughness: 0.6 }), floor = new THREE.MeshStandardMaterial({ color: 0x6e757b, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    this.lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf2f8ff, emissiveIntensity: 1.6 });
    const add = (g, m, px, py, pz, cast = true) => { const q = new THREE.Mesh(g, m); q.position.set(px, py, pz); q.castShadow = cast; q.receiveShadow = true; G.add(q); return q; };
    const slab = new THREE.PlaneGeometry(l + 9, W + 1.2).rotateX(-Math.PI / 2); add(slab, floor, -3.6, 0.045, 0, false);
    for (let i = 0; i <= n; i++) { const g = new THREE.BoxGeometry(l, h - 0.5, 0.16), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * l / 1.6, uv.getY(k) * (h - 0.5) / 1.6); add(g, wall, 0, (h - 0.5) / 2, (i - n / 2) * w); add(new THREE.CylinderGeometry(0.07, 0.07, h, 12), steel, -l / 2, h / 2, (i - n / 2) * w); add(new THREE.CylinderGeometry(0.07, 0.07, h, 12), steel, l / 2, h / 2, (i - n / 2) * w); }
    add(new THREE.BoxGeometry(l + 1.2, 0.22, W + 0.8), roof, 0, h + 0.1, 0); const sg = add(new THREE.PlaneGeometry(W * 0.8, W * 0.1), new THREE.MeshStandardMaterial({ map: this.st = sign(), emissiveMap: this.st, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.4 }), -l / 2 - 0.62, h + 0.6, 0, false); sg.rotation.y = -Math.PI / 2;
    for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * w; for (const x1 of [-1.9, 1.9]) add(new THREE.BoxGeometry(1.5, 0.05, 0.22), this.lampMat, x1, h - 0.03, z + 1.0, false), add(new THREE.BoxGeometry(1.5, 0.05, 0.22), this.lampMat, x1, h - 0.03, z - 1.0, false); add(new THREE.BoxGeometry(l * 0.8, 0.02, 0.22), steel, 0, 0.055, z, false); add(new THREE.BoxGeometry(0.5, 1.1, 0.22), new THREE.MeshStandardMaterial({ color: 0x1766c4, roughness: 0.4 }), 1.4, 1.5, z - w / 2 + 0.2); add(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 8), steel, 0.8, 1.1, z - w / 2 + 0.16); }
    const L = this.light = new THREE.PointLight(0xf0f6ff, 26, 14, 1.8); L.position.set(0, h - 0.4, 0); G.add(L); L.visible = false;
  }
  local(px, py) { const dx = px - this.x, dy = py - this.y, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [dx * c + dy * s, -(-dx * s + dy * c)]; }
  bayOf(car) { const [a, b] = this.local(car.x, car.y); if (Math.abs(a) > 1.6 || Math.abs(b) > BAY.w * BAY.n / 2) return -1; const i = Math.floor(b / BAY.w + BAY.n / 2), z = b - (i - (BAY.n - 1) / 2) * BAY.w; return Math.abs(z) < 1.5 ? i : -1; }
  colliders() { const o = [], c = Math.cos(this.yaw), s = Math.sin(this.yaw); for (let i = 0; i <= BAY.n; i++) { const z = (i - BAY.n / 2) * BAY.w, f = (a, b) => [this.x + a * c + b * s, this.y + a * s - b * c]; const p = f(-BAY.l / 2, z), q = f(BAY.l / 2, z); o.push({ t: 's', ax: p[0], ay: p[1], bx: q[0], by: q[1], r: 0.12 }); } return o; }
  entry() { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return { x: this.x - c * 13, y: this.y - s * 13, yaw: this.yaw }; }
}
// the hands-on part: camera around the car, lance spray, progress
export class WashMode {
  constructor(scene, canvas, ui) {
    this.scene = scene; this.canvas = canvas; this.ui = ui; this.on = false; this.tool = 'foam'; this.az = 2.4; this.el = 0.28; this.dist = 4.4; this.ptr = null; this.keys = {}; this.rc = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.t = 0;
    const N = this.N = 420, g = new THREE.BufferGeometry(); this.P = new Float32Array(N * 3); this.V = new Float32Array(N * 3); this.L = new Float32Array(N); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('life', new THREE.BufferAttribute(this.L, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uS: { value: 60 }, uC: { value: new THREE.Color(0xffffff) }, uO: { value: 0.5 } }, vertexShader: 'attribute float life; uniform float uS; varying float vL; void main(){ vL = life; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = life > 0.0 ? uS / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }', fragmentShader: 'uniform vec3 uC; uniform float uO; varying float vL; void main(){ float d = length(gl_PointCoord - 0.5); if (vL <= 0.0 || d > 0.5) discard; gl_FragColor = vec4(uC, (1.0 - d * 2.0) * uO * min(1.0, vL * 6.0)); }' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 7; this.pts.visible = false; scene.add(this.pts); this.h = 0;
    this.gun = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.5 }), st = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.9, roughness: 0.25 }); const a = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.42, 10).rotateX(Math.PI / 2), st); a.position.z = -0.21; const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, 0.16), m); b.position.z = 0.07; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, 0.04, 10).rotateX(Math.PI / 2), m); c.position.z = -0.43; this.gun.add(a, b, c); this.gun.visible = false; scene.add(this.gun);
    const pos = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; };
    canvas.addEventListener('pointerdown', e => { if (!this.on) return; e.preventDefault(); e.stopImmediatePropagation(); canvas.setPointerCapture?.(e.pointerId); const p = pos(e); this.ptr = { p, spray: e.button === 0, last: [e.clientX, e.clientY] }; }, true);
    canvas.addEventListener('pointermove', e => { if (!this.on) return; e.stopImmediatePropagation(); const p = pos(e); this.aim = p; if (!this.ptr) return; if (!this.ptr.spray) { this.az -= (e.clientX - this.ptr.last[0]) * 0.006; this.el = Math.max(0.02, Math.min(1.1, this.el + (e.clientY - this.ptr.last[1]) * 0.005)); } this.ptr.last = [e.clientX, e.clientY]; this.ptr.p = p; }, true);
    for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => { if (!this.on) return; e.stopImmediatePropagation(); this.ptr = null; }, true);
    canvas.addEventListener('contextmenu', e => { if (this.on) e.preventDefault(); }); canvas.addEventListener('wheel', e => { if (!this.on) return; e.preventDefault(); e.stopImmediatePropagation(); this.dist = Math.max(3.2, Math.min(5.2, this.dist + Math.sign(e.deltaY) * 0.25)); }, { passive: false, capture: true });
  }
  enter(vis) { this.on = true; vis.root.updateMatrixWorld(true); this.vis = vis; this.tool = 'foam'; this.pts.visible = this.gun.visible = true; this.meshes = []; vis.root.traverse(o => { if (o.isMesh && o.visible && o.geometry.attributes.position.count > 60 && /^(Paint|Mesheswindscreen|Mesheswind|Meshesbodyshellbodyshell00[13]1|Meshesdoor|Meshesbumper|2_|Meshesskirts)/.test(o.name)) this.meshes.push(o); }); for (const k of ['FL', 'FR', 'RL', 'RR']) vis.parts[`Wheel_${k}_steer`]?.traverse(o => { if (o.isMesh && !this.meshes.includes(o)) this.meshes.push(o); }); if (!this.meshes.length) vis.root.traverse(o => { if (o.isMesh && o.visible) this.meshes.push(o); }); this.render(); }
  exit() { this.on = false; this.ptr = null; this.pts.visible = this.gun.visible = false; this.L.fill(0); return this.vis.dirt.finish(); }
  camera(cam, car, dt) {
    const k = dt * 1.4; if (this.keys.left) this.az += k; if (this.keys.right) this.az -= k; if (this.keys.up) this.el = Math.min(1.1, this.el + k * 0.6); if (this.keys.down) this.el = Math.max(0.02, this.el - k * 0.6);
    const a = car.yaw + this.az, side = Math.abs(Math.sin(this.az)), d = Math.min(this.dist, side > 0.2 ? Math.max(2.35 / side, 2.6) * 1.0 + (1 - side) * 1.4 : this.dist), ch = Math.cos(this.el), cx = car.x - Math.cos(car.yaw) * 0.1, cy = car.y - Math.sin(car.yaw) * 0.1, along = Math.cos(this.az) * 0.8;   // stay between the bay walls: closer from the side, further from the ends
    cam.position.set(cx + Math.cos(a) * d * ch + Math.cos(car.yaw) * along, Math.min(3.2, 0.9 + d * Math.sin(this.el)), -(cy + Math.sin(a) * d * ch + Math.sin(car.yaw) * along)); cam.near = 0.05; cam.fov = 64; cam.updateProjectionMatrix(); cam.lookAt(cx + Math.cos(car.yaw) * along * 1.1, 0.72, -(cy + Math.sin(car.yaw) * along * 1.1)); cam.updateMatrixWorld();
  }
  update(dt, cam, audio) {
    this.vis.root.updateMatrixWorld(true);
    const aim = this.ptr ? this.ptr.p : this.aim || [0, 0], right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), fwd = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 2).negate(); const noz = cam.position.clone().addScaledVector(right, 0.30).addScaledVector(up, -0.26).addScaledVector(fwd, 0.55);
    this.ndc.set(aim[0], aim[1]); this.rc.setFromCamera(this.ndc, cam); const hit = this.rc.intersectObjects(this.meshes, false)[0], tgt = hit ? hit.point : this.rc.ray.at(3, new THREE.Vector3()); this.gun.position.copy(noz); this.gun.lookAt(noz.clone().multiplyScalar(2).sub(tgt)); const spraying = this.ptr && this.ptr.spray && dt > 0;
    const S = { foam: [46, 0xf4f8ff, 0.30, 8], water: [26, 0xd6ebff, 0.30, 15], wax: [34, 0xffe9a8, 0.25, 9], dry: [26, 0xffffff, 0.07, 18] }[this.tool]; this.mat.uniforms.uS.value = S[0] * (cam.isPerspectiveCamera ? innerHeight / 900 : 1); this.mat.uniforms.uC.value.setHex(S[1]); this.mat.uniforms.uO.value = S[2];
    if (spraying) {
      const dir = tgt.clone().sub(noz), L = dir.length(); dir.normalize(); const n0 = noz.clone().addScaledVector(dir, 0.42);
      for (let k = 0; k < Math.ceil(dt * 900); k++) { const i = this.h = (this.h + 1) % this.N, j = i * 3, sp = 0.055; for (let q = 0; q < 3; q++) { this.P[j + q] = n0.getComponent(q) + dir.getComponent(q) * Math.random() * 0.2; this.V[j + q] = (dir.getComponent(q) + (Math.random() - 0.5) * sp * 2) * S[3]; } this.L[i] = Math.max(0.05, (L - 0.4) / S[3]) + (hit ? 0.03 : 0.2); }
      if (hit && hit.object === this.vis.ws?.glass && this.tool === 'water') { const p = hit.point.clone().applyMatrix4(this.vis.root.matrixWorld.clone().invert()); this.vis.ws.clean(p.z, p.y, 0.32); }
      if (hit) { const p = hit.point.clone().applyMatrix4(this.vis.root.matrixWorld.clone().invert()); this.vis.dirt.spray(p, this.tool, dt, this.tool === 'foam' ? 0.44 : 0.36); for (let k = 0; k < 5; k++) { const i = this.h = (this.h + 1) % this.N, j = i * 3, nn = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : up; for (let q = 0; q < 3; q++) { this.P[j + q] = hit.point.getComponent(q); this.V[j + q] = (nn.getComponent(q) + (Math.random() - 0.5) * 1.6) * 1.4; } this.L[i] = 0.16 + Math.random() * 0.12; } }
    }
    audio.spray?.(spraying ? this.tool : null);
    for (let i = 0; i < this.N; i++) if (this.L[i] > 0) { this.L[i] -= dt; const j = i * 3; this.V[j + 1] -= 6 * dt; for (let q = 0; q < 3; q++) this.P[j + q] += this.V[j + q] * dt; } this.pts.geometry.attributes.position.needsUpdate = this.pts.geometry.attributes.life.needsUpdate = true;
    if ((this.t += dt) > 0.25) { this.t = 0; this.render(); }
  }
  render() { const s = this.vis.dirt.stats(); this.s = s; this.ui(this, s); }
}
