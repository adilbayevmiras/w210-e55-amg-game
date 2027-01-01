// Road dirt, wash foam and wax on the car. Dirt builds up with distance (fast on grass and slush), sits low, behind the wheels and on the tail.
// A small 3D grid in the car's own space stores per place: foam, how dirty it still is, wax, wetness - the self-service wash paints into it.
import * as THREE from 'three';
const G = [58, 28, 28], MIN = [-2.80, 0.0, -1.18], SIZE = [5.4, 2.05, 2.36];
const data = new Uint8Array(G[0] * G[1] * G[2] * 4); for (let i = 0; i < data.length; i += 4) data[i + 1] = 255;
const tex = new THREE.Data3DTexture(data, ...G); tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
const U = { uDirt: { value: 0 }, uDirtCol: { value: new THREE.Color(0x4a3f33) }, uCarInv: { value: new THREE.Matrix4() }, uWash: { value: tex }, uWashMin: { value: new THREE.Vector3(...MIN) }, uWashSize: { value: new THREE.Vector3(...SIZE) }, uWashOn: { value: 0 }, uRain: { value: 0 }, uDT: { value: 0 }, uCabin: { value: 0 }, uFill: { value: new THREE.Color(0) }, uCabA: { value: new THREE.Vector4() }, uCabB: { value: new THREE.Vector4() }, uCabC: { value: new THREE.Vector4() }, uArch: { value: new THREE.Vector2(0.62, -1.95) } };   // one set: only the player's car drives it
// paint reflects the road next to the car, and that road lies in the car's own shadow: without this the lower half of a dark car mirrored sunlit asphalt and looked see-through
const PAINTENV = `#include <lights_fragment_maps>
          #ifdef USE_ENVMAP
            { float ry = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix).y, k = mix(0.16, 1.0, smoothstep(-0.32, 0.06, ry));
              // the rolled edge of a wheel arch looks at the tyre, not at the sky
              vec3 nc = mat3(uCarInv) * inverseTransformDirection(normal, viewMatrix); vec2 w1 = vec2(vCar.x - uArch.x, vCar.y - 0.34), w2 = vec2(vCar.x - uArch.y, vCar.y - 0.34), wd = dot(w1, w1) < dot(w2, w2) ? w1 : w2; float wl = length(wd); if (wl < 0.47) { float oc = smoothstep(0.10, 0.45, -dot(nc.xy, wd / wl)) * (1.0 - smoothstep(0.42, 0.47, wl)); k *= 1.0 - 0.9 * oc; radiance *= 1.0 - 0.85 * oc; iblIrradiance *= 1.0 - 0.75 * oc; } radiance *= mix(k, 1.0, 0.35); iblIrradiance *= mix(0.40, 1.0, smoothstep(-0.95, 0.15, inverseTransformDirection(normal, viewMatrix).y));
              #ifdef USE_CLEARCOAT
                clearcoatRadiance *= k;
              #endif
            }
          #endif`;
const done = new WeakSet(), lit = new WeakSet();
// light that comes in through the windows and bounces around the cabin: stronger near the glass, weaker in the footwells
const CABHEAD = 'uniform float uCabin; uniform vec3 uFill; uniform vec4 uCabA, uCabB, uCabC; varying vec3 vCar;', CABIN = `float zl = vCar.y < uCabA.w ? uCabA.x : mix(uCabA.y, uCabA.z, (vCar.y - uCabA.w) / (uCabB.y - uCabA.w)), cabin = uCabin * step(abs(vCar.z), zl) * step(uCabB.x, vCar.y) * step(vCar.y, uCabB.y) * step(vCar.x, uCabB.z - (vCar.y - uCabC.x) * uCabB.w - 0.05) * step(uCabC.y + max(0.0, vCar.y - uCabC.z) * uCabC.w + 0.05, vCar.x);`;
// native interiors come with flat plastic: a fine leather grain, only close up
const GRAIN = `if (cabin > 0.5 && metalnessFactor < 0.85) { if (CABMET) { vec3 cc = diffuseColor.rgb; float mx = max(cc.r, max(cc.g, cc.b)), st = (mx - min(cc.r, min(cc.g, cc.b))) / max(mx, 0.02); metalnessFactor = 0.85 * smoothstep(0.22, 0.45, mx) * (1.0 - smoothstep(0.10, 0.25, st)); roughnessFactor = mix(0.62, 0.32, metalnessFactor); diffuseColor.rgb *= 1.0 - 0.35 * metalnessFactor; } float ds = length(vViewPosition), k = 1.0 - smoothstep(0.9, 2.2, ds); if (k > 0.0) { float hh = (gV(vCar * 520.0) * 0.6 + gV(vCar * 240.0) * 0.4) * 0.00035 * k; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(hh) * r1 + dFdy(hh) * r2)); roughnessFactor = max(roughnessFactor, 0.42); } }`;
const GRAINF = `float gH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float gV(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(gH(i), gH(i + vec3(1,0,0)), f.x), mix(gH(i + vec3(0,1,0)), gH(i + vec3(1,1,0)), f.x), f.y), mix(mix(gH(i + vec3(0,0,1)), gH(i + vec3(1,0,1)), f.x), mix(gH(i + vec3(0,1,1)), gH(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const FILL = `if (IN > 0.5) { float dk = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb += (1.0 - metalnessFactor) * LIFT * exp(-dk * 14.0); float up = inverseTransformDirection(normal, viewMatrix).y, ht = smoothstep(uCabB.x - 0.05, uCabA.w + 0.05, vCar.y); totalEmissiveRadiance += (diffuseColor.rgb + 0.012) * (1.0 - 0.7 * metalnessFactor) * uFill * (0.72 + 0.38 * up) * mix(0.42, 1.0, ht); }`;
export class Dirt {
  constructor(vis) { this.vis = vis; this.amount = 0; this.wax = 0; this.patch(); }
  reset() { for (let i = 0; i < data.length; i += 4) { data[i] = 0; data[i + 1] = 255; data[i + 2] = 0; data[i + 3] = 0; } tex.needsUpdate = true; U.uWashOn.value = 0; }
  // the inside of the cabin as a simple shape: half-widths below / at / above the belt line, floor and roof, the lines of the two screens
  cabin() {
    const v = this.vis, D = v.det, w = v.kind === 'w210'; U.uCabin.value = w || D ? 1 : 0; const m = v.meta && v.meta.wheels; if (m) U.uArch.value.set(m.FL[0], m.RL[0]); else if (w) U.uArch.value.set(0.62, -1.95);
    if (w) { U.uCabA.value.set(0.80, 0.765, 0.545, 0.93); U.uCabB.value.set(0.30, 1.355 + 0.025, 1.07, 1.70); U.uCabC.value.set(0.956, -1.90, 1.05, 2.2); }
    else if (D && v.ws && v.ws.ok) { const c = D.cab, s = v.ws, x = s.at(0, 0).x, xt = s.at(0, s.LEN).x; U.uCabA.value.set(c.zlo, c.z0, c.z1, c.belt); U.uCabB.value.set(c.y0, c.y1, x + 0.12, (x - xt) / (s.Y1 - s.Y0)); U.uCabC.value.set(s.Y0, ...c.rear); }
  }
  patch() {
    const native = /^(lc300|x7)$/.test(this.vis.kind), open = this.vis.kind === 'huracan';
    this.vis.root.traverse(o => { if (!o.isMesh || /interior|steering|chassis0(0[1-9]1|17|20|21|23)/i.test(o.name)) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || !m.isMeshStandardMaterial || done.has(m) || lit.has(m) || o.userData.own || (m.emissiveMap && m.map === m.emissiveMap) || /interior|steering/i.test(m.name || '')) continue; done.add(m);
      const noCab = this.vis.kind === 'w220' && m === this.vis.paint, paint = m === this.vis.paint || (m.metalness < 0.5 && !m.transparent && !/tire|tyre/i.test(m.name || '')), prev = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = function (sh, r) { prev && prev.call(this, sh, r); Object.assign(sh.uniforms, U);
        sh.vertexShader = 'uniform mat4 uCarInv; varying vec3 vCar;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCar = (uCarInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = `uniform highp mat4 uCarInv; uniform float uDirt, uWashOn, uRain, uDT; ${CABHEAD} uniform vec2 uArch; uniform vec3 uDirtCol, uWashMin, uWashSize; uniform highp sampler3D uWash;
          ${GRAINF}
          float dH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float dN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(dH(i), dH(i + vec3(1,0,0)), f.x), mix(dH(i + vec3(0,1,0)), dH(i + vec3(1,1,0)), f.x), f.y), mix(mix(dH(i + vec3(0,0,1)), dH(i + vec3(1,0,1)), f.x), mix(dH(i + vec3(0,1,1)), dH(i + vec3(1,1,1)), f.x), f.y), f.z); }
        ` + sh.fragmentShader.replace('#include <lights_physical_fragment>', `
          // W210: surfaces inside the cabin (door cards, pillars, dashboard) stay dry and clean
          ${CABIN}${noCab ? ' cabin = 0.0;' : ''}
          vec4 wsh = uWashOn > 0.5 ? texture(uWash, (vCar - uWashMin) / uWashSize) : vec4(0.0, 1.0, 0.0, 0.0);
          #ifndef NO_DIRT
          if (cabin > 0.5 && abs(vCar.z) < zl - 0.07) { wsh = vec4(0.0); }   // the outer skin of the doors is not the cabin
          ${open ? 'if (abs(vCar.z) < 0.80 && vCar.x > -0.80 && vCar.x < 1.10 && vCar.y > 0.22) wsh.g = 0.0;' : ''}   // the open cabin of the Huracan: seats and dashboard do not get road mud
          if (uDirt * wsh.g > 0.004) {
            float dk = uDirt * wsh.g, y = vCar.y, low = 1.0 - smoothstep(0.25, 0.37 + 0.95 * uDirt, y);
            float arch = (1.0 - smoothstep(0.35, 0.95, length((vCar.xy - vec2(uArch.x, 0.42)) * vec2(0.8, 1.0)))) + (1.0 - smoothstep(0.35, 0.95, length((vCar.xy - vec2(uArch.y, 0.45)) * vec2(0.8, 1.0))));
            float tail = smoothstep(-1.9, -2.3, vCar.x) * (1.0 - smoothstep(0.7, 1.15, y));
            float n = dN(vCar * vec3(7.0, 9.0, 7.0)) * 0.55 + dN(vCar * vec3(31.0, 23.0, 31.0)) * 0.45, sp = smoothstep(0.60, 0.78, dN(vCar * 48.0));
            float d = clamp((low * 0.95 + arch * 0.55 + tail * 0.75 + 0.22) * dk * (0.45 + 1.1 * n) + sp * dk * 0.35 * (0.3 + low + arch), 0.0, 0.93);
            diffuseColor.rgb = mix(diffuseColor.rgb, uDirtCol * (0.75 + 0.5 * n), d); roughnessFactor = mix(roughnessFactor, 0.96, min(1.0, d * 1.4)); metalnessFactor *= 1.0 - d; diffuseColor.a += (1.0 - diffuseColor.a) * d * 0.6; vDirtK = d;
          }
          if (uRain > 0.01 && cabin < 0.5 && length(vViewPosition) < 14.0) {   // rain beads: spheres scattered in space, cut by the bodywork into round drops of all sizes. Each one lands, sits, slides down and is gone in 2-3 seconds
            float bh = 0.0; for (int k = 0; k < 2; k++) { float cs = k == 0 ? 0.017 : 0.034; vec3 gp = vCar / cs + float(k) * 3.7, id = floor(gp), f = fract(gp) - 0.5; float cy = uDT / (2.0 + dH(id + 4.4)) + dH(id + 6.1), lf = fract(cy); id += floor(cy) * 0.713; float hk = dH(id + 0.5); if (hk < uRain * 0.62) { vec3 o = (vec3(dH(id + 1.7), dH(id + 5.2), dH(id + 9.4)) - 0.5) * 0.4; o.y -= 0.45 * smoothstep(0.55, 1.0, lf); float rr = (0.20 + 0.20 * dH(id + 2.9)) * smoothstep(0.0, 0.10, lf) * (1.0 - smoothstep(0.72, 1.0, lf)) * smoothstep(0.0, 0.25, uRain - hk + 0.12) + 1e-3, q = 1.0 - dot(f - o, f - o) / (rr * rr); if (q > 0.0) bh = max(bh, sqrt(q) * rr * cs); } }
            float bd = smoothstep(0.0, 0.0012, bh); if (bd > 0.0) { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); normal = normalize(mix(normal, normalize(abs(det) * normal - sign(det) * (dFdx(bh) * r1 + dFdy(bh) * r2) * 1.6), bd)); roughnessFactor = mix(roughnessFactor, 0.03, bd); diffuseColor.rgb *= 1.0 - 0.22 * bd; diffuseColor.a = max(diffuseColor.a, 0.42 * bd); }
            roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.12), uRain * 0.6 * (1.0 - vDirtK));
          }
          #endif
          float wax = wsh.b * (1.0 - vDirtK);
          if (wax > 0.02) roughnessFactor *= 1.0 - 0.45 * wax;
          if (wsh.a > 0.02) { float bd = smoothstep(0.62, 0.70, dN(vCar * mix(60.0, 110.0, wsh.b))); roughnessFactor = mix(roughnessFactor, 0.04, wsh.a * (0.35 + 0.65 * bd)); diffuseColor.rgb *= 1.0 - 0.14 * wsh.a; }
          if (wsh.r > 0.02) {   // foam: thick, bubbly, a little uneven
            float b1 = dN(vCar * 26.0), b2 = dN(vCar * 85.0), f = smoothstep(0.10, 0.55, wsh.r * (0.65 + 0.7 * b1));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.93, 0.96) * (0.82 + 0.2 * b2), f); roughnessFactor = mix(roughnessFactor, 0.75, f); metalnessFactor *= 1.0 - f; diffuseColor.a += (1.0 - diffuseColor.a) * f; vDirtK = max(vDirtK, f);
            float hh = (b1 * 0.02 + b2 * 0.006) * f; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); normal = normalize(abs(det) * normal - sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2));
          }
          ${GRAIN.replace('CABMET', native ? 'true' : 'false')}
          ${FILL.replace('IN', 'cabin').replace('LIFT', 'vec3(0.020)')}
          #include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
            material.clearcoat *= 1.0 - clamp(vDirtK * 1.5, 0.0, 1.0); material.clearcoat = max(material.clearcoat, wax);
          #endif`).replace('void main() {', 'float vDirtK = 0.0;\nvoid main() {'); if (paint) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', PAINTENV); };
      m.customProgramCacheKey = () => key + '|dirt8' + native + paint + noCab + open; m.needsUpdate = true;
    } });
    // seats, dashboard, door cards: they take no dirt, only the cabin light
    if (this.vis.kind === 'w210' || this.vis.det) this.vis.root.traverse(o => { if (!o.isMesh || Array.isArray(o.material)) return; const m = o.material; if (!m.isMeshStandardMaterial || done.has(m) || lit.has(m)) return; lit.add(m); const own = !!o.userData.own, prev = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = function (sh, r) { prev && prev.call(this, sh, r); Object.assign(sh.uniforms, U); sh.vertexShader = 'uniform mat4 uCarInv; varying vec3 vCar;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCar = (uCarInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = CABHEAD + '\n' + (own ? '' : GRAINF + '\n') + sh.fragmentShader.replace('#include <lights_physical_fragment>', (own ? '' : CABIN + GRAIN.replace('CABMET', native ? 'true' : 'false')) + FILL.replace('IN', own ? 'uCabin' : 'cabin').replace('LIFT', own ? 'vec3(0.012)' : 'vec3(0.022)') + '\n#include <lights_physical_fragment>'); };
      m.customProgramCacheKey = () => key + '|cab' + (own ? 1 : native ? 2 : 0); m.needsUpdate = true; });
  }
  update(car, dt, root) {
    if (!this.player) return; this.cabin(); root.updateMatrixWorld(); U.uCarInv.value.copy(root.matrixWorld).invert(); const E = car.env, off = car.surfaceMu.filter(m => m < 0.9).length / 4;
    if (dt > 0 && car.speed > 0.3) {
      const k = E.snow ? 1 / 1400 : E.aqua ? 1 / 1500 : E.id === 'ice' ? 1 / 3500 : 1 / 14000, dA = car.speed * dt * (k + off * (E.aqua ? 1 / 180 : 1 / 420)) * (1 + Math.min(2, Math.abs(car.vy) * 0.2)) * (1 - 0.6 * this.wax); this.wax = Math.max(0, this.wax - car.speed * dt / 30000);
      const a0 = this.amount; this.amount = Math.min(1, a0 + dA); this.glassAcc = (this.glassAcc || 0) + (this.amount - a0) * 0.8; if (this.glassAcc > 0.01) { this.vis.ws?.addDirt(this.glassAcc); this.glassAcc = 0; } this.dirty = (this.dirty || 0) + dA;
      if (this.dirty > 0.02 && U.uWashOn.value) { const f = this.dirty / Math.max(this.amount, this.dirty); for (let i = 0; i < data.length; i += 4) { data[i + 1] += (255 - data[i + 1]) * f; data[i] *= 0.6; data[i + 3] *= 0.7; } tex.needsUpdate = true; this.dirty = 0; }   // new dirt spreads over the clean places too
    }
    // water left from the wash runs off within three seconds of leaving the bay or driving away
    if (this.wetT > 0 && dt > 0 && (this.left || car.speed > 1.5)) { this.wetT -= dt; this.dryA = (this.dryA || 0) + dt; if (this.dryA > 0.12) { const q = this.dryA * 100; this.dryA = 0; for (let i = 3; i < data.length; i += 4) if (data[i]) data[i] = Math.max(0, data[i] - q); tex.needsUpdate = true; } }
    { const r = E.aqua ? 1 : E.snow ? 0.18 : 0; U.uRain.value += (r - U.uRain.value) * Math.min(1, dt * (r > U.uRain.value ? 0.8 : 1.5 + car.speed * 0.05)); U.uDT.value = (U.uDT.value + dt) % 3000; if (U.uRain.value < 0.02 && !r) U.uRain.value = 0; }
    { const n = this.night ? 1 : 0, k = this.fillK = this.fillK === undefined || !dt ? n : this.fillK + (n - this.fillK) * Math.min(1, dt * 2), d = (E.aqua || E.snow ? 0.30 : 0.42) * (1 - k); U.uFill.value.setRGB(d * 1.06 + 0.020 * k, d * 1.0 + 0.021 * k, d * 0.93 + 0.026 * k); }
    U.uDirt.value = this.amount; this._c = this._c || new THREE.Color(); this._c.setHex(E.snow || E.id === 'ice' ? 0x767470 : off > 0.4 || E.aqua ? 0x3f3225 : 0x6b6152); if (dt > 0) U.uDirtCol.value.lerp(this._c, 0.02);
  }
  // spray at a point of the car (car frame). tool: foam | water | wax | dry
  spray(p, tool, dt, r = 0.30) {
    U.uWashOn.value = 1; this.wetT = 3.2; this.left = false; const c = [0, 1, 2].map(k => (([p.x, p.y, p.z][k] - MIN[k]) / SIZE[k]) * G[k] - 0.5), R = [0, 1, 2].map(k => r / SIZE[k] * G[k]);
    for (let z = Math.max(0, Math.floor(c[2] - R[2])); z <= Math.min(G[2] - 1, c[2] + R[2]); z++) for (let y = Math.max(0, Math.floor(c[1] - R[1])); y <= Math.min(G[1] - 1, c[1] + R[1]); y++) for (let x = Math.max(0, Math.floor(c[0] - R[0])); x <= Math.min(G[0] - 1, c[0] + R[0]); x++) {
      const e = ((x - c[0]) / R[0]) ** 2 + ((y - c[1]) / R[1]) ** 2 + ((z - c[2]) / R[2]) ** 2; if (e >= 1) continue; const w = (1 - e) * dt, i = (z * G[1] * G[0] + y * G[0] + x) * 4, D = data;
      if (tool === 'foam') { D[i] = Math.min(255, D[i] + w * 1900); D[i + 2] = Math.max(0, D[i + 2] - w * 300); }
      else if (tool === 'water') { const hadFoam = D[i] > 40, floor = hadFoam ? 0 : 115; if (D[i + 1] > floor) D[i + 1] = Math.max(floor, D[i + 1] - w * (hadFoam ? 2000 : 420)); if (D[i + 1] < 12) D[i + 1] = 0; D[i] = Math.max(0, D[i] - w * 1100); D[i + 3] = Math.min(255, D[i + 3] + w * 900); }   // plain water only takes the loose half off; foam loosens the rest
      else if (tool === 'wax') { if (D[i + 1] < 60 && D[i] < 40) D[i + 2] = Math.min(255, D[i + 2] + w * 1600); }
      else { D[i + 3] = Math.max(0, D[i + 3] - w * 1800); }
    }
    tex.needsUpdate = true;
  }
  // share of the body still dirty / foamed / waxed / wet, measured on the car's real surface points
  // foam creeps over what the lance has missed once most of the body is covered
  creep(k) { for (let i = 0; i < data.length; i += 4) data[i] = Math.min(255, data[i] + k); tex.needsUpdate = true; }
  stats() {
    if (!this.pts) { this.pts = []; this.vis.root.updateMatrixWorld(true); const inv = this.vis.root.matrixWorld.clone().invert(), v = new THREE.Vector3(); this.vis.root.traverse(o => { if (!o.isMesh || !(o.material === this.vis.paint || /^Paint/.test(o.name)) || o.geometry.attributes.position.count < 20) return; const a = o.geometry.attributes.position, st = Math.max(1, Math.floor(a.count / 90)); for (let i = 0; i < a.count; i += st) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); const g = [0, 1, 2].map(k => Math.max(0, Math.min(G[k] - 1, Math.floor(([v.x, v.y, v.z][k] - MIN[k]) / SIZE[k] * G[k])))); this.pts.push((g[2] * G[1] * G[0] + g[1] * G[0] + g[0]) * 4); } }); }
    const s = [0, 0, 0, 0]; for (const i of this.pts) for (let k = 0; k < 4; k++) s[k] += data[i + k]; const n = this.pts.length * 255 || 1; return { foam: s[0] / n, dirt: s[1] / n * this.amount, wax: s[2] / n, wet: s[3] / n };
  }
  finish() { this.left = true; const s = this.stats(); this.wax = s.wax; if (s.dirt < 0.03) { this.amount = 0; for (let i = 0; i < data.length; i += 4) { data[i + 1] = 255; } } for (let i = 0; i < data.length; i += 4) data[i] = 0; tex.needsUpdate = true; return s; }
  wash() { this.amount = 0; this.vis.ws?.setDirt(0); this.reset(); }
}
