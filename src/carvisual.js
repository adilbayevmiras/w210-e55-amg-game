// One W210 on screen: model instance, lamps (head/high/tail/brake/reverse/indicators), doors, trunk,
// wheels, steering wheel, suspension motion and tyre smoke, all driven by a physics Car.
import { setRimsM5, bendTyres, SINK } from './m5.js';
import * as THREE from 'three';
import { G, SPECS } from './physics.js';
import { META } from './carmeta.js';
import { Dirt } from './dirt.js';
import { extS500 } from './s500ext.js';
import { Windscreen } from './windscreen.js';
import { Damage } from './damage.js';
import { DETAIL, detailCar } from './detail.js';
import { buildHood, bayUpdate } from './hood.js';
import { slimCar, SHELLS } from './slim.js';
import { RIMS, fitment, rimGeometry, brakeGeometry, tyreGeometry, tyreMaterials, discTexture, flange } from './rims.js';

const BEAM_ANGLE = 0.5; const Y_AXIS = new THREE.Vector3(0, 1, 0);
let beamLow = null, beamHigh = null, wLow = null, wHigh = null, wFog = null;
// W210 lamps: the pattern is computed from the light we want ON THE ROAD. For a lamp at height h a road point at distance d is hit at angle atan(h/d),
// so the needed intensity towards it is E(d) * d^2 / h (the light falls off with 1/d here: road visible as far as in a real xenon beam, without a burnt-out patch at the bumper).
const LAMP_H = 1.5, FOG_H = 0.9, FOG_ANGLE = 0.95;
const roadE = {
  low: (d, l) => { const reach = l > 0 ? 62 : 44, s = 3.2 + d * 0.30, c = d * 0.03; return Math.exp(-Math.pow(d / reach, 4)) * (0.55 + 0.45 * Math.exp(-(((d - 20) / 20) ** 2))) * Math.exp(-(((l - c) / s) ** 2)) * Math.min(1, d / 5); },
  high: (d, l) => { const s = 3.6 + d * 0.2; return Math.exp(-Math.pow(d / 190, 2)) * Math.exp(-((l / s) ** 2)) * Math.min(1, d / 5); },
  fog: (d, l) => { const s = 3 + d * 0.95; return Math.exp(-Math.pow(d / 19, 4)) * Math.exp(-((l / s) ** 4)) * Math.min(1, d / 2.5); },
};
function roadBeam(kind) {
  const N = 512, A = kind === 'fog' ? FOG_ANGLE : BEAM_ANGLE, h = kind === 'fog' ? FOG_H : LAMP_H, tA = Math.tan(A), E = roadE[kind], F = new Float32Array(N * N); let peak = 0;
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const u = ((px + 0.5) / N * 2 - 1) * tA, v = (1 - (py + 0.5) / N * 2) * tA; let I = 0;
    if (v < -0.002) { const d = h / -v, l = u * d; I = E(d, l) * d * Math.hypot(d, l, h) / h; }
    if (kind === 'high') I = Math.max(I, 900 * Math.exp(-((u / 0.16) ** 2) - (((v + 0.004) / 0.035) ** 2)));
    F[py * N + px] = I; peak = Math.max(peak, I);
  }
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { const x = F[i] / peak, q = Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055)); img.data[i * 4] = q; img.data[i * 4 + 1] = q; img.data[i * 4 + 2] = q; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return { tex: t, peak };
}
function beamTexture(high) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); const img = g.createImageData(N, N);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const u = (px + 0.5) / N * 2 - 1, v = 1 - (py + 0.5) / N * 2, ax = u * BEAM_ANGLE, ay = v * BEAM_ANGLE;
    let f;
    if (!high) {   // ECE low beam: sharp cut-off just below horizontal, rising 15 deg on the right
      const cut = -0.011 + (ax > 0.01 ? Math.min(ax - 0.01, 0.06) * Math.tan(15 * Math.PI / 180) : 0);
      const below = cut - ay;
      f = below < 0 ? Math.max(0, 0.04 + below * 6) : 0.04 + 0.96 * Math.exp(-below / 0.038);
      f *= Math.exp(-(((ax - 0.03) / 0.26) ** 2));
    } else f = Math.exp(-((ax / 0.20) ** 2) - ((ay + 0.004) / 0.07) ** 2) + 0.25 * Math.exp(-((ax / 0.35) ** 2) - ((ay + 0.02) / 0.12) ** 2);
    const k = (py * N + px) * 4, val = Math.max(0, Math.min(255, Math.round(255 * Math.min(1, f))));
    img.data[k] = val; img.data[k + 1] = val; img.data[k + 2] = Math.round(val * 0.96); img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const PAINTS = [
  { id: 'silver', name: 'Brillantsilber', hex: 0xc9ced4 },
  { id: 'black', name: 'Obsidianschwarz', hex: 0x15171b },
  { id: 'blue', name: 'Azuritblau', hex: 0x1f3554 },
  { id: 'red', name: 'Magmarot', hex: 0x7d1216 },
  { id: 'white', name: 'Polarweiß', hex: 0xe9eaeb },
];
// factory colours of the added cars (first = the colour of the model as delivered)
const PAINTS_BY = {
  huracan: [['Verde Mantis', 0x6cb52a], ['Arancio Borealis', 0xdd5a12], ['Giallo Inti', 0xf0be0a], ['Bianco Monocerus', 0xeceeef], ['Nero Noctis', 0x111214]],
  camry: [['Attitude Black', 0x111215], ['Platinum White Pearl', 0xe8e6df], ['Celestial Silver', 0x9fa4a9], ['Graphite', 0x46494d], ['Supersonic Red', 0x8a1018]],
  tucson: [['Amazon Gray', 0x5e6962], ['Serenity White', 0xe9e9e6], ['Phantom Black', 0x121314], ['Shimmering Silver', 0xb0b4b8], ['Intense Blue', 0x1f3a6b]],
  lc300: [['Precious White Pearl', 0xe9e7df], ['Attitude Black', 0x111214], ['Precious Silver', 0xa9adb1], ['Dark Red Mica', 0x5a1418], ['Avant-Garde Bronze', 0x6b5a45]],
  x7: [['Carbon Black', 0x14161a], ['Mineral White', 0xe6e7e4], ['Dravit Grey', 0x5b5e5f], ['Tanzanite Blue', 0x1d2340], ['Ametrin', 0x3c2f3a]],
  w220: [['Obsidianschwarz', 0x0b0c0f], ['Brillantsilber', 0xb4b8bc], ['Tansanitblau', 0x141f3a], ['Almandinrot', 0x4a0d14], ['Alabasterweiß', 0xe9e8e2]],
  m5e39: [['Le Mans Blue', 0x0f2f7c], ['Imola Red', 0x86000a], ['Carbon Black', 0x0f1320], ['Titanium Silver', 0xa3a8ab], ['Alpine White', 0xe9ebea]],
  maybach: [['Obsidianschwarz', 0x0f1012], ['Diamantweiß', 0xeceeee], ['High-Tech Silber', 0xb3b7bb], ['Smaragdgrün', 0x1d3b2e], ['Rubellitrot', 0x5e0f1c]],
};
// live instrument clusters drawn over the model's own screen: centre and facing (three.js car frame), size in metres
const DASH = { huracan: { c: [0.750, 0.779, -0.3605], n: [-0.913, 0.408, 0], w: 0.262, h: 0.122, style: 'lambo' } };
export const paintsOf = id => PAINTS_BY[id] ? PAINTS_BY[id].map(([name, hex], i) => ({ id: PAINTS[i].id, name, hex })) : PAINTS;

const WPOS = SPECS.w210.wpos;   // W210 wheel offsets from CG (physics frame); every car carries its own in spec.wpos

export class CarVisual {
  constructor(scene, srcScene, { paint = 0xc9ced4, beam = false, smoke = null, spec = SPECS.w210 } = {}) {
    this.root = new THREE.Group(); scene.add(this.root);
    const m = srcScene.clone(true); this.root.add(m);
    this.parts = {}; this.smoke = smoke; this.spec = spec; this.kind = spec.id; this.meta = META[spec.id] || null; this.cabinScene = srcScene.userData.cabin || null; const isW = this.kind === 'w210';
    // lamp materials by function (each lamp part of the real W210 facelift)
    const L = this.L = { low: [], high: [], indL: [], indR: [], tail: [], brake: [], rev: [], fog: [] };
    const S = THREE.MeshStandardMaterial, P = THREE.MeshPhysicalMaterial;
    const lampMat = (base, em, opts = {}) => new P({ color: base, emissive: em, emissiveIntensity: 0, roughness: 0.25, metalness: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.15, ...opts });
    const glassHead = new P({ color: 0xffffff, transparent: true, opacity: 0.16, roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2, depthWrite: false });
    const glassTail = new P({ color: 0x1a0606, transparent: true, opacity: 0.42, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, depthWrite: false });
    const glassFog = new P({ color: 0xf2f4f8, transparent: true, opacity: 0.35, roughness: 0.03, clearcoat: 1, envMapIntensity: 2, emissive: 0xfff2d6, emissiveIntensity: 0, depthWrite: false });
    const chromeRefl = new S({ color: 0xeef1f4, metalness: 1, roughness: 0.1, envMapIntensity: 1.6 });
    const satinMetal = new S({ color: 0xb9bfc6, metalness: 0.9, roughness: 0.28, envMapIntensity: 1.3 });
    const rimMat = new P({ color: 0xc6cacf, metalness: 1, roughness: 0.22, clearcoat: 0.5, clearcoatRoughness: 0.1, envMapIntensity: 1.4 });
    const windowGlass = new P({ color: 0x24332f, transparent: true, opacity: 0.26, roughness: 0.03, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.02, envMapIntensity: 0.9, depthWrite: false });   // light green-tinted factory glass: the cabin is visible
    this.windowGlass = windowGlass; this.L.fog.push(glassFog); this.glassMats = [glassHead, glassTail, glassFog, windowGlass]; this.metalMats = [chromeRefl, satinMetal, rimMat];
    const headParts = [];
    if (this.kind === 'gt3') this.materialsGT3(m, lampMat, { glassHead, windowGlass, rimMat });
    else if (this.meta) this.materialsGeneric(m, { windowGlass, paint });
    else m.traverse(o => {
      if (o.name) this.parts[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const n = o.name, mt0 = Array.isArray(o.material) ? o.material[0] : o.material, mn = (mt0 && mt0.name) || '';
      let mat = null;
      if (/^Li1_/.test(n)) { mat = lampMat(0xe3c9a4, 0xff8a12); L.indL.push(mat); }                 // front indicators: top outer corner of the headlamp
      else if (/^Ri1_/.test(n)) { mat = lampMat(0xe3c9a4, 0xff8a12); L.indR.push(mat); }
      else if (/^Li2_/.test(n)) { mat = lampMat(0xb5651d, 0xff7a0a); L.indL.push(mat); }             // rear indicators: top band of the outer tail lamp
      else if (/^Ri2_/.test(n)) { mat = lampMat(0xb5651d, 0xff7a0a); L.indR.push(mat); }
      else if (/^L4_/.test(n)) { mat = lampMat(0xdadde2, 0xffffff, { roughness: 0.15 }); L.rev.push(mat); }   // reverse: clear top band of the inner lamp
      else if (/^(B1_|B2_)/.test(n) || n.startsWith('Meshestaillights00021')) { mat = lampMat(0x7a0a0a, 0xff1608, { roughness: 0.3 }); L.tail.push(mat); }
      else if (/^L5_/.test(n)) mat = new P({ color: 0x5a0606, roughness: 0.2, clearcoat: 1 });       // rear reflector
      else if (/^L1_/.test(n)) headParts.push(o);
      else if (n.startsWith('Meshestaillights00011') || n.startsWith('Meshesbootok0021')) mat = glassTail;
      else if (n.startsWith('Meshesheadlights00021')) mat = glassHead;
      else if (n.startsWith('Meshesheadlights')) mat = chromeRefl;
      else if (n.startsWith('8_Meshestaillights00011')) mat = glassFog;
      else if (mn === 'Meshesdoorlfok0101Mtl') mat = windowGlass;
      else if (mn === 'Meshesbodyshellbodyshell0021Mtl') mat = satinMetal;
      else if (mn === 'Mesheswheel003wheel0041Mtl') mat = rimMat;
      else if (mn.startsWith('Paint')) {
        if (!this.paint) {
          // two-layer automotive paint: metallic base coat under a glossy clear coat
          const p = new P(); S.prototype.copy.call(p, mt0); p.defines = { STANDARD: '', PHYSICAL: '' };
          p.color.setHex(paint); p.metalness = 0.6; p.roughness = 0.38; p.clearcoat = 1.0; p.clearcoatRoughness = 0.04; p.envMapIntensity = 1.3; p.sheen = 0; this.paint = p;
        }
        mat = this.paint;
      } else if (mn === 'Meshesdoorrfok0061Mtl') { mat = mt0.clone(); mat.color.setHex(0x0c0c0d); mat.roughness = 0.4; mat.envMapIntensity = 1.0; }
      else if (/wheel004|wheel005/.test(mn)) { mat = mt0.clone(); mat.roughness = 0.92; mat.metalness = 0; }
      if (mat) o.material = mat; else if (mt0) mt0.envMapIntensity = 0.9;
      if (mat && mat.transparent) { o.castShadow = false; o.renderOrder = 3; }
    });
    this.root.updateMatrixWorld(true);
    // headlamp inner reflectors: split into the outer oval (xenon low beam, projector) and the inner oval (high beam)
    if (isW) {
      this.lampCenters = { low: [], high: [] };
      for (const o of headParts) this.splitHeadlamp(o, lampMat);
      this.buildLampDetails();
      this.buildMirrorRepeaters(lampMat);
      this.buildPlates();
      this.buildGauges();
      this.joinTrunk(); this.buildBumpers(); buildHood(this); this.dmg = new Damage(this);
    }
    this.buildContactShadow();
    this.centreWheels();
    if (this.meta) this.fixTyres();
    const det = this.road = isW || !!DETAIL[this.kind]; if (det && !isW) { detailCar(this); this.plates = null; this.buildPlates(); if (this.plates) { if (this.plates[0]) this.parts.Trunk.attach(this.plates[0]); if (this.plates[1]) this.bumpers.F.g.attach(this.plates[1]); } buildHood(this); this.dmg = new Damage(this); }
    if (this.kind === 'huracan') this.buildPlates();
    if (!det) { buildHood(this); this.dmg = new Damage(this); this.fixedBumpers = true; const stub = () => ({ g: new THREE.Group(), inner: new THREE.Group(), on: true, parent: this.root }); this.bumpers = { F: stub(), R: stub() }; }   // dents without loose bumpers
    this.assignMirrors();
    if (isW || this.kind === 'm5e39' || this.kind === 'w220') this.setRims('stock');
    if (this.kind === 'gt3') this.buildDashGT3();
    else if (DASH[this.kind]) this.buildDashPlane(DASH[this.kind]);
    if (this.parts.Steer) {
      const st = this.parts.Steer; this.steerQ0 = st.quaternion.clone(); st.updateMatrixWorld(true);
      // positive turn must be anticlockwise as the driver sees it: check which way the pivot's column axis points
      const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert(), q = new THREE.Quaternion(); st.getWorldQuaternion(q);
      const ax = Y_AXIS.clone().applyQuaternion(q).transformDirection(inv), toEye = new THREE.Vector3(-0.5, 0.25, 0);
      this.steerAxisInfo = ax.toArray().map(x => +x.toFixed(2));
      // the turning axis is the steering column: it must point from the hub back toward the driver, tilted up (W210 ~12°, GT3 ~20°)
      const want = this.kind === 'gt3' ? new THREE.Vector3(-0.94, 0.34, 0).normalize() : ax.clone().multiplyScalar(ax.dot(toEye) >= 0 ? 1 : -1);
      const pq = new THREE.Quaternion(); st.parent.getWorldQuaternion(pq); const rootQ = new THREE.Quaternion(); this.root.getWorldQuaternion(rootQ);
      this.steerAxisP = want.clone().applyQuaternion(rootQ).applyQuaternion(pq.invert()).normalize();   // column axis in the pivot's parent frame
      this.steerSign = 1;
    }
    if (beam) {
      if (!beamLow) { beamLow = beamTexture(false); beamHigh = beamTexture(true); }
      this.beam = new THREE.SpotLight(0xfff4e6, 0, 320, BEAM_ANGLE, 0.15, 2.0);
      const lc = this.lampCenters.low, bx = this.meta ? Math.max(...lc.map(c => c.x)) - 0.05 : this.kind === 'gt3' ? 2.05 : 2.32, by = this.meta ? Math.min(0.9, lc[0].y) : this.kind === 'gt3' ? 0.52 : 0.66;
      this.beam.position.set(bx, by, 0); this.beam.target.position.set(45, by, 0);
      this.beam.castShadow = true; this.beam.shadow.mapSize.set(512, 512); this.beam.shadow.camera.near = 0.3; this.beam.shadow.camera.far = 300; this.beam.shadow.bias = -0.002;
      this.beam.map = beamLow; this.root.add(this.beam, this.beam.target);
      if (det) {
        wLow = wLow || roadBeam('low'); wHigh = wHigh || roadBeam('high'); wFog = wFog || roadBeam('fog');
        this.beam.decay = 1; this.beam.penumbra = 0.25; const fx = isW ? 2.32 : bx; this.beam.position.set(fx, LAMP_H, 0); this.beam.target.position.set(45, LAMP_H, 0); this.beam.map = wLow.tex; if (!isW) this.beam.color.setHex(0xf3f6ff);   // LED
      }
      // light shafts in the air in front of the headlamps (additive, view-angle faded)
      const coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        uniforms: { uI: { value: 0 } },
        vertexShader: 'varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT = clamp(-position.y / 26.0 + 0.5, 0.0, 1.0); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uI; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float a = (1.0 - vT) * (1.0 - vT) * edge * uI; gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * a, a); }' });
      this.coneMat = coneMat;
      for (const c of this.lampCenters.low) { const cg = new THREE.ConeGeometry(4.2, 26, 24, 1, true); cg.translate(0, -13, 0); const cm = new THREE.Mesh(cg, coneMat); cm.position.set(c.x + 0.05, c.y, c.z); cm.rotation.z = Math.PI / 2 - 0.035; cm.renderOrder = 2; cm.frustumCulled = false; this.root.add(cm); }
      // front fog lamps light the road close ahead
      if (det) this.fogLight = new THREE.SpotLight(isW ? 0xffe9b8 : 0xf3f6ff, 0, 45, FOG_ANGLE, 0.15, 1);
      if (this.fogLight) this.fogLight.position.set(isW ? 2.36 : this.meta.box[1] - 0.05, FOG_H, 0); if (this.fogLight) { this.fogLight.map = wFog.tex; this.fogLight.target.position.set(14, FOG_H, 0); this.root.add(this.fogLight, this.fogLight.target); }
    }
    if (det) this.ws = new Windscreen(this, isW ? null : { glass: this.glassFront, arms: this.det.arms });
    if (this.kind === 'w220') extS500(this);
    if (isW) this.hangDoorSkins();
    this.dirt = new Dirt(this);
    slimCar(this);
    this.revLight = new THREE.PointLight(0xffffff, 0, 7, 2); this.revLight.position.set(this.meta ? this.meta.box[0] - 0.15 : this.kind === 'gt3' ? -2.45 : -2.6, 0.75, 0); this.root.add(this.revLight); this.revLight.visible = false;
    Object.assign(this, { pitch: 0, roll: 0, dp: 0, dr: 0, doorA: 0, trunkA: 0, doors: false, trunk: false, skidLast: [null, null, null, null] });
  }

  // Mercedes-AMG GT3 Evo: livery under clear coat, polycarbonate windows, lamps split by function in the export (GT3Head, GT3High, GT3DRL_L/R, GT3Tail, GT3RInd_L/R, GT3Rev)
  materialsGT3(m, lampMat, { glassHead, windowGlass, rimMat }) {
    const L = this.L, P = THREE.MeshPhysicalMaterial, cache = {}, acc = { L: [], R: [] }; this.drl = {};
    const lit = (mt0, em, key, useMap = true) => cache[key] || (cache[key] = new P({ color: 0xffffff, map: mt0.map, normalMap: mt0.normalMap, roughness: 0.2, metalness: 0.3, clearcoat: 0.5, emissive: em, emissiveMap: useMap ? mt0.map : null, emissiveIntensity: 0 }));   // lenses glow over the whole face, reflectors through their texture
    const v = new THREE.Vector3();
    m.traverse(o => {
      if (o.name) this.parts[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const mt0 = Array.isArray(o.material) ? o.material[0] : o.material; let mn = (mt0 && mt0.name) || '';
      const lampKey = /^(GT3Head|GT3High|GT3DRL_L|GT3DRL_R|GT3Tail|GT3RInd_L|GT3RInd_R|GT3Rev|GT3LampHousing)/.exec(o.name); if (lampKey) mn = lampKey[1];   // the optimiser merges identical lamp materials, so go by the node name
      let mat = null;
      if (mn === 'MI_Mercedes_AMG_GT3_Evo_Livery') {
        if (!this.paint) { const p = new P(); THREE.MeshStandardMaterial.prototype.copy.call(p, mt0); p.defines = { STANDARD: '', PHYSICAL: '' }; p.clearcoat = 1; p.clearcoatRoughness = 0.05; p.roughness = Math.min(p.roughness, 0.45); p.metalness = Math.min(p.metalness, 0.3); p.envMapIntensity = 1.2; this.paint = p; }
        mat = this.paint;
      } else if (mn === 'MI_Mercedes_AMG_GT3_Evo_windows_Glass_Inst') mat = windowGlass;
      else if (mn === 'MI_Mercedes_AMG_GT3_Evo_Lights_Glass_Inst') mat = glassHead;
      else if (mn === 'MI_Mercedes_AMG_GT3_Evo_Rim_Inst') { mat = mt0; mat.envMapIntensity = 1.3; this.metalMats.push(mat); }
      else if (mn === 'GT3Head') { mat = lit(mt0, 0xdde9ff, mn); this._headSrc = o;
        o.updateMatrixWorld(true); const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 7) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); acc[v.z < 0 ? 'L' : 'R'].push(v.clone()); } }
      else if (mn === 'GT3High') { mat = lit(mt0, 0xfff6e6, mn); if (!L.high.includes(mat)) L.high.push(mat); }
      else if (mn === 'GT3DRL_L' || mn === 'GT3DRL_R') { mat = lit(mt0, 0xe8f0ff, mn); this.drl[mn.slice(-1)] = mat; }
      else if (mn === 'GT3Tail') { mat = lit(mt0, 0xff1608, mn, false); this._tailSrc = o; }
      else if (mn === 'GT3RInd_L') { mat = lit(mt0, 0xff7a0a, mn, false); if (!L.indL.includes(mat)) L.indL.push(mat); }
      else if (mn === 'GT3RInd_R') { mat = lit(mt0, 0xff7a0a, mn, false); if (!L.indR.includes(mat)) L.indR.push(mat); }
      else if (mn === 'GT3Rev') { mat = lit(mt0, 0xffffff, mn, false); if (!L.rev.includes(mat)) L.rev.push(mat); }
      else if (mt0) mt0.envMapIntensity = 0.9;
      if (mat) o.material = mat;
      if (o.material.transparent) { o.castShadow = false; o.renderOrder = 3; }
    });
    // AMG GT rear lamp: the outer end of each red LED band is the indicator, the rest tail / brake
    if (this._tailSrc) {
      const src = this._tailSrc, base = src.material, mk = (em) => { const m2 = base.clone(); m2.emissive = new THREE.Color(em); m2.emissiveIntensity = 0; return m2; };
      const mats = { T: base, IL: mk(0xff7a0a), IR: mk(0xff7a0a) }; L.tail.push(base); L.indL.push(mats.IL); L.indR.push(mats.IR);
      this.splitBy(src, c => Math.abs(c.z) > 0.66 ? (c.z < 0 ? 'IL' : 'IR') : 'T', k => mats[k]);
      this._tailSrc = null;
    }
    // headlamp: the outer corner that wraps round the wing carries the front indicator
    if (this._headSrc) {
      const src = this._headSrc, base = src.material, mk = () => { const m2 = base.clone(); m2.emissive = new THREE.Color(0xff8a12); m2.emissiveMap = null; m2.emissiveIntensity = 0; return m2; };
      const mats = { H: base, IL: mk(), IR: mk() }; L.low.push(base); L.indL.push(mats.IL); L.indR.push(mats.IR);
      this.splitBy(src, c => Math.abs(c.z) > 0.72 ? (c.z < 0 ? 'IL' : 'IR') : 'H', k => mats[k]);
      this._headSrc = null;
    }
    // light-shaft origins at the front of each headlamp
    this.lampCenters = { low: [], high: [] };
    for (const side of ['L', 'R']) { const a = acc[side]; if (!a.length) continue; const c = a.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / a.length); this.lampCenters.low.push({ x: Math.max(...a.map(p => p.x)), y: c.y, z: c.z, side }); }
    this.indHits = (L.indL.length ? 3 : 0) + (L.indR.length ? 3 : 0);
  }
  // added cars: the Blender rig export names every lamp LMP_<role>[_L|_R] and tags paint / window materials
  materialsGeneric(m, { windowGlass, paint }) {
    const L = this.L, P = THREE.MeshPhysicalMaterial, cache = {}; this.drlMats = []; this.plateMats = []; this.indHits = 0;
    const EM = { head: 0xe4eeff, high: 0xfff6e6, drl: 0xeaf2ff, tail: 0xff0904, brake: 0xff0904, rev: 0xffffff, ind: 0xff7a0a, plate: 0xfff4e0 };
    const ROLE = { head: L.low, high: L.high, drl: this.drlMats, tail: L.tail, brake: L.brake, rev: L.rev, plate: this.plateMats };
    const glowCards = this.kind === 'huracan';   // this model's lamps are glow sprites over the textured lenses: draw them additively, invisible when off
    const lit = (mt0, role, side) => {
      const key = role + side + (mt0 ? mt0.uuid : ''); if (cache[key]) return cache[key];
      if (glowCards && mt0 && mt0.map) {
        const base = new THREE.Color(EM[role]), gm = new THREE.MeshBasicMaterial({ map: mt0.map, color: 0x000000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
        let lv = 0; Object.defineProperty(gm, 'emissiveIntensity', { get: () => lv, set: v => { lv = v; gm.color.copy(base).multiplyScalar(v * 0.55); } });
        return cache[key] = gm;
      }
      const mm = new P(); if (mt0) THREE.MeshStandardMaterial.prototype.copy.call(mm, mt0); mm.defines = { STANDARD: '', PHYSICAL: '' };
      // white lamps glow through their own LED texture; coloured functions glow over the whole lens (a red tail texture would turn an indicator red)
      const own = mt0 && (mt0.emissiveMap || (/head|high|drl|rev|plate/.test(role) ? mt0.map : null));
      mm.emissive = new THREE.Color(EM[role]); mm.emissiveMap = role === 'ind' ? null : own || null; mm.emissiveIntensity = 0;
      mm.clearcoat = 0.6; mm.clearcoatRoughness = 0.1; mm.roughness = Math.min(mm.roughness, 0.35);
      if (mm.transparent) {   // a see-through lens would show only a fraction of its glow: it turns opaque as it lights up
        const op0 = mm.opacity; let lv = 0;
        Object.defineProperty(mm, 'emissiveIntensity', { get: () => lv, set: v => { lv = v; mm.opacity = op0 + (1 - op0) * Math.min(1, v / 1.2); } });
      }
      return cache[key] = mm;
    };
    m.traverse(o => {
      if (o.name) this.parts[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const mt0 = Array.isArray(o.material) ? o.material[0] : o.material, mn = (mt0 && mt0.name) || '';
      const lm = /^LMP_(head|high|drl|tail|brake|rev|ind|plate)(?:_([LR]))?/.exec(o.name);
      let mat = null;
      if (lm) {
        const role = lm[1], side = lm[2] || ''; mat = lit(mt0, role, side);
        const arr = role === 'ind' ? (side === 'R' ? L.indR : L.indL) : ROLE[role]; if (!arr.includes(mat)) arr.push(mat);
        if (role === 'ind') this.indHits++;
        o.castShadow = false;
      } else if (/^PAINT_/.test(mn)) {
        if (!this.paint) {   // metallic base coat under a glossy clear coat; the model's own texture (badges, panel shading) stays
          const p = new P(); THREE.MeshStandardMaterial.prototype.copy.call(p, mt0); p.defines = { STANDARD: '', PHYSICAL: '' };
          p.color.setHex(paint); p.metalness = 0.55; p.roughness = 0.36; p.clearcoat = 1.0; p.clearcoatRoughness = 0.04; p.envMapIntensity = 1.3; p.transparent = false; p.opacity = 1; p.alphaTest = 0;
          this.paint = p;
        }
        mat = this.paint;
      } else if (/^GLASSW_/.test(mn)) mat = windowGlass;
      else if (/^LENS_/.test(mn)) { mt0.envMapIntensity = 2.0; if (mt0.transparent) mt0.depthWrite = false; this.glassMats.push(mt0); }
      else if (mt0) { mt0.envMapIntensity = 0.9; if (mt0.metalness > 0.7 && !this.metalMats.includes(mt0)) this.metalMats.push(mt0); }
      // solid parts whose texture keeps a gloss mask in the alpha channel came in marked as see-through: drawn in random order, half the cabin (steering wheel, seats, panels) vanished behind other parts
      if (!mat && mt0 && mt0.transparent) { const n = mt0.name; if (/^TMI_(Cabin|Engine_Plastic|Dashboard)|^Seat1Mtl$/.test(n)) { mt0.transparent = false; mt0.opacity = 1; mt0.alphaTest = 0; mt0.depthWrite = true; } else if (/^TMI_Logo|^(Salon0131|Bootok0051|Bootok0161|Bootok0141|Bumperr01|Wheel0041)Mtl$/.test(n)) { mt0.transparent = false; mt0.opacity = 1; mt0.alphaTest = 0.5; mt0.depthWrite = true; } mt0.needsUpdate = true; }
      if (mat) o.material = mat;
      if (o.material.transparent) { o.castShadow = false; o.renderOrder = 3; }
    });
    if (glowCards) this.amberCards(m);
    // light-shaft origins: the front of each headlamp, measured in Blender
    this.lampCenters = { low: this.meta.lamps.map(([x, y, z]) => ({ x, y, z, side: z < 0 ? 'L' : 'R' })), high: [] };
  }
  // Huracan turn signals. The file lights only a dark corner of its lamp texture for them, so nothing was seen: here the whole Y strip of the tail lamp turns amber,
  // and in front the two light strips of each headlamp change from white to amber, as on the real car
  amberCards(m) {
    const L = this.L, v = new THREE.Vector3(), jobs = []; m.updateMatrixWorld(true);
    m.traverse(o => { if (o.isMesh && (L.tail.includes(o.material) || L.low.includes(o.material))) jobs.push(o); });
    const strip = s => { const b = L.low[0], q = new THREE.MeshBasicMaterial({ map: b.map, color: 0, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }); let w = 0, a = 0; const W = new THREE.Color(0xe4eeff), A = new THREE.Color(0xff7a0a), set = () => a > 0 ? q.color.copy(A).multiplyScalar(a * 0.8) : q.color.copy(W).multiplyScalar(w * 0.55);
      Object.defineProperty(q, 'emissiveIntensity', { get: () => w, set: x => { w = x; set(); } }); L.low.push(q); (s === 'L' ? L.indL : L.indR).push({ name: 'strip', get emissiveIntensity() { return a; }, set emissiveIntensity(x) { a = x; set(); } }); return q; };
    const mats = {};
    for (const o of jobs) { const front = L.low.includes(o.material), g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, u = g.attributes.uv, out = { L: [[], []], R: [[], []], B: [[], []] };
      for (let t = 0; t < p.count; t += 3) { let z = 0, a = 0, b = 0; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, t + k).applyMatrix4(o.matrixWorld); z += v.z / 3; a += u.getX(t + k) / 3; b += u.getY(t + k) / 3; }
        const hit = front ? a > 0.66 && a < 0.76 && b > 0.42 && b < 0.66 : Math.abs(z) > 0.3, q = out[hit ? z < 0 ? 'L' : 'R' : 'B']; if (!front && !hit) continue; for (let k = 0; k < 3; k++) { q[0].push(p.getX(t + k), p.getY(t + k), p.getZ(t + k)); q[1].push(u.getX(t + k), u.getY(t + k)); } }
      const geo = q => { const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(q[0], 3)); ng.setAttribute('uv', new THREE.Float32BufferAttribute(q[1], 2)); ng.computeVertexNormals(); return ng; };
      for (const s of ['L', 'R']) { if (!out[s][0].length) continue; const q = new THREE.Mesh(geo(out[s]), front ? mats[s] = mats[s] || strip(s) : (s === 'L' ? L.indL : L.indR)[0]); q.name = `LMP_ind_${s}_card`; q.position.copy(o.position); q.quaternion.copy(o.quaternion); q.scale.copy(o.scale); q.renderOrder = 4; o.parent.add(q); }
      if (front && (out.L[0].length || out.R[0].length)) o.geometry = geo(out.B); }
  }
  // tyres are the outermost wheel meshes: some models leave them metallic (missing metal/rough map) so they shine like chrome — make them rubber
  fixTyres() {
    const rubber = new Map(), v = new THREE.Vector3();
    for (const k of ['FL', 'FR', 'RL', 'RR']) {
      const spn = this.parts[`Wheel_${k}_spin`]; if (!spn) continue;
      spn.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(spn.matrixWorld).invert(), R = this.meta.R[k];
      spn.traverse(o => {
        if (!o.isMesh) return; const p = o.geometry.attributes.position; let rmax = 0;
        for (let i = 0; i < p.count; i += 5) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); rmax = Math.max(rmax, Math.hypot(v.x, v.y)); }
        if (rmax < R * 0.93) {   // rim: polished alloy
          const m0 = o.material; if (o.material.metalness < 0.7 && !rubber.has(m0)) { const m = m0.clone(); m.envMap = null; m.metalness = 0.85; m.roughness = Math.min(m.roughness, 0.3); m.envMapIntensity = 1.3; rubber.set(m0, m); this.metalMats.push(m); }
          if (rubber.has(m0)) o.material = rubber.get(m0); return;
        }
        const m0 = o.material; if (!rubber.has(m0)) { const m = m0.clone(); m.envMap = null; m.metalness = 0; m.metalnessMap = null; m.roughness = 0.9; m.envMapIntensity = 0.4; if (m.color.getHSL({}).l > 0.03 && !m.map) m.color.setHex(0x1b1b1c); rubber.set(m0, m); }
        o.material = rubber.get(m0);
      });
    }
  }
  // split a mesh into parts by a key computed from each triangle's world-space centre; returns { key: mesh }
  splitBy(o, keyOf, matOf) {
    o.updateMatrixWorld(true);
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, pos = g.attributes.position, M = o.matrixWorld, v = new THREE.Vector3(), c = new THREE.Vector3(), tris = {};
    const P3 = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], fn = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let t = 0; t < pos.count; t += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) { P3[k].fromBufferAttribute(pos, t + k).applyMatrix4(M); c.add(P3[k]); } c.multiplyScalar(1 / 3);
      fn.subVectors(P3[1], P3[0]).cross(e2.subVectors(P3[2], P3[0])).normalize(); const key = keyOf(c, fn); (tris[key] = tris[key] || []).push(t); }
    const out = {};
    for (const [key, list] of Object.entries(tris)) {
      const ng = new THREE.BufferGeometry();
      for (const [name, at] of Object.entries(g.attributes)) { const n = at.itemSize, arr = new Float32Array(list.length * 3 * n); list.forEach((t, i) => { for (let k = 0; k < 3; k++) for (let q = 0; q < n; q++) arr[(i * 3 + k) * n + q] = at.getComponent ? at.getComponent(t + k, q) : at.array[(t + k) * n + q]; }); ng.setAttribute(name, new THREE.BufferAttribute(arr, n, false)); }
      const mesh = new THREE.Mesh(ng, matOf(key)); mesh.position.copy(o.position); mesh.quaternion.copy(o.quaternion); mesh.scale.copy(o.scale); mesh.castShadow = false; mesh.name = o.name + '_' + key; o.parent.add(mesh); out[key] = mesh;
    }
    o.visible = false; return out;
  }
  // mirror glass. From the driver's seat the mirrors show a live rear view (one small rear camera rendered by main.js,
  // each mirror cropping its own part of it, mirrored); from outside they are chrome reflecting the cube map.
  assignMirrors() {
    const chrome = new THREE.MeshStandardMaterial({ color: 0xaab0b6, metalness: 1, roughness: 0.02, envMapIntensity: 0.8, side: THREE.DoubleSide }); this.metalMats.push(chrome);
    const live = new THREE.MeshBasicMaterial({ color: 0xc8ccd0, side: THREE.DoubleSide }); this.mirrorChrome = chrome; this.mirrorLive = live; this.mirrorParts = []; this.mirrors = [];
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const isW = this.kind === 'w210', gen = !!this.meta, cand = [];
    this.root.traverse(o => { if (!o.isMesh || !o.visible) return; const mn = o.material.name || '';
      if (gen ? /mirror/i.test(mn) || this.kind === 'maybach' && mn === 'Material_2125663085' || /mirror/i.test(o.name) && !/^LMP_/.test(o.name) && !o.material.transparent
        : isW ? (mn === 'Meshesdoorrfok0061Mtl' || /^Mesheschassis0011/.test(o.name)) : /Interior_Details|_Livery|Cockpit_Console/.test(mn)) cand.push(o); });
    if (gen && !cand.length) this.root.traverse(o => { if (o.isMesh && o.visible && !o.material.transparent && !(this.kind === 'huracan' && /plastic/.test(o.name)) && !/^(LMP_|Wheel_)/.test(o.name) && !(o.parent && /^Wheel_/.test(o.parent.name)) && o.geometry.attributes.position.count < 80000) cand.push(o); });   // no named mirror glass: rear-facing faces at the mirror spots   // no named mirror glass: look for rear-facing faces at the mirror spots of the body
    // zones (car frame, metres): side mirror heads and the interior mirror, per car
    const Z = isW ? { side: l => l.y > 0.9 && l.y < 1.1 && Math.abs(l.z) > 0.8 && Math.abs(l.z) < 1.0 && l.x > 0.5 && l.x < 0.7, inner: l => l.x > 0.36 && l.x < 0.52 && l.y > 1.2 && l.y < 1.36 && Math.abs(l.z) < 0.17 }
      : { side: l => l.y > 0.86 && l.y < 1.0 && Math.abs(l.z) > 0.86 && Math.abs(l.z) < 1.0 && l.x > -0.06 && l.x < 0.14,
          // interior mirror, and the rear-camera screen on the GT3's centre console
          inner: l => (l.y > 1.0 && l.y < 1.11 && Math.abs(l.z) < 0.17 && l.x > 0.04 && l.x < 0.14) || (l.y > 0.745 && l.y < 0.875 && l.z > -0.2 && l.z < 0.01 && l.x > 0.02 && l.x < 0.12) };
    if (gen) {   // the added cars name their mirror glass: every rear-facing face of it is glass
      const box = this.meta.box, st = this.meta.steer, yEye = st ? st.c[1] + 0.26 : box[3] * 0.75;
      Z.side = l => l.x > -0.4 && l.x < 1.4 && Math.abs(l.z) > box[2] / 2 - 0.35 && l.y > yEye - 0.45 && l.y < yEye + 0.25;
      Z.inner = l => Math.abs(l.z) < 0.3 && l.y > yEye - 0.05 && l.y < Math.min(box[3] - 0.03, yEye + 0.2) && (!st || l.x > st.c[0] - 0.1);
      if (this.kind === 'huracan') { Z.side = l => Math.abs(l.z) > 0.88 && l.y > 0.76 && l.x > 0.4 && l.x < 0.75; Z.inner = l => Math.abs(l.z) < 0.13 && l.y > 0.95 && l.y < 1.045 && l.x > 0.3; }
      if (this.kind === 'maybach') Z.side = l => Math.abs(l.z) > 0.87 && l.x > 0.46 && l.x < 0.58 && l.y > 0.95 && l.y < 1.2;
    }
    const zoneBox = isW || gen ? null : new THREE.Box3(new THREE.Vector3(-0.1, 0.7, -1.05), new THREE.Vector3(0.2, 1.15, 1.05));
    const tmp = new THREE.Vector3();
    for (const o of cand) {
      if (zoneBox) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (!bb.intersectsBox(zoneBox)) continue; }
      const base = o.material, own = /^mirror_in(ner)?$/.test(o.name); let got = false;   // own: our added interior mirror glass, wherever it hangs
      const parts = this.splitBy(o, (c, fn) => { const l = tmp.copy(c).applyMatrix4(inv), ln = fn.clone().transformDirection(inv);
        const glass = (isW || gen ? ln.x < -0.7 : Math.abs(ln.x) > 0.7) && (own || Z.side(l) || Z.inner(l)); if (glass) got = true; return glass ? 'G' : 'B'; }, k => k === 'G' ? chrome : base);
      if (!got) { for (const p of Object.values(parts)) p.removeFromParent(); o.visible = true; continue; }
      if (parts.B) { parts.B.castShadow = true; parts.B.receiveShadow = true; }
      const gl = parts.G; gl.updateMatrixWorld(true); this.mirrors.push(o.name);
      // planar UVs into the rear-view image: car-left of the glass shows the right of the rear camera's image (it looks backwards)
      const p = gl.geometry.attributes.position, L = [], v = new THREE.Vector3(); let z0 = 9, z1 = -9, y0 = 9, y1 = -9;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(gl.matrixWorld).applyMatrix4(inv); L.push(v.z, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      const cz = (z0 + z1) / 2, inner = Math.abs(cz) < 0.3, win = inner ? [0.22, 0.78, 0.36, 0.78] : cz < 0 ? [0.56, 1.0, 0.3, 0.72] : [0.0, 0.44, 0.3, 0.72];
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { const um = (L[i * 2] - z0) / Math.max(1e-4, z1 - z0), vm = (L[i * 2 + 1] - y0) / Math.max(1e-4, y1 - y0); uv[i * 2] = win[1] - um * (win[1] - win[0]); uv[i * 2 + 1] = win[2] + vm * (win[3] - win[2]); }
      gl.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); gl.castShadow = false; this.mirrorParts.push(gl);
    }
  }
  setMirrorView(tex) {   // tex = live rear-view texture, or null for chrome
    if (tex && this.mirrorLive.map !== tex) { this.mirrorLive.map = tex; this.mirrorLive.needsUpdate = true; }
    const m = tex ? this.mirrorLive : this.mirrorChrome; for (const g of this.mirrorParts) g.material = m;
  }
  // W210 instrument cluster: live speedometer (0-260 km/h, the KZ-market dial) and tachometer over the painted dials, lit at night
  buildGauges() {
    const body = this.parts.Body || this.root; body.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), nrm = new THREE.Vector3(-0.972, 0.24, 0.03).normalize();
    // faces drawn after photos of the facelift W210 cluster: slate-grey dials, long white ticks on the rim, thin numerals inside, amber needles, red display
    const FONT = 'Futura, "Century Gothic", "Avant Garde", Jost, "Trebuchet MS", Arial, sans-serif', N = 768, R = N / 2;
    const dial = draw => {
      const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
      const bg = g.createRadialGradient(R, R * 0.8, R * 0.1, R, R, R); bg.addColorStop(0, '#2c3138'); bg.addColorStop(0.85, '#22262c'); bg.addColorStop(1, '#1b1e23'); g.fillStyle = bg; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill();
      g.strokeStyle = '#0a0b0d'; g.lineWidth = 9; g.beginPath(); g.arc(R, R, R - 4, 0, 7); g.stroke(); g.strokeStyle = 'rgba(190,200,210,0.28)'; g.lineWidth = 2.5; g.beginPath(); g.arc(R, R, R - 10, 0, 7); g.stroke();
      const pt = (x, a, r) => [x[0] + Math.cos(a) * r, x[1] - Math.sin(a) * r];
      const scale = ({ o = [R, R], a0, a1, max, step, minor, r1, L, l, W, num, f, fmt, off = 0 }) => { const A = v => (a0 + (a1 - a0) * v / max) * Math.PI / 180;
        for (let v = 0; v <= max + 1e-6; v += minor) { const mj = Math.abs(v / step - Math.round(v / step)) < 1e-6, a = A(v); g.strokeStyle = '#eef1f3'; g.lineWidth = mj ? W : W * 0.5; const p = pt(o, a, r1), q = pt(o, a, r1 - (mj ? L : l)); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); const t = mj && fmt(v); if (t) { g.fillStyle = '#e9ecee'; g.font = `500 ${f}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, ...pt(o, a, num)); } } return A; };
      draw(g, scale, pt); const base = document.createElement('canvas'); base.width = base.height = N; base.getContext('2d').drawImage(c, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return { t, g, base };
    };
    const arcBand = (g, a, da, r0, r1, col) => { g.fillStyle = col; g.beginPath(); g.arc(R, R, r1, -a - da, -a + da); g.arc(R, R, r0, -a + da, -a - da, true); g.closePath(); g.fill(); };
    const mk = (centre, r, tex, off = [0, 0], nk = 1) => {
      const faceMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.75, envMapIntensity: 0.4 });
      const pos = new THREE.Vector3(...centre).addScaledVector(nrm, 0.0042), grp = new THREE.Group();
      grp.position.copy(pos); grp.lookAt(pos.clone().add(nrm)); grp.applyMatrix4(inv); grp.userData.keep = true; body.add(grp); grp.add(new THREE.Mesh(new THREE.CircleGeometry(r, 72), faceMat));
      const needleMat = new THREE.MeshStandardMaterial({ color: 0xff9a12, emissive: 0xff8a08, emissiveIntensity: 0.6, roughness: 0.45 }), hubMat = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.45 });
      const needle = o => { const pv = new THREE.Group(); pv.position.set(o[0], o[1], 0.0022); grp.add(pv); const L = r * 0.80 * nk, w = r * 0.034, sh = new THREE.Shape(); sh.moveTo(-w, 0); sh.lineTo(-w * 0.45, L); sh.lineTo(w * 0.45, L); sh.lineTo(w, 0); pv.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), needleMat)); const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.115 * (nk < 1 ? 0.95 : 1), r * 0.135 * (nk < 1 ? 0.95 : 1), 0.0035, 32).rotateX(Math.PI / 2), hubMat); hub.position.set(o[0], o[1], 0.0030); grp.add(hub); return pv; };
      const pivot = needle(off); this._mkExtra = nk < 1 ? needle([-off[0], off[1]]) : null;
      this.gaugeMats.push(faceMat, needleMat); return pivot;
    };
    this.gaugeMats = [];
    // faces sit exactly in the model's own dial rings (centres and radii measured on the mesh), needles are live
    const spd = dial((g, scale) => {
      const A = scale({ a0: 204, a1: -24, max: 260, step: 20, minor: 10, r1: R - 20, L: 52, l: 40, W: 8, num: R - 112, f: 46, fmt: v => v ? String(v) : '0' });
      for (const v of [30, 50]) for (let k = 0; k < 3; k++) for (let q = 0; q < 4; q++) if ((k + q) % 2 === 0) arcBand(g, A(v) + (q - 1.5) * 0.026, 0.013, R - 60 + k * 13, R - 47 + k * 13, '#e8862a');   // chequered marks at 30 and 50 km/h
      g.fillStyle = '#d9dde0'; g.font = `500 27px ${FONT}`; g.textAlign = 'center'; g.fillText('km/h', R, R - 104);
    });
    const rev = dial((g, scale) => {
      const A = scale({ a0: 210, a1: -30, max: 70, step: 10, minor: 5, r1: R - 22, L: 60, l: 44, W: 12, num: R - 128, f: 66, fmt: v => v ? String(v) : '' }); arcBand(g, A(66), 0.24, R - 74, R - 26, '#c3202b'); scale({ a0: 210, a1: -30, max: 70, step: 10, minor: 5, r1: R - 22, L: 60, l: 44, W: 12, num: R - 128, f: 66, fmt: () => '' });
      g.fillStyle = '#d9dde0'; g.font = `500 34px ${FONT}`; g.textAlign = 'center'; g.fillText('x100', R, R - 128); g.fillText('1/min', R, R - 92);
    });
    const aux = dial((g, scale) => {   // left: coolant temperature and fuel, each with its own small scale
      const o1 = [R - 92, R + 20], o2 = [R + 92, R + 20]; scale({ o: o1, a0: 214, a1: 116, max: 3, step: 1, minor: 0.5, r1: 236, L: 42, l: 28, W: 11, num: 160, f: 50, fmt: v => ['40', '80', '120', ''][v] || '' }); scale({ o: o2, a0: -34, a1: 64, max: 2, step: 1, minor: 0.5, r1: 236, L: 42, l: 28, W: 11, num: 160, f: 50, fmt: v => ['0', '1/2', '1/1'][v] });
      g.strokeStyle = g.fillStyle = '#e9ecee'; g.lineWidth = 6; g.strokeRect(R + 58, 116, 30, 44); g.fillRect(R + 52, 160, 42, 6); g.beginPath(); g.moveTo(R + 88, 128); g.lineTo(R + 104, 138); g.lineTo(R + 104, 158); g.stroke();
      g.beginPath(); g.moveTo(R - 74, 108); g.lineTo(R - 74, 146); g.stroke(); g.beginPath(); g.arc(R - 74, 150, 9, 0, 7); g.fill(); for (const y of [114, 128]) { g.beginPath(); g.moveTo(R - 74, y); g.lineTo(R - 60, y); g.stroke(); } g.beginPath(); g.moveTo(R - 104, 166); g.quadraticCurveTo(R - 88, 156, R - 74, 166); g.quadraticCurveTo(R - 58, 176, R - 44, 166); g.stroke();
    });
    this.dialS = spd; this.dialR = rev; this.dialA = aux; this.speedNeedle = mk([0.7237, 0.8890, -0.3782], 0.0582, spd.t); this.revNeedle = mk([0.7252, 0.8806, -0.2648], 0.0404, rev.t);
    this.fuelNeedle = mk([0.7182, 0.8806, -0.4916], 0.0404, aux.t, [0.0404 * 92 / R, -0.0404 * 20 / R], 0.62); this.tempNeedle = this._mkExtra;
    this.gaugeV = 0; this.gaugeR = 0; this.clKey = ''; this.clArrows = {}; this.clCtx = true;
    for (const [k, d, p] of [['L', -1, [0.7320, 0.9308, -0.4464]], ['R', 1, [0.7358, 0.9291, -0.3084]]]) {   // green indicator arrows over the model's printed ones
      const sh = new THREE.Shape(); sh.moveTo(d * 0.0085, 0); sh.lineTo(0, 0.0078); sh.lineTo(0, 0.0034); sh.lineTo(-d * 0.0072, 0.0034); sh.lineTo(-d * 0.0072, -0.0034); sh.lineTo(0, -0.0034); sh.lineTo(0, -0.0078);
      const am = new THREE.MeshBasicMaterial({ color: 0x0d2413, toneMapped: false, side: THREE.DoubleSide }), aw = new THREE.Mesh(new THREE.ShapeGeometry(sh), am), ap = new THREE.Vector3(...p).addScaledVector(nrm, 0.002);
      aw.position.copy(ap); aw.lookAt(ap.clone().add(nrm)); aw.applyMatrix4(inv); body.add(aw); this.clArrows[k] = am;
    }
  }
  // GT3 steering-column display (the real car has a race dash here): live gear, speed, rpm and shift lights
  buildDashGT3() {
    let scr = null; this.root.traverse(o => { if (!scr && o.isMesh && (o.material.name || '').includes('Cockpit_Screen')) scr = o; });
    if (!scr) return;
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert(); scr.updateMatrixWorld(true);
    const g = scr.geometry.clone(); scr.geometry = g;
    const p = g.attributes.position, v = new THREE.Vector3(), L = []; let z0 = 9, z1 = -9, y0 = 9, y1 = -9;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(scr.matrixWorld).applyMatrix4(inv); L.push(v.z, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = (L[i * 2] - z0) / Math.max(1e-4, z1 - z0); uv[i * 2 + 1] = (L[i * 2 + 1] - y0) / Math.max(1e-4, y1 - y0); }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const c = document.createElement('canvas'); c.width = 400; c.height = Math.round(400 * (y1 - y0) / Math.max(1e-3, z1 - z0)); this.dashCtx = c.getContext('2d'); this.dashCanvas = c;
    this.dashTex = new THREE.CanvasTexture(c); this.dashTex.colorSpace = THREE.SRGBColorSpace;
    scr.material = new THREE.MeshBasicMaterial({ map: this.dashTex, side: THREE.DoubleSide }); this.dashT = 0;
  }
  buildDashPlane(d) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * d.h / d.w); this.dashCtx = c.getContext('2d'); this.dashCanvas = c; this.dashStyle = d.style;
    this.dashTex = new THREE.CanvasTexture(c); this.dashTex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), new THREE.MeshBasicMaterial({ map: this.dashTex, toneMapped: false }));
    const n = new THREE.Vector3(...d.n).normalize(); m.position.set(...d.c).addScaledVector(n, 0.004);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), n.clone().negate(), new THREE.Vector3(0, 1, 0)));
    const body = this.parts.Body || this.root; this.root.updateMatrixWorld(true);
    m.applyMatrix4(new THREE.Matrix4().copy(body.matrixWorld).invert().multiply(this.root.matrixWorld)); body.add(m); this.dashMesh = m; this.dashT = 0;
  }
  drawDashLambo(car) {   // one wide tachometer swept over the gear number, speed at the right, corners cut like the panel itself
    const g = this.dashCtx, W = this.dashCanvas.width, H = this.dashCanvas.height, S = this.spec, max = Math.ceil(S.limit / 1000) + 0.5, cx = W * 0.5, cy = H * 0.62, r = H * 0.46, a0 = Math.PI * 0.93, a1 = Math.PI * 2.07, at = v => a0 + (a1 - a0) * Math.max(0, Math.min(1, v / max)), rev = car.rpm / 1000, red = S.limit / 1000 - 0.5;
    g.fillStyle = '#030405'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; const arc = (a, b, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(cx, cy, r, at(a), at(b)); g.stroke(); };
    arc(0, max, '#1a2024', H * 0.09); arc(red, max, '#7a1512', H * 0.09); arc(0, rev, rev > red ? '#ff3a22' : '#9be82a', H * 0.09); arc(Math.max(0, rev - 0.07), rev, '#ffffff', H * 0.15);
    for (let v = 0; v < max; v++) { const a = at(v); g.fillStyle = v >= red ? '#ff6a55' : '#dfe6ea'; g.font = `700 ${Math.round(H * 0.085)}px Arial`; g.fillText(String(v), cx + Math.cos(a) * r * 0.80, cy + Math.sin(a) * r * 0.80); }
    g.fillStyle = '#fff'; g.font = `800 ${Math.round(H * 0.36)}px Arial`; g.fillText(car.reverse ? 'R' : car.speed < 0.2 && !(car.gear > 1) ? 'N' : String(car.gear), cx, H * 0.60); g.font = `800 ${Math.round(H * 0.23)}px Arial`; g.fillText(String(Math.round(Math.abs(car.vx) * 3.6)), W * 0.165, H * 0.53); g.fillStyle = '#8d99a2'; g.font = `600 ${Math.round(H * 0.07)}px Arial`; g.fillText('km/h', W * 0.165, H * 0.67);
    g.fillStyle = '#9be82a'; g.font = `700 ${Math.round(H * 0.08)}px Arial`; g.fillText(car.esp ? 'STRADA' : 'CORSA', W * 0.165, H * 0.79); g.fillStyle = '#c9d2d8'; g.font = `600 ${Math.round(H * 0.075)}px Arial`; g.fillText('ESC ' + (car.esp ? 'ON' : 'OFF'), W * 0.835, H * 0.79); g.fillText('rpm', W * 0.835, H * 0.665); g.fillText(Math.round(car.rpm / 50) * 50 + '', W * 0.835, H * 0.555);
    this.dashTex.needsUpdate = true;
  }
  drawDashBMW(car) {   // BMW Live Cockpit look: speed arc left, rev arc right, gear in the middle, dark glass with orange accents
    const g = this.dashCtx, W = this.dashCanvas.width, H = this.dashCanvas.height, S = this.spec;
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d1116'); bg.addColorStop(1, '#030405'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const kmh = Math.round(Math.abs(car.vx) * 3.6), arc = (cx, f, col, lab, val, unit) => {
      const r = H * 0.42, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
      g.lineWidth = H * 0.05; g.strokeStyle = '#1c232b'; g.beginPath(); g.arc(cx, H * 0.55, r, a0, a1); g.stroke();
      g.strokeStyle = col; g.beginPath(); g.arc(cx, H * 0.55, r, a0, a0 + (a1 - a0) * Math.max(0, Math.min(1, f))); g.stroke();
      g.fillStyle = '#f2f5f8'; g.font = `600 ${Math.round(H * 0.3)}px Arial`; g.fillText(val, cx, H * 0.55);
      g.fillStyle = '#8a96a3'; g.font = `${Math.round(H * 0.1)}px Arial`; g.fillText(unit, cx, H * 0.78);
    };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    arc(W * 0.17, kmh / 280, '#e8eef5', 'speed', String(kmh), 'km/h');
    arc(W * 0.83, car.rpm / 7000, car.rpm > S.limit - 400 ? '#ff3b2f' : '#ff8a1f', 'rpm', (car.rpm / 1000).toFixed(1), 'x1000 rpm');
    g.fillStyle = '#ffffff'; g.font = `700 ${Math.round(H * 0.42)}px Arial`; g.fillText(car.reverse ? 'R' : car.speed < 0.2 ? 'D' : 'D' + car.gear, W / 2, H * 0.5);
    g.fillStyle = '#4da3ff'; g.font = `${Math.round(H * 0.1)}px Arial`; g.fillText('SPORT', W / 2, H * 0.82);
    if (this.blinkOn && this.indLOn) { g.fillStyle = '#2bd94a'; g.fillText('◀', W * 0.38, H * 0.18); }
    if (this.blinkOn && this.indROn) { g.fillStyle = '#2bd94a'; g.fillText('▶', W * 0.62, H * 0.18); }
    this.dashTex.needsUpdate = true;
  }
  drawDash(car) {
    if (this.dashStyle === 'bmw') return this.drawDashBMW(car); if (this.dashStyle === 'lambo') return this.drawDashLambo(car);
    const g = this.dashCtx, W = this.dashCanvas.width, H = this.dashCanvas.height, S = this.spec;
    g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
    const lit = Math.max(0, Math.min(1, (car.rpm - 5200) / (S.limit - 5200))), n = 10;
    for (let i = 0; i < n; i++) { const on = lit * n > i + 0.01; g.fillStyle = !on ? '#1b1f24' : (car.rpm > S.limit - 150 ? '#3d7bff' : i < 4 ? '#29d64a' : i < 7 ? '#ffd21a' : '#ff2a2a'); g.beginPath(); g.arc(W * (0.08 + 0.84 * i / (n - 1)), H * 0.1, W * 0.03, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; g.font = `bold ${Math.round(H * 0.5)}px Arial`; g.fillText(car.reverse ? 'R' : car.speed < 0.2 ? 'N' : String(car.gear), W / 2, H * 0.52);
    g.font = `bold ${Math.round(H * 0.16)}px Arial`; g.fillStyle = '#9fe8ff'; g.fillText(String(Math.round(Math.abs(car.vx) * 3.6)), W * 0.17, H * 0.5);
    g.font = `${Math.round(H * 0.08)}px Arial`; g.fillStyle = '#7b8794'; g.fillText('km/h', W * 0.17, H * 0.64);
    g.font = `bold ${Math.round(H * 0.13)}px Arial`; g.fillStyle = '#ffffff'; g.fillText(String(Math.round(car.rpm / 10) * 10), W * 0.83, H * 0.5);
    g.font = `${Math.round(H * 0.08)}px Arial`; g.fillStyle = '#7b8794'; g.fillText('rpm', W * 0.83, H * 0.64);
    const tag = (txt, x, on, col) => { g.fillStyle = on ? col : '#1b1f24'; g.fillRect(x - W * 0.09, H * 0.8, W * 0.18, H * 0.13); g.fillStyle = on ? '#000' : '#556'; g.font = `bold ${Math.round(H * 0.08)}px Arial`; g.fillText(txt, x, H * 0.865); };
    tag('ABS', W * 0.2, car.absActive, '#ffb21a'); tag('TC', W * 0.5, car.tcCut > 0.05, '#ffb21a'); tag('PIT', W * 0.8, false, '#3d7bff');
    this.dashTex.needsUpdate = true;
  }
  // the spin pivot must sit exactly on the wheel's axle, or the wheel wobbles as it turns: measure the rim + tyre and move the pivot onto their centre
  centreWheels() {
    this.wheelFix = {};
    for (const k of ['FL', 'FR', 'RL', 'RR']) {
      const spn = this.parts[`Wheel_${k}_spin`]; if (!spn) continue;
      spn.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(spn.matrixWorld).invert(), box = new THREE.Box3(), v = new THREE.Vector3();
      spn.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv)); });
      if (box.isEmpty()) continue;
      const c = box.getCenter(new THREE.Vector3()); c.z = 0;   // spin axis is local z: only x / y offsets cause wobble
      this.wheelFix[k] = +c.length().toFixed(4);
      if (c.length() < 1e-4) continue;
      spn.position.add(c); for (const ch of spn.children) ch.position.sub(c);
    }
  }
  // L1 is one mesh for both headlamps: split it by triangle into low-beam (outer oval) and high-beam (inner oval) parts
  splitHeadlamp(o, lampMat) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), pos = g.attributes.position, M = o.matrixWorld, v = new THREE.Vector3();
    const groups = { low: [], high: [] }, acc = { lowL: [], lowR: [], highL: [], highR: [] };
    for (let t = 0; t < pos.count; t += 3) {
      let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, t + k).applyMatrix4(M); cx += v.x / 3; cy += v.y / 3; cz += v.z / 3; }
      const key = Math.abs(cz) > 0.53 ? 'low' : 'high'; groups[key].push(t);
      acc[key + (cz < 0 ? 'L' : 'R')].push([cx, cy, cz]);
    }
    for (const key of ['low', 'high']) {
      const ng = new THREE.BufferGeometry(); for (const [name, at] of Object.entries(g.attributes)) { const arr = new at.array.constructor(groups[key].length * 3 * at.itemSize); groups[key].forEach((t, i) => { for (let k = 0; k < 3; k++) for (let c = 0; c < at.itemSize; c++) arr[(i * 3 + k) * at.itemSize + c] = at.array[(t + k) * at.itemSize + c]; }); ng.setAttribute(name, new THREE.BufferAttribute(arr, at.itemSize)); }
      const mat = lampMat(0xe9edf2, key === 'low' ? 0xdde9ff : 0xfff6e6, { metalness: 0.75, roughness: 0.12, clearcoat: 0 });
      this.L[key].push(mat);
      const mesh = new THREE.Mesh(ng, mat); mesh.position.copy(o.position); mesh.quaternion.copy(o.quaternion); mesh.scale.copy(o.scale); mesh.castShadow = false; o.parent.add(mesh);
      for (const side of ['L', 'R']) { const a = acc[key + side]; if (!a.length) continue; const c = a.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map(x => x / a.length); const xmax = Math.max(...a.map(p => p[0])); this.lampCenters[key].push({ x: xmax, y: c[1], z: c[2], side, parent: o.parent }); }
    }
    o.visible = false;
  }
  // projector lenses with chrome rings in the low-beam ovals, bulb caps in the high-beam ovals, third brake light
  buildLampDetails() {
    const body = this.parts.Body || this.root, inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x1b2430, roughness: 0.02, metalness: 0.2, clearcoat: 1, envMapIntensity: 2, emissive: 0xd8e6ff, emissiveIntensity: 0 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, metalness: 1, roughness: 0.08 });
    this.L.low.push(lensMat);
    const add = (geo, mat, p, rotY = 0) => { const msh = new THREE.Mesh(geo, mat); msh.position.copy(new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(inv)); msh.rotation.set(0, rotY, 0); body.add(msh); return msh; };
    for (const c of this.lampCenters.low) {
      add(new THREE.SphereGeometry(0.034, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2), lensMat, { x: c.x - 0.045, y: c.y, z: c.z });
      add(new THREE.TorusGeometry(0.038, 0.006, 8, 32).rotateY(Math.PI / 2), ringMat, { x: c.x - 0.046, y: c.y, z: c.z });
      add(new THREE.CylinderGeometry(0.037, 0.04, 0.05, 24, 1, true).rotateZ(Math.PI / 2), ringMat, { x: c.x - 0.075, y: c.y, z: c.z });
    }
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xe6e9ec, metalness: 1, roughness: 0.15, emissive: 0xfff4e0, emissiveIntensity: 0 }); this.L.high.push(bulbMat);
    for (const c of this.lampCenters.high) add(new THREE.SphereGeometry(0.013, 16, 12), bulbMat, { x: c.x - 0.06, y: c.y, z: c.z });
    // third brake light at the base of the rear window (W210 has it on the parcel shelf)
    const cb = new THREE.MeshPhysicalMaterial({ color: 0x3a0505, emissive: 0xff1208, emissiveIntensity: 0, roughness: 0.2, clearcoat: 1 }); this.L.brake.push(cb);
    add(new THREE.BoxGeometry(0.06, 0.035, 0.46), cb, { x: -1.80, y: 1.075, z: 0 });
    add(new THREE.BoxGeometry(0.07, 0.045, 0.5), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }), { x: -1.77, y: 1.062, z: 0 });
  }
  // facelift W210 mirrors carry the indicator lens on the outer front edge of the housing, at the painted tip (Paint6 right / Paint9 left)
  // the model keeps the painted door skins, handles, mouldings and mirrors in the body: they are hung on the doors so that the whole door swings
  hangDoorSkins() {
    const P = this.parts, map = { 'Paint4_': 'RR', 'Paint5_': 'RF', 'Paint6_': 'RF', 'Paint7_': 'LR', 'Paint8_': 'LF', 'Paint9_': 'LF', '1_Meshesdoorrfok': 'RF', '3_Meshesdoorrfok': 'LF', '4_Meshesdoorrfok': 'RR', '6_Meshesdoorrfok': 'LR' }, inv = new THREE.Matrix4(), c = new THREE.Vector3(), B = new THREE.Box3(), list = [];
    this.root.updateMatrixWorld(true); inv.copy(this.root.matrixWorld).invert();
    P.Body.traverse(o => { if (!o.isMesh || !o.visible || /^Door_/.test(o.parent?.name || '')) return; const k = Object.keys(map).find(q => o.name.startsWith(q)); if (k) { list.push([o, map[k]]); return; }
      if (!o.geometry.attributes.position) return; o.geometry.computeBoundingBox(); B.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(inv); B.getCenter(c); if (B.min.x > 0.45 && B.max.x < 0.95 && B.min.y > 0.82 && B.max.y < 1.12 && Math.abs(c.z) > 0.8 && B.max.z - B.min.z < 0.3) list.push([o, c.z < 0 ? 'LF' : 'RF']); });   // glass, lamp and housing of each mirror
    for (const [o, k] of list) P['Door_' + k].attach(o); this.doorSkins = list.map(([o, k]) => k + ':' + o.name);
  }
  buildMirrorRepeaters(lampMat) {
    this.indHits = 0;
    for (const [side, re] of [['L', /^Paint9/], ['R', /^Paint6/]]) {
      let cap = null; this.root.traverse(o => { if (!cap && o.isMesh && re.test(o.name)) cap = o; });
      if (!cap) continue;
      const mat = lampMat(0xd9b48a, 0xff8a12, { roughness: 0.2 }); this.L['ind' + side].push(mat);
      const bb = new THREE.Box3().setFromObject(cap), parent = cap.parent, inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
      const outer = Math.abs(bb.min.z) > Math.abs(bb.max.z) ? bb.min.z : bb.max.z, inward = -Math.sign(outer);
      // three segments up the outer front edge, following the tip's slight sweep back
      for (const [fy, dx] of [[0.2, 0], [0.5, -0.006], [0.8, -0.014]]) {
        const p = new THREE.Vector3(bb.max.x + 0.002 + dx, bb.min.y + (bb.max.y - bb.min.y) * fy, outer + inward * 0.012);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.008, (bb.max.y - bb.min.y) * 0.34, 0.022), mat);
        seg.position.copy(p.applyMatrix4(inv)); seg.castShadow = false; parent.add(seg); this.indHits++;
      }
    }
  }
  // Kazakhstan number plates (520 x 112 mm): flag field with KZ, three digits, three letters, region 01 = Astana
  buildPlates() {
    const c = document.createElement('canvas'); c.width = 1040; c.height = 224; const g = c.getContext('2d');
    g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, 1040, 224); g.strokeStyle = '#111'; g.lineWidth = 10; g.strokeRect(8, 8, 1024, 208);
    g.fillStyle = '#00afca'; g.fillRect(20, 20, 130, 184); g.fillStyle = '#fec50c'; g.beginPath(); g.arc(85, 82, 34, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 54px Arial'; g.textAlign = 'center'; g.fillText('KZ', 85, 186);
    g.fillStyle = '#111'; g.font = 'bold 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(this.det ? this.det.plate : this.kind === 'huracan' ? '640 EVO' : '555 AMG', 520, 116);
    g.fillRect(860, 20, 6, 184); g.font = 'bold 110px Arial'; g.fillText('01', 950, 118);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.1 });
    if (this.kind === 'huracan') {   // satin black trim instead of the file's bare white one, a Kazakh plate in the rear frame
      const seen = new Set(); this.root.traverse(o => { if (!o.isMesh || o.material.name !== 'Material.007' || seen.has(o.material)) return; seen.add(o.material); o.material.color.setHex(0x1b1d20); o.material.metalness = 0.15; o.material.roughness = 0.38; o.material.envMapIntensity = 0.8; });
      const old = this.root.getObjectByName('chassis_licenseplate_Material003_0'); if (old) { this.root.updateMatrixWorld(true); const M = new THREE.Matrix4().copy(this.root.matrixWorld).invert(), bb = new THREE.Box3(), v = new THREE.Vector3(), P = old.geometry.attributes.position; for (let i = 0; i < P.count; i++) bb.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(old.matrixWorld).applyMatrix4(M)); old.material = new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.6 }); const par = this.parts.Body || this.root, q = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.104), mat); q.position.copy(new THREE.Vector3(bb.min.x - 0.004, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2).applyMatrix4(this.root.matrixWorld)).applyMatrix4(new THREE.Matrix4().copy(par.matrixWorld).invert()); q.rotation.y = -Math.PI / 2; par.add(q); (this.plates = this.plates || []).push(q); }
      return;
    }
    const rc = new THREE.Raycaster(), meshes = []; this.root.traverse(o => { if (o.isMesh && o.visible && !o.material.transparent) meshes.push(o); });
    const body = this.parts.Body || this.root, inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
    for (const [x0, y, dir] of this.det ? (this.det.plateY ? [[-3.5, this.det.plateY[1], 1], [3.5, this.det.plateY[0], -1]] : []) : [[-3.5, 0.78, 1], [3.5, 0.42, -1]]) {
      rc.set(new THREE.Vector3(x0, y, 0), new THREE.Vector3(dir, 0, 0)); rc.far = 2;
      const hit = rc.intersectObjects(meshes, false)[0]; if (!hit) continue;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.112), mat); pl.position.copy(hit.point.clone().add(new THREE.Vector3(-dir * (0.006 + (dir > 0 && this.det?.plateOut || 0)), 0, 0)).applyMatrix4(inv)); pl.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2; body.add(pl);
      (this.plates = this.plates || []).push(pl);
    }
  }
  // choose the wheels: the model's own rim or one of the drawn ones, shifted by its real offset; brakes are added because open spokes show them
  setRims(id) {
    if (this.kind === 'm5e39' || this.kind === 'w220') return setRimsM5(this, id);
    const R = RIMS.find(r => r.id === id) || RIMS[0]; this.rimId = R.id; if (this.kind !== 'w210') return;
    if (!this.rimMats) {
      const P = (c, m, r, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, metalness: m, roughness: r, envMapIntensity: 1.1, side: THREE.DoubleSide, vertexColors: true, ...o });
      this.rimMats = { apollon: P(0xb4b9be, 0.78, 0.30, { clearcoat: 0.6, clearcoatRoughness: 0.12 }), cromo: P(0x7d8389, 0.8, 0.34, { clearcoat: 0.6, clearcoatRoughness: 0.12 }), base: P(0x9da2a7, 0.65, 0.42, { clearcoat: 0.5, clearcoatRoughness: 0.18 }), cromo5: P(0x222427, 0.6, 0.42, { clearcoat: 0.5, clearcoatRoughness: 0.2 }), lip: P(0xd6dade, 1, 0.09, { envMapIntensity: 1.35 }), dark: P(0x34373b, 0.6, 0.5, { envMapIntensity: 0.5 }), cal: P(0x85898d, 0.45, 0.42, { clearcoat: 0.4 }), edge: P(0x5d6064, 0.7, 0.55, { envMapIntensity: 0.6 }), disc: new THREE.MeshStandardMaterial({ map: discTexture(), metalness: 0.75, roughness: 0.42, envMapIntensity: 0.7 }) };
    }
    const m = this.rimMats;
    for (const k of ['FL', 'FR', 'RL', 'RR']) {
      const spn = this.parts[`Wheel_${k}_spin`], st = this.parts[`Wheel_${k}_steer`], ax = k[0] === 'F' ? 0 : 1, out = k[1] === 'L' ? -1 : 1; if (!spn || !st) continue;
      const u = spn.userData, side = g => { if (out < 0) g.rotation.y = Math.PI; return g; };
      if (!u.stock) {
        for (const c of st.children.filter(c => /^Mesheswheelwheel001/.test(c.name))) spn.attach(c);   // the model left the wheel bolts on the hub carrier: they stood still while the wheel turned
        u.stock = spn.children.slice(); u.z0 = spn.position.z; u.cap = spn.children.find(c => /^Mesheswheel001/.test(c.name));
        // the model paints a flat brake disc into its tyre mesh: cut everything inside the rim out of it, real brakes follow below
        for (const c of u.stock) if (/^Mesheswheel004/.test(c.name)) { const g = c.geometry.toNonIndexed(), p = g.attributes.position, keep = []; for (let i = 0; i < p.count; i += 3) { let r = 9; for (let j = 0; j < 3; j++) r = Math.min(r, Math.hypot(p.getX(i + j), p.getY(i + j))); if (r > 0.2) keep.push(i, i + 1, i + 2); } g.setIndex(keep); c.geometry = g; }
        const B = brakeGeometry(ax), fix = side(new THREE.Group()), turn = side(new THREE.Group());
        for (const [g, mat, to] of [[B.front, m.disc, turn], [B.edge, m.edge, turn], [B.cal, m.cal, fix]]) { const q = new THREE.Mesh(g, mat); q.receiveShadow = true; to.add(q); }
        fix.position.copy(spn.position); fix.children[0].rotation.z = (ax ? 1 : 0) !== (out < 0 ? 1 : 0) ? Math.PI : 0;   // front calliper behind the axle, rear one ahead of it
        fix.children[0].rotation.z += Math.PI; spn.add(turn); st.add(fix); u.turn = turn; u.fix = fix; u.small = false; u.rim = null;
      }
      const f = fitment(R.id, ax);
      spn.position.z = u.z0 - out * f.inward / 1000; u.turn.position.z = out * f.inward / 1000;   // larger offset = wheel sits further in; the brakes stay on the hub
      if (u.small !== !!R.smallBrakes) { u.small = !!R.smallBrakes; const B = brakeGeometry(ax, u.small); u.turn.children[0].geometry = B.front; u.turn.children[1].geometry = B.edge; u.fix.children[0].geometry = B.cal; }
      for (const s of u.stock) s.visible = R.id === 'stock' && !/^Mesheswheel00[45]/.test(s.name);
      if (R.id === 'stock') { const tk = R.tyre[ax].join('/'); this.tyreMats = this.tyreMats || {}; const q = new THREE.Mesh(tyreGeometry(R.tyre[ax][0] / 2000 + 0.002, 0.270), this.tyreMats[tk] = this.tyreMats[tk] || tyreMaterials(R.tyre[ax])); q.receiveShadow = true; if (u.rim) spn.remove(u.rim); u.rim = side(new THREE.Group()); u.rim.add(q); spn.add(u.rim); }
      if (R.id !== 'stock') {
        if (u.rim) spn.remove(u.rim);
        const g = rimGeometry(R.id, f.half), rim = side(new THREE.Group()), tk = R.tyre[ax].join('/'); this.tyreMats = this.tyreMats || {};
        for (const [geo, mat] of [[g.face, m[R.id]], [g.lip, R.id.startsWith('cromo') ? m.lip : m[R.id]], [g.dark, m.dark], [tyreGeometry(R.tyre[ax][0] / 2000, flange(R.id)), this.tyreMats[tk] = this.tyreMats[tk] || tyreMaterials(R.tyre[ax], R.inch)]]) { const q = new THREE.Mesh(geo, mat); q.receiveShadow = true; rim.add(q); }
        if (u.cap) { const box = new THREE.Box3().setFromBufferAttribute(u.cap.geometry.attributes.position), cap = u.cap.clone(); cap.visible = true; cap.scale.setScalar(0.88); const zc = out < 0 ? box.min.z : box.max.z; cap.position.z += out * (g.capZ + 0.003) - zc * 0.88; spn.add(cap); if (u.capC) spn.remove(u.capC); u.capC = cap; }   // the model's own centre cap moves over
        spn.add(rim); u.rim = rim;
      } else if (u.capC) { spn.remove(u.capC); u.capC = null; }
    }
    this.dirt?.patch();
  }
  // bumpers are separate parts of the model: collect each with its grilles, lamps and plate, and show the crash beam and crush cans when it is off
  buildBumpers() {
    const body = this.parts.Body, inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert(); this.bumpers = {};
    const alu = new THREE.MeshStandardMaterial({ color: 0x9a9fa4, metalness: 0.85, roughness: 0.42 }), blk = new THREE.MeshStandardMaterial({ color: 0x131416, roughness: 0.85 }), foam = new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 1 });
    for (const [k, re, plate, x, dir] of [['F', /^(Paint11_|8_Meshestaillights|Meshesbumperf0|5_Meshesdoorr|L2_|L3_)/, 1, 2.13, 1], ['R', /^Paint10_/, null, -2.16, -1]]) {
      const g = new THREE.Group(), inner = new THREE.Group(), list = []; body.add(g); body.traverse(o => { if (o.isMesh && re.test(o.name)) list.push(o); }); if (plate !== null && this.plates && this.plates[plate]) list.push(this.plates[plate]);
      for (const o of list) g.attach(o);
      const add = (geo, m, px, py, pz, ry = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(px, py, pz); q.rotation.y = ry; q.receiveShadow = true; inner.add(q); };
      add(new THREE.BoxGeometry(0.05, 0.11, 0.86), alu, x, 0.46, 0); for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.05, 0.11, 0.36), alu, x - dir * 0.045, 0.46, s * 0.60, dir * s * 0.26); add(new THREE.BoxGeometry(0.16, 0.09, 0.09), alu, x - dir * 0.10, 0.46, s * 0.46); }
      add(new THREE.BoxGeometry(0.05, 0.07, 1.1), foam, x + dir * 0.045, 0.46, 0);
      if (dir > 0) { add(new THREE.BoxGeometry(0.04, 0.34, 1.02), blk, 1.98, 0.42, 0); for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(0.006, 0.006, 0.98), alu, 2.004, 0.28 + i * 0.036, 0); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 20), blk, 2.10, 0.36, s * 0.30); }
      else { add(new THREE.BoxGeometry(0.42, 0.20, 0.62), blk, -1.98, 0.36, 0.30); add(new THREE.CylinderGeometry(0.10, 0.10, 0.62, 24).rotateX(Math.PI / 2), alu, -1.98, 0.31, -0.36); }
      const hold = new THREE.Group(); hold.applyMatrix4(new THREE.Matrix4().copy(body.matrixWorld).invert().multiply(this.root.matrixWorld)); hold.add(inner); body.add(hold); inner.visible = false; this.bumpers[k] = { g, inner, on: true, parent: body };
    }
  }
  setBumper(k, on, fling = null) {
    const b = this.bumpers && this.bumpers[k]; if (!b || this.fixedBumpers || b.on === on) return; b.on = on; b.inner.visible = !on;
    if (on) { b.parent.add(b.g); b.g.position.set(0, 0, 0); b.g.rotation.set(0, 0, 0); b.g.visible = true; b.fly = null; }
    else if (fling) { this.root.parent.attach(b.g); b.fly = { v: new THREE.Vector3(fling.x, 2.2 + Math.random(), fling.z), w: new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2), t: 0, c: new THREE.Box3().setFromObject(b.g).getCenter(new THREE.Vector3()) }; }
    else b.g.visible = false;
  }
  kick(i, a) { const S = this.sus = this.sus || { h: 0, v: 0, hop: [0, 0, 0, 0] }; S.v += a * 0.55; S.hop[i] = Math.max(S.hop[i], 0.05 + a * 0.06); this.dp -= (i < 2 ? 1 : -1) * a * 0.16; this.dr += (i % 2 ? -1 : 1) * a * 0.22; }
  updateDebris(dt) {
    if (this.bumpers) for (const b of Object.values(this.bumpers)) { const f = b.fly; if (!f) continue; f.t += dt; if (f.t > 25) { b.g.visible = false; b.fly = null; continue; }
      if (f.c.y > 0.16 || f.v.y > 0) { f.v.y -= 9.81 * dt; } else { f.v.y = Math.abs(f.v.y) > 1 ? -f.v.y * 0.25 : 0; f.v.x *= Math.exp(-3 * dt); f.v.z *= Math.exp(-3 * dt); f.w.multiplyScalar(Math.exp(-4 * dt)); }
      const d = f.v.clone().multiplyScalar(dt), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(f.w.x * dt, f.w.y * dt, f.w.z * dt)); f.c.add(d); b.g.position.add(d).sub(f.c).applyQuaternion(q).add(f.c); b.g.quaternion.premultiply(q); }
  }
  // The model keeps the painted boot lid, its chrome strip, inner lamps and plate on the body while only the inner frame sits on the hinge:
  // hang all of them on the hinge so one lid opens, and line the boot behind it.
  joinTrunk() {
    const T = this.parts.Trunk, body = this.parts.Body; if (!T) return;
    this.root.updateMatrixWorld(true); this.lidParts = 0;
    const lid = []; body.traverse(o => { if (o.isMesh && /^(Paint12_|7_Meshesdoorrfok|B1_B1Mtl|L4_L4Mtl)/.test(o.name)) lid.push(o); });
    if (this.plates && this.plates[0]) lid.push(this.plates[0]);
    for (const o of lid) { T.attach(o); this.lidParts++; }
    const carpet = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 1, envMapIntensity: 0.3, side: THREE.DoubleSide }), trim = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.7 }), box = new THREE.Group();
    const panel = (w, h, x, y, z, rx, ry, m = carpet) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); q.rotation.set(rx, ry, 0); q.receiveShadow = true; box.add(q); };
    panel(0.80, 1.06, -2.06, 0.045, 0, -Math.PI / 2, 0);                                      // floor
    panel(1.06, 0.50, -1.68, 0.19, 0, 0, -Math.PI / 2);                                       // seat back
    panel(1.06, 0.16, -2.455, 0.02, 0, 0, Math.PI / 2);                                       // rear panel below the loading lip
    for (const s of [-1, 1]) panel(0.80, 0.50, -2.06, 0.19, s * 0.53, 0, s > 0 ? Math.PI : 0); // sides
    const solid = (w, h, d, x, y, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); box.add(q); };
    solid(0.05, 0.02, 1.08, -2.47, 0.105, 0, trim);                                            // sill trim
    solid(0.24, 0.12, 0.34, -1.84, 0.11, 0.32, new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.8 }));       // first-aid case
    solid(0.02, 0.05, 0.05, -1.965, 0.115, 0.32, new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.6 }));
    solid(0.10, 0.07, 0.42, -1.82, 0.085, -0.26, new THREE.MeshStandardMaterial({ color: 0xa11414, roughness: 0.55 }));     // warning triangle
    body.add(box); this.bootBox = box; box.visible = false;
    this.bootLamp = new THREE.PointLight(0xffe2b4, 0, 1.6, 1.8); this.bootLamp.position.set(-1.80, 0.42, 0); body.add(this.bootLamp); this.bootLamp.visible = false;
  }
  // live instrument cluster of the W210: green indicator arrows, high-beam / fog / lights / ESP / ABS / brake lamps, fuel and coolant, digital odometer and selector position
  drawCluster(car, st) {
    this.clArrows.L.color.setHex(this.blinkOn && this.indLOn ? 0x23ff55 : 0x0d2413); this.clArrows.R.color.setHex(this.blinkOn && this.indROn ? 0x23ff55 : 0x0d2413);
    const lamp = (g, x, y, ic, col, on, k = 1) => { g.fillStyle = g.strokeStyle = on ? col : '#1a1e22'; g.lineWidth = 5 * k;
      if (ic === 'hi' || ic === 'lo' || ic === 'fog') { g.beginPath(); g.arc(x + 4 * k, y, 15 * k, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); for (let q = -1; q < 2; q++) { g.beginPath(); g.moveTo(x - 5 * k, y + q * 10 * k); g.lineTo(x - 27 * k, y + q * 10 * k + (ic === 'hi' ? 0 : 7 * k)); g.stroke(); } if (ic === 'fog') { g.beginPath(); g.moveTo(x - 17 * k, y - 16 * k); g.quadraticCurveTo(x - 9 * k, y, x - 18 * k, y + 21 * k); g.stroke(); } }
      else { g.font = `bold ${26 * k}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ic, x, y); } };
    const F = '"DIN Alternate", "Bahnschrift", "Arial Narrow", Arial, sans-serif', box = (g, x, y, w, h, c0, c1) => { const q = g.createLinearGradient(0, y - h / 2, 0, y + h / 2); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.strokeStyle = '#090a0b'; g.lineWidth = 7; g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y - h / 2, w, h, 14) : g.rect(x - w / 2, y - h / 2, w, h); g.stroke(); g.fill(); }, txt = (g, t, x, y, f, col = '#ffb45a', al = 'center') => { g.fillStyle = col; g.font = `600 ${f}px ${F}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, y); };
    const A = this.dialS, B = this.dialR, D = this.dialA, km = car.odo / 1000, g = A.g, h = B.g, d = D.g; g.drawImage(A.base, 0, 0); h.drawImage(B.base, 0, 0); d.drawImage(D.base, 0, 0);
    box(g, 384, 588, 372, 200, '#5a1a10', '#7c2415'); txt(g, st.engine ? 'CHECK ENGINE' : (km % 1000).toFixed(1).padStart(5, '0'), 384, 540, st.engine ? 40 : 56, st.engine ? '#ffd23a' : '#ffb45a'); g.fillStyle = 'rgba(255,170,90,0.35)'; g.fillRect(230, 586, 308, 3); txt(g, (187432 + km).toFixed(0), 384, 634, 56);
    const row = [[st.lights && !st.high, 'lo', '#33f06a'], [st.high, 'hi', '#4b8bff'], [st.fog, 'fog', '#33f06a']]; row.forEach(([on, ic, c], i) => on && lamp(g, 262 + i * 122, 214 + (i === 1 ? -4 : 14), ic, c, true, 1.35));
    const now = new Date(); box(h, 384, 622, 330, 96, '#4a210f', '#6a2f12'); txt(h, car.reverse ? 'R' : car.speed < 0.2 && !(st.thr > 0.05) ? 'P' : 'D', 268, 624, 74, '#ffd08a'); txt(h, `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`, 440, 624, 70);
    box(d, 384, 622, 330, 96, '#4a210f', '#6a2f12'); txt(d, `${st.temp > 0 ? '+' : ''}${(st.temp ?? 22).toFixed(1)}°C`, 384, 624, 68);
    if (car.absActive && car.speed > 1) lamp(h, 270, 330, 'ABS', '#ffb21a', true, 1.9); if (!car.esp || car.espActive || car.tcCut > 0.05) lamp(h, 498, 330, 'ESP', '#ffb21a', true, 1.9); if (st.hand) lamp(h, 384, 500, '(!)', '#ff3524', true, 2.0); if (st.engine) lamp(d, 384, 520, 'CHECK', '#ffb21a', true, 1.8);
    D.t.needsUpdate = true;
    A.t.needsUpdate = B.t.needsUpdate = true;
  }
  // soft ambient-occlusion shadow under the car so it sits on the road
  buildContactShadow() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); const img = g.createImageData(128, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 128; i++) { const u = Math.abs(i / 127 * 2 - 1), v = Math.abs(j / 255 * 2 - 1); const d = Math.max(0, 1 - Math.pow(Math.pow(u, 4) + Math.pow(v, 4), 0.25)); const a = Math.pow(d, 0.8) * 255; const k = (j * 128 + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 0; img.data[k + 3] = a; }
    g.putImageData(img, 0, 0);
    const gt = this.kind === 'gt3', B = this.meta && this.meta.box, sh = new THREE.Mesh(new THREE.PlaneGeometry(B ? B[2] + 0.12 : gt ? 2.45 : 2.3, B ? B[1] - B[0] + 0.25 : gt ? 5.05 : 5.2).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8 }));
    sh.position.y = 0.025; if (B) sh.position.x = (B[0] + B[1]) / 2; sh.renderOrder = 1; this.root.add(sh);
  }
  setEnvMap(tex) { const all = [this.paint, ...this.glassMats, ...this.metalMats]; for (const m of all) if (m && m.envMap !== tex) { m.envMap = tex; m.needsUpdate = true; } }

  update(car, dt, { lights = false, high = false, indL = false, indR = false, braking = false, night = false, fog = false } = {}, simT = 0) {
    const cy = Math.cos(car.yaw), sy = Math.sin(car.yaw);
    this.indLOn = indL; this.indROn = indR;
    const SP = this.spec, cgx = SP.cgx;
    this.root.position.set(car.x - cy * cgx, car.snowY || 0, -(car.y - sy * cgx)); this.root.rotation.y = car.yaw;
    if (dt > 0) {
      const wn = 2 * Math.PI * 1.5, z = 0.55, sub = 4, h = dt / sub;
      for (let k = 0; k < sub; k++) {
        const pt = -car.ax / G * (SP.pitchDeg * Math.PI / 180), rt = car.ay / G * (SP.rollDeg * Math.PI / 180);
        this.dp += (wn * wn * (pt - this.pitch) - 2 * z * wn * this.dp) * h; this.pitch += this.dp * h;
        this.dr += (wn * wn * (rt - this.roll) - 2 * z * wn * this.dr) * h; this.roll += this.dr * h;
      }
    }
    const P = this.parts;
    // kerb hits: the body rides up on its springs, the wheel itself hops
    if (dt > 0) { const S = this.sus = this.sus || { h: 0, v: 0, hop: [0, 0, 0, 0] }; const w2 = (2 * Math.PI * 1.7) ** 2; for (let k = 0; k < 4; k++) { const h = dt / 4; S.v += (-w2 * S.h - 7.0 * S.v) * h; S.h += S.v * h; } S.h = Math.max(-0.05, Math.min(0.12, S.h)); for (let i = 0; i < 4; i++) S.hop[i] *= Math.exp(-dt * 11); if (P.Body) { if (P.Body.userData.y0 === undefined) P.Body.userData.y0 = P.Body.position.y; if (this.air && !this.airHold) { const h = this.airH = this.air.step(dt, { kmh: car.speed * 3.6, engine: car.rpm > 200 }); this.airY = (h[0] + h[1] + h[2] + h[3]) / 4; this.airR = [((h[1] + h[3]) - (h[0] + h[2])) / 2 / -1.59, ((h[0] + h[1]) - (h[2] + h[3])) / 2 / 3.08]; } P.Body.position.y = P.Body.userData.y0 + S.h + (this.airY || 0) - (this.m5w ? 0.011 * (car.flat[0] + car.flat[1] + car.flat[2] + car.flat[3]) : 0); } ['FL', 'FR', 'RL', 'RR'].forEach((k, i) => { const w = P[`Wheel_${k}_steer`] || P[`Wheel_${k}_spin`]; if (!w) return; if (w.userData.y0 === undefined) w.userData.y0 = w.position.y; w.position.y = w.userData.y0 + S.hop[i] - (car.flat[i] ? (this.m5w ? SINK * car.flat[i] : 0.035) : 0) + (car.strut?.[i] >= 1 ? 0.045 : 0); }); }
    // torn strut: the wheel leans into the arch, the body sinks over it; loose joints give a slight wobble
    { const Q = car.strut || [0, 0, 0, 0], K = this.strK = this.strK || [0, 0, 0, 0], sh = Math.min(1, car.speed / 8); let rx = 0, rz = 0; ['FL', 'FR', 'RL', 'RR'].forEach((k, i) => { const on = Q[i] >= 1 ? 1 : 0; K[i] += (on - K[i]) * Math.min(1, dt * 9 || 1); const sd = i % 2 ? 1 : -1, w = P[`Wheel_${k}_steer`]; if (!w) return; const wob = on ? 0.03 * Math.sin(simT * 31 + i) * sh : Q[i] * 0.012 * Math.sin(simT * 24 + i) * sh; w.rotation.order = 'YXZ'; w.rotation.x = -sd * (0.23 * K[i] + wob); if (w.userData.z0 === undefined) { w.userData.z0 = w.position.z; w.userData.x0 = w.position.x; } const ak = this.airH ? Math.max(0, Math.min(1, -this.airH[i] / 0.085)) : 0; if (this.air) w.rotation.x -= sd * 0.070 * ak; w.position.z = w.userData.z0 - sd * (0.02 * K[i] + (this.air ? 0.010 + 0.040 * ak : 0));   /* the arm of an empty air strut pulls the wheel inwards and leans it: the tyre goes up inside the wing, not through it */ w.position.x = w.userData.x0 - (i < 2 ? 0.035 : -0.01) * K[i]; this.strToe = this.strToe || [0, 0, 0, 0]; this.strToe[i] = -sd * 0.10 * K[i]; const fl = this.m5w ? car.flat[i] : 0; rx += sd * (0.034 * K[i] + 0.012 * fl); rz += (i < 2 ? -1 : 1) * (0.017 * K[i] + 0.007 * fl); }); this.strR = [rx, rz]; }
    if (P.Body) P.Body.rotation.set(this.roll + (this.strR?.[0] || 0) + (this.airR?.[0] || 0), 0, -this.pitch + (this.strR?.[1] || 0) + (this.airR?.[1] || 0));
    ['FL', 'FR', 'RL', 'RR'].forEach((k, i) => {
      const st = P[`Wheel_${k}_steer`], spn = P[`Wheel_${k}_spin`];
      if (st) st.rotation.y = (i < 2 ? car.steer * (this.airH ? 1 - 0.45 * Math.max(0, Math.min(1, -this.airH[i] / 0.085)) : 1) : 0) + (this.strToe?.[i] || 0);
      if (spn) spn.rotation.z = -(car.wang[i] % (Math.PI * 2));
    });
    if (this.m5w) bendTyres(this, car);
    if (P.Steer && this.steerQ0) { this._sq = this._sq || new THREE.Quaternion(); this._sq.setFromAxisAngle(this.steerAxisP, car.steer * SP.steerRatio); P.Steer.quaternion.copy(this._sq).multiply(this.steerQ0); }   // turn about the column (the pivot's own local y), not an Euler component
    if (this.clCtx) { const st = { lights, high, fog, hand: car.hand, thr: car.thr, temp: car.env && car.env.temp, engine: car.misfire > 0 || (this.dmg && this.dmg.state.front > 0.6) }, key = [this.blinkOn, indL, indR, lights, high, fog, car.hand, car.esp, car.espActive || car.tcCut > 0.05, car.absActive && car.speed > 1, car.reverse, car.speed < 0.2, st.temp, st.engine, Math.floor(car.odo / 100), Math.floor(Date.now() / 60000)].join(); if (key !== this.clKey) { this.clKey = key; this.drawCluster(car, st); } }
    if (this.dashCtx && (this.dashT = (this.dashT || 0) + dt) > 0.08) { this.dashT = 0; this.drawDash(car); }
    if (this.speedNeedle && dt > 0) {   // needles follow with a little lag like real air-cored gauges
      const kmh = Math.min(262, Math.abs(car.vx) * 3.6), rpm = Math.min(7.2, car.rpm / 1000);
      this.gaugeV += (kmh - this.gaugeV) * Math.min(1, dt * 6); this.gaugeR += (rpm - this.gaugeR) * Math.min(1, dt * 9);
      this.speedNeedle.rotation.z = (114 - 228 * this.gaugeV / 260) * Math.PI / 180; this.revNeedle.rotation.z = (120 - 240 * this.gaugeR / 7) * Math.PI / 180;
      this.engT = Math.min(87, (this.engT ?? 40) + dt * (0.25 + car.rpm / 6000)); this.fuelNeedle.rotation.z = (-124 + 98 * Math.max(0.05, 0.78 - car.odo / 500000)) * Math.PI / 180; this.tempNeedle.rotation.z = (124 - 98 * (this.engT - 40) / 120) * Math.PI / 180;
    }
    if (this.drawScreens && (this.scrT += dt) > (this.outside ? 0.5 : 0.066)) { this.drawScreens(this, car, { lights, high, fog, hand: car.hand, thr: car.thr, temp: car.env && car.env.temp, engine: car.misfire > 0 || (this.dmg && this.dmg.state.front > 0.6) }, this.scrT); this.scrT = 0; if (this.ambient) this.ambient.color.setHex(this.ambientHex || 0x2f86ff).multiplyScalar(night ? 1 : 0.35); }
    if (this.domeLamp) this.domeLamp.intensity = this.hoodA > 0.05 ? (night ? 0.9 : 0.15) : this.doorA > 0.05 ? 0.9 : night ? 0.10 : 0;
    this.dirt.night = night; this.dirt.update(car, dt, this.root);
    if (dt > 0 && car.misfire > 0) { const j = car.misfire * 0.0035 * Math.max(0.25, 1 - car.speed / 12); this.roll += (Math.random() - 0.5) * j; this.pitch += (Math.random() - 0.5) * j * 0.5; }   // the body shivers on an uneven idle
    if (dt > 0) this.updateDebris(dt);
    if (this.bumpers && !this.bumpers.F.on && !this.fogInLamp) fog = false;   // the fog lamps left with the bumper
    if (this.doors && car.speed > 2.5) this.doors = false;
    if (this.trunk && car.speed > 2.5) this.trunk = false; if (this.hood && car.speed > 2.5) this.hood = false;
    this.doorA += ((this.doors ? 1 : 0) - this.doorA) * Math.min(1, dt * 3.5);
    this.trunkA += ((this.trunk ? 1 : 0) - this.trunkA) * Math.min(1, dt * 2.5);
    const ease = x => x * x * (3 - 2 * x), da = ease(this.doorA) * 1.15, ta = ease(this.trunkA) * (this.lidAngle || (this.lidParts ? 1.25 : 0.9));
    if (this.bootBox) { this.bootBox.visible = this.trunkA > 0.01; if (this.bootLamp) this.bootLamp.intensity = this.trunkA > 0.05 ? 0.5 : 0; }
    if (P.Door_LF) P.Door_LF.rotation.y = -da; if (P.Door_LR) P.Door_LR.rotation.y = -da * 0.95;
    if (P.Door_RF) P.Door_RF.rotation.y = da; if (P.Door_RR) P.Door_RR.rotation.y = da * 0.95;
    if (P.Trunk) P.Trunk.rotation.z = -ta;
    if (P.Hood) { this.hoodA += ((this.hood ? 1 : 0) - this.hoodA) * Math.min(1, dt * 2.6); if (!this.hood && this.hoodA < 0.002) this.hoodA = 0; P.Hood.rotation.z = ease(this.hoodA) * this.hoodAngle; bayUpdate(this); }
    // lamps: intensities tuned so nothing blooms into a white blob (bloom threshold is ~3 by day, ~1.1 at night)
    const em = (arr, v) => arr.forEach(m => m.emissiveIntensity = v);
    const k = night ? 1 : 1.35;
    const hk = this.kind === 'gt3' ? 0.4 : this.kind === 'camry' ? 0.42 : this.meta ? 0.9 : 1;   // GT3 reflector texture is bright, the whole Camry lens glows: keep the lamps from blooming into blobs
    em(this.L.low, lights ? 2.4 * k * hk : (this.meta && !this.drlMats.length ? 0.9 * k : 0));   // cars without a separate DRL run the headlamp LEDs dimmed by day
    if (this.drlMats) em(this.drlMats, (lights ? 1.2 : 1.0) * k * (this.det?.drl || 1));
    if (this.plateMats) em(this.plateMats, lights ? 0.8 : 0);
    em(this.L.high, lights && high ? 2.8 * k : 0);
    const bk = this.meta ? 1.5 : 2.2;   // added cars: deep red LEDs, not blown out to orange
    em(this.L.tail, braking && !this.tailOwn ? bk * k : (lights ? 0.45 : 0));
    em(this.L.brake, braking ? bk * k : 0);
    em(this.L.rev, car.reverse ? 1.6 * k : 0);
    em(this.L.fog, fog ? 3.2 * k : 0);
    if (this.gaugeMats) { const gi = night ? (lights ? 1.1 : 0.9) : 0.18; this.gaugeMats.forEach((m, i) => m.emissiveIntensity = i % 2 ? gi * 1.6 : gi); }
    const blink = (simT % 0.8) < 0.42;
    em(this.L.indL, indL && blink ? 2.6 * k : 0); em(this.L.indR, indR && blink ? 2.6 * k : 0);
    this.blinkOn = (indL || indR) && blink;
    if (this.drl) for (const [side, act] of [['L', indL], ['R', indR]]) {   // AMG GT: the LED strip is the daytime light and turns amber to indicate
      const mt = this.drl[side]; if (!mt) continue;
      if (act) { mt.emissive.setHex(0xff8a12); mt.emissiveIntensity = blink ? 3.0 * k : 0; } else { mt.emissive.setHex(0xe8f0ff); mt.emissiveIntensity = lights ? 1.6 * k : 0.9; }
    }
    if (this.coneMat) this.coneMat.uniforms.uI.value = lights ? (night ? (high ? 0.05 : 0.032) : 0.0) : 0;   // faint haze only: bright shafts read as white stripes on the road
    if (this.beam) { this.beam.intensity = lights ? (high ? 90000 : 55000) : 0; this.beam.map = high ? beamHigh : beamLow; this.beam.castShadow = lights; }
    if (this.fogLight) {   // W210: brightness on the road is set directly, by day the pool of light stays visible but weaker
      this.beam.map = high ? wHigh.tex : wLow.tex; this.beam.intensity = lights ? (high ? wHigh.peak : wLow.peak) * (night ? (high ? 4.2 : 6) : 3.6) * (car.env && car.env.snow && night ? 0.38 : 1) * (this.dmg && this.dmg.state.front > 0.55 ? 0.5 : 1) * (car.misfire > 0 ? 1 - car.misfire * (0.35 + 0.15 * Math.random()) : 1) : 0;   // a hard frontal hit leaves one lamp
      this.fogLight.intensity = fog ? wFog.peak * (night ? 3.2 : 1.6) * (car.env && car.env.snow && night ? 0.4 : 1) : 0;
    }
    this.revLight.intensity = car.reverse && night ? 1.2 : 0;
    { const on = !!lights || !!fog; if (this.beam) { this.beam.visible = on; this.beam.castShadow = on; } if (this.fogLight) this.fogLight.visible = on; }   // a lamp that is off must not exist for the shaders: every pixel of the city would pay for it
    // tyre smoke from the contact patches: sliding speed = longitudinal slip speed + lateral sliding
    if (this.smoke && dt > 0) {
      for (let i = 0; i < 4; i++) {
        if (car.env.snow || car.env.aqua) {   // snow dust / water spray behind the wheels: from speed, wheelspin and loose depth
          const sp = car.speed, spin = Math.abs(car.w[i] * (i < 2 ? SP.rf : SP.rr) - car.vx), base = car.env.snow ? Math.min(30, sp * 1.1) + Math.min(60, spin * 7) + (car.depth[i] > 0.05 ? sp * 5 : 0) : sp > 9 ? (sp - 9) * 1.6 : 0;
          if (base > 2 && (sp > 1 || spin > 1)) { const wp = SP.wpos, wx = car.x + wp[i][0] * cy - wp[i][1] * sy, wy = car.y + wp[i][0] * sy + wp[i][1] * cy; this.smoke.emit(this.smokeKey * 4 + i, dt, Math.min(base * 0.45, 32), wx, -wy, (car.vx * cy - car.vy * sy) * 0.6, -(car.vx * sy + car.vy * cy) * 0.6); }
          continue;
        }
        if (car.surfaceMu[i] < 0.9 || car.env.id === 'ice') continue;
        const vl = Math.abs(car.w[i] * (i < 2 ? SP.rf : SP.rr) - car.vx);
        const vt = Math.abs(Math.tan(car.alpha[i])) * Math.max(Math.abs(car.vx), 0.5);
        const slide = Math.hypot(vl, vt);
        // only a tyre past its grip peak smokes (wheelspin, lock-up, drift) — normal cornering grip makes none
        const sn = Math.hypot(car.kap[i] / SP.slipPeak, Math.tan(car.alpha[i]) / Math.tan(SP.alphaPeak * Math.PI / 180));
        const rate = sn > 1.6 && slide > 1.5 ? Math.min(1, (sn - 1.6) / 1.2) * (slide - 1.0) * 22 * Math.min(1, car.fz[i] / 3000) : 0;
        if (rate > 0.5) {
          const wp = SP.wpos, wx = car.x + wp[i][0] * cy - wp[i][1] * sy, wy = car.y + wp[i][0] * sy + wp[i][1] * cy;
          const gvx = car.vx * cy - car.vy * sy, gvy = car.vx * sy + car.vy * cy;
          this.smoke.emit(this.smokeKey * 4 + i, dt, Math.min(rate * 0.55, 50), wx, -wy, gvx, -gvy);
        }
      }
    }
  }
  remove(scene) { scene.remove(this.root); for (const s of this.lite?.sw || []) { s.full.dispose(); s.lite.dispose(); } if (this.bumpers) for (const b of Object.values(this.bumpers)) if (b.fly) scene.remove(b.g);
    // give the memory of the video card back: every restart and every car change used to leave the old car in it
    for (const m of this.shells || []) SHELLS.delete(m); this.root.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'aoMap']) if (m[k]?.isCanvasTexture || m[k]?.isDataTexture) m[k].dispose(); });
  }
}
export { WPOS };
