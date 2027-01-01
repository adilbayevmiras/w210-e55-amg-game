// Weather: clear, rain, snow, black ice. Looks: one shader patch shared by every ground / building / tree material, falling rain or snow,
// snow banks along the kerbs, tyre-tread tracks, spray. Grip itself lives in physics.js (ENV) and reads the snow depth under each wheel from here.
import * as THREE from 'three';
import { ENV } from './physics.js';
import { Snow, SF, SNOW_GLSL } from './snow.js';

export const WEATHER = {
  clear: { name: 'Ясно', temp: 22 }, rain: { name: 'Дождь', temp: 11 }, snow: { name: 'Снег', temp: -14 }, ice: { name: 'Гололёд', temp: -3 },
};
export const ORDER = ['clear', 'rain', 'snow', 'ice'];
export const SEASONS = { summer: { name: 'Лето', k: 0, temp: 24 }, autumn: { name: 'Осень', k: 1, temp: 8 }, winter: { name: 'Зима', k: 2, temp: -12 }, spring: { name: 'Весна', k: 3, temp: 13 } };
export function seasonize(id) { const S = SEASONS[id] || SEASONS.summer; U.uSeas.value = S.k; WEATHER.clear.temp = ENV.clear.temp = S.temp; WEATHER.rain.temp = S.k === 0 ? 16 : 7; }
const U = { uSeas: { value: 0 }, uSnow: { value: 0 }, uWet: { value: 0 }, uIce: { value: 0 } };
const NOISE = 'float wxH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 97.31); }\nfloat wxN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wxH(i), wxH(i + vec2(1, 0)), f.x), mix(wxH(i + vec2(0, 1)), wxH(i + vec2(1, 1)), f.x), f.y); }\n';

// add snow / wetness / ice to a standard material; keeps whatever shader edits the material already had
export function weatherize(m) {
  if (!m || !m.isMeshStandardMaterial || m.userData.wx || m.transparent) return; m.userData.wx = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = function (sh, r) {
    prev && prev.call(this, sh, r); Object.assign(sh.uniforms, U, SF);
    sh.vertexShader = 'varying vec3 vWx; varying vec3 vWxN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q = vec4(transformed, 1.0); vec3 qn = objectNormal;
        #ifdef USE_INSTANCING
          q = instanceMatrix * q; qn = mat3(instanceMatrix) * qn;
        #endif
        vWx = (modelMatrix * q).xyz; vWxN = normalize(mat3(modelMatrix) * qn); }`);
    sh.fragmentShader = 'uniform float uSeas, uSnow, uWet, uIce; varying vec3 vWx; varying vec3 vWxN;\n#ifdef WX_TREE\nvarying float vTr;\n#endif\n' + NOISE + SNOW_GLSL + sh.fragmentShader.replace('#include <lights_physical_fragment>', `
      { float up = smoothstep(0.35, 0.8, normalize(vWxN).y), low = 1.0 - smoothstep(0.25, 0.6, vWx.y);
        #ifdef WX_ROAD
          float road = 1.0;
        #else
          float road = 0.0;
        #endif
        #ifdef WX_WATER
          up *= 0.0;
        #endif
        #ifdef WX_CAR
          up *= smoothstep(0.74, 0.90, vWx.y);   // snow lies on roofs and bonnets, not on the spokes of turning wheels
        #endif
        float grass = smoothstep(1.02, 1.18, diffuseColor.g / max(0.001, 0.5 * (diffuseColor.r + diffuseColor.b))) * (1.0 - road);
        if (grass > 0.01 && up > 0.01) {   // lawns: patches of different age and dryness, then the season
          float d = length(vViewPosition), g1 = wxN(vWx.xz * 0.045), g2 = wxN(vWx.xz * 0.55), g3 = mix(0.5, wxN(vWx.xz * 8.0), 1.0 - smoothstep(20.0, 70.0, d)), k = grass * up; vec3 c = vec3(0.120, 0.165, 0.050);
          if (uSeas < 0.5) c = mix(c, vec3(0.175, 0.170, 0.065), smoothstep(0.45, 0.85, g1 * 0.7 + g2 * 0.3) * 0.75);
          else if (uSeas < 1.5) { c = mix(vec3(0.225, 0.165, 0.060), vec3(0.130, 0.120, 0.042), smoothstep(0.3, 0.7, g1)); vec2 lc = floor(vWx.xz * 7.0); float lf = step(0.80 - 0.22 * g2, wxH(lc)) * (1.0 - smoothstep(18.0, 60.0, d)); c = mix(c, mix(vec3(0.52, 0.26, 0.035), vec3(0.42, 0.12, 0.030), wxH(lc + 7.0)), lf * 0.85); }
          else if (uSeas < 2.5) c = vec3(0.20, 0.17, 0.10);
          else c = mix(vec3(0.120, 0.200, 0.035), vec3(0.150, 0.115, 0.060), smoothstep(0.50, 0.78, g1 * 0.65 + g2 * 0.35) * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, c * (0.62 + 0.36 * g2 + 0.40 * g3), k * (vWx.y < 1.5 ? 0.92 : 0.5));
        }
        if (uSeas > 1.5 && uSeas < 2.5 && uSnow < 0.5) {   // a clear winter day: settled snow, swept roads and pavements
          float b = wxN(vWx.xz * 0.35), f = wxN(vWx.xz * 5.0), hi = step(1.5, vWx.y), lie = up * (1.0 - uSnow) * mix(max(grass, hi * 0.95), 0.0, road); lie = max(lie * (0.84 + 0.16 * smoothstep(0.1, 0.4, b)), up * (1.0 - road) * (1.0 - grass) * smoothstep(0.58, 0.80, b * 0.7 + f * 0.3) * 0.7);
          #ifdef WX_TREE
            lie *= 0.22;
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.80, 0.82, 0.85), vec3(0.93, 0.935, 0.945), 0.5 * b + 0.5 * f), lie); roughnessFactor = mix(roughnessFactor, 0.9, lie); metalnessFactor *= 1.0 - lie;
        }
        #ifdef WX_TREE
          { float leaf = smoothstep(1.03, 1.15, diffuseColor.g / max(0.001, diffuseColor.r)), lum = dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)); vec3 t = diffuseColor.rgb;
            if (uSeas > 0.5 && uSeas < 1.5) { vec3 a = vTr < 0.40 ? vec3(2.9, 1.75, 0.22) : vTr < 0.68 ? vec3(2.9, 1.05, 0.16) : vTr < 0.82 ? vec3(2.2, 0.45, 0.18) : vec3(1.55, 1.45, 0.35); t = a * lum; }
            else if (uSeas > 2.5) t = vTr < 0.26 ? vec3(4.3, 3.7, 3.9) * lum : vec3(1.35, 1.85, 0.50) * lum;
            diffuseColor.rgb = mix(diffuseColor.rgb, t, leaf); }
          { float hoar = clamp(uSnow * 0.82 + uIce * 0.45, 0.0, 1.0) * step(0.75, 1.0); vec3 fr = vec3(0.72, 0.76, 0.82) * (0.55 + 0.6 * dot(diffuseColor.rgb, vec3(0.8))); diffuseColor.rgb = mix(diffuseColor.rgb, fr, hoar); }
        #endif
        #ifdef WX_BANK
          if (max(abs(vWx.x - uFr.x), abs(vWx.z - uFr.y)) < uFr.z * 0.84) discard;   // next to the car the deformable layer draws the banks
        #endif
        if (uSnow > 0.001) {
          vec2 sgx = dFdx(vWx.xz), sgy = dFdy(vWx.xz); vec4 mk = vec4(0.0); float sDist = length(vViewPosition); bool sIn = uFr.z > 0.0 && vWx.y < 0.5 && up > 0.5 && max(abs(vWx.x - uFr.x), abs(vWx.z - uFr.y)) < uFr.z; if (sIn) mk = sfMark(vWx.xz, sgx, sgy);
          float big = wxN(vWx.xz * 0.22), mid = wxN(vWx.xz * 1.3), fine = wxN(vWx.xz * 9.0);
          float cover = mix(1.0, smoothstep(0.22, 0.58, big * 0.45 + mid * 0.35 + wxN(vWx.xz * vec2(3.1, 3.7)) * 0.2) * 0.62 + 0.28, road) * up * uSnow;
          vec3 sc = mix(vec3(0.86, 0.848, 0.838), vec3(0.975, 0.953, 0.93), 0.35 + 0.4 * mid + 0.25 * fine); sc *= mix(1.0, 0.80, road); cover = max(cover, smoothstep(0.02, 0.10, mk.g) * up * uSnow * 0.95); cover *= 1.0 - 0.93 * smoothstep(0.15, 0.6, mk.b); { float pr = smoothstep(0.15, 0.62, mk.r) * (1.0 - smoothstep(0.02, 0.2, mk.g)); sc = mix(sc, vec3(0.72, 0.755, 0.80) * (0.90 + 0.16 * fine), pr * 0.72); cover = mix(cover, min(cover, 0.62 + 0.20 * mid), pr * road); }
          diffuseColor.rgb = mix(diffuseColor.rgb, sc * vec3(1.06, 1.0, 0.93), cover); roughnessFactor = mix(roughnessFactor, mix(0.93, 0.62, road), cover); metalnessFactor *= 1.0 - cover;
          float h = (mid * 0.16 + fine * 0.012 + big * 0.35) * cover * (1.0 - 0.75 * road);
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
          float fadeN = 1.0 - smoothstep(25.0, 90.0, length(vViewPosition));
          normal = normalize(mix(normal, normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * 0.8), fadeN));
          if (sIn && sDist < 40.0 && max(mk.r, mk.g) > 0.004) {   // the thin layer on the asphalt: pressed tread, crumbs at the edges
            float e = clamp(sDist * 0.0022, 0.010, 0.2); vec2 p = vWx.xz; float h0 = sfH(mk, 0.030, 0.0), hx = sfH(sfMark(p + vec2(e, 0.0), sgx, sgy), 0.030, 0.0), hz = sfH(sfMark(p + vec2(0.0, e), sgx, sgy), 0.030, 0.0);
            vec2 sl = clamp(vec2(hx - h0, hz - h0) / e, -1.8, 1.8) * (1.0 - smoothstep(18.0, 40.0, sDist)); normal = normalize(normal + (viewMatrix * vec4(-sl.x, 0.0, -sl.y, 0.0)).xyz); roughnessFactor = mix(roughnessFactor, 0.42, mk.a * uSnow); diffuseColor.rgb *= 1.0 - 0.20 * clamp(mk.r - sfMark(p, vec2(0.34, 0.0), vec2(0.0, 0.34)).r, 0.0, 1.0); }
        }
        if (uWet > 0.001) {
          float pud = smoothstep(0.54, 0.80, wxN(vWx.xz * 0.35) * 0.7 + wxN(vWx.xz * 1.7) * 0.3) * up * low * uWet * (1.0 - grass) * (1.0 - 0.8 * smoothstep(25.0, 120.0, length(vViewPosition)));
          diffuseColor.rgb *= mix(1.0, 0.62, uWet * max(up, 0.35)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6, pud);
          roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.34), up * low * uWet * (1.0 - grass)); roughnessFactor = mix(roughnessFactor, 0.05, pud);
          normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), pud));
        }
        if (uIce > 0.001) {
          float sheet = smoothstep(0.30, 0.58, wxN(vWx.xz * 0.30) * 0.65 + wxN(vWx.xz * 1.1) * 0.35) * up * low * uIce * (1.0 - grass), frost = up * uIce * (0.32 + 0.38 * grass) * (0.6 + 0.8 * wxN(vWx.xz * 3.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.83, 0.88), frost * (1.0 - 0.5 * road)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.75 + vec3(0.09, 0.125, 0.16), sheet);
          roughnessFactor = mix(roughnessFactor, 0.10 + 0.12 * wxN(vWx.xz * 5.0), sheet); normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), sheet * 0.8));
        }
      }
      #include <lights_physical_fragment>`);
  };
  m.customProgramCacheKey = () => key + '|wx' + (m.defines && m.defines.WX_CAR !== undefined ? 'c' : m.defines && m.defines.WX_BANK !== undefined ? 'b' : m.defines && m.defines.WX_ROAD !== undefined ? 'r' : m.defines && m.defines.WX_TREE !== undefined ? 't' : ''); m.needsUpdate = true;
}

const noise1 = (x, y) => { const s = Math.sin(x * 0.61 + y * 0.37) + Math.sin(x * 0.23 - y * 0.71 + 1.7) + 0.6 * Math.sin(x * 1.7 + y * 1.3); return 0.5 + s / 5.2; };

export class Weather {
  constructor(scene, renderer) {
    this.scene = scene; this.id = 'clear'; this.k = 0; this.patched = new WeakSet();
    // falling rain (streaks) and snow (flakes): a box of particles that wraps around the camera, moved in the shader
    const N = 9000, mk = (lines) => {
      const g = new THREE.BufferGeometry(), n = lines ? N : N, seed = new Float32Array(n * 3 * (lines ? 2 : 1)), end = new Float32Array(n * (lines ? 2 : 1));
      for (let i = 0; i < n; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); if (lines) { seed.set([a, b, c, a, b, c], i * 6); end[i * 2 + 1] = 1; } else seed.set([a, b, c], i * 3); }
      g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('end', new THREE.BufferAttribute(end, 1)); return g;
    };
    const vs = lines => `attribute float end; uniform float uT; uniform vec3 uCam; uniform vec3 uVel; uniform vec3 uRel; uniform float uNear; uniform float uPx; varying float vA;
      void main(){ vec3 box = vec3(${lines ? '34.0, 16.0, 34.0' : '40.0, 18.0, 40.0'}); vec3 p = position * box + uVel * uT;
        ${lines ? '' : 'p.xz += vec2(sin(uT * 1.1 + position.x * 40.0), cos(uT * 0.9 + position.z * 40.0)) * 0.6;'}
        p = mod(p - uCam, box) - box * 0.5; p.y += 2.0; float d = length(p); vA = smoothstep(uNear, uNear + 1.2, d) * (1.0 - smoothstep(box.x * 0.38, box.x * 0.5, d)) * step(0.02, p.y + uCam.y);
        ${lines ? 'p += (uVel - uRel) * end * 0.022;' : ''}
        vec4 mv = viewMatrix * vec4(p + uCam, 1.0); gl_Position = projectionMatrix * mv; ${lines ? '' : 'gl_PointSize = clamp(uPx * (0.018 + 0.022 * position.y) / -mv.z, 1.0, 14.0);'} }`;
    const un = () => ({ uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3() }, uNear: { value: 0.6 }, uPx: { value: 900 }, uCol: { value: new THREE.Color(0xffffff) }, uO: { value: 0 }, uLive: { value: 0 }, uDep: { value: null }, uRes: { value: new THREE.Vector2(1, 1) } });
    const mat = (lines, fs) => new THREE.ShaderMaterial({ uniforms: un(), vertexShader: vs(lines), fragmentShader: fs, transparent: true, depthWrite: false, fog: false });
    this.rain = new THREE.LineSegments(mk(true), mat(true, 'uniform vec3 uCol; uniform float uO, uLive; uniform sampler2D uDep; uniform vec2 uRes; varying float vA; void main(){ if (uLive > 0.5 && texture2D(uDep, gl_FragCoord.xy / uRes).r < gl_FragCoord.z) discard; gl_FragColor = vec4(uCol, vA * uO); }'));
    this.flakes = new THREE.Points(mk(false), mat(false, 'uniform vec3 uCol; uniform float uO, uLive; uniform sampler2D uDep; uniform vec2 uRes; varying float vA; void main(){ if (uLive > 0.5 && texture2D(uDep, gl_FragCoord.xy / uRes).r < gl_FragCoord.z) discard; vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.15, length(q)); gl_FragColor = vec4(uCol, a * vA * uO); }'));
    this.rain.material.uniforms.uVel.value.set(1.5, -11, 0.8); this.flakes.material.uniforms.uVel.value.set(0.9, -1.5, 0.5);
    for (const o of [this.rain, this.flakes]) { o.frustumCulled = false; o.renderOrder = 6; o.visible = false; scene.add(o); }
    this.snow = new Snow(scene, renderer); this.heaps = []; this.snow.depthAt = (x, y) => this.loose(x, y);
    this.banks = null; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s1 = new THREE.Vector3(1, 1, 1); this.Y = new THREE.Vector3(0, 1, 0);
  }
  // ---- what one car does to the snow in one frame. A wheel goes in, rolls through and comes out; how deep it sinks, how wide and how clean the rut is
  // follows from the load on the wheel, the width and pattern of its tyre, the clearance and how hard the engine spins it
  drive(e, c, dt, sound) {
    const S = c.spec, N = this.snow, a = Math.cos(c.yaw), b = Math.sin(c.yaw), K = e.sn || (e.sn = { w: [null, null, null, null], way: [0, 0, 0, 0], d: [0, 0, 0, 0], load: [0, 0, 0, 0], belly: null, th: [0, 0, 0, 0] }), tw = S.tyW || [0.245, 0.245], gx = c.vx * a - c.vy * b, gy = c.vx * b + c.vy * a, far = Math.hypot(c.x - N.near.cx, c.y + N.near.cy) > 70; let bed = 0, burst = 0;
    for (let i = 0; i < 4; i++) {
      const [px, py] = S.wpos[i], x = c.x + px * a - py * b, y = c.y + px * b + py * a, R = i < 2 ? S.rf : S.rr, W = tw[i >> 1], D = this.loose(x, y), res = c.sinkR?.[i] ?? 0.35, vx = gx - c.r * (px * b + py * a || 0), vy = gy + (c.r || 0) * (px * a - py * b), v = Math.hypot(vx, vy), roll = (c.w[i] || (c.rpmless ? 0 : c.vx / R)) * R, along = vx * Math.cos(c.yaw + (i < 2 ? c.steer : 0)) + vy * Math.sin(c.yaw + (i < 2 ? c.steer : 0)), spin = Math.abs(roll - along), was = K.d[i]; bed += (D * res + (D > 0.03 ? 0.035 : 0)) / 4; K.d[i] = D; if (far) { K.w[i] = null; continue; }
      const L = K.w[i], step = v > 12 ? 0.55 : 0.30, d = L ? Math.hypot(x - L[0], y - L[1]) : 9, digs = spin > 1.5 && v < 2.2;
      if (d > 3) { K.w[i] = [x, y]; }
      else if (d >= step) {
        const h = Math.atan2(y - L[1], x - L[0]), beta = Math.abs(Math.sin(h - c.yaw - (i < 2 ? c.steer : 0))), hw = W / 2 * (1 - 0.3 * beta) + 0.13 * beta, smear = Math.min(1, Math.max(0, beta * 2.2 - 0.12) + Math.min(1, Math.max(0, Math.abs(c.kap[i] || 0) - 0.06) * 1.6)), churn = Math.min(1, Math.max(0, spin - 2.2) / 7) * (D < 0.05 ? 1 : 0.55), p = Math.min(0.97, 1 - res * (D < 0.03 ? 0.7 : 1));
        K.way[i] = (K.way[i] + d) % 400; N.stamp((x + L[0]) / 2, (y + L[1]) / 2, h, d / 2 + 0.012, hw, p, churn, K.way[i] - d / 2, S.tread || 0, smear, Math.min(1, (0.014 + 0.40 * D * (1 + 0.5 * Math.min(1, v / 12))) / 0.32), hw + 0.24); N.press(L[0], L[1], x, y, p); K.w[i] = [x, y];
      }
      // a wheel that spins on the spot: hole under it, heap behind it
      if (digs && D > 0.008 && dt > 0) { const dir = Math.sign(roll - along) || 1; K.th[i] += dt; if (K.th[i] > 0.12) { const t = K.th[i]; K.th[i] = 0; const g = Math.min(1, (c.dig?.[i] || 0) * 0.9 + 0.25); N.stamp(x, y, c.yaw, 0.10 + 0.12 * g, W / 2 + 0.01, 0.985 * Math.min(1, 0.6 + g), g, 0, S.tread || 0, 0.9, 0.05, W / 2 + 0.2); N.press(x, y, x, y, 0.9); this.pile(x - a * dir * (0.72 + 0.25 * Math.random()), y - b * dir * (0.72 + 0.25 * Math.random()), t * 0.5 * Math.min(2, spin / 5) * (D > 0.04 ? 1 : 0.25)); } }
      // lumps: from a spinning tyre backwards, from a fast one in deep snow to the side of the bow wave
      const rate = (D > 0.03 ? 1 : 0.12) * (Math.max(0, spin - 1.4) * 9 + Math.max(0, v - 2) * Math.min(1, D * 6) * 7); if (rate > 0.3 && dt > 0 && Math.random() < rate * dt) { const dir = Math.sign(roll || c.vx || 1), k = Math.min(9, spin * 0.55 + v * 0.18) * (0.6 + 0.7 * Math.random()), sd = (py > 0 ? 1 : -1) * (Math.random() * 0.9 - 0.15) * (1 + v * 0.10); N.clod(x - a * dir * R * 0.8 - b * sd * 0.1, y - b * dir * R * 0.8 + a * sd * 0.1, D * 0.6 + 0.06, vx * 0.45 - a * dir * k - b * sd, vy * 0.45 - b * dir * k + a * sd, 1.0 + k * 0.38 * (0.5 + Math.random()), (0.005 + 0.020 * Math.random() ** 2.5) * (0.7 + Math.min(1.1, D * 5))); }
      // in at speed: a wall of snow bursts under the bumper; out again: what stuck to the tyre and the arches falls off in lumps
      if (D > 0.075 && was <= 0.05 && v > 3) burst = Math.max(burst, Math.min(1, v / 16) * Math.min(1, D * 5)); const cap = Math.min(1, D * 7); K.load[i] = D > 0.05 ? Math.min(1, K.load[i] + dt * (0.25 + v * 0.10) * cap) : Math.max(0, K.load[i] - dt * (0.05 + v * 0.045));
      if (D <= 0.05 && K.load[i] > 0.05 && v > 1 && Math.random() < K.load[i] * v * 1.6 * dt) N.clod(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.4, 0.25 + 0.3 * Math.random(), vx * 0.55, vy * 0.55, 0.2, 0.007 + 0.017 * Math.random() * K.load[i]);
    }
    // the belly smooths the crest between the ruts as soon as the snow is higher than the clearance
    const D0 = this.loose(c.x, c.y), lim = (S.clr || 0.15) + bed; if (D0 > lim && !far) { const L = K.belly, d = L ? Math.hypot(c.x - L[0], c.y - L[1]) : 9; if (d > 3) K.belly = [c.x, c.y]; else if (d > 0.5) { this.snow.stamp((c.x + L[0]) / 2, (c.y + L[1]) / 2, Math.atan2(c.y - L[1], c.x - L[0]), d / 2 + 0.03, 0.60, 1 - lim / D0, 0, 0, 20, 0, 0, 0.85); K.belly = [c.x, c.y]; } } else K.belly = null;
    c.snowY = (c.snowY || 0) + (bed - (c.snowY || 0)) * Math.min(1, dt * 9); e.caked = Math.max(...K.load);
    if (burst > 0.12 && (K.bt || 0) <= 0) { K.bt = 0.5; const s = Math.sign(c.vx) || 1, n = Math.round(burst * 34); for (let k = 0; k < n; k++) { const q = (Math.random() - 0.5) * 1.9, u = S.wpos[0][0] * s + 0.75 * s, x = c.x + u * a - q * b, y = c.y + u * b + q * a, o = 1 + Math.random() * 3.5 * burst; N.clod(x, y, 0.10 + 0.3 * Math.random(), gx * (0.75 + 0.4 * Math.random()) - b * q * 1.6, gy * (0.75 + 0.4 * Math.random()) + a * q * 1.6, o, 0.006 + 0.026 * Math.random() ** 2); } sound?.(burst); e.burst = burst; } K.bt = (K.bt || 0) - dt;
  }
  pile(x, y, k) { let h = this.heaps.find(q => Math.hypot(q.x - x, q.y - y) < 0.42); if (!h) { h = { x, y, s: 0.10, t: 0 }; this.heaps.push(h); if (this.heaps.length > 400) this.heaps.shift(); } h.s = Math.min(1, h.s + k * 0.34); if (h.s > h.t + 0.05 || !h.t) { h.t = h.s; this.snow.stamp(h.x, h.y, 0, 0.60, 0.30 + 0.24 * h.s, Math.min(1, h.s * 0.85), 0, 0, 10, 0, 0, 0.60); } }
  heapAt(x, y) { let d = 0; for (const h of this.heaps) { const r = Math.hypot(h.x - x, h.y - y); if (r < 0.62) d = Math.max(d, h.s * 0.10 * (1 - r / 0.62)); } return d; }
  clearTracks() { this.heaps = []; this.snow?.clear(); }
  get env() { return this._env; }
  set(id) { this.id = WEATHER[id] ? id : 'clear'; this._env = Object.assign({}, ENV[this.id], { temp: WEATHER[this.id].temp }); this._env.base = ENV[this.id]; this.k = 0; this.clearTracks(); if (this.id === 'clear') this._env = ENV.clear; ENV.clear.temp = WEATHER.clear.temp; }
  // after a map is built: patch its materials and (city) lay the banks
  attach(track, skip) {
    this.track = track; this.clearTracks(); if (this.banks) { this.scene.remove(this.banks); this.banks.traverse(o => o.geometry?.dispose()); this.banks = null; }
    this.skip = skip; this.patchScene(); if (this.id === 'snow') this.buildBanks();
  }
  patchScene() { const skip = new Set(this.skip || []); const walk = o => { if (skip.has(o) || o.userData.own && o.parent === this.scene) return; if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(weatherize); o.children.forEach(walk); }; walk(this.scene); }
  // metres outside the nearest carriageway edge (negative = on a road); city only
  edge(x, y) {
    const T = this.track; let best = 99; const ci = Math.floor(x / 50), cj = Math.floor(y / 50);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of T.rgrid.get(T.key((ci + a) * 50 + 1, (cj + b) * 50 + 1, 50)) || []) {
      const dx = x - q.x, dy = y - q.y, al = dx * Math.cos(q.h) + dy * Math.sin(q.h); if (Math.abs(al) > 4.5) continue; const lat = Math.abs(-dx * Math.sin(q.h) + dy * Math.cos(q.h)) - T.roads[q.ri].w / 2; if (lat < best) best = lat;
    }
    return best;
  }
  bankH(d, x, y) { if (d < 0.15 || d > 3.0) return 0; const u = (d - 0.15) / 2.85; return Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 1.2) * (0.20 + 0.22 * noise1(x, y)); }
  // how much fell and was never touched, m
  loose(x, y) {
    if (this.id !== 'snow') return 0; const T = this.track; if (!T) return 0;
    if (!T.city) { const mu = T.surfaceMu(T.nearest(x, y, this.ni || 0).lat); return mu < 0.9 ? 0.15 + 0.09 * noise1(x * 0.4, y * 0.4) : 0.012; }
    if (T.isWater(x, y)) return 0; const mu = T.surfaceAt(x, y), d = this.edge(x, y); if (d < 0.15) return 0.012; if (d < 3.0) return Math.max(0.05, this.bankH(d, x, y)); return mu < 0.9 ? 0.13 + 0.11 * noise1(x * 0.4, y * 0.4) : 0.06;
  }
  // loose snow in front of a wheel, m: what earlier wheels have packed hardly holds any more
  depthAt(x, y, mu) {
    if (this.id !== 'snow') return 0; if (this.heaps.length) { const h = this.heapAt(x, y); if (h > 0.02) return h + (mu < 0.9 ? 0.12 : 0.02); }
    return this.loose(x, y) * (1 - 0.82 * this.snow.pressed(x, y));
  }
  buildBanks() {
    const T = this.track; if (!T || !T.city || this.banks) return;
    this.banks = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: 0xe9eef5, roughness: 0.95 }); mat.defines = { WX_BANK: '' }; weatherize(mat);
    const OFF = [0.15, 0.7, 1.35, 2.1, 3.0], tiles = new Map(), TS = 400;
    for (const r of T.roads) {
      if (r.ped) continue;
      for (const sd of [-1, 1]) { let prev = null, tk = null;
        for (let i = 0; i < r.pts.length; i++) {
          const p = r.pts[i], nx = -Math.sin(p.h) * sd, ny = Math.cos(p.h) * sd, mx = p.x + nx * (r.w / 2 + 1.5), my = p.y + ny * (r.w / 2 + 1.5);
          if (this.edge(mx, my) < 1.0 || T.isWater(mx, my) || T.isWater(mx + nx * 5, my + ny * 5)) { prev = null; continue; }
          const k = Math.floor(p.x / TS) * 1000 + Math.floor(p.y / TS); const t = tiles.get(k) || tiles.set(k, { p: [], i: [] }).get(k); if (k !== tk) { prev = null; tk = k; }
          const base = t.p.length / 3, first = !prev && prev !== 0; const taper = first ? 0.15 : 1;
          for (const o of OFF) { const x = p.x + nx * (r.w / 2 + o), y = p.y + ny * (r.w / 2 + o); t.p.push(x, 0.02 + this.bankH(o, x, y) * taper * (o < 0.2 || o > 2.9 ? 0 : 1), -y); }
          if (prev !== null) for (let j = 0; j < OFF.length - 1; j++) { const a = prev + j, b = base + j; if (sd > 0) t.i.push(a, b, a + 1, b, b + 1, a + 1); else t.i.push(a, a + 1, b, b, a + 1, b + 1); }
          prev = base;
        } }
    }
    for (const t of tiles.values()) { if (!t.i.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setIndex(t.i); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.c = g.boundingSphere; this.banks.add(m); }
    this.scene.add(this.banks);
  }
  update(dt, cam, vel, { interior = false, night = false, low = false, px = 900, car = null, q = 'medium' } = {}) {
    if (this.k < 1) { this.k = Math.min(1, this.k + (dt || 0.016) / 1.5); }
    const id = this.id, a = this.k, mix = (u, on) => { u.value += ((on ? 1 : 0) - u.value) * (a >= 1 ? 1 : Math.min(1, dt * 3)); };
    mix(U.uSnow, id === 'snow'); mix(U.uWet, id === 'rain'); mix(U.uIce, id === 'ice');
    this.t = (this.t || 0) + dt;
    for (const [o, on, op] of [[this.rain, id === 'rain', night ? 0.20 : 0.34], [this.flakes, id === 'snow', night ? 0.7 : 0.95]]) {
      o.visible = on; if (!on) continue; const u = o.material.uniforms; u.uT.value = this.t; u.uCam.value.copy(cam); u.uRel.value.copy(vel); u.uNear.value = interior ? 2.6 : 0.8; u.uO.value = op; u.uPx.value = px; u.uCol.value.setHex(night ? (id === 'snow' ? 0xc2cad6 : 0x8a94a4) : id === 'rain' ? 0xc4d0dc : 0xffffff);
      o.geometry.setDrawRange(0, (low ? 2500 : 9000) * (o === this.rain ? 2 : 1));
    }
    if (id === 'snow' && car) this.snow.setQuality(q); if (car) this.snow.update(dt, car.x, car.y, id === 'snow'); if (this.snow.gl) this.snow.gl.value = night ? 0.10 : 0.8; if (this.banks) { this.banks.visible = id === 'snow'; for (const m of this.banks.children) { const c = m.userData.c.center; m.visible = Math.hypot(c.x - cam.x, c.z - cam.z) < (low ? 450 : 900); } }
  }
}
export const wxUniforms = U;
