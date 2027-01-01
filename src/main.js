import { SeatCam } from './seat.js';
import { RIMS_M5, RIMS_S500 } from './m5.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Car, G, SPECS, stockTune, applyMods } from './physics.js';
import { MAPS } from './tracks.js';
import { EngineAudio } from './audio.js';
import { CarVisual, paintsOf } from './carvisual.js';
import { attachBay, hoodView } from './hood.js';
import { META } from './carmeta.js';
import { DETAIL } from './detail.js';
import { hasCabin } from './cabin.js';
import { RIMS } from './rims.js';
import { stats } from './stats.js';
import { WIPER } from './windscreen.js';
import { initAdmin } from './admin.js';
import { WashMode, TOOLS } from './wash.js';
import { Traffic } from './traffic.js';
import { installMultiDraw, SunShadow } from './batch.js';
import { Weather, WEATHER, ORDER, SEASONS, seasonize } from './weather.js';
import { Net, SEND_HZ } from './net.js';
import { Smoke } from './smoke.js';
import { ExhaustFx } from './exhaustfx.js';
import { Bot } from './bot.js';
import { LOD, setLite, prepLite } from './lod.js';
const liteErr = () => gfx.q === 'low' ? 0.0022 : 0.0014;
import { Graphics, QUALITY, cloudDome } from './gfx.js';
import { UPSCALE } from './upscale.js';
import { AstanaTrack } from './astana/city.js';
import { LM, TOUR } from './astana/geo.js';
// every file carries the number of its contents, so a browser never mixes an old one with the new game (only on the site: other hosts may not take a query)
const SITE = /\.github\.io$/.test(location.hostname), fileUrl = f => SITE && __FILES__[f] ? `${f}?v=${__FILES__[f]}` : f;
{ const show = () => { const c = document.getElementById('ccredit'); if (!c || document.getElementById('gver')) return; const d = document.createElement('div'); d.id = 'gver'; d.className = 'credit'; d.textContent = `Версия ${__DAY__} · ${__VER__}`; c.after(d); }; if (document.readyState === 'loading') addEventListener('DOMContentLoaded', show); else show();
  // an old page that was kept by the browser notices that a newer one is out and opens it, once
  if (SITE) fetch('index.html?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(t => { const v = (t.match(/game\.js\?v=([0-9a-f]+)/) || [])[1]; let was = null; try { was = sessionStorage.getItem('upd'); } catch (e) { return; } if (!v || v === __VER__ || was === v) return; sessionStorage.setItem('upd', v); const u = new URL(location.href); u.searchParams.set('v', v); location.replace(u); }).catch(() => {}); }
MAPS.astana = AstanaTrack;

const $ = id => document.getElementById(id);
const errors = [];
window.addEventListener('error', e => { errors.push(String(e.message)); showError(e.message); });
window.addEventListener('unhandledrejection', e => { errors.push(String(e.reason)); showError(e.reason); });
function showError(m) { const el = $('err'); if (el) { el.textContent = 'Ошибка: ' + m; el.hidden = false; } }
const store = { get(k, d) { try { const v = localStorage.getItem('w210_' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('w210_' + k, JSON.stringify(v)); } catch {} } };

// ---------- renderer / scene ----------
// an opaque canvas: the browser does not have to blend it with the page behind it on every refresh
const glCtx = $('c').getContext('webgl2', { alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: 'default' });
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), context: glCtx || undefined, antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0));
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;   // shadows are drawn once per frame, not again for every mirror and reflection view
 renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = envTex;
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 3000);
renderer.info.autoReset = false; installMultiDraw(renderer); renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
// first launch picks quality from the device: phones and tablets get the light 'Телефон' preset (or 'Средняя' on strong ones)
const autoQuality = () => {
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1, small = Math.min(screen.width, screen.height) < 820;
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  if (touch && small) return /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? (devicePixelRatio >= 3 ? 'medium' : 'low') : cores >= 8 && mem >= 6 ? 'medium' : 'low';   // iPhones do not tell their memory; those with a 3x screen are strong enough
  if (touch || cores <= 4) return 'medium';
  // a graphics chip built into an ordinary laptop processor gets the middle preset
  try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); if (/intel|uhd|iris|mali|adreno|powervr|radeon\(tm\) graphics|vega|swiftshader|llvmpipe|basic render/i.test(n) && !/arc|rx |radeon pro/i.test(n)) return 'medium'; } catch (e) { /* not told */ }
  return 'high';
};
const gfx = new Graphics(renderer, scene, camera, QUALITY[store.get('quality', '')] ? store.get('quality', '') : autoQuality());
const PACE = { cap: store.get('fps', 60) === 30 ? 30 : 60, hz: 60, k: 0, prev: 0, s: [], drawn: 0 };
gfx.eco = store.get('fps', 60) === 30; gfx.up = store.get('up', '') in UPSCALE ? store.get('up', '') : gfx.q === 'low' ? 'quality' : 'live'; scene.add(gfx.sky); let dayEnv = gfx.bakeEnv();
const cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const cubeCam = new THREE.CubeCamera(0.5, 1800, cubeRT); scene.add(cubeCam); let cubeN = 0, cubeFace = 0, cubeIdle = 0, cubeDone = false;
// live reflections of the street on the paint, glass and chrome (high / ultra): a cube map around the player's car, refreshed every few frames
// live rear view for the mirrors, rendered only from the driver's seat (small target, every 3rd frame, short draw distance)
const rearRT = new THREE.WebGLRenderTarget(320, 160, { type: THREE.HalfFloatType });
const rearCam = new THREE.PerspectiveCamera(46, 2, 0.5, 260); let rearFrame = 0;
function updateMirrors() {
  if (!GAME.player) return;
  const vis = GAME.player.vis, live = GAME.cam === 3 && !gfx.fallback;
  vis.setMirrorView(live ? rearRT.texture : null);
  if (!live || (rearFrame++ % (gfx.q === 'low' ? 6 : 3))) return;
  vis.root.updateMatrixWorld(true);
  rearCam.position.set(-0.4, 1.22, 0).applyMatrix4(vis.root.matrixWorld);
  rearCam.lookAt(new THREE.Vector3(-30, 0.9, 0).applyMatrix4(vis.root.matrixWorld));
  const show = hideCar(vis);
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rearRT); renderer.render(scene, rearCam); renderer.setRenderTarget(prev); show();
}
function updateReflections(car) {
  if (gfx.q === 'medium' || gfx.q === 'low') { GAME.player.vis.setEnvMap(null); return; }
  // one side of the cube at a time, so the six extra views never land in a single frame; standing still it is refreshed about once in two seconds
  const step = gfx.q === 'ultra' ? 1 : 2, k = cubeN++; if (k > 0 && k % step) return;
  if (cubeFace === 0 && cubeDone) { const moved = Math.hypot(car.x - cubeCam.position.x, -car.y - cubeCam.position.z) > 0.4; if (!moved && ++cubeIdle < 60) return; cubeIdle = 0; }
  const vis = GAME.player.vis, show = hideCar(vis); const ss = gfx.sky.scale.x; gfx.sky.scale.setScalar(1600); smoke.points.visible = false;   // smoke right at the cube camera would turn the whole reflection white
  if (!cubeDone) { cubeCam.position.set(car.x, 0.9, -car.y); cubeCam.update(renderer, scene); cubeDone = true; cubeFace = 0; }
  else {
    if (cubeFace === 0) { cubeCam.position.set(car.x, 0.9, -car.y); cubeCam.updateMatrixWorld(true); }
    const prev = renderer.getRenderTarget(), T = cubeRT.texture; T.generateMipmaps = cubeFace === 5; renderer.setRenderTarget(cubeRT, cubeFace); renderer.render(scene, cubeCam.children[cubeFace]); renderer.setRenderTarget(prev); T.generateMipmaps = true;
    if (++cubeFace === 6) { cubeFace = 0; T.needsPMREMUpdate = true; }
  }
  gfx.sky.scale.setScalar(ss); show(); smoke.points.visible = true; vis.setEnvMap(cubeRT.texture);
}
const clouds = cloudDome(1, renderer); clouds.material.uniforms.uSun.value.copy(gfx.sunDir); scene.add(clouds);
gfx.onFallback = () => { applyShadowQuality(); resize(); toast('Графика упрощена для этого телефона'); buildMenu?.(); };
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x4d5a3a, 1.1);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(hemi, sun, sun.target);
// one small lamp for the whole game (boot, cabin, engine bay, reversing light, wash bay): it goes where it is needed, so the number of lights in the shaders never changes
const lamp = new THREE.PointLight(0xffffff, 0, 3, 1.8); scene.add(lamp);
function workLamp(vis, car) {
  const w = GAME.track.washSt, W = w && Math.hypot(w.x - car.x, w.y - car.y) < 16 ? w.light : null; let L = W;
  if (!L) for (const q of [vis.bootLamp, vis.domeLamp, vis.revLight]) if (q && q.intensity > (L ? L.intensity : 0)) L = q;
  if (!L) { lamp.intensity = 0; return; } lamp.color.copy(L.color); lamp.intensity = L.intensity; lamp.distance = L.distance; lamp.decay = L.decay; L.updateWorldMatrix(true, false); lamp.position.setFromMatrixPosition(L.matrixWorld);
}
// the car hides from its own mirrors and reflections, its headlights stay: a different set of lights would mean another copy of every shader
// soft dark patch right under a car: without it the car seems to float, above all on phones, where there are no real shadows
const blobTex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'), d = g.createImageData(128, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) { const u = Math.max(0, Math.abs(x - 63.5) / 64 - 0.62) / 0.38, v = Math.max(0, Math.abs(y - 31.5) / 32 - 0.42) / 0.58, r = Math.min(1, Math.hypot(u, v)), k = 1 - r * r * (3 - 2 * r); d.data[(y * 128 + x) * 4 + 3] = 255 * k; } g.putImageData(d, 0, 0); return new THREE.CanvasTexture(c); })();
const blobG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobM = new THREE.MeshBasicMaterial({ map: blobTex, color: 0, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });
function addBlob(vis) { const b = vis.meta ? vis.meta.box : [-2.4, 2.4], m = new THREE.Mesh(blobG, blobM); m.scale.set(b[1] - b[0] + 0.5, 1, 2.35); m.position.set((b[0] + b[1]) / 2, 0.075, 0); m.renderOrder = 1; m.name = 'blob'; m.raycast = () => {}; vis.root.add(m); }
function hideCar(vis) { const h = []; for (const c of vis.root.children) if (!c.isLight && c.visible) { h.push(c); c.visible = false; } return () => { for (const c of h) c.visible = true; }; }
const sunShade = new SunShadow(renderer, sun, scene); sunShade.city = () => GAME.track && GAME.track.group;
function applyShadowQuality() { const Q = gfx.Q; sun.castShadow = Q.shadow > 0; if (!Q.shadow) return; sun.shadow.mapSize.set(Q.shadow, Q.shadow); Object.assign(sun.shadow.camera, { left: -Q.shadowBox, right: Q.shadowBox, top: Q.shadowBox, bottom: -Q.shadowBox, near: 1, far: 400 }); sun.shadow.camera.updateProjectionMatrix(); sunShade.drop(); }
applyShadowQuality();
function grassTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#6f8150'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(60,80,40,0.35)' : 'rgba(140,150,90,0.25)'; g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(160, 160); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; scene.add(ground);
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() } },
  vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vp; void main(){ float h = clamp(vp.y*1.6+0.08,0.0,1.0); gl_FragColor = vec4(mix(bot,top,h),1.0);}' });
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), skyMat); scene.add(sky);
const starGeo = new THREE.BufferGeometry(); { const a = []; for (let i = 0; i < 1500; i++) { const y = Math.random(), th = Math.random() * 6.283, r = Math.sqrt(1 - y * y); a.push(Math.cos(th) * r * 1400, y * 1400 + 20, Math.sin(th) * r * 1400); } starGeo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); }
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })); scene.add(stars);
scene.fog = new THREE.Fog(0xb9d3ea, 150, 1300);
const smoke = new Smoke(scene, 1100);

// ---------- skid marks ----------
const SKID_N = 2000;
const skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x15161a, transparent: true, opacity: 0.38, depthWrite: false }), SKID_N);
skids.frustumCulled = false; scene.add(skids);
const cakeC = new THREE.Color(0xdfe6ee); const weather = new Weather(scene, renderer);
const washM = new WashMode(scene, renderer.domElement, (m, s) => {
  $('washtools').innerHTML = TOOLS.map(([k, n], i) => `<button class="chip${m.tool === k ? ' sel' : ''}" data-tool="${k}">${i + 1}. ${n}</button>`).join('');
  $('washtools').querySelectorAll('[data-tool]').forEach(b => b.onpointerdown = e => { e.preventDefault(); m.tool = b.dataset.tool; m.render(); });
  const bar = (n, v, c) => `<div class="wbar"><span>${n}</span><i><b style="width:${Math.round(v * 100)}%;background:${c}"></b></i><em>${Math.round(v * 100)}%</em></div>`;
  $('washbars').innerHTML = bar('Грязь', Math.min(1, s.dirt), '#b0855a') + bar('Пена', Math.min(1, s.foam * 1.4), '#e9f1fa') + bar('Воск', Math.min(1, s.wax * 1.25), '#ffd257') + bar('Вода', s.wet, '#62b5ff');
  $('washtip').textContent = s.dirt > 0.05 && s.foam < 0.35 && m.tool === 'foam' ? 'Запень всю машину: зажми мышку и веди по кузову' : s.foam > 0.08 && m.tool === 'foam' ? 'Пены хватит? Бери воду и смывай' : m.tool === 'water' && s.foam > 0.05 ? 'Смывай пену сверху вниз' : m.tool === 'wax' && s.dirt > 0.06 ? 'Воск ложится только на чистое: сначала домой' : m.tool === 'wax' ? 'Воск даёт блеск, и грязь потом липнет слабее' : s.wet > 0.15 ? 'Осталось высушить' : 'Правая кнопка мыши или A/D: крутить камеру';
});
function washEnter() { const P = GAME.player, st = GAME.track.washSt; if (!st || washM.on) return; if (st.bayOf(P.car) < 0) { const c = Math.cos(st.yaw), s = Math.sin(st.yaw); P.car.reset(st.x + c * 0.1, st.y + s * 0.1, st.yaw); } P.vis.doors = P.vis.trunk = false; P.vis.dirt.player = true; washM.enter(P.vis); document.body.classList.add('washing'); $('washgo').hidden = true; }
function washExit() { const s = washM.exit(); document.body.classList.remove('washing'); audio.spray(null); GAME.washSkip = true; toast(s.dirt < 0.03 ? (s.wax > 0.4 ? 'Блестит! Чистая и под воском' : 'Чистая') : 'Готово, но грязь ещё осталась'); }
const clearSkids = () => { const m = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < SKID_N; i++) skids.setMatrixAt(i, m); skids.instanceMatrix.needsUpdate = true; };
clearSkids(); let skidI = 0;

// ---------- game state ----------
const MODES = {
  astana: [['free', 'Свободная езда по городу'], ['tour', 'Экскурсия: 8 мест на время']],
  endless: [['free', 'Свободная езда']],
  circuit: [['free', 'Свободно, время круга'], ['race', 'Гонка с ботом · 3 круга'], ['drift', 'Дрифт на очки']],
  drag: [['solo', 'Заезд на время'], ['race', 'Против бота']],
  lot: [['free', 'Свободно'], ['drift', 'Дрифт на очки']],
};
// ---------- garage ----------
// ---------- cars ----------
const CARS = {
  w210: { spec: SPECS.w210, file: 'car-model.js', glb: 'car.glb', glob: '__CAR_GLB', name: 'E55 AMG W210', sub: 'седан · 354 л.с. · АКПП',
    title: 'Mercedes-Benz E55 AMG W210', desc: 'M113 V8 · 354 л.с. · 1710 кг. Физика сверена с замерами Car and Driver и Road &amp; Track.',
    credit: '3D-модель: «1998 Mercedes-Benz E55 AMG W210», Romanov_13 (Sketchfab), CC BY 4.0' },
  gt3: { spec: SPECS.gt3, file: 'car-gt3.js', glb: 'car_gt3.glb', glob: '__CAR_GT3', name: 'AMG GT3 Evo', sub: 'Red Bull · 550 л.с. · слики',
    title: 'Mercedes-AMG GT3 Evo · Red Bull', desc: 'M159 6.2 V8 · 550 л.с. · 1285 кг · секвентальная 6-ступ. · слики и прижимная сила. 0–100 за 3,0 с, около 290 км/ч — по данным Mercedes-AMG Customer Racing.',
    credit: '3D-модель: «Mercedes-AMG GT3 Red Bull Racing», VTX (Sketchfab), CC BY-NC-SA 4.0 (некоммерческое использование, изменена для игры)' },
  huracan: { spec: SPECS.huracan, file: 'car-huracan.js', glb: 'car_huracan.glb', glob: '__CAR_HURACAN', name: 'Huracán EVO Spyder', sub: 'V10 · 640 л.с. · полный привод',
    title: 'Lamborghini Huracán EVO Spyder', desc: '5.2 V10 без турбин · 640 л.с. · 600 Нм · робот 7 DCT · полный привод · 0–100 за 3,1 с, 325 км/ч — по данным Lamborghini.',
    credit: '3D-модель: «lamborghini huracan lp 640-4 evo spyder», amogusstrikesback2 (Sketchfab), CC BY 4.0 (изменена для игры)' },
  maybach: { spec: SPECS.maybach, file: 'car-maybach.js', glb: 'car_maybach.glb', glob: '__CAR_MAYBACH', name: 'Maybach S 580', sub: 'V8 битурбо · 503 л.с. · 4MATIC',
    title: 'Mercedes-Maybach S 580 4MATIC (Z223)', desc: '4.0 V8 битурбо · 503 л.с. · 700 Нм · 9G-TRONIC · 4MATIC · 2,4 т · 0–100 за 4,8 с, 250 км/ч (ограничено) — по данным Mercedes-Benz.',
    credit: '3D-модель: «Mercedes-Benz Maybach 2022», Mpgs Studios (Sketchfab), CC BY 4.0 (изменена для игры)' },
  lc300: { spec: SPECS.lc300, file: 'car-lc300.js', glb: 'car_lc300.glb', glob: '__CAR_LC300', name: 'Land Cruiser 300', sub: 'VX.R · V6 3.5 TT · 415 л.с. · 4WD',
    title: 'Toyota Land Cruiser 300 VX.R', desc: '3.5 V6 твин-турбо · 415 л.с. · 650 Нм · АКПП 10 · постоянный полный привод · 2,6 т · 0–100 за 6,7 с — по данным Toyota.',
    credit: '3D-модель: «2022 Toyota Land Cruiser 300 VX.R», Ddiaz Design (Sketchfab), CC BY-NC-SA 4.0 (некоммерческое использование, изменена для игры)' },
  camry: { spec: SPECS.camry, file: 'car-camry.js', glb: 'car_camry.glb', glob: '__CAR_CAMRY', name: 'Camry V80', sub: '2.5 · 204 л.с. · АКПП 8',
    title: 'Toyota Camry XV80 2.5', desc: 'A25A 2.5 · 204 л.с. · 250 Нм · АКПП 8 · передний привод · 0–100 за 8,9 с, 210 км/ч — по данным Toyota для рынка СНГ.',
    credit: '3D-модель: «toyota camry v80», s122 (Sketchfab), CC BY 4.0 (изменена для игры)' },
  x7: { spec: SPECS.x7, file: 'car-x7.js', glb: 'car_x7.glb', glob: '__CAR_X7', name: 'BMW X7 M60i', sub: 'V8 битурбо · 530 л.с. · xDrive',
    title: 'BMW X7 M60i xDrive (G07)', desc: '4.4 V8 твин-турбо · 530 л.с. · 750 Нм · Steptronic 8 · полный привод xDrive · 2,6 т · 0–100 за 4,7 с, 250 км/ч (ограничено) — по данным BMW.',
    credit: '3D-модель: «BMW X7», GT Cars: Hyperspeed (Sketchfab), CC BY 4.0 (изменена для игры)' },
  w220: { spec: SPECS.w220, file: 'car-w220.js', glb: 'car_w220.glb', glob: '__CAR_W220', name: 'Mercedes S 500 W220', sub: 'V8 5.0 M113 · 306 л.с. · пневма',
    title: 'Mercedes-Benz S 500 L (W220)', desc: '5.0 V8 M113 · 306 л.с. · 460 Нм · 5-ступенчатый автомат · задний привод · пневмоподвеска. 0–100 за 6,4 с, 250 км/ч (ограничено).',
    credit: '3D-модель: «Mercedes-Benz S-Class 1979-2005», Mercedesiarz_2025 (Sketchfab), CC BY 4.0, изменена для игры' },
  m5e39: { spec: SPECS.m5e39, file: 'car-m5e39.js', glb: 'car_m5e39.glb', glob: '__CAR_M5E39', name: 'BMW M5 E39', sub: 'V8 4.9 · 400 л.с. · механика 6',
    title: 'BMW M5 (E39)', desc: '4.9 V8 S62 · 400 л.с. · 500 Нм · механика 6 · задний привод с блокировкой · 1,8 т · 0–100 за 5,3 с, 250 км/ч (ограничено). Физика сверена с замерами: 0–60 миль/ч 4,8 с, четверть мили 13,3 с.',
    credit: '3D-модель: «2003 BMW M5 E39», OUTPISTON (Sketchfab), CC BY-NC-SA 4.0 (некоммерческое использование, изменена для игры)' },
  tucson: { spec: SPECS.tucson, file: 'car-tucson.js', glb: 'car_tucson.glb', glob: '__CAR_TUCSON', name: 'Tucson L 270T', sub: '1.5 T-GDi · 200 л.с. · DCT 7',
    title: 'Hyundai Tucson L 270T (NX4)', desc: 'Smartstream 1.5 T-GDi · 200 л.с. · 253 Нм · робот 7 DCT · передний привод · 0–100 около 8,9 с, около 200 км/ч.',
    credit: '3D-модель: «2022 Hyundai Tucson L 270T», Ddiaz Design (Sketchfab), CC BY-NC-SA 4.0 (некоммерческое использование, изменена для игры)' },
};
for (const [id, mt] of Object.entries(META)) if (SPECS[id]) SPECS[id].cgx = mt.cgx;   // CG offset from the model origin, measured in the Blender rig
// ---------- garage ----------
   // the W220 body is only in the private build until its model licence is settled
const loadRim = id => id === 'w220' ? store.get('rim_w220', 'star5') : store.get('rim', 'stock');   // the S 500 stands on its AMG wheels until another set is picked
const rimsOf = id => id === 'w210' ? RIMS : id === 'm5e39' ? RIMS_M5 : id === 'w220' ? RIMS_S500 : null;
const PRESETS_BY_CAR = {
  w210: {
    drift: { power: 1.35, final: 3.27, lsd: 0.85, lock: 55, gripF: 1.05, gripR: 0.86, rollF: 0.66, hand: 2.2, espOff: true },
    grip: { power: 1.2, final: 3.07, lsd: 0.4, lock: 34, gripF: 1.12, gripR: 1.12, rollF: 0.55, hand: 1.0, espOff: false },
    drag: { power: 1.6, final: 3.07, lsd: 0.7, lock: 31, gripF: 1.0, gripR: 1.18, rollF: 0.58, hand: 1.0, espOff: false },
  },
  gt3: {   // slicks have so much grip that a drift set-up needs harder rear compounds and a long-lock kit
    drift: { power: 1.15, final: 3.6, lsd: 0.9, lock: 52, gripF: 1.0, gripR: 0.6, rollF: 0.64, hand: 2.2, espOff: true },
    grip: { power: 1.0, final: 3.2, lsd: 0.5, lock: 26, gripF: 1.05, gripR: 1.05, rollF: 0.53, hand: 1.0, espOff: false },
    drag: { power: 1.25, final: 3.45, lsd: 0.7, lock: 26, gripF: 1.0, gripR: 1.15, rollF: 0.55, hand: 1.0, espOff: false },
  },
  huracan: {   // AWD: a drift set-up locks the rear, softens rear grip and adds lock
    drift: { power: 1.2, final: 4.0, lsd: 0.9, lock: 50, gripF: 1.05, gripR: 0.74, rollF: 0.64, hand: 2.2, espOff: true },
    grip: { power: 1.0, final: 3.84, lsd: 0.35, lock: 28, gripF: 1.1, gripR: 1.1, rollF: 0.55, hand: 1.0, espOff: false },
    drag: { power: 1.3, final: 4.1, lsd: 0.7, lock: 28, gripF: 1.0, gripR: 1.15, rollF: 0.56, hand: 1.0, espOff: false },
  },
  maybach: {
    drift: { power: 1.3, final: 3.2, lsd: 0.85, lock: 52, gripF: 1.05, gripR: 0.72, rollF: 0.66, hand: 2.2, espOff: true },
    grip: { power: 1.15, final: 2.8, lsd: 0.4, lock: 36, gripF: 1.1, gripR: 1.1, rollF: 0.56, hand: 1.0, espOff: false },
    drag: { power: 1.5, final: 3.1, lsd: 0.7, lock: 36, gripF: 1.0, gripR: 1.15, rollF: 0.58, hand: 1.0, espOff: false },
  },
  lc300: {
    drift: { power: 1.3, final: 3.6, lsd: 0.8, lock: 48, gripF: 1.05, gripR: 0.7, rollF: 0.64, hand: 2.2, espOff: true },
    grip: { power: 1.1, final: 3.31, lsd: 0.4, lock: 36, gripF: 1.08, gripR: 1.08, rollF: 0.58, hand: 1.0, espOff: false },
    drag: { power: 1.4, final: 3.7, lsd: 0.7, lock: 36, gripF: 1.0, gripR: 1.12, rollF: 0.58, hand: 1.0, espOff: false },
  },
  x7: {
    drift: { power: 1.3, final: 3.5, lsd: 0.85, lock: 50, gripF: 1.05, gripR: 0.72, rollF: 0.66, hand: 2.2, espOff: true },
    grip: { power: 1.1, final: 3.15, lsd: 0.4, lock: 36, gripF: 1.08, gripR: 1.08, rollF: 0.58, hand: 1.0, espOff: false },
    drag: { power: 1.4, final: 3.5, lsd: 0.7, lock: 36, gripF: 1.0, gripR: 1.12, rollF: 0.58, hand: 1.0, espOff: false },
  },
  camry: {     // front drive: drifts are handbrake-and-lift slides, so the rear tyres go hard
    drift: { power: 1.3, final: 3.3, lsd: 0.5, lock: 50, gripF: 1.1, gripR: 0.62, rollF: 0.5, hand: 2.5, espOff: true },
    grip: { power: 1.1, final: 3.1, lsd: 0.3, lock: 36, gripF: 1.1, gripR: 1.1, rollF: 0.6, hand: 1.0, espOff: false },
    drag: { power: 1.5, final: 3.4, lsd: 0.6, lock: 36, gripF: 1.15, gripR: 1.0, rollF: 0.6, hand: 1.0, espOff: false },
  },
  w220: {
    drift: { power: 1.4, final: 3.27, lsd: 0.85, lock: 52, gripF: 1.05, gripR: 0.84, rollF: 0.65, hand: 2.2, espOff: true },
    grip: { power: 1.15, final: 2.82, lsd: 0.3, lock: 36, gripF: 1.12, gripR: 1.12, rollF: 0.55, hand: 1.0, espOff: false },
    drag: { power: 1.6, final: 3.07, lsd: 0.6, lock: 34, gripF: 1.0, gripR: 1.18, rollF: 0.57, hand: 1.0, espOff: false },
  },
  m5e39: {
    drift: { power: 1.2, final: 3.62, lsd: 0.85, lock: 55, gripF: 1.05, gripR: 0.86, rollF: 0.65, hand: 2.2, espOff: true },
    grip: { power: 1.1, final: 3.15, lsd: 0.4, lock: 34, gripF: 1.12, gripR: 1.12, rollF: 0.55, hand: 1.0, espOff: false },
    drag: { power: 1.5, final: 3.45, lsd: 0.7, lock: 32, gripF: 1.0, gripR: 1.18, rollF: 0.57, hand: 1.0, espOff: false },
  },
  tucson: {
    drift: { power: 1.3, final: 4.8, lsd: 0.5, lock: 50, gripF: 1.1, gripR: 0.62, rollF: 0.5, hand: 2.5, espOff: true },
    grip: { power: 1.1, final: 4.5, lsd: 0.3, lock: 36, gripF: 1.1, gripR: 1.1, rollF: 0.6, hand: 1.0, espOff: false },
    drag: { power: 1.5, final: 5.0, lsd: 0.6, lock: 36, gripF: 1.15, gripR: 1.0, rollF: 0.6, hand: 1.0, espOff: false },
  },
};
const tunePresets = id => { const P = PRESETS_BY_CAR[id]; return { stock: ['Сток', { ...stockTune(CARS[id].spec), espOff: false }], drift: ['Дрифт', P.drift], grip: ['Трек', P.grip], drag: ['Драг', P.drag] }; };
const tuneUI = sp => [
  ['power', 'Мощность (чип, впуск, выпуск)', 1.0, 1.6, 0.05, v => Math.round(sp.hp * v) + ' л.с.'],
  ['final', 'Главная пара (короче = резвее)', sp.final, +(sp.final * 1.45).toFixed(2), 0.05, v => v.toFixed(2)],
  ['lsd', 'Блокировка дифференциала', 0, 1, 0.05, v => v < 0.03 ? 'открытый' : v > 0.97 ? 'сварка' : Math.round(v * 100) + '%'],
  ['lock', 'Выворот колёс (дрифт-кит)', stockTune(sp).lock, 60, 1, v => v + '°'],
  ['gripF', 'Шины спереди', 0.8, 1.2, 0.02, v => Math.round(v * 100) + '%'],
  ['gripR', 'Шины сзади (меньше = легче занос)', 0.55, 1.2, 0.02, v => Math.round(v * 100) + '%'],
  ['rollF', 'Стабилизаторы: жёсткость перед / зад', 0.45, 0.72, 0.01, v => Math.round(v * 100) + ' / ' + Math.round(100 - v * 100)],
  ['hand', 'Гидроручник', 1, 2.5, 0.1, v => v.toFixed(1) + '×'],
];
const tuneKey = id => id === 'w210' ? 'tune' : 'tune_' + id, presetKey = id => id === 'w210' ? 'tune_preset' : 'tune_preset_' + id;
const loadTune = id => { const st = tunePresets(id).stock[1], t = store.get(tuneKey(id), null); return t ? { ...st, ...t } : { ...st }; };
const carId0 = CARS[store.get('car', 'w210')] ? store.get('car', 'w210') : 'w210';
const GAME = { trafficMode: store.get('traffic', 'normal'), season: SEASONS[store.get('season', 'summer')] ? store.get('season', 'summer') : 'summer', carId: carId0, tune: loadTune(carId0), tunePreset: store.get(presetKey(carId0), 'stock'), mapId: store.get('map', 'endless'), mode: store.get('mode', 'free'), paint: store.get('paint', 0), rim: loadRim(carId0), mods: { bumpF: true, bumpR: true, limiter: true, damage: true, weakBatt: false, ...store.get('mods210', {}) }, weather: store.get('weather', 'clear'), track: null, ents: [], player: null, started: false, paused: false, simT: 0,
  lights: false, high: false, ind: 0, hazard: false, night: false, wiper: 'auto', cam: 0, phase: 'idle', countT: 0, msgT: 0, autoPlayer: false };
if (!store.get('seen_astana', false)) { GAME.mapId = 'astana'; GAME.mode = 'free'; store.set('seen_astana', true); }
if (!MODES[GAME.mapId]) GAME.mapId = 'astana';
if (!MODES[GAME.mapId].some(m => m[0] === GAME.mode)) GAME.mode = MODES[GAME.mapId][0][0];
const input = { up: false, down: false, left: false, right: false, hand: false };
const forced = { on: false, thr: 0, brk: 0, steer: 0, hand: 0 };
const models = {}; let loaded = false;
const carSpec = () => CARS[GAME.carId].spec;
const audio = new EngineAudio();
// multiplayer state (see the multiplayer section below); ?peerhost=&peerport= points at a self-hosted signalling server
const qp = new URLSearchParams(location.search);
const net = new Net(qp.get('peerhost') ? { host: qp.get('peerhost'), port: +qp.get('peerport') || 9000, path: qp.get('peerpath') || '/', secure: false } : {});
const online = { on: store.get('online', 1) !== 0, busy: false, meet: 0, tries: 0, timer: 0 };
const mp = { seq: 0, session: null, remotes: new Map(), lastSend: 0, fins: new Map(), myFin: null, lastMe: '' };

function makeEnt(paintHex, isBot, beam) {
  const spec = carSpec();
  const car = new Car(spec);
  freeModels(GAME.carId);
  const vis = new CarVisual(scene, models[GAME.carId], { paint: paintHex, beam, smoke, spec });
  vis.smokeKey = GAME.ents.length; addBlob(vis);
  const e = { car, vis, isBot, ctl: { thr: 0, brk: 0, steer: 0, hand: 0 }, idx: 0, total: 0, prevS: null, lapT: 0, laps: [], best: null, finished: false, finishT: 0, steerCmd: 0, thr: 0, brk: 0, revHold: 0,
    drag: null, ai: null };
  GAME.ents.push(e); return e;
}

const TRAFFIC = { off: ['Нет', 0], normal: ['Обычный', 1], dense: ['Плотный', 1.9] };
function makeTraffic() {
  if (GAME.traffic) { GAME.traffic.dispose(); GAME.traffic = null; } const k = TRAFFIC[GAME.trafficMode] ? TRAFFIC[GAME.trafficMode][1] : 1;
  if (GAME.track.city && k && (!net.active || net.pub)) GAME.traffic = new Traffic(GAME.track, scene, Math.round((gfx.q === 'low' ? 16 : gfx.q === 'medium' ? 24 : 34) * k));   // everyone in a room would see different cars, so not in multiplayer
}
// kerb stones: a thump per wheel, speed lost to the climb, the wheel tugs at the steering; hard enough and the tyre goes
function tearStrut(e, i) { const c = e.car; if (c.strut[i] >= 1) return; if (e.vis.air) { if (e.vis.air.leak[i]) return; e.vis.air.leak[i] = 1; e.vis.kick?.(i, 2.2); GAME.shake = Math.max(GAME.shake || 0, 1.2); audio.strut(); toast(`Пробил ${['переднюю левую', 'переднюю правую', 'заднюю левую', 'заднюю правую'][i]} пневмостойку: угол садится. AIRMATIC, visit workshop. Почини в «Ремонт»`); return; } c.strut[i] = 1; e.vis.kick?.(i, 2.2); c.r += (i % 2 ? -1 : 1) * 0.25 * Math.min(1, c.speed / 12); GAME.shake = Math.max(GAME.shake || 0, 1.4); audio.strut(); navigator.vibrate?.([60, 40, 120]); toast(`Вырвало ${['переднюю левую', 'переднюю правую', 'заднюю левую', 'заднюю правую'][i]} стойку! Машину тянет, езжай тихо. Почини в «Ремонт»`); }
function kerbs(e, dt) {
  const tr = GAME.track, car = e.car, W = car.spec.wpos, co = Math.cos(car.yaw), si = Math.sin(car.yaw); if (!tr.kerbAt || dt <= 0) return; const K = e.kerb = e.kerb || [null, null, null, null], V = worldVel(car), stones = 0.13;
  for (let i = 0; i < 4; i++) {
    const rx = W[i][0] * co - W[i][1] * si, ry = W[i][0] * si + W[i][1] * co, k = tr.kerbAt(car.x + rx, car.y + ry), was = K[i]; K[i] = k; if (!k || !was || k.gap || was.gap) continue; const vx = V[0] - car.r * ry, vy = V[1] + car.r * rx, vn = vx * k.nx + vy * k.ny, a = Math.abs(vn);
    if (a < 1.3 && e.ctl.thr < 0.35 && ((vn > 0.05 && k.d > -0.10 && k.d < 0.05) || (vn < -0.05 && k.d > 0.2 && k.d < 0.36))) { const v = worldVel(car); setWorldVel(car, v[0] - k.nx * vn * 0.9, v[1] - k.ny * vn * 0.9); car.r *= 0.8; continue; }   // creeping up to it without throttle: the wheel just rests against the stone
    if ((was.d < stones) === (k.d < stones) || Math.abs(was.d - k.d) > 3) continue;
    const sev = Math.min(1, (a + 0.10 * Math.hypot(vx, vy)) / 9), v = worldVel(car), loss = Math.min(a, 0.10 + 0.035 * a + 0.0022 * a * a) * Math.sign(vn); setWorldVel(car, v[0] - k.nx * loss, v[1] - k.ny * loss); car.r += (rx * -k.ny * loss - ry * -k.nx * loss) * car.spec.m * 0.25 / car.spec.iz;
    e.vis.kick?.(i, 0.35 + 1.25 * sev); if (e.isBot) continue; if (i < 2) e.steerCmd += (Math.random() - 0.5) * 0.10 * sev; GAME.shake = Math.max(GAME.shake || 0, 0.25 + 0.75 * sev); audio.kerb(0.25 + 0.75 * sev); GAME.kerbN = (GAME.kerbN || 0) + 1; navigator.vibrate?.(Math.round(12 + 30 * sev));
    if (GAME.mods.damage && e.vis.dmg && a > 7.5) { e.vis.dmg.pull = Math.max(-0.035, Math.min(0.035, e.vis.dmg.pull + (i % 2 ? -1 : 1) * 0.004 * (i < 2 ? 1 : 0))); if (a > 11.5 && !car.flat[i]) { car.flat[i] = 1; toast('Пробил колесо о бордюр. Почини в «Ремонт»'); } }
    if (GAME.mods.damage && car.strut[i] < 1 && a > 6) {   // the blow goes into the strut: joints wear step by step, and now and then a fast hit tears it out at once
      const id = GAME.carId, tough = { lc300: 0.35, x7: 0.6, tucson: 0.8, w210: 0.9, camry: 1, m5e39: 0.95, w220: 0.8, maybach: 1, gt3: 1.5, huracan: 1.4 }[id] || 1; car.strut[i] = Math.min(0.95, car.strut[i] + (a - 5) * 0.035 * tough);
      const p = Math.min(0.6, Math.max(0, a - 9) * 0.05 * tough * (1 + car.strut[i])); if (GAME.forceStrut || Math.random() < p) tearStrut(e, i); else if (car.strut[i] > 0.45 && !GAME.susWarn) { GAME.susWarn = true; toast('Подвеска стучит: ещё пара бордюров, и вырвет стойку'); } }
  }
}
// what a wrecked nose does to the engine: the radiator goes first (white steam), then it overheats, loses power, knocks and smokes black
function engineHealth(dt) {
  const P = GAME.player, car = P.car, d = P.vis.dmg; if (!d || dt <= 0) return; const f = d.state.front, th = P.ctl.thr, run = 0.3 + 0.7 * th + car.rpm / 9000;
  GAME.heat = Math.max(0, Math.min(1, (GAME.heat || 0) + dt * (f > 0.5 ? (f - 0.42) * 0.050 * run : -0.02))); const direct = f > 0.72 ? (f - 0.72) * 1.5 : 0, cooked = Math.max(0, GAME.heat - 0.55) * 1.7, bad = Math.min(0.85, direct + cooked); if (bad > 0.15 && !GAME.engWarn) { GAME.engWarn = true; toast('Мотор пострадал: тяга падает, идёт чёрный дым'); } if (bad < 0.05) GAME.engWarn = false;
  car.engK = 1 - bad; GAME.engBad = bad; if (bad > 0.1) car.misfire = Math.max(car.misfire, Math.min(1, bad * 1.15));
  if (gfx.q === 'low' && Math.random() < 0.5) return; const co = Math.cos(car.yaw), s = Math.sin(car.yaw), v = worldVel(car), nose = P.vis.meta ? P.vis.meta.box[1] - 0.75 : 1.65, hx = car.x + co * nose, hy = car.y + s * nose, E = P.vis.det ? [P.vis.det.ex[0] - car.spec.cgx, -P.vis.det.ex[1]] : [-2.55, -0.42];
  if (f > 0.55 || GAME.heat > 0.3) smoke.emit(15, dt, 5 + 10 * Math.max(GAME.heat, f - 0.4), hx, -hy, v[0] * 0.9, -v[1] * 0.9, { y: 0.75, up: 0.5, dark: Math.min(0.92, bad * 1.4) });
  if (bad > 0.12) smoke.emit(16, dt, (5 + 34 * bad) * (0.35 + 0.65 * th), car.x + co * E[0] - s * E[1], -(car.y + s * E[0] + co * E[1]), v[0] * 0.6 - co * 2, -(v[1] * 0.6 - s * 2), { y: 0.1, dark: 0.75 + 0.25 * bad });
}
// glass and trim flying off in a hard hit
const shards = (() => { const N = 140, m = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.035), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0.4 }), N), L = []; m.frustumCulled = false; m.count = 0; let h = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), C = new THREE.Color(); return { m, burst(x, y, vx, vy, k) { if (!m.parent) scene.add(m); for (let i = 0; i < 8 + 34 * k; i++) { const s = { x, y, z: 0.4 + Math.random() * 0.5, vx: vx * 0.5 + (Math.random() - 0.5) * 6, vy: vy * 0.5 + (Math.random() - 0.5) * 6, vz: 1 + Math.random() * 3.5, r: Math.random() * 6, k: 0.5 + Math.random() * 1.6 }; L[h] = s; m.setColorAt(h, C.setHex([0xcfe3ea, 0xcfe3ea, 0x20242a, 0xe06a2a, 0xb9bec2][Math.floor(Math.random() * 5)])); h = (h + 1) % N; } m.count = L.length; m.instanceColor.needsUpdate = true; }, update(dt) { if (!L.length || dt <= 0) return; L.forEach((s, i) => { if (s.z > 0.02 || s.vz > 0) { s.vz -= 9.81 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.r += dt * 9; if (s.z < 0.02) { s.z = 0.02; s.vz = Math.abs(s.vz) > 1 ? -s.vz * 0.3 : 0; s.vx *= 0.5; s.vy *= 0.5; } } e.set(s.r, s.r * 0.7, 0); q.setFromEuler(e); M.compose(tmpV.set(s.x, s.z, -s.y), q, tmpS2.setScalar(s.k)); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; }, clear() { L.length = 0; m.count = 0; h = 0; } }; })();
const tmpS2 = new THREE.Vector3();
let cityKept = null, warmed = null;
function setupSession(mapId = GAME.mapId, mode = GAME.mode, paint = GAME.paint) {
  mp.fins.clear(); mp.myFin = null;
  GAME.mapId = mapId; GAME.mode = mode; GAME.paint = paint; store.set('map', mapId); store.set('mode', mode); store.set('paint', paint);
  if (GAME.traffic) { GAME.traffic.dispose(); GAME.traffic = null; } if (GAME.track && GAME.track !== cityKept) GAME.track.dispose(); else cityKept?.group.removeFromParent();
  for (const e of GAME.ents) e.vis.remove(scene); GAME.ents = [];
  smoke.clear(); clearSkids(); shards.clear();
  const T = MAPS[mapId];   // the city is built once and kept: a restart used to build all of it again and leave the old textures in memory
  if (T === MAPS.astana && cityKept) { GAME.track = cityKept; scene.add(cityKept.group); } else GAME.track = new T(scene); if (T === MAPS.astana && !cityKept) { cityKept = GAME.track; shrink(cityKept.group); } sunShade.dirty = true; const fresh = GAME.track !== warmed; warmed = GAME.track;
  const PAINTS = paintsOf(GAME.carId), pHex = PAINTS[paint].hex;
  GAME.player = makeEnt(pHex, false, true); GAME.player.vis.dirt.player = true; GAME.player.vis.dirt.reset(); GAME.player.vis.setRims(GAME.rim); applyGarage(); if (washM.on) { washM.exit(); document.body.classList.remove('washing'); }
  const withBot = mode === 'race' && !net.active;
  if (withBot) {
    const bp = PAINTS[(paint + 1) % PAINTS.length].hex;
    const b = makeEnt(bp, true, false);
    const gk = GAME.carId === 'gt3' ? 1.7 : GAME.carId === 'huracan' ? 1.25 : 1;   // the bot drives the same car as the player: slicks + aero corner and brake far harder
    b.ai = new Bot(GAME.track, mapId === 'drag' ? { latG: 0.8 * gk, brakeG: 0.85 * gk } : { latG: 0.82 * gk, brakeG: 0.82 * gk, laneOffset: 2.8 });
    b.react = 0.22 + Math.random() * 0.2;
  }
  GAME.ents.forEach((e, k) => { const p = k === 0 && net.active && !net.pub ? gridPose(mpSlot()) : GAME.track.startPose(k === 0 ? 0 : 1); e.car.reset(p.x, p.y, p.yaw); const n = GAME.track.nearest(p.x, p.y, 0); e.idx = n.i; e.lat0 = n.lat; e.prevS = n.s; e.total = n.s > GAME.track.length / 2 ? n.s - (GAME.track.length || 0) : n.s; });
  if (GAME.player && GAME.track.closed) { const e = GAME.player; e.total = e.prevS - GAME.track.length; }
  { const t = { ...GAME.tune }; delete t.espOff; Object.assign(GAME.player.car.tune, t); if (GAME.tune.espOff) GAME.player.car.esp = false; }
  GAME.ents.filter(e => e.isBot && GAME.track.closed).forEach(e => { e.total = e.prevS - GAME.track.length; });
  audio.setProfile(GAME.carId); GAME._gear = 1; GAME.heat = 0; makeTraffic();
  GAME.simT = 0; GAME.drift = { score: 0, combo: 0, mult: 1, held: 0, idle: 0, best: store.get('drift_' + mapId, 0) };
  GAME.falseStart = false; GAME.goT = null; GAME.resultShown = false;
  GAME.phase = (mode === 'race' || mapId === 'drag') ? 'count' : 'go'; GAME.countT = mapId === 'drag' ? 3.2 : 3.6; GAME.result = null;
  if (mapId === 'drag') GAME.track.setTree(-1);
  GAME.track.setNight?.(GAME.night);
  seasonize(GAME.season); GAME.track.setSeason?.(GAME.season); weather.set(GAME.weather); weather.attach(GAME.track, GAME.ents.map(e => e.vis.root)); applyWeatherToCars();
  applyView();
  GAME.tour = mode === 'tour' ? { i: 0, t: 0, done: false, best: store.get('tour_best', 0) } : null;
  GAME.seenLM = new Set(); GAME.lmCardT = 0; $('lmcard').hidden = true; document.body.classList.remove('lm');
  GAME.track.setMarker?.(GAME.tour ? TOUR[0] : null);
  buildMinimap();
  { const c = GAME.player.car; camPos.set(c.x - Math.cos(c.yaw) * 6.2, 2.0, -(c.y - Math.sin(c.yaw) * 6.2)); }
  $('toast').hidden = true; toastT = 0;
  updatePanels(); updateButtons();
  if (gfx.q === 'low' || gfx.q === 'medium') prepLite(GAME.player.vis, liteErr());
  if (fresh && !GAME.noDraw) gfx.prepare();
}

// ---------- models (each car's GLB is a base64 script, loaded when first needed) ----------
const modelJobs = {};
// a car and, where the model came without one, its separately built cabin
function loadModel(id) {
  if (models[id]) return Promise.resolve(models[id]);
  if (modelJobs[id]) return modelJobs[id];
  return modelJobs[id] = Promise.all([loadGlb(id, CARS[id]), hasCabin(id) ? loadGlb(id, { file: `cabin-${id}.js`, glb: `cabin_${id}.glb`, glob: '__CABIN_' + id.toUpperCase() }).catch(e => { console.warn('cabin', e); return null; }) : null]).then(([m, c]) => { m.userData.cabin = c; return models[id] = m; }, e => { delete modelJobs[id]; throw e; });
}
// every car once driven used to stay in the video memory with all its pictures: after a few changes a phone ran out of it and closed the page.
// The one left behind is unloaded from the video card, and only a few parsed models are kept (one more on a computer)
let usedCars = [];
function freeModels(id) {
  if (usedCars[0] === id) return; const old = usedCars[0]; usedCars = [id, ...usedCars.filter(x => x !== id)];
  const drop = m => { const seen = new Set(); m?.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const q of [].concat(o.material)) for (const k in q) { const t = q[k]; if (t && t.isTexture && !t.isRenderTargetTexture && !seen.has(t)) { seen.add(t); t.dispose(); } } }); };
  if (old && models[old]) { drop(models[old]); drop(models[old].userData.cabin); if (bays[old]) bays[old].then(drop, () => {}); }
  for (const x of usedCars.slice(SMALL ? 2 : 4)) { delete models[x]; delete modelJobs[x]; delete bays[x]; } usedCars = usedCars.slice(0, SMALL ? 2 : 4);
}
// a phone does not show the difference between a 2048 and a 1024 picture on a car, but pays four times the memory for it
const SMALL = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820 || gfx.q === 'low';
function shrink(scene) {
  if (!SMALL) return scene; const done = new Set();
  scene.traverse(o => { for (const m of o.isMesh ? [].concat(o.material) : []) for (const k in m) { const t = m[k]; if (!t || !t.isTexture || done.has(t.source)) continue; done.add(t.source); const i = t.source.data, w = i && (i.naturalWidth || i.width), h = i && (i.naturalHeight || i.height), f = 1024 / Math.max(w || 0, h || 0); if (!(f < 1) || i.data) continue; const c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); t.source.data = c; t.source.needsUpdate = true; } });
  return scene;
}
function loadGlb(id, C) { return loadGlb0(id, C).then(shrink); }
function loadGlb0(id, C) {
  const parseBuf = (buf, res, rej) => { const cib = window.createImageBitmap; window.createImageBitmap = undefined;
    try { new GLTFLoader().parse(buf, '', g => res(g.scene), rej); } finally { window.createImageBitmap = cib; } };
  const viaScript = () => new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = fileUrl(C.file); sc.async = true;
    sc.onload = () => {
      try {
        const bin = atob(window[C.glob]); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); window[C.glob] = null;
        // the host's CSP blocks fetch() of blob: URLs, so make GLTFLoader use <img>-based texture loading
        const cib = window.createImageBitmap; window.createImageBitmap = undefined;
        try { new GLTFLoader().parse(u8.buffer, '', g => res(g.scene), rej); } finally { window.createImageBitmap = cib; }
      } catch (e) { rej(e); }
    };
    sc.onerror = () => { rej(new Error(C.file + ' не загрузился')); }; document.head.appendChild(sc);
  });
  return fetch(fileUrl(C.glb)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(buf => new Promise((res, rej) => parseBuf(buf, res, rej)))
    .catch(() => viaScript());
}
// the bonnet: the engine bay of this car is fetched when it is first opened
const bays = {};
function toggleHood() {
  const P = GAME.player, v = P.vis, id = GAME.carId; if (v.hood) { v.hood = false; audio.thud(); return; }
  if (P.car.speed >= 1.0) { toast('Капот — только на месте'); return; } if (!v.parts.Hood) return;
  const open = () => { if (GAME.player.vis !== v || v.hood || P.car.speed >= 1.0) return; v.hood = true; audio.thud(); const back = id === 'huracan'; Object.assign(FREE, { yaw: back ? Math.PI - 0.35 : 0.35, pitch: 0.80, dist: innerHeight > innerWidth ? 3.3 : 2.3, head: P.car.yaw }); GAME.hoodView = true; updateButtons(); };
  if (v.bay) return open(); if (v.bayJob) return; v.bayJob = true; if (!bays[id]) toast('Открываю капот…');
  (bays[id] ??= loadGlb(id, { file: `bay-${id}.js`, glb: `bay_${id}.glb`, glob: '__BAY_' + id.toUpperCase() })).then(m => { attachBay(v, m); v.bayJob = false; open(); }).catch(e => { console.warn('bay', e); delete bays[id]; v.bayJob = false; toast('Подкапотка не загрузилась, проверь интернет'); });
}
function selectCar(id) {
  if (id === GAME.carId && models[id]) return;
  GAME.carId = id; GAME.rim = loadRim(GAME.carId); store.set('car', id); GAME.tune = loadTune(id); GAME.tunePreset = store.get(presetKey(id), 'stock');
  if (models[id]) { if (GAME.track) setupSession(); buildMenu(); return; }
  loaded = false; $('start').disabled = true; $('start').textContent = 'Загрузка ' + CARS[id].name + '…'; $('loading').hidden = false; buildMenu();
  loadModel(id).then(() => { if (GAME.carId !== id) return; loaded = true; setupSession(); resumeRide(); $('loading').hidden = true; $('start').disabled = false; $('start').textContent = GAME.started ? 'Поехали' : 'Поехали'; buildMenu(); })
    .catch(err => { console.error(err && err.stack || err); showError('модель не загрузилась: ' + (err && err.message || err)); });
}
loadModel(GAME.carId).then(() => {
  loaded = true; setupSession(); resumeRide();
  $('loading').hidden = true; $('start').disabled = false; $('start').textContent = 'Поехали';
}, err => showError('модель не загрузилась: ' + (err && err.message || err)));

// ---------- menu ----------
function buildMenu() {
  const maps = [['astana', 'Астана', 'город: Байтерек, Хазрет Султан, Мәңгілік Ел, Хан Шатыр, Ақорда…'], ['endless', 'Трасса', 'бесконечная дорога'], ['circuit', 'Кольцо', 'дрифт и гонка, 1,9 км'], ['drag', 'Драг', '402 м, светофор'], ['lot', 'Полигон', 'площадка 400×400 м']];
  $('maps').innerHTML = maps.map(([id, n, d]) => `<button class="tile${id === 'astana' ? ' wide' : ''}${id === GAME.mapId ? ' sel' : ''}" data-map="${id}"><b>${n}</b><span>${d}</span></button>`).join('');
  $('tunepre').innerHTML = Object.entries(tunePresets(GAME.carId)).map(([id, [n]]) => `<button class="chip${id === GAME.tunePreset ? ' sel' : ''}" data-tp="${id}">${n}</button>`).join('') + (GAME.tunePreset === 'custom' ? '<button class="chip sel">Своя</button>' : '');
  $('tunepre').querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { GAME.tunePreset = b.dataset.tp; GAME.tune = { ...tunePresets(GAME.carId)[b.dataset.tp][1] }; store.set(tuneKey(GAME.carId), GAME.tune); store.set(presetKey(GAME.carId), GAME.tunePreset); buildMenu(); });
  const TUNE_UI = tuneUI(carSpec());
  $('tune').innerHTML = TUNE_UI.map(([k, label, lo, hi, step, fmt]) => `<label class="trow"><span>${label}<b id="tv_${k}">${fmt(GAME.tune[k])}</b></span><input type="range" min="${lo}" max="${hi}" step="${step}" value="${GAME.tune[k]}" data-tk="${k}"></label>`).join('')
    + `<label class="trow chk"><input type="checkbox" id="t_esp" ${GAME.tune.espOff ? 'checked' : ''}> ESP выключен на старте</label>`;
  $('tune').querySelectorAll('[data-tk]').forEach(inp => inp.oninput = () => { const k = inp.dataset.tk, row = TUNE_UI.find(r => r[0] === k); GAME.tune[k] = +inp.value; $('tv_' + k).textContent = row[5](+inp.value); GAME.tunePreset = 'custom'; store.set(tuneKey(GAME.carId), GAME.tune); store.set(presetKey(GAME.carId), 'custom'); $('tunepre').querySelectorAll('.chip').forEach(c => c.classList.remove('sel')); });
  $('t_esp').onchange = () => { GAME.tune.espOff = $('t_esp').checked; store.set(tuneKey(GAME.carId), GAME.tune); };
  $('cars').innerHTML = Object.entries(CARS).map(([id, C]) => `<button class="tile${id === GAME.carId ? ' sel' : ''}" data-car="${id}"><b>${C.name}</b><span>${C.sub}</span></button>`).join('');
  $('cars').querySelectorAll('[data-car]').forEach(b => b.onclick = () => selectCar(b.dataset.car));
  { const C = CARS[GAME.carId]; $('ctitle').innerHTML = C.title; $('cdesc').innerHTML = C.desc; $('ccredit').innerHTML = C.credit + ' · Карта Астаны: © участники OpenStreetMap, ODbL'; }
  $('paintsect').hidden = $('paints').hidden = GAME.carId === 'gt3';
  $('quality').innerHTML = Object.entries(QUALITY).map(([id, q]) => `<button class="chip${id === gfx.q ? ' sel' : ''}" data-q="${id}">${q.label}</button>`).join('');
  $('quality').querySelectorAll('[data-q]').forEach(b => b.onclick = () => { gfx.setQuality(b.dataset.q); store.set('quality', b.dataset.q); applyShadowQuality(); resize(); if (GAME.track) applyView(); buildMenu(); });
  $('upsc').innerHTML = Object.entries(UPSCALE).map(([id, u]) => `<button class="chip${id === gfx.up ? ' sel' : ''}" data-up="${id}">${u[0]}</button>`).join('');
  $('upsc').querySelectorAll('[data-up]').forEach(b => b.onclick = () => { gfx.up = b.dataset.up; gfx.noLive = false; store.set('up', gfx.up); gfx.scale = 1; GAME.dyn = null; gfx.setQuality(gfx.q); resize(); buildMenu(); });
  $('fpscap').innerHTML = [[60, '60 кадров'], [30, '30 кадров · для стрима']].map(([c, t]) => `<button class="chip${c === PACE.cap ? ' sel' : ''}" data-cap="${c}">${t}</button>`).join('');
  $('fpscap').querySelectorAll('[data-cap]').forEach(b => b.onclick = () => { setCap(+b.dataset.cap); buildMenu(); });
  $('modes').innerHTML = MODES[GAME.mapId].map(([id, n]) => `<button class="chip${id === GAME.mode ? ' sel' : ''}" data-mode="${id}">${net.active ? n.replace('с ботом', 'с друзьями').replace('Против бота', 'Друг против друга') : n}</button>`).join('');
  $('paints').innerHTML = paintsOf(GAME.carId).map((p, i) => `<button class="paint${i === GAME.paint ? ' sel' : ''}" data-paint="${i}" title="${p.name}" style="--c:#${p.hex.toString(16).padStart(6, '0')}"></button>`).join('') + `<span class="pname">${paintsOf(GAME.carId)[GAME.paint].name}</span>`;
  $('maps').querySelectorAll('[data-map]').forEach(b => b.onclick = () => { GAME.mapId = b.dataset.map; GAME.mode = MODES[GAME.mapId][0][0]; buildMenu(); });
  $('modes').querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { GAME.mode = b.dataset.mode; buildMenu(); });
  $('weather').innerHTML = ORDER.map(id => `<button class="chip${id === GAME.weather ? ' sel' : ''}" data-wx="${id}">${WEATHER[id].name}</button>`).join('');
  $('weather').querySelectorAll('[data-wx]').forEach(b => b.onclick = () => { setWeather(b.dataset.wx, true); buildMenu(); });
  $('traffic').innerHTML = Object.entries(TRAFFIC).map(([id, T]) => `<button class="chip${id === GAME.trafficMode ? ' sel' : ''}" data-tf="${id}">${T[0]}</button>`).join(''); $('traffic').querySelectorAll('[data-tf]').forEach(b => b.onclick = () => { GAME.trafficMode = b.dataset.tf; store.set('traffic', b.dataset.tf); if (GAME.track) makeTraffic(); buildMenu(); }); $('trafficsect').hidden = $('traffic').hidden = GAME.mapId !== 'astana';
  $('season').innerHTML = Object.entries(SEASONS).map(([id, S]) => `<button class="chip${id === GAME.season ? ' sel' : ''}" data-ss="${id}">${S.name}</button>`).join(''); $('season').querySelectorAll('[data-ss]').forEach(b => b.onclick = () => { setSeason(b.dataset.ss, true); buildMenu(); });
  $('modsect').hidden = $('mods').hidden = $('modnote').hidden = GAME.carId !== 'w210' && !DETAIL[GAME.carId];
  $('mods').innerHTML = [['bumpF', 'Передний бампер'], ['bumpR', 'Задний бампер'], ['limiter', 'Ограничитель ' + SPECS[GAME.carId].vmax], ['damage', 'Повреждения']].map(([k, n]) => `<button class="chip${GAME.mods[k] ? ' sel' : ''}" data-mod="${k}">${n}: ${GAME.mods[k] ? 'есть' : 'нет'}</button>`).join('');
  $('modnote').textContent = 'Без бамперов машина легче на 30 кг, но без переднего хуже обтекание и на скорости нос разгружается. Газ + тормоз на месте: прогрев задних шин, тёплые держат лучше.';
  $('mods').innerHTML += `<button class="chip${GAME.mods.weakBatt ? ' sel' : ''}" data-mod="weakBatt">Аккумулятор: ${GAME.mods.weakBatt ? 'убитый' : 'живой'}</button>`;
  if (GAME.carId === 'w220') $('mods').innerHTML += `<button class="chip${GAME.mods.airDead ? ' sel' : ''}" data-mod="airDead">Пневма: ${GAME.mods.airDead ? 'упала' : 'держит'}</button><button class="chip${GAME.mods.airLift ? ' sel' : ''}" data-mod="airLift">Уровень: ${GAME.mods.airLift ? '+25 мм' : 'обычный'}</button>`;
  $('mods').querySelectorAll('[data-mod]').forEach(b => b.onclick = () => { const k = b.dataset.mod; GAME.mods[k] = !GAME.mods[k]; store.set('mods210', GAME.mods); if (GAME.player) { if (k === 'weakBatt') GAME.batt = null; if (k === 'bumpF') GAME.player.lostF = false; if (k === 'bumpR') GAME.player.lostR = false; applyGarage(); } buildMenu(); });
  const RL = rimsOf(GAME.carId); $('rimsect').hidden = $('rims').hidden = $('rimnote').hidden = !RL;
  if (RL) $('rims').innerHTML = RL.map(r => `<button class="chip${r.id === GAME.rim ? ' sel' : ''}" data-rim="${r.id}">${r.short}</button>`).join('');
  if (RL) { const r = RL.find(r => r.id === GAME.rim) || RL[0]; $('rimnote').textContent = `${r.name}. Перед ${r.J[0]}J ET${r.et[0]} ${r.tyre[0].join('/')}, зад ${r.J[1]}J ET${r.et[1]} ${r.tyre[1].join('/')}, ${r.pcd || '5×112'}`; }
  $('rims').querySelectorAll('[data-rim]').forEach(b => b.onclick = () => { GAME.rim = b.dataset.rim; store.set(GAME.carId === 'w220' ? 'rim_w220' : 'rim', GAME.rim); GAME.player?.vis.setRims(GAME.rim); GAME.player?.vis.dirt.patch(); applyGarage(); buildMenu(); });
  $('paints').querySelectorAll('[data-paint]').forEach(b => b.onclick = () => { GAME.paint = +b.dataset.paint; buildMenu(); });
  mpMeCheck(); mpRenderLobby();
}
buildMenu();
function startGame() { if (!loaded) return; if (net.active && !net.pub && !net.isHost && !mp.session) { toast('Ждём, пока хост начнёт заезд'); } setupSession(GAME.mapId, GAME.mode, GAME.paint); if (net.isHost && !net.pub) net.setSession({ map: GAME.mapId, mode: GAME.mode, wx: GAME.weather, sn: GAME.season, night: GAME.night, n: ++mp.seq }); onlineSync(); GAME.started = true; GAME.paused = false; $('intro').hidden = true; audio.start(); }
$('start').addEventListener('click', () => { startGame(); if (loaded) stats.play(GAME.carId); });
stats.visit().then(v => { const el = $('visits'); if (el) el.textContent = v ? `Игру открывали ${v.toLocaleString('ru-RU')} раз · вы играли ${stats.mine('plays')}` : stats.mine('plays') ? `Вы играли ${stats.mine('plays')} раз` : ''; });
setInterval(() => { if (GAME.started && !GAME.paused && !document.hidden) stats.minute(); }, 60000);
function openMenu() { GAME.paused = true; buildMenu(); $('intro').hidden = false; $('start').textContent = 'Поехали'; $('more').classList.remove('open'); }

const HUDM = { mode: (() => { try { return localStorage.getItem('hud_mode') || 'full'; } catch (_) { return 'full'; } })() };
function applyHud() {
  document.body.classList.toggle('hud-mini', HUDM.mode === 'mini' || HUDM.mode === 'full' && document.body.classList.contains('cabin')); document.body.classList.toggle('hud-off', HUDM.mode === 'off');
  const b = document.getElementById('b-hud'); if (b) b.textContent = { full: 'Панель: полная', mini: 'Панель: мини', off: 'Панель: скрыта' }[HUDM.mode];
  try { localStorage.setItem('hud_mode', HUDM.mode); } catch (_) {}
}


// ---------- input ----------
const keymap = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand' };
addEventListener('keydown', e => { if (washM.on && /^Digit[1-4]$/.test(e.code)) { washM.tool = TOOLS[+e.code[5] - 1][0]; washM.render(); } if (washM.on && e.code === 'Escape') { washExit(); e.stopImmediatePropagation(); } });
$('washgo').onclick = () => washEnter(); $('washdone').onclick = () => washExit();
addEventListener('keydown', e => {
  if (keymap[e.code]) { input[keymap[e.code]] = true; e.preventDefault(); }
  if (e.repeat) return;
  const cmds = { KeyL: 'lights', KeyK: 'high', KeyQ: 'indL', KeyE: 'indR', KeyX: 'hazard', KeyC: 'cam', KeyO: 'doors', KeyT: 'trunk', KeyY: 'hood', KeyN: 'night', KeyG: 'weather', KeyB: 'repair', KeyJ: 'wash', KeyU: 'wiper', KeyI: 'washer', KeyP: 'esp', KeyF: 'fog', KeyV: 'hud', KeyH: 'hornOn', KeyR: 'respawn', Escape: 'menu', KeyM: 'menu' };
  if (cmds[e.code]) command(cmds[e.code]);
});
addEventListener('keyup', e => { if (keymap[e.code]) input[keymap[e.code]] = false; if (e.code === 'KeyH') command('hornOff'); });
addEventListener('blur', () => { for (const k in input) input[k] = false; });
document.querySelectorAll('[data-hold]').forEach(b => {
  const k = b.dataset.hold;
  const on = e => { e.preventDefault(); input[k] = true; b.classList.add('on'); };
  const off = e => { e.preventDefault(); input[k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
});
applyHud(); document.querySelector('.hud .cluster').addEventListener('click', e => { e.preventDefault(); command('hud'); });
document.querySelectorAll('[data-cmd]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); command(b.dataset.cmd); if (!['night', 'esp', 'weather', 'wiper', 'washer'].includes(b.dataset.cmd)) $('more').classList.remove('open'); }));

function command(c) {
  const P = GAME.player; if (!P) return;
  const slow = P.car.speed < 1.0;
  switch (c) {
    case 'lights': GAME.lights = !GAME.lights; if (!GAME.lights) GAME.high = false; audio.click(); break;
    case 'high': GAME.high = !GAME.high; if (GAME.high) GAME.lights = true; audio.click(); break;
    case 'indL': GAME.ind = GAME.ind === -1 ? 0 : -1; GAME.hazard = false; GAME.indYaw = null; break;
    case 'indR': GAME.ind = GAME.ind === 1 ? 0 : 1; GAME.hazard = false; GAME.indYaw = null; break;
    case 'hazard': GAME.hazard = !GAME.hazard; break;
    case 'cam': if (GAME.hoodView) { GAME.hoodView = false; freeReset(); toast(CAMS[GAME.cam].name); break; } do GAME.cam = (GAME.cam + 1) % CAMS.length; while (CAMS[GAME.cam][GAME.carId]?.skip); if (CAMS[GAME.cam].free) { FREE.head = GAME.player.car.yaw; freeReset(); } toast(CAMS[GAME.cam].name); break;
    case 'doors': if (!P.vis.parts.Door_LF) { toast('У гоночной GT3 двери в этой модели не открываются'); break; } if (slow || P.vis.doors) { P.vis.doors = !P.vis.doors; audio.thud(); } else toast('Двери — только на месте'); break;
    case 'trunk': if (!P.vis.parts.Trunk) { toast('У GT3 в этой модели багажник не открывается'); break; } if (slow || P.vis.trunk) { P.vis.trunk = !P.vis.trunk; audio.thud(); } else toast('Багажник — только на месте'); break;
    case 'hood': toggleHood(); break;
    case 'night': setNight(!GAME.night); break;
    case 'repair': repair(); break;
    case 'wash': if (washM.on) washExit(); else if (GAME.track.washSt) washEnter(); else { GAME.player.vis.dirt.wash(); toast('Помыли'); } break;
    case 'wiper': if (!P.vis.ws?.ok) { toast('У этой машины дворников пока нет'); break; } GAME.wiper = WIPER[(WIPER.findIndex(w => w[0] === GAME.wiper) + 1) % WIPER.length][0]; toast('Дворник: ' + WIPER.find(w => w[0] === GAME.wiper)[1].toLowerCase()); break;
    case 'washer': P.vis.ws?.washer(); audio.spray('water'); setTimeout(() => audio.spray(null), 900); break;
    case 'weather': setWeather(ORDER[(ORDER.indexOf(GAME.weather) + 1) % ORDER.length]); break;
    case 'hud': {   // speed panel: full -> mini -> hidden (it can cover the road, especially from the interior camera)
      const order = ['full', 'mini', 'off']; HUDM.mode = order[(order.indexOf(HUDM.mode) + 1) % 3]; applyHud();
      toast({ full: 'Панель приборов: полная', mini: 'Панель приборов: мини', off: 'Панель приборов скрыта (V или кнопка в меню)' }[HUDM.mode]); break; }
    case 'fog': GAME.fog = !GAME.fog; toast(GAME.fog ? 'Противотуманки включены' : 'Противотуманки выключены'); break;
    case 'esp': P.car.esp = !P.car.esp; toast(P.car.esp ? 'ESP включён' : `ESP выключен — аккуратно, ${P.car.spec.hp || 354} л.с.`); break;
    case 'hornOn': audio.horn(true); break;
    case 'hornOff': audio.horn(false); break;
    case 'hornTap': audio.horn(true); setTimeout(() => audio.horn(false), 450); break;
    case 'respawn': respawn(P); break;
    case 'restart': if (net.active && !net.pub && !net.isHost) { toast('Заезд перезапускает хост'); break; } setupSession(); if (net.isHost && !net.pub) net.setSession({ map: GAME.mapId, mode: GAME.mode, wx: GAME.weather, sn: GAME.season, night: GAME.night, n: ++mp.seq }); toast('Заново'); break;
    case 'menu': openMenu(); break;
    case 'pause': GAME.paused = !GAME.paused; break;
  }
  updateButtons();
}
function respawn(e, msg) {
  const tr = GAME.track, car = e.car;
  if (tr.city) { const p = tr.respawnPose(car.x, car.y, car.yaw); car.reset(p.x, p.y, p.yaw); if (!e.isBot) toast(msg || 'Машина на дороге'); return; }
  if (GAME.mapId === 'lot') { car.reset(car.x, car.y, car.yaw); }
  else if (GAME.mapId === 'drag') { const p = tr.startPose(e.isBot ? 1 : 0); car.reset(Math.max(car.x, p.x), p.y, 0); }
  else { const n = tr.nearest(car.x, car.y, e.idx); const p = tr.pts[n.i]; const lat = GAME.mapId === 'endless' ? -2.2 : Math.max(-3, Math.min(3, n.lat)); car.reset(p.x - Math.sin(p.h) * lat, p.y + Math.cos(p.h) * lat, p.h); e.idx = n.i; }
  if (!e.isBot) { toast('Машина на дороге'); GAME.drift.combo = 0; GAME.drift.mult = 1; }
}
let toastT = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; toastT = 2.2; }
function updateButtons() {
  const set = (id, on) => { const el = $(id); if (el) el.classList.toggle('active', !!on); };
  set('b-lights', GAME.lights); set('b-high', GAME.high); set('b-hazard', GAME.hazard); set('b-indL', GAME.ind === -1); set('b-indR', GAME.ind === 1);
  set('b-night', GAME.night); { const w = $('b-wiper'); if (w) { w.textContent = 'Дворник: ' + WIPER.find(q => q[0] === GAME.wiper)[1].toLowerCase(); w.classList.toggle('active', GAME.wiper !== 'off'); } } { const w = $('b-weather'); if (w) { w.textContent = WEATHER[GAME.weather].name; w.classList.toggle('active', GAME.weather !== 'clear'); } } set('b-fog', GAME.fog); set('b-esp', GAME.player?.car.esp); set('b-doors', GAME.player?.vis.doors); set('b-trunk', GAME.player?.vis.trunk); set('b-hood', GAME.player?.vis.hood);
}
function setNight(n) {
  GAME.night = n; GAME.track?.setNight?.(n); smoke.setNight(n); gfx.setNight(n);
  const v = GAME.track?.view;
  if (n) { skyMat.uniforms.top.value.set(0x03050b); skyMat.uniforms.bot.value.set(0x0d1424); scene.fog.color.set(0x0a0f1a); scene.fog.near = v ? 200 : 60; scene.fog.far = v ? 3200 : 700; hemi.intensity = 0.06; sun.intensity = 0.12; sun.color.set(0x8fa6ff); stars.visible = true; renderer.toneMappingExposure = 1.15; GAME.lights = true; scene.environment = envTex; }
  else { scene.fog.color.set(0xc9d7e4); scene.fog.near = v ? v.fogNear * (GAME.track.viewDist || 7000) / 7000 : 160; scene.fog.far = v ? Math.min(v.fogFar, (GAME.track.viewDist || 7000)) : 1500; hemi.intensity = 0.45; { const k = GAME.track?.city ? SEASONS[GAME.season]?.k || 0 : 0; sun.intensity = [2.6, 2.4, 1.9, 2.6][k]; sun.color.set([0xfff0d8, 0xffe0b4, 0xfff3e6, 0xfff0d8][k]); if (k === 2) scene.fog.color.set(0xd6dfe8); } stars.visible = false; renderer.toneMappingExposure = 0.62; scene.environment = dayEnv; }
  sky.visible = n; gfx.sky.visible = !n; clouds.visible = !n; scene.background = new THREE.Color(n ? 0x05070d : 0xb8cde0);
  scene.environmentIntensity = n ? 0.08 : 0.7; weatherLight(); updateButtons();
}
// phones drop the graphics context of a page in the background: when it comes back, everything drawn once into a texture has to be drawn again
// the browser took the video memory away (a weak phone, another heavy tab). Half of the city lives only there, so the picture is rebuilt by a quick restart:
// the same car on the same spot, one step lighter when it happens again
renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault(); if (GAME.lost) return; GAME.lost = true; const c = GAME.player?.car, was = resumeData(), again = was && Date.now() - was.t < 180000;
  if (again && (was.n || 1) >= 3) { const m = $('err'); m.hidden = false; m.textContent = 'Видеопамяти не хватает. Закройте другие вкладки и обновите страницу.'; return; }
  if (again) { const o = ['ultra', 'high', 'medium', 'low'], k = o.indexOf(gfx.q); store.set('quality', o[Math.min(3, k + 1)]); store.set('up', 'quality'); }
  try { sessionStorage.setItem('qala_resume', JSON.stringify({ t: Date.now(), n: again ? (was.n || 1) + 1 : 1, on: GAME.started, map: GAME.mapId, mode: GAME.mode, wx: GAME.weather, sn: GAME.season, night: GAME.night, lights: GAME.lights, paint: GAME.paint, cam: GAME.cam, p: c && [c.x, c.y, c.yaw] })); } catch (_) {}
  toast('Видеопамять кончилась, перезапускаю картинку'); setTimeout(() => location.reload(), 900);
});
function resumeData() { try { return JSON.parse(sessionStorage.getItem('qala_resume')); } catch (_) { return null; } }
function resumeRide() {
  const r = resumeData(); if (!r || r.used || !r.on || Date.now() - r.t > 90000 || !MODES[r.map]?.some(m => m[0] === r.mode)) return; r.used = true; try { sessionStorage.setItem('qala_resume', JSON.stringify(r)); } catch (_) {}
  if (SEASONS[r.sn]) GAME.season = r.sn; if (WEATHER[r.wx]) GAME.weather = r.wx; GAME.night = !!r.night; GAME.lights = !!r.lights; GAME.paint = r.paint | 0; GAME.mapId = r.map; GAME.mode = r.mode; setupSession(r.map, r.mode, GAME.paint); GAME.started = true; GAME.paused = false; $('intro').hidden = true; if (CAMS[r.cam]) GAME.cam = r.cam;
  if (r.p?.every(Number.isFinite) && r.mode === 'free') { GAME.player.car.reset(...r.p); camPos.set(r.p[0] - Math.cos(r.p[2]) * 6.2, 2, -(r.p[1] - Math.sin(r.p[2]) * 6.2)); } addEventListener('pointerdown', () => audio.start(), { once: true }); addEventListener('keydown', () => audio.start(), { once: true }); updateButtons(); toast('Продолжаем с того же места');
}
// W210 garage: bumpers on / off, speed limiter, crash damage -> the car's own copy of its numbers
function applyGarage() {
  const P = GAME.player; if (!P || !P.vis.dmg) return; const v = P.vis, M = GAME.mods;
  if (v.air) { if (M.airDead && v.air.pump) v.air.break(0, true); else if (!M.airDead && !v.air.pump) v.air.fix(); v.air.lift = !!M.airLift; }
  v.setBumper('F', M.bumpF && !P.lostF); v.setBumper('R', M.bumpR && !P.lostR);
  P.car.spec = applyMods(SPECS[GAME.carId], { bumpF: v.bumpers.F.on, bumpR: v.bumpers.R.on, limiter: M.limiter, rim: rimsOf(GAME.carId) ? GAME.rim : 'stock' }, v.dmg.state);
}
function crash(e, cxw, cyw, nx, ny, dv) {   // world contact point, push direction (away from the obstacle), closing speed
  const d = e.vis.dmg, hx = e.vis.meta ? [e.vis.meta.box[0] + 0.12, e.vis.meta.box[1] - 0.12] : [-2.3, 2.3]; if (!d || e.isBot || !GAME.mods.damage || dv < 1.8 || (e.crashT || 0) > GAME.simT) return; e.crashT = GAME.simT + 0.12;
  const c = e.car, co = Math.cos(c.yaw), s = Math.sin(c.yaw), rx = cxw - c.x, ry = cyw - c.y, x = rx * co + ry * s + c.spec.cgx, y = -rx * s + ry * co;
  const sev = d.hit(Math.max(hx[0], Math.min(hx[1], x)), -Math.max(-0.9, Math.min(0.9, y)), nx * co + ny * s, -(-nx * s + ny * co), dv); if (!sev) return;
  const fl = worldVel(c), fling = { x: fl[0] * 0.4 + nx * 2, z: -(fl[1] * 0.4 + ny * 2) };
  if (d.state.front > 0.7 && e.vis.bumpers.F.on && !e.vis.fixedBumpers) { e.lostF = true; e.vis.setBumper('F', false, fling); toast('Передний бампер оторвало'); }
  if (d.state.rear > 0.7 && e.vis.bumpers.R.on && !e.vis.fixedBumpers) { e.lostR = true; e.vis.setBumper('R', false, fling); toast('Задний бампер оторвало'); }
  shards.burst(cxw, cyw, fl[0], fl[1], Math.min(1, sev)); audio.smash(Math.min(1, 0.25 + sev)); GAME.shake = Math.max(GAME.shake || 0, 0.4 + sev);
  applyGarage();
}
// battery (W210): lamps on at idle drain it, driving charges it, frost takes a part away; below 30 % the engine misfires, smokes and lights the CHECK lamp
function battery(dt) {
  const P = GAME.player, car = P.car; if (!P.vis.dmg || dt <= 0) return; if (GAME.batt == null) GAME.batt = GAME.mods.weakBatt ? 24 : 100;
  const load = (GAME.lights ? 1 : 0) + (GAME.high ? 0.6 : 0) + (GAME.fog ? 0.6 : 0) + (GAME.hazard || GAME.ind ? 0.2 : 0) + 0.25, gen = Math.max(0, Math.min(1, (car.rpm - 750) / 1100)) * 2.8, cold = weather.id === 'snow' ? 1.6 : weather.id === 'ice' ? 1.25 : 1;
  const top = GAME.mods.weakBatt ? 26 : weather.id === 'snow' ? 82 : 100; GAME.batt = Math.max(4, Math.min(top, GAME.batt + (gen - load * cold) * 0.16 * dt));
  const miss = GAME.batt < 30 ? Math.min(1, (30 - GAME.batt) / 14) : 0; if (miss > 0 && !(car.misfire > 0)) toast('Аккумулятор садится: чек, машина троит'); car.misfire = miss;
  const co = Math.cos(car.yaw), s = Math.sin(car.yaw), E = P.vis.det ? [P.vis.det.ex[0] - car.spec.cgx, -P.vis.det.ex[1]] : [-2.55, -0.42], ex = car.x + co * E[0] - s * E[1], ey = car.y + s * E[0] + co * E[1];   // left-hand twin pipes
  const rate = miss > 0 ? 7 + 16 * miss * (0.4 + P.ctl.thr) : 0; if (rate && gfx.q !== 'low') smoke.emit(14, dt, rate, ex, -ey, (car.vx * co - car.vy * s) * 0.5 - co * 1.2, -((car.vx * s + car.vy * co) * 0.5 - s * 1.2));
}
function repair() { const P = GAME.player; if (!P.vis.dmg) { toast('У этой машины повреждений пока нет'); return; } P.lostF = P.lostR = false; P.car.flat.fill(0); P.car.strut.fill(0); GAME.susWarn = false; P.car.engK = 1; P.car.misfire = 0; GAME.heat = 0; shards.clear(); GAME.batt = null; GAME.mods.weakBatt = GAME.mods.airDead = false; P.vis.air?.fix(); store.set('mods210', GAME.mods); P.vis.dirt.wash(); P.vis.dmg.repair(); for (const b of Object.values(P.vis.bumpers)) if (b.fly) { b.on = false; b.fly = null; } applyGarage(); toast('Машина как новая'); }
// overcast light, fog and grip for the chosen weather
function applyWeatherToCars() { smoke.setSpray(weather.id === 'snow' || weather.id === 'rain' ? weather.id : null); for (const e of GAME.ents) { e.car.env = weather.env; e.car.dig.fill(0); e.car.depth.fill(0); if (e.ai && weather.id !== 'clear') { const k = weather.env.mu * 0.9; e.ai.latG = (e.ai.latG0 = e.ai.latG0 || e.ai.latG) * k; e.ai.brakeG = (e.ai.brakeG0 = e.ai.brakeG0 || e.ai.brakeG) * k; } else if (e.ai && e.ai.latG0) { e.ai.latG = e.ai.latG0; e.ai.brakeG = e.ai.brakeG0; } } }
function setSeason(id, quiet) {
  GAME.season = SEASONS[id] ? id : 'summer'; store.set('season', GAME.season); seasonize(GAME.season); GAME.track?.setSeason?.(GAME.season);
  if (GAME.season !== 'winter' && (GAME.weather === 'snow' || GAME.weather === 'ice')) setWeather('clear', true); else if (GAME.track) setWeather(GAME.weather, true);
  if (!quiet) toast({ summer: 'Лето', autumn: 'Осень: листва пожелтела', winter: 'Зима: снег лежит, дороги почищены', spring: 'Весна: деревья цветут' }[GAME.season]);
}
function setWeather(id, quiet) {
  if ((id === 'snow' || id === 'ice') && GAME.season !== 'winter') { GAME.season = 'winter'; store.set('season', 'winter'); seasonize('winter'); GAME.track?.setSeason?.('winter'); }
  GAME.weather = WEATHER[id] ? id : 'clear'; store.set('weather', GAME.weather); if (!GAME.track) return;
  weather.set(GAME.weather); weather.patchScene(); if (id === 'snow') weather.buildBanks(); clearSkids(); applyWeatherToCars(); setNight(GAME.night);
  if (!quiet) toast({ clear: 'Ясно: сухой асфальт', rain: 'Дождь: тормозной путь длиннее, на скорости ловит аквапланирование', snow: 'Снег: газ плавно, в сугробе можно застрять', ice: 'Гололёд: почти не держит, тормози заранее' }[GAME.weather]);
}
function weatherLight() {
  const w = weather.id, n = GAME.night; if (w === 'clear') return;
  const F = scene.fog, dull = w !== 'ice';
  if (!n) { const col = w === 'snow' ? 0xcdd5de : w === 'rain' ? 0x8f9aa6 : 0xc3cfdb; F.color.set(col); if (dull) { scene.background = new THREE.Color(col); gfx.sky.visible = false; clouds.visible = false; sun.intensity = w === 'snow' ? 0.9 : 0.55; sun.color.set(0xf0f3f8); hemi.intensity = w === 'snow' ? 1.05 : 0.8; scene.environmentIntensity = 0.62; } else { sun.intensity = 2.0; hemi.intensity = 0.55; } }
  else if (w === 'snow') { F.color.set(0x141a26); hemi.intensity = 0.11; }
  if (dull) { F.near = Math.min(F.near, w === 'snow' ? 40 : 90); F.far = Math.min(F.far, w === 'snow' ? 750 : 1500); stars.visible = false; }
}
function applyLod() { blobM.opacity = gfx.Q.shadow ? 0.45 : 0.72; if (GAME.track) GAME.track.lodK = (gfx.q === 'low' ? 0.85 : 1) * (GAME.dyn?.lod ?? 1); LOD.px = ({ ultra: 0.6, high: 0.9, medium: 1.1, low: 1.3 }[gfx.q] || 1) / (GAME.dyn?.lod ?? 1); GAME.track && (GAME.track.nearTrees = { ultra: 170, high: 130, medium: 80, low: 60 }[gfx.q] || 130, GAME.track.lq = null); LOD.cut = { ultra: 420, high: 420, medium: 340, low: 240 }[gfx.q] || 420; }
function applyView() {
  const v = GAME.track.view; ground.visible = !GAME.track.ownGround; const vd = { ultra: 9000, high: 7000, medium: 4000, low: 2400 }[gfx.q] || 7000; applyLod(); GAME.viewFar = v ? Math.min(v.far, vd + 1000) : 3000; GAME.track.viewDist = vd; if (GAME.track.facade) GAME.track.facade.userData.room.value = { ultra: 170, high: 120, medium: 85, low: 45 }[gfx.q] || 85;
  sky.scale.setScalar(v ? 4 : 1); stars.scale.setScalar(v ? 4 : 1);
  gfx.sky.scale.setScalar(GAME.viewFar * 1.05); clouds.scale.setScalar(GAME.viewFar * 0.82); setNight(GAME.night);
}
// city: landmark cards when you arrive, and the timed sightseeing tour
const TOUR_R = { arch: 70, baiterek: 95, khanShatyr: 190, akorda: 190, pyramid: 125, kazakhEli: 85, mosque: 175, nurAlem: 200 };
function cityHud(dt) {
  const car = GAME.player.car;
  for (const [id, l] of Object.entries(LM)) if (!GAME.seenLM.has(id) && Math.hypot(l.p[0] - car.x, l.p[1] - car.y) < (TOUR_R[id] || 120) + 60) { GAME.seenLM.add(id); $('lmname').textContent = l.name; $('lmsub').textContent = l.sub; $('lmcard').hidden = false; document.body.classList.add('lm'); GAME.lmCardT = 4.5; }
  if (GAME.lmCardT > 0) { GAME.lmCardT -= dt; if (GAME.lmCardT <= 0) { $('lmcard').hidden = true; document.body.classList.remove('lm'); } }
  GAME.streetT = (GAME.streetT || 0) - dt; if (GAME.streetT <= 0) { GAME.streetT = 0.5; const n = GAME.track.nameAt(car.x, car.y); $('street').textContent = n; $('street').hidden = !n; }
  const T = GAME.tour; $('tourbox').hidden = !T;
  if (!T) return;
  if (!T.done) {
    if (dt > 0) T.t += dt;
    const id = TOUR[T.i], p = LM[id].p, dx = p[0] - car.x, dy = p[1] - car.y, d = Math.hypot(dx, dy);
    if (d < TOUR_R[id]) {
      toast('✓ ' + LM[id].name); audio.click?.(); T.i++;
      if (T.i >= TOUR.length) {
        T.done = true; GAME.track.setMarker(null); const best = !T.best || T.t < T.best; if (best) store.set('tour_best', T.t);
        $('resultbox').innerHTML = `<b>Экскурсия пройдена</b><span>8 мест за ${fmtT(T.t)}</span><span>${best ? 'новый рекорд' : 'рекорд ' + fmtT(T.best)}</span><div class="rbtn"><button data-r="restart">Ещё раз</button><button data-r="menu">Меню</button></div>`;
        $('resultbox').hidden = false; $('resultbox').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { $('resultbox').hidden = true; command(b.dataset.r); });
      } else GAME.track.setMarker(TOUR[T.i]);
    }
    const rel = Math.atan2(dy, dx) - car.yaw;
    $('tarrow').style.transform = `rotate(${(-90 - rel * 180 / Math.PI).toFixed(1)}deg)`;
    $('tname').textContent = (T.i + 1) + '/8 · ' + LM[TOUR[Math.min(T.i, 7)]].name;
    $('tinfo').textContent = (d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' км' : Math.round(d / 10) * 10 + ' м') + ' · ' + fmtT(T.t);
  } else { $('tname').textContent = 'Готово'; $('tinfo').textContent = fmtT(T.t); $('tarrow').style.transform = 'rotate(-90deg)'; }
}
setNight(false);

// ---------- cameras ----------
const CAMS = [
  { name: 'Камера: сзади', off: [-6.2, 2.0, 0], look: [2.0, 0.8, 0], fov: 60, spring: 6 },
  { name: 'Камера: дальняя', off: [-10.5, 3.6, 0], look: [3.0, 0.6, 0], fov: 55, spring: 4 },
  { name: 'Камера: капот', off: [0.9, 1.22, 0], look: [12, 0.9, 0], fov: 68, rigid: true, gt3: { off: [0.55, 1.08, 0], look: [12, 0.8, 0] } },
  { name: 'Камера: салон', off: [-0.30, 1.16, -0.37], look: [6, 0.98, -0.37], fov: 70, rigid: true, gt3: { off: [-0.45, 0.9, -0.40], look: [6, 0.88, -0.40] } },
  { name: 'Камера: колесо', off: [0.6, 0.45, -1.25], look: [6, 0.35, -0.9], fov: 62, rigid: true },
  { name: 'Камера: кино', orbit: true, fov: 45 },
  { name: 'Свободная камера: тяни пальцем, щипок — зум', free: true, fov: 55 },
];
// added cars: hood, cockpit and wheel cameras from the rig geometry (eye ~0.58 m behind and 0.26 m above the steering-wheel hub)
for (const [id, mt] of Object.entries(META)) {
  const B = mt.box, cg = mt.cgx, hood = [B[1] * 0.45 - cg, 0.78 * B[3] + 0.1, 0];
  CAMS[2][id] = { off: hood, look: [12, hood[1] - 0.3, 0] };
  if (mt.steer) { const c = mt.steer.c, eye = [c[0] - 0.58 - cg, c[1] + (id === 'w220' ? 0.29 : 0.26), c[2]]; CAMS[3][id] = { off: eye, look: [6, eye[1] - 0.16, c[2]] }; }
  else CAMS[3][id] = { skip: true };   // the model has no cabin
  CAMS[4][id] = { off: [0.6, 0.45, -(B[2] / 2 + 0.18)], look: [6, 0.35, -(B[2] / 2 - 0.15)] };
}
// free camera: drag to orbit around the car, pinch / wheel to zoom, double tap resets
const FREE = { yaw: Math.PI, pitch: 0.28, dist: 7.5, head: 0, drag: false };
function freeReset() { FREE.yaw = Math.PI; FREE.pitch = 0.28; FREE.dist = 7.5; }
{
  const cv = $('c'), pts = new Map(); let pinch0 = 0, dist0 = 0, lastTap = 0;
  const isFree = () => GAME.hoodView || CAMS[GAME.cam]?.free;
  cv.addEventListener('pointerdown', e => {
    if (!isFree()) return; if (e.isPrimary) pts.clear(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) { const now = performance.now(); if (now - lastTap < 320) { freeReset(); lastTap = 0; } else lastTap = now; }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = FREE.dist; }
    FREE.drag = true; e.preventDefault();
  });
  cv.addEventListener('pointermove', e => {
    if (!isFree() || !pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 1) { FREE.yaw -= dx * 0.008; FREE.pitch = Math.max(0.03, Math.min(1.45, FREE.pitch + dy * 0.006)); }
    else if (pts.size === 2 && pinch0 > 0) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); FREE.dist = Math.max(GAME.hoodView ? 0.9 : 2.6, Math.min(40, dist0 * pinch0 / Math.max(d, 1))); }
    e.preventDefault();
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0; if (!pts.size) FREE.drag = false; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { if (!isFree()) return; FREE.dist = Math.max(GAME.hoodView ? 0.9 : 2.6, Math.min(40, FREE.dist * Math.exp(e.deltaY * 0.0015))); e.preventDefault(); }, { passive: false });
}
// eyes of the driver: place and direction set by the player
const SEAT = new SeatCam($('c'), { on: () => GAME.cam === 3 && GAME.started && !GAME.paused && !GAME.hoodView && !washM.on && !CAMS[3][GAME.carId]?.skip, id: () => GAME.carId, eye: () => (CAMS[3][GAME.carId]?.off || CAMS[3].off), rear: () => !!GAME.player?.vis.parts?.Door_LR, hud: () => applyHud() }, store);
const camPos = new THREE.Vector3(-8, 3, 0), camLook = new THREE.Vector3();
function updateCamera(dt, t) {
  if (CAMS[GAME.cam][GAME.carId]?.skip) GAME.cam = 0;
  const car = GAME.player.car, vis = GAME.player.vis, c0 = CAMS[GAME.cam], c1 = c0[GAME.carId] ? { ...c0, ...c0[GAME.carId] } : c0, c = GAME.cam === 3 ? { ...c1, ...SEAT.view(c1.off, c1.look) } : c1; SEAT.tick();
  const cy = Math.cos(car.yaw), sy = Math.sin(car.yaw), cx = car.x, cz = -car.y;
  const toWorld = o => new THREE.Vector3(cx + o[0] * cy + o[2] * sy, o[1], cz - o[0] * sy + o[2] * cy);
  camera.near = c.rigid ? 0.08 : 0.35; camera.far = GAME.viewFar || 3000;
  camera.fov += (c.fov + (c.rigid ? 0 : Math.min(12, car.speed * 0.12)) - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix();
  const hv = GAME.hoodView && vis.hood && hoodView(vis.kind); if (GAME.hoodView && !vis.hood) { GAME.hoodView = false; freeReset(); }
  if (hv) { const a = car.yaw + FREE.yaw, r = FREE.dist * Math.cos(FREE.pitch), o = toWorld([hv[0], hv[1], 0]), k = 1 - Math.exp(-dt * 5); camera.near = 0.06; camPos.lerp(new THREE.Vector3(o.x + Math.cos(a) * r, o.y + FREE.dist * Math.sin(FREE.pitch), o.z - Math.sin(a) * r), k); camLook.lerp(o, k); }
  else if (c.free) {
    // follow the car's heading smoothly so the chosen angle holds while driving
    let dh = car.yaw - FREE.head; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); FREE.head += dh * Math.min(1, dt * 2.5);
    const a = FREE.head + FREE.yaw, r = FREE.dist * Math.cos(FREE.pitch);
    camPos.set(cx + Math.cos(a) * r, Math.max(0.25, 0.7 + FREE.dist * Math.sin(FREE.pitch)), cz - Math.sin(a) * r); camLook.set(cx, 0.7, cz);
  }
  else if (c.orbit) { const a = t * 0.18; camPos.set(cx + Math.cos(a) * 7.5, 1.6 + Math.sin(t * 0.3) * 0.5, cz + Math.sin(a) * 7.5); camLook.set(cx, 0.6, cz); }
  else if (c.rigid) { const v = toWorld(c.off), dy = -vis.pitch * c.off[0] * 0.9; v.y += dy; camPos.copy(v); camLook.copy(toWorld(c.look)); if (GAME.cam === 3) camLook.y += dy; }
  else {
    const portrait = innerHeight > innerWidth;
    const target = toWorld([(c.off[0] - car.ax * 0.06) * (portrait ? 1.15 : 1), c.off[1] + (portrait ? 0.9 : 0), car.ay * 0.05]);
    camPos.lerp(target, 1 - Math.exp(-c.spring * dt));
    const dx = camPos.x - cx, dz = camPos.z - cz, d = Math.hypot(dx, dz); if (d < 4.5) { camPos.x = cx + dx / d * 4.5; camPos.z = cz + dz / d * 4.5; }
    camLook.copy(toWorld(c.look)); if (portrait) camLook.y -= 1.1;
  }
  if (GAME.look) { const L = GAME.look, w = L.world; camPos.copy(w ? new THREE.Vector3(L.p[0], L.p[1], -L.p[2]) : toWorld(L.p)); camLook.copy(w ? new THREE.Vector3(L.t[0], L.t[1], -L.t[2]) : toWorld(L.t)); camera.near = L.near || 0.05; camera.fov = L.fov || 50; camera.updateProjectionMatrix(); }   // director camera (filming, tests): car frame [fwd, up, right] or world
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (GAME.shake > 0.01 && !GAME.look) { const k = GAME.shake * (c.rigid ? 0.016 : 0.05); camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k * 1.6; camera.position.z += (Math.random() - 0.5) * k; camera.rotation.z += (Math.random() - 0.5) * k * 0.25; } GAME.shake = (GAME.shake || 0) * Math.exp(-(dt || 0.016) * 9);
}

// ---------- minimap ----------
let mm = null; GAME.mmN = 0;
function buildMinimap() {
  const el = $('minimap');
  if (GAME.track.drawMinimap) { el.hidden = false; mm = { city: true }; return; }
  const path = GAME.track.minimapPath?.();
  if (!path) { el.hidden = true; mm = null; return; }
  el.hidden = false; const xs = path.map(p => p[0]), ys = path.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), S = 110 / Math.max(x1 - x0, y1 - y0);
  mm = { path, tf: (x, y) => [10 + (x - x0) * S + (110 - (x1 - x0) * S) / 2, 10 + (y1 - y) * S + (110 - (y1 - y0) * S) / 2] };
}
function drawMinimap() {
  if (!mm || GAME.mmN++ % 3) return; const g = $('minimap').getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0);
  if (mm.city) { GAME.track.drawMinimap(g, GAME.ents.concat(mpDots()), 130, GAME.tour && !GAME.tour.done ? TOUR[GAME.tour.i] : null); return; }
  g.clearRect(0, 0, 130, 130);
  g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineJoin = 'round'; g.beginPath();
  mm.path.forEach((p, i) => { const [x, y] = mm.tf(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); if (GAME.track.closed) g.closePath(); g.stroke();
  GAME.ents.concat(mpDots()).forEach(e => { const [x, y] = mm.tf(e.car.x, e.car.y); g.fillStyle = e.isBot ? '#ffb020' : '#e3262f'; g.beginPath(); g.arc(x, y, e.isBot ? 4 : 5, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke(); });
}

// ---------- physics helpers ----------
const DT = 0.0005;
function playerControls(e, dt) {
  const car = e.car, v = car.vx, up = input.up, down = input.down;
  let wantThr = 0, wantBrk = 0;
  if (!car.reverse) {
    wantThr = up ? 1 : 0; wantBrk = down ? 1 : 0;
    if (down && !up && Math.abs(v) < (car.snowRes > 0 ? 1.1 : 0.6) && GAME.phase === 'go') { e.revHold += dt; if (e.revHold > (car.snowRes > 0 ? 0.08 : 0.35)) { car.setReverse(true); e.revHold = 0; } } else e.revHold = 0;
  } else {
    wantThr = down ? 0.7 : 0; wantBrk = up ? 1 : 0;
    if (up && !down && Math.abs(v) < (car.snowRes > 0 ? 1.1 : 0.6)) { e.revHold += dt; if (e.revHold > (car.snowRes > 0 ? 0.08 : 0.25)) { car.setReverse(false); e.revHold = 0; } } else e.revHold = 0;
  }
  e.thr += Math.max(-dt * 5, Math.min(dt * 4, wantThr - e.thr));
  e.brk += Math.max(-dt * 6, Math.min(dt * 6, wantBrk - e.brk));
  // steering limit: speed-sensitive like the stock rack; a drift angle kit raises the lock and lets you counter-steer fully while sliding
  const T = car.tune, S0 = car.spec, lock0 = stockTune(S0).lock, lockMax = T.lock * Math.PI / 180, kit = Math.max(0, (T.lock - lock0) / (60 - lock0)), beta = Math.abs(Math.atan2(car.vy, Math.max(Math.abs(car.vx), 1)));
  const sp = Math.max(car.speed, 1); let dmax = Math.min(lockMax, (S0.cla > 0 ? 2.0 : 1.15) * Math.min(1, car.env.mu * 1.8) * G * S0.wb / (sp * sp) * (1 + kit * 1.5));
  if (kit > 0 && beta > 0.12) dmax = Math.max(dmax, Math.min(lockMax, beta * 1.3 + 0.08));
  // buttons are digital, so steer progressively: a tap gives a small correction, holding winds on more lock;
  // letting go self-centres, and while sliding the caster lets the wheels follow the slide (natural counter-steer)
  const dir = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  if (dir !== (e.steerDir || 0)) { e.steerHold = 0; e.steerDir = dir; } else e.steerHold = (e.steerHold || 0) + dt;
  const frac = dir ? Math.min(1, 0.3 + e.steerHold * 1.5) : 0;
  const slideB = Math.atan2(car.vy, Math.max(Math.abs(car.vx), 1));
  const align = !dir && car.speed > 4 && Math.abs(slideB) > 0.08 ? Math.max(-dmax, Math.min(dmax, slideB * (GAME.carId === 'w210' || GAME.carId === 'm5e39' ? 0.72 : 0.55))) : 0;
  const want = dir ? dir * dmax * frac : align;
  const toward = Math.sign(want - e.steerCmd) === Math.sign(e.steerCmd) && want !== 0;
  const rate = (dir === 0 ? 3.0 : toward ? 1.2 : 2.6) * Math.max(0.3, Math.min(1, 12 / sp)) + 0.15;   // quicker back to centre / reversing than winding on
  e.steerCmd += Math.max(-rate * dt, Math.min(rate * dt, want - e.steerCmd));
  let ctl = { thr: e.thr, brk: (!up && !down && car.speed < 0.4) ? 0.3 : e.brk, steer: e.steerCmd, hand: input.hand ? 1 : 0 };
  // gas and brake together at a standstill: burnout (front brakes hold, rear wheels spin and heat the tyres)
  if (up && down && !car.reverse && car.speed < 3 && !(S0.front > 0)) { ctl.thr = 1; ctl.brk = 1; ctl.burn = true; e.thr = Math.max(e.thr, 0.9); }
  if (e.vis.dmg && car.speed > 2) ctl.steer += e.vis.dmg.pull;
  if (washM.on) ctl = { thr: 0, brk: 1, steer: 0, hand: 1 };
  if (forced.on) ctl = { thr: forced.thr, brk: forced.brk, steer: forced.steer, hand: forced.hand, burn: forced.burn ?? (forced.thr > 0.6 && forced.brk > 0.6 && car.speed < 3 && !car.reverse && !(S0.front > 0)) };
  if (GAME.autoPlayer) { e.ai = e.ai || new Bot(GAME.track, { latG: 0.82, brakeG: 0.82, laneOffset: e.lat0 || 0 }); ctl = { ...e.ai.drive(car, dt, GAME.ents.filter(o => o !== e).map(o => o.car)), hand: 0 }; }
  return ctl;
}
// car-car contact: each car = 3 circles along its axis; impulse with restitution, friction, yaw
const CIRC = [1.29, -0.21, -1.71], RAD = 0.93;
function collide(A, B) {
  const a = A.car, b = B.car; let hit = false;
  for (const ca of CIRC) for (const cb of CIRC) {
    const ax = a.x + Math.cos(a.yaw) * ca, ay = a.y + Math.sin(a.yaw) * ca, bx = b.x + Math.cos(b.yaw) * cb, by = b.y + Math.sin(b.yaw) * cb;
    let dx = bx - ax, dy = by - ay; const d = Math.hypot(dx, dy); if (d >= 2 * RAD || d < 1e-6) continue;
    hit = true; const nx = dx / d, ny = dy / d, pen = 2 * RAD - d;
    a.x -= nx * pen / 2; a.y -= ny * pen / 2; b.x += nx * pen / 2; b.y += ny * pen / 2;
    const va = worldVel(a), vb = worldVel(b);
    const rax = ax - a.x, ray = ay - a.y, rbx = bx - b.x, rby = by - b.y;
    const vax = va[0] - a.r * ray, vay = va[1] + a.r * rax, vbx = vb[0] - b.r * rby, vby = vb[1] + b.r * rbx;
    const vrel = (vbx - vax) * nx + (vby - vay) * ny; if (vrel >= 0) continue;
    crash(A, ax + nx * RAD, ay + ny * RAD, -nx, -ny, -vrel * 0.6); crash(B, bx - nx * RAD, by - ny * RAD, nx, ny, -vrel * 0.6);
    const raxn = rax * ny - ray * nx, rbxn = rbx * ny - rby * nx;
    const Ma = a.spec.m, Mb = b.spec.m, Ia = a.spec.iz, Ib = b.spec.iz;
    const j = -(1 + 0.25) * vrel / (1 / Ma + 1 / Mb + raxn * raxn / Ia + rbxn * rbxn / Ib);
    setWorldVel(a, va[0] - j * nx / Ma, va[1] - j * ny / Ma); a.r -= raxn * j / Ia;
    setWorldVel(b, vb[0] + j * nx / Mb, vb[1] + j * ny / Mb); b.r += rbxn * j / Ib;
  }
  return hit;
}
function worldVel(c) { const co = Math.cos(c.yaw), s = Math.sin(c.yaw); return [c.vx * co - c.vy * s, c.vx * s + c.vy * co]; }
function setWorldVel(c, X, Y) { const co = Math.cos(c.yaw), s = Math.sin(c.yaw); c.vx = X * co + Y * s; c.vy = -X * s + Y * co; }
function cityCollide(e, tr = GAME.track) {
  const car = e.car, cy = Math.cos(car.yaw), sy = Math.sin(car.yaw);
  for (const ca of CIRC) {
    const cx = car.x + cy * ca, cz = car.y + sy * ca; const hit = tr.contact(cx, cz, RAD); if (!hit) continue;
    const [nx, ny, pen] = hit; car.x += nx * pen; car.y += ny * pen;
    const v = worldVel(car); const rx = cx - car.x, ry = cz - car.y; const vpx = v[0] - car.r * ry, vpy = v[1] + car.r * rx; const vn = vpx * nx + vpy * ny;
    if (vn < 0) {
      crash(e, cx - nx * RAD, cz - ny * RAD, nx, ny, -vn);
      const M = car.spec.m, IZ = car.spec.iz, rn = rx * ny - ry * nx, j = -(1.25) * vn / (1 / M + rn * rn / IZ);
      setWorldVel(car, (v[0] + j * nx / M) * 0.94, (v[1] + j * ny / M) * 0.94); car.r += rn * j / IZ * 0.6;
      e.hitT = 0.5; if (!e.isBot && vn < -3) audio.thud();
    }
  }
}
function walls(e) {
  const tr = GAME.track, car = e.car;
  if (tr.city) { cityCollide(e); return; }
  if (GAME.mapId === 'lot') {
    if (tr.washSt && Math.hypot(car.x - tr.washSt.x, car.y - tr.washSt.y) < 16) { const segs = tr.washSegs = tr.washSegs || tr.washSt.colliders(); cityCollide(e, { contact: (x, y, R) => { for (const s of segs) { const dx = s.bx - s.ax, dy = s.by - s.ay, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / (dx * dx + dy * dy))), nx = x - s.ax - dx * t, ny = y - s.ay - dy * t, d = Math.hypot(nx, ny); if (d < R + s.r && d > 1e-6) return [nx / d, ny / d, R + s.r - d]; } return null; } }); }
    const L = 198.5; for (const k of ['x', 'y']) if (Math.abs(car[k]) > L) { car[k] = Math.sign(car[k]) * L; const v = worldVel(car); if (k === 'x') v[0] *= -0.2; else v[1] *= -0.2; setWorldVel(car, v[0], v[1]); car.r *= 0.5; e.hitT = 0.5; }
    return;
  }
  if (!tr.wallW) return;
  const n = tr.nearest(car.x, car.y, e.idx); if (Math.abs(n.lat) <= tr.wallW) return;
  const s = Math.sign(n.lat), over = Math.abs(n.lat) - tr.wallW, nx = -Math.sin(n.p.h) * s, ny = Math.cos(n.p.h) * s;
  car.x -= nx * over; car.y -= ny * over;
  const v = worldVel(car); const vn = v[0] * nx + v[1] * ny;
  if (vn > 0) { crash(e, car.x + nx * 1.6, car.y + ny * 1.6, -nx, -ny, vn); setWorldVel(car, (v[0] - 1.25 * vn * nx) * 0.85, (v[1] - 1.25 * vn * ny) * 0.85); car.r *= 0.6; e.hitT = 0.5; if (!e.isBot && vn > 3) audio.thud(); }
}

// ---------- one frame of game logic (also used by tests to fast-forward) ----------
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(1, 1, 1), yAxis = new THREE.Vector3(0, 1, 0);
let acc = 0;
function tick(dt) {
  const tr = GAME.track, P = GAME.player;
  // phase: countdown -> go
  if (GAME.phase === 'count') {
    GAME.countT -= dt;
    if (GAME.mapId === 'drag') { const st = GAME.countT > 1.5 ? -1 : GAME.countT > 1.0 ? 0 : GAME.countT > 0.5 ? 1 : GAME.countT > 0 ? 2 : 3; tr.setTree(st); }
    if (GAME.countT <= 0) { GAME.phase = 'go'; GAME.goT = GAME.simT; if (GAME.mapId === 'drag') tr.setTree(3); }
  }
  for (const e of GAME.ents) {
    let ctl = e.isBot ? (e.ai ? { ...e.ai.drive(e.car, dt, GAME.ents.filter(o => o !== e).map(o => o.car)), hand: 0 } : { thr: 0, brk: 1, steer: 0, hand: 0 }) : playerControls(e, dt);
    if (e.isBot && GAME.mapId === 'drag') { ctl.steer = Math.max(-0.02, Math.min(0.02, -(e.car.y - 3.0) * 0.02 - e.car.yaw * 0.5)); }
    if (e.finished && e.isBot) ctl = { thr: 0, brk: 0.4, steer: ctl.steer, hand: 0 };
    if (GAME.phase === 'count') {
      if (!e.isBot && GAME.mapId === 'drag' && ctl.thr > 0.3 && GAME.countT < 1.5 && !GAME.falseStart) { GAME.falseStart = true; tr.setTree(4); toast('Фальстарт!'); }
      ctl.brk = 1; if (e.isBot) ctl.thr = GAME.countT < 0.6 ? 0.25 : 0;           // bot brings revs up before the green
    }
    if (tr.city || weather.id !== 'clear') { const c = e.car, a = Math.cos(c.yaw), b = Math.sin(c.yaw), W = c.spec.wpos; if (weather.id === 'snow') for (let i = 0; i < 4; i++) { const ld = 0.34 * (Math.abs(c.vx) > 0.15 ? Math.sign(c.vx) : c.reverse ? -1 : 1); c.depth[i] = weather.depthAt(c.x + (W[i][0] + ld) * a - W[i][1] * b, c.y + (W[i][0] + ld) * b + W[i][1] * a, c.surfaceMu[i]); } else c.depth.fill(0); }
    if (e.isBot && GAME.mapId === 'drag' && GAME.phase === 'go' && GAME.simT - GAME.goT < e.react) ctl = { thr: 0, brk: 1, steer: 0, hand: 0 };
    e.ctl = ctl; e.car.lineLock = !!ctl.burn;
    const n = tr.nearest(e.car.x, e.car.y, e.idx); e.idx = n.i; e.lat = n.lat; e.n = n;
    if (tr.city) {
      const cy = Math.cos(e.car.yaw), sy = Math.sin(e.car.yaw);
      const WPOS = e.car.spec.wpos;
      for (let i = 0; i < 4; i++) e.car.surfaceMu[i] = tr.surfaceAt(e.car.x + WPOS[i][0] * cy - WPOS[i][1] * sy, e.car.y + WPOS[i][0] * sy + WPOS[i][1] * cy);
      if (tr.isWater(e.car.x, e.car.y)) { e.waterT = (e.waterT || 0) + dt; e.car.vx *= Math.exp(-dt * 2.5); e.car.vy *= Math.exp(-dt * 2.5); if (e.waterT > 0.8) { e.waterT = 0; respawn(e, 'Машина в Ишиме — вернули на дорогу'); } } else e.waterT = 0;
      continue;
    }
    for (let i = 0; i < 4; i++) {
      if (GAME.mapId === 'lot') { e.car.surfaceMu[i] = 1.0; continue; }
      const WPOS = e.car.spec.wpos, dl = e.car.yaw - n.p.h; const lat = n.lat + WPOS[i][0] * Math.sin(dl) + WPOS[i][1] * Math.cos(dl);
      e.car.surfaceMu[i] = tr.surfaceMu(lat);
    }
  }
  acc += dt; let sub = 0;
  while (acc >= DT) {
    for (const e of GAME.ents) e.car.step(DT, e.ctl.thr, e.ctl.brk, e.ctl.steer, e.ctl.hand);
    if (++sub % 8 === 0) for (let i = 0; i < GAME.ents.length; i++) for (let j = i + 1; j < GAME.ents.length; j++) if (collide(GAME.ents[i], GAME.ents[j])) { GAME.ents[i].hitT = GAME.ents[j].hitT = 0.4; }
    acc -= DT; GAME.simT += DT;
  }
  if (GAME.traffic) { const big = GAME.traffic.hit(P, crash, worldVel, setWorldVel); if (big > 2.5) { P.hitT = 0.5; audio.thud(); } }
  for (const e of GAME.ents) { if (tr.city) kerbs(e, dt); walls(e); e.hitT = Math.max(0, (e.hitT || 0) - dt); }
  // progress, laps, drag timing
  for (const e of GAME.ents) {
    const n = tr.nearest(e.car.x, e.car.y, e.idx); e.idx = n.i;
    if (tr.closed) {
      let ds = n.s - e.prevS; if (ds < -tr.length / 2) ds += tr.length; if (ds > tr.length / 2) ds -= tr.length; e.prevS = n.s;
      const lapBefore = Math.floor(e.total / tr.length); e.total += ds; const lapNow = Math.floor(e.total / tr.length);
      if (GAME.phase === 'go') e.lapT += dt;
      if (lapNow > lapBefore && GAME.phase === 'go') {
        // total starts just behind the line: crossing it begins lap 1, every further crossing completes a lap
        if (lapNow >= 1) { e.laps.push(e.lapT); if (!e.best || e.lapT < e.best) e.best = e.lapT; if (!e.isBot) toast(`Круг ${lapNow}: ${fmtT(e.lapT)}${e.best === e.lapT && lapNow > 1 ? ' — лучший' : ''}`); }
        e.lapT = 0;
        if (GAME.mode === 'race' && lapNow >= 3 && !e.finished) { e.finished = true; e.finishT = GAME.simT - GAME.goT; if (!GAME.result) GAME.result = { winner: e, t: e.finishT }; }
      }
    } else if (GAME.mapId === 'drag' && GAME.phase === 'go') {
      const d = e.drag || (e.drag = { rt: null, t60: null, t8: null, v8: null, et: null, trap: null });
      const t = GAME.simT - GAME.goT, front = e.car.x + 2.2;
      if (d.rt === null && e.ctl.thr > 0.3) d.rt = t;
      if (d.t60 === null && front >= 18.288) d.t60 = t;
      if (d.t8 === null && front >= tr.finish / 2) { d.t8 = t; d.v8 = e.car.vx * 3.6; }
      if (d.et === null && front >= tr.finish) { d.et = t; d.trap = e.car.vx * 3.6; e.finished = true; if (!GAME.result) GAME.result = { winner: e, t }; }
    }
  }
  // drift score (player): slip angle > 10 deg above 30 km/h; combo multiplier grows while you hold it
  if ((GAME.mode === 'drift') && GAME.phase === 'go') {
    const car = P.car, D = GAME.drift, beta = Math.abs(Math.atan2(car.vy, Math.max(Math.abs(car.vx), 0.1))) * 57.3, kmh = car.speed * 3.6;
    const off = car.surfaceMu.some(m => m < 0.9);
    if (beta > 10 && kmh > 30 && !off && !(P.hitT > 0)) {
      D.combo += dt * (beta - 6) * kmh * 0.06 * D.mult; D.held += dt; D.idle = 0;
      if (D.held > 2) { D.mult = Math.min(5, D.mult + 0.5); D.held = 0; }
      D.angle = beta;
    } else {
      D.idle += dt; D.angle = 0;
      if ((off || P.hitT > 0) && D.combo > 0) { D.combo = 0; D.mult = 1; D.held = 0; toast(off ? 'Сход с трассы — комбо сгорело' : 'Удар — комбо сгорело'); }
      if (D.idle > 1.5 && D.combo > 0) { D.score += Math.round(D.combo); D.combo = 0; D.mult = 1; D.held = 0; if (D.score > D.best) { D.best = D.score; store.set('drift_' + GAME.mapId, D.best); } }
    }
  }
}
const fmtT = t => t == null ? '—' : (t >= 60 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : t.toFixed(2)).replace('.', ',');

// ---------- render loop ----------
{ const sc = document.createElement('script'); sc.src = fileUrl('sounds.js'); sc.async = true; sc.onload = () => audio.arrived(); document.head.appendChild(sc); }
let adminTick = null; let last = performance.now(), fpsAcc = 0, fpsN = 0, fps = 60;
// Frame pacing: a 120 or 144 Hz screen would otherwise make the graphics chip do two or three times the work (heat, fan, a choppy stream).
// Every n-th screen refresh is used, so motion stays even. Menu and pause need only a few frames a second.
function setCap(c) { PACE.cap = c; gfx.eco = c === 30; store.set('fps', c); GAME.dyn = null; gfx.scale = 1; resize(); }
let touchT = 0; for (const e of ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchmove']) addEventListener(e, () => { touchT = performance.now(); }, { passive: true, capture: true });
const restT = now => { const P = GAME.player; if (!P || P.car.speed > 0.3 || P.ctl.thr > 0.02 || forced.on || GAME.phase === 'count' || washM.on) touchT = now; return (now - touchT) / 1000; };
function skipFrame(now) {
  if (PACE.prev) { PACE.s.push(now - PACE.prev); if (PACE.s.length >= 30) { PACE.s.sort((a, b) => a - b); PACE.hz = Math.max(30, Math.min(360, 1000 / Math.max(2, PACE.s[6]))); PACE.s = []; } } PACE.prev = now;
  if (loaded && GAME.track && (GAME.paused || !GAME.started) && (!net.active || net.pub)) return now - last < 62;
  // the car stands and nobody touches anything: twenty frames a second are enough
  if (loaded && GAME.track && !mp.remotes.size && !GAME.traffic?.near && restT(now) > 4) return now - last < 46;
  const n = Math.max(1, Math.floor((PACE.hz + 4) / PACE.cap)); PACE.k = (PACE.k + 1) % n; return PACE.k !== 0;
}
function frame(now) {
  if (GAME.lost) return;
  if (!GAME.manual) { requestAnimationFrame(frame); if (skipFrame(now)) return; } PACE.drawn++;
  const raw = (now - last) / 1000; last = now; let dt = Math.min(0.1, raw) * (GAME.slow || 1); if (adminTick) adminTick(Math.min(0.1, raw) * (GAME.slow || 1));
  fpsAcc += raw; fpsN++; if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  if (!loaded || !GAME.track) { if (!GAME.noDraw) renderer.render(scene, camera); return; }
  if (GAME.paused || !GAME.started) dt = 0;
  const NV = GAME.player.vis; if (NV.drawScreens && GAME.track.drawMinimap && ((GAME.navN = (GAME.navN || 0) + 1) % 24 === 1 || !NV.navCanvas)) { NV.navCanvas = NV.navCanvas || Object.assign(document.createElement('canvas'), { width: 384, height: 384 }); GAME.track.drawMinimap(NV.navCanvas.getContext('2d'), GAME.ents, 384, null); }
  if (dt > 0) { tick(dt); battery(dt); engineHealth(dt); shards.update(dt); const w = GAME.player.vis.ws; if (w && w.ok) { w.mode = GAME.wiper; w.update(dt, GAME.player.car, weather.env, GAME.night, (k, d) => audio.wiper(k, d)); } }
  const P = GAME.player, car = P.car, tr = GAME.track;
  // indicators auto-cancel after the turn
  if (GAME.ind && !GAME.hazard) { if (GAME.indYaw == null) GAME.indYaw = car.yaw; if (Math.abs(car.yaw - GAME.indYaw) > 0.5 && Math.abs(car.steer) < 0.01) { GAME.ind = 0; GAME.indYaw = null; updateButtons(); } } else GAME.indYaw = null;
  for (const e of GAME.ents) {
    const braking = e.ctl.brk > 0.05 && e.car.speed > 0.2 || (!e.isBot && (e.car.reverse ? input.up : input.down) && e.car.speed < 0.2) || (!e.isBot && forced.on && forced.brk > 0.05) || (e.isBot && GAME.phase === 'count');
    const lights = e.isBot ? GAME.night : GAME.lights;
    e.vis.update(e.car, dt, { lights, high: !e.isBot && GAME.high, indL: !e.isBot && (GAME.hazard || GAME.ind === -1), indR: !e.isBot && (GAME.hazard || GAME.ind === 1), braking, night: GAME.night, fog: !e.isBot && GAME.fog }, GAME.simT);
    // skid marks
    const cy = Math.cos(e.car.yaw), sy = Math.sin(e.car.yaw), WPOS = e.car.spec.wpos;
    for (let i = 0; i < 4; i++) {
      const slide = Math.abs(e.car.kap[i]) > 0.18 || Math.abs(e.car.alpha[i]) > 0.16;
      const wx = e.car.x + WPOS[i][0] * cy - WPOS[i][1] * sy, wy = e.car.y + WPOS[i][0] * sy + WPOS[i][1] * cy;
      if (slide && weather.id === 'clear' && e.car.speed > 2 && e.car.surfaceMu[i] > 0.9 && dt > 0) {
        e.sk = e.sk || [null, null, null, null]; const lp = e.sk[i];
        if (!lp || Math.hypot(wx - lp[0], wy - lp[1]) > 0.45) { tmpQ.setFromAxisAngle(yAxis, e.car.yaw + Math.PI / 2); tmpV.set(wx, 0.052, -wy); tmpM.compose(tmpV, tmpQ, tmpS); skids.setMatrixAt(skidI, tmpM); skidI = (skidI + 1) % SKID_N; skids.instanceMatrix.needsUpdate = true; e.sk[i] = [wx, wy]; }
      } else if (e.sk) e.sk[i] = null;
    }
  }
  mpFrame(dt, now);
  if (P.vis.blinkOn !== GAME._lastBlink && (GAME.hazard || GAME.ind)) audio.tick(P.vis.blinkOn); GAME._lastBlink = P.vis.blinkOn;
  for (const e of GAME.ents) { if (!e.vis.root.visible) continue; const X = e.exf && e.exf.vis === e.vis ? e.exf : (e.exf = new ExhaustFx(e.vis)); X.update(dt, e.car, e.ctl || {}, weather.env, smoke, gfx.q === 'low' && e !== P); }
  if (weather.id === 'snow' && weather.snow.near && dt > 0) { for (const e of GAME.ents) weather.drive(e, e.car, dt, e === P ? k => { audio.kerb(0.35 + 0.5 * k); GAME.shake = Math.max(GAME.shake || 0, 0.7 * k); } : null); for (const r of mp.remotes.values()) if (r.vis && r.ghost && r.vis.root.visible) weather.drive(r, r.ghost, dt); } else if (weather.id !== 'snow') for (const e of GAME.ents) e.car.snowY = (e.car.snowY || 0) * 0.9;
  // snow sticks to the tyres and is thrown off on a clean road
  { const k = weather.id === 'snow' ? 0.55 * (P.caked || 0) : 0; if (Math.abs(k - (P.cakeK || 0)) > 0.02) { P.cakeK = k; for (const mt of Object.values(P.vis.tyreMats || {})) for (const m of [].concat(mt)) if (m?.color) { m.userData.c0 = m.userData.c0 || m.color.clone(); m.color.copy(m.userData.c0).lerp(cakeC, k); } } }
  smoke.update(dt, GAME.ents.map(e => { const B = e.vis.meta?.box; return [e.car.x, -e.car.y, Math.cos(e.car.yaw), Math.sin(e.car.yaw), B ? (B[1] - B[0]) / 2 : 2.4, B ? B[2] / 2 : 0.9]; })); weather.update(dt, camera.position, tmpV.set(car.vx * Math.cos(car.yaw) - car.vy * Math.sin(car.yaw), 0, -(car.vx * Math.sin(car.yaw) + car.vy * Math.cos(car.yaw))), { interior: !!CAMS[GAME.cam].rigid, night: GAME.night, low: gfx.q === 'low', px: gfx.ih || renderer.domElement.height, car, q: gfx.q });
  tr.update(P.n ? P.n.s : 0, car); GAME.traffic?.update(dt, car, GAME.ents.map(e => e.car), (performance.now() - tr.t0) / 1000, GAME.night, { horn: () => audio.far(8), cam: camera });
  ground.position.set(car.x, -0.03, -car.y); ground.material.map.offset.set(car.x / 15, car.y / 15);
  gfx.sky.position.set(car.x, 0, -car.y); clouds.position.set(car.x, 0, -car.y); clouds.material.uniforms.uTime.value = now / 1000;
  gfx.setSpeed(Math.max(0, Math.min(1, (car.speed * 3.6 - 130) / 170)) * (CAMS[GAME.cam].rigid ? 0.6 : 1));
  sky.position.set(car.x, 0, -car.y); stars.position.set(car.x, 0, -car.y);
  sunShade.place(car.x, -car.y, gfx.sunDir); if ((sunShade.age += dt) > 6) { sunShade.age = 0; sunShade.dirty = true; }
  if (tr.city) cityHud(dt);
  { const Q = car.strut, run = GAME.started && !GAME.paused; audio.suspension(run ? Math.max(...Q) : 0, run && Q.some(q => q >= 1), car.speed, 1 / 60); }
  const maxSlip = Math.max(...car.kap.map(Math.abs), ...car.alpha.map(a => Math.abs(a) * 1.1));
  audio.update(car.misfire > 0 ? car.rpm * (1 + (Math.random() - 0.5) * 0.10 * car.misfire) * (Math.sin(GAME.simT * car.rpm / 9.55 / 4) > 0.6 ? 1 - 0.12 * car.misfire : 1) : car.rpm, P.ctl.thr * (car.misfire > 0 && Math.random() < 0.3 ? 0.2 : 1), car.speed, GAME.started && !GAME.paused && car.speed > 3 && car.surfaceMu[0] > 0.9 ? Math.max(0, Math.min(1, (maxSlip - (car.vx < -0.5 ? 0.45 : 0.14)) * 4)) : 0, { health: car.engK, misfire: car.misfire, grass: car.surfaceMu[0] < 0.9 && car.speed > 0.5 && weather.id !== 'snow', snow: weather.id === 'snow', spin: Math.abs(car.w[2] * car.spec.rr - car.vx), shift: car.shiftT > 0, reverse: car.reverse, flat: car.flat.some(Boolean) });
  P.vis.outside = !CAMS[GAME.cam].rigid; LOD.h = gfx.ih || renderer.domElement.height; LOD.far = scene.fog.far * 1.03;
  // on phones and weak computers the car seen from behind is a joined copy; the real one comes back for the cabin, open doors, the wash and close looks
  { const v = P.vis, D = v.dmg?.state, whole = !D || !(D.front || D.rear || D.left || D.right); setLite(v, (GAME.dyn?.lite || GAME.forceLite) && GAME.started && !GAME.paused && v.outside && !washM.on && !GAME.hoodView && whole && v.doorA < 0.01 && v.trunkA < 0.01 && !(v.hoodA > 0.01) && !v.doors && !v.trunk && !v.hood && car.speed > 1.2 || (v.lite?.on && car.speed > 0.1 && whole && v.outside && !washM.on), liteErr()); }
  updateCamera(dt, now / 1000);
  if (washM.on) { washM.keys = input; if (!GAME.look) washM.camera(camera, car, dt); washM.update(dt, camera, audio); }
  else if (tr.washSt) { const inB = tr.washSt.bayOf(car) >= 0; if (!inB) GAME.washSkip = false; $('washgo').hidden = !(inB && car.speed < 0.6 && !GAME.washSkip); }
  else $('washgo').hidden = true;
  audio.cabin = !!CAMS[GAME.cam].rigid && GAME.cam === 3;
  smoke.setViewport(gfx.ih || renderer.domElement.height, camera.fov);
  hud(dt); drawMinimap();
  if (GAME.noDraw) return;   // network tests: logic only
  workLamp(P.vis, car);
  if (!GAME.night) updateReflections(car); else GAME.player.vis.setEnvMap(null);
  updateMirrors();
  { const W = gfx.world = gfx.world || { box: new THREE.Vector3(2.9, 1.7, 1.15) }, k = GAME.cam * 10 + (GAME.hoodView ? 1 : 0) + (GAME.look ? 2 : 0); W.car = P.vis.root; W.body = P.vis.parts.Body; W.speed = car.speed; W.wet = weather.id === 'rain' ? 1 : weather.id === 'ice' ? 0.55 : 0; W.dull = weather.id === 'rain' || weather.id === 'snow'; W.over = [smoke.points, weather.rain, weather.flakes]; W.movers = [...(GAME.traffic?.cars || []), ...GAME.ents.slice(1).map(e => e.car), ...[...mp.remotes.values()].map(q => q.ghost).filter(Boolean)]; W.cut = k !== W.k; W.k = k; const B = P.vis.meta?.box; if (B) W.box.set(Math.max(Math.abs(B[0]), Math.abs(B[1])) + 0.12, (B[3] || 1.5) + 0.12, B[2] / 2 + 0.14); }
  renderer.info.reset(); renderer.shadowMap.needsUpdate = true; gfx.timed(() => gfx.render());
  // adaptive resolution: keep phones near 60 fps (or at least smooth) without the user touching settings
  // the player's own car always keeps its full model; only a phone that cannot hold 30 frames with everything else turned down gets the light copy
  // first the resolution within the sharp range, then the drawing distance of small things; both come back when there is headroom
  { const D = GAME.dyn = GAME.dyn || { t: 0, n: 0, acc: 0, lod: 1, good: 0, warm: 0, slow: 0 }; const fdt = Math.min(0.25, raw || 0.016); D.warm += fdt; if (restT(now) > 3.9) { D.acc = D.n = 0; D.warm = 2; } if (D.warm > 3) { D.acc += fdt; D.n++; }
    if (D.acc > 1.6 && !GAME.manual && GAME.started && !GAME.paused) { const T = Math.max(PACE.cap, PACE.hz / Math.max(1, Math.floor((PACE.hz + 4) / PACE.cap))) / 60; const fps = D.n / D.acc; D.acc = 0; D.n = 0; GAME.fps = Math.round(fps);
      const room = 1000 / (60 * T), hot = gfx.gpu > room * 0.6, cool = !gfx.gpu || gfx.gpu < room * 0.38;   // the chip should rest about half of the time: that is what keeps the laptop and the phone cool
      if (fps >= 48 * T && hot) { D.good = 0; if ((gfx.scale || 1) > 0.9) gfx.setScale(Math.max(0.9, (gfx.scale || 1) - 0.05)); else if (D.lod > 0.85) { D.lod -= 0.05; applyLod(); } }   // smooth but warm: save only what the eye does not notice
      else if (fps < 48 * T) { D.good = 0; gfx.dire = fps < 36 * T; if (gfx.atFloor && gfx.q === 'low' && D.lod <= 0.71 && fps < 30 * T) D.lite = true; if (!gfx.atFloor || (gfx.dire && !gfx.atMin)) gfx.setScale((gfx.scale || 1) - (fps < 32 * T ? 0.14 : 0.07)); else if ((fps < 44 * T || gfx.gpu > room * 0.75) && D.lod > 0.7) { D.lod -= 0.15; applyLod(); } else if (fps < 44 * T && gfx.live) { gfx.noLive = true; resize(); toast('Живая картинка тяжела для устройства: включил обычную'); } else if (fps < 42 * T && ++D.slow >= 2 && !store.get('quality', '') && gfx.q !== 'low') { D.slow = 0; gfx.setQuality(gfx.q === 'high' || gfx.q === 'ultra' ? 'medium' : 'low'); applyShadowQuality(); resize(); D.lod = 1; D.warm = 0; applyView(); toast('Графика проще: так плавнее'); } else if (fps < 42 * T && PACE.cap === 60 && D.slow >= 3) { PACE.cap = 30; D.slow = 0; toast('Включил ровные 30 кадров: устройству тяжело'); } }
      else if (fps > 56 * T && cool && ++D.good >= 2) { D.good = 0; D.slow = 0; if (D.lod < 1) { D.lod = Math.min(1, D.lod + 0.1); applyLod(); } else gfx.setScale((gfx.scale || 1) + 0.06); } } }
}

function updatePanels() {
  $('street').hidden = !GAME.track?.city; $('tourbox').hidden = !GAME.tour; $('racebox').hidden = !(GAME.track?.closed); $('driftbox').hidden = GAME.mode !== 'drift'; $('dragbox').hidden = GAME.mapId !== 'drag'; $('resultbox').hidden = true;
}
const TXT = {}; function txt(id, v) { v = String(v); if (TXT[id] !== v) { TXT[id] = v; $(id).textContent = v; } }   // the page is laid out again only when a number really changed
function hud(dt) {
  const P = GAME.player, car = P.car;
  txt('spd', Math.round(Math.abs(car.vx) * 3.6));
  const SPc = car.spec, seq = SPc.trans === 'seq';
  txt('gear', car.reverse ? 'R' : seq ? (car.speed < 0.2 && P.ctl.thr < 0.05 ? 'N' : String(car.gear)) : (car.speed < 0.2 && P.ctl.thr < 0.05 ? 'D' : 'D' + car.gear));
  $('rpmbar').style.width = (Math.min(1, car.rpm / (SPc.limit + 800)) * 100).toFixed(1) + '%'; $('rpmbar').classList.toggle('red', car.rpm > SPc.limit - (seq ? 400 : 250));
  if (seq && car.gear > (GAME._gear || 1) && P.ctl.thr > 0.5) audio.shiftCut(); GAME._gear = car.gear;
  txt('rpm', Math.round(car.rpm / 10) * 10);
  const lamp = (id, on) => $(id).classList.toggle('on', !!on);
  const blink = (GAME.simT % 0.8) < 0.42;
  lamp('l-abs', car.absActive && car.speed > 1); lamp('l-asr', car.tcCut > 0.05 || car.espActive); lamp('l-esp', !car.esp);
  lamp('l-low', GAME.lights && !GAME.high); lamp('l-high', GAME.high); lamp('l-left', (GAME.hazard || GAME.ind === -1) && blink); lamp('l-right', (GAME.hazard || GAME.ind === 1) && blink);
  { const t = car.tT, tr2 = Math.round((t[2] + t[3]) / 2), tf = Math.round((t[0] + t[1]) / 2), el = $('tyre'); el.textContent = `шины ${tf}°/${tr2}°`; el.style.color = tr2 > 125 ? '#ff6a4d' : tr2 > 70 ? '#4be07a' : ''; }
  txt('odo', (car.odo / 1000).toFixed(1) + ' км');
  txt('gl', (Math.hypot(car.ax, car.ay) / G).toFixed(2).replace('.', ',') + ' g');
  $('offroad').hidden = !(car.surfaceMu.filter(m => m < 0.9).length >= 2);
  // countdown
  const cd = $('count');
  if (GAME.phase === 'count' && GAME.mapId !== 'drag') { cd.hidden = false; cd.textContent = Math.ceil(GAME.countT); }
  else if (GAME.phase === 'go' && GAME.goT != null && GAME.simT - GAME.goT < 0.9 && GAME.mapId !== 'drag' && GAME.mode === 'race') { cd.hidden = false; cd.textContent = 'СТАРТ'; }
  else cd.hidden = true;
  // race / lap panel
  if (GAME.track.closed) {
    const L = GAME.track.length, done = Math.max(0, Math.floor(P.total / L));
    let html = '';
    if (GAME.mode === 'race') {
      const order = [...GAME.ents, ...mpRaceEnts()].sort((a, b) => (b.finished ? 1e9 - b.finishT : b.total) - (a.finished ? 1e9 - a.finishT : a.total));
      const pos = order.indexOf(P) + 1; const other = net.active ? order[pos === 1 ? 1 : pos - 2] : GAME.ents.find(e => e !== P);
      const gap = other ? (other.total - P.total) : 0, who = net.active ? (other ? other.name : '') : 'бот';
      html = `<div class="big">${pos}<small>/${order.length}</small></div><div><b>Круг ${Math.min(3, done + 1)}/3</b><span>${fmtT(P.lapT)}</span><span>лучший ${fmtT(P.best)}</span><span>${!other ? '' : gap > 0 ? who + ' впереди ' + Math.round(gap) + ' м' : 'отрыв ' + Math.round(-gap) + ' м'}</span></div>`;
    } else html = `<div><b>Круг ${done + 1}</b><span>${fmtT(P.lapT)}</span><span>лучший ${fmtT(P.best)}</span></div>`;
    $('racebox').innerHTML = html;
  }
  if (GAME.mode === 'drift') {
    const D = GAME.drift;
    $('driftbox').innerHTML = `<div class="dscore">${Math.round(D.score + D.combo).toLocaleString('ru-RU')}</div><div class="dline">${D.combo > 0 ? `+${Math.round(D.combo)} × ${D.mult.toFixed(1).replace('.', ',')} · ${Math.round(D.angle || 0)}°` : 'держите занос: угол × скорость'}</div><div class="dline">рекорд ${D.best.toLocaleString('ru-RU')}</div>`;
    $('driftbox').classList.toggle('hot', D.combo > 0);
  }
  if (GAME.mapId === 'drag') {
    const d = P.drag || {}; const b = GAME.ents.find(e => e.isBot); const bd = b?.drag || {};
    const row = (n, a, c) => `<tr><td>${n}</td><td>${a}</td>${b ? `<td>${c}</td>` : ''}</tr>`;
    const tr = GAME.track;
    $('dragbox').innerHTML = `<table><tr><th></th><th>Вы</th>${b ? '<th>Бот</th>' : ''}</tr>` +
      row('Реакция', fmtT(d.rt), fmtT(bd.rt)) + row('60 ft', fmtT(d.t60), fmtT(bd.t60)) + row('1/8 мили', d.t8 ? `${fmtT(d.t8)} · ${Math.round(d.v8)}` : '—', bd.t8 ? `${fmtT(bd.t8)} · ${Math.round(bd.v8)}` : '—') +
      row('1/4 мили', d.et ? `${fmtT(d.et)} · ${Math.round(d.trap)}` : '—', bd.et ? `${fmtT(bd.et)} · ${Math.round(bd.trap)}` : '—') + '</table>' +
      (GAME.phase === 'count' ? `<div class="dline">${GAME.falseStart ? 'Фальстарт! ' : ''}Ждите зелёный — газ раньше времени = фальстарт</div>` : '');
  }
  // results
  if (GAME.result && !GAME.resultShown && (GAME.mapId === 'drag' ? GAME.ents.every(e => e.finished) || GAME.simT - GAME.goT > GAME.result.t + 6 : true)) {
    GAME.resultShown = true; const w = GAME.result.winner, win = w === P;
    let txt = '';
    if (GAME.mapId === 'drag') { const d = P.drag || {}; txt = `<b>${GAME.falseStart ? 'Фальстарт' : win || !GAME.ents.find(e => e.isBot) ? 'Победа' : 'Бот быстрее'}</b><span>1/4 мили: ${fmtT(d.et)} с · ${Math.round(d.trap || 0)} км/ч</span><span>реакция ${fmtT(d.rt)} с</span>`; }
    else if (net.active) txt = mpResultHtml();
    else txt = `<b>${win ? 'Победа!' : 'Бот победил'}</b><span>Время: ${fmtT(w.finishT)} с</span><span>Лучший круг: ${fmtT(P.best)}</span>`;
    $('resultbox').innerHTML = txt + '<div class="rbtn"><button data-r="restart">Ещё раз</button><button data-r="menu">Меню</button></div>';
    $('resultbox').hidden = false;
    $('resultbox').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { $('resultbox').hidden = true; GAME.resultShown = false; command(b.dataset.r); });
  }
  if (!GAME.result) GAME.resultShown = false;
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').hidden = true; }
}

// ---------- multiplayer ----------
// Every browser drives its own car with full physics and sends a compact state 15 times a second; other players'
// cars are drawn from those states, 120 ms behind real time so the motion can be interpolated smoothly.
const MP_DELAY = 120;
const mpMe = () => ({ name: (store.get('mpname', '') || 'Игрок').slice(0, 16), car: GAME.carId, paint: GAME.paint, rim: GAME.rim });
function mpSlot() { const i = net.roster().findIndex(p => p.id === net.id); return Math.max(0, i); }
function gridPose(k) {   // two columns, 9 m between rows
  const b = GAME.track.startPose(k % 2), back = Math.floor(k / 2) * 9;
  return { x: b.x - Math.cos(b.yaw) * back, y: b.y - Math.sin(b.yaw) * back, yaw: b.yaw };
}
function mpMeCheck() { if (!net.active) return; const me = mpMe(), k = JSON.stringify(me); if (k !== mp.lastMe) { mp.lastMe = k; net.updateMe(me); } }
function mpLabel(r) {
  if (!r.vis) return;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = '800 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(250, g.measureText(r.name).width + 28); g.fillStyle = 'rgba(10,12,16,0.72)'; g.beginPath(); g.roundRect((256 - w) / 2, 8, w, 48, 18); g.fill();
  g.fillStyle = '#fff'; g.fillText(r.name, 128, 33);
  if (r.label) { r.vis.root.remove(r.label); r.label.material.map.dispose(); r.label.material.dispose(); }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  const h = META[r.car] ? META[r.car].box[3] : 1.45; sp.position.set(0, h + 0.55, 0); sp.scale.set(2.4, 0.6, 1); sp.renderOrder = 10; r.vis.root.add(sp); r.label = sp;
}
function mpAddRemote(p) {
  const r = { id: p.id, name: p.name, car: p.car, paint: p.paint, rim: p.rim, buf: [], vis: null, ghost: null, p: -1e9, fin: null };
  mp.remotes.set(p.id, r);
  if (!CARS[p.car]) return;
  loadModel(p.car).then(model => {
    if (mp.remotes.get(p.id) !== r) return;
    const spec = CARS[p.car].spec;
    r.vis = new CarVisual(scene, model, { paint: paintsOf(p.car)[(p.paint | 0) % 5].hex, beam: false, smoke: null, spec }); addBlob(r.vis); if (p.rim && rimsOf(p.car)?.some(q => q.id === p.rim)) r.vis.setRims(p.rim); setLite(r.vis, true, gfx.q === 'low' ? 0.005 : 0.003);
    r.ghost = { x: 0, y: 0, yaw: 0, flat: [0, 0, 0, 0], strut: [0, 0, 0, 0], vx: 0, vy: 0, ax: 0, ay: 0, steer: 0, wang: [0, 0, 0, 0], rpm: 900, speed: 0, reverse: false, gear: 1, spec, env: weather.env, misfire: 0, odo: 0, esp: true, depth: [0, 0, 0, 0],
      surfaceMu: [0, 0, 0, 0], w: [0, 0, 0, 0], alpha: [0, 0, 0, 0], kap: [0, 0, 0, 0], fz: [0, 0, 0, 0] };
    r.vis.root.visible = false; mpLabel(r);
  }).catch(() => {});
}
function mpDropRemote(id) { const r = mp.remotes.get(id); if (!r) return; if (r.vis) r.vis.remove(scene); mp.remotes.delete(id); }
function mpSyncRemotes(list) {
  const ids = new Set();
  for (const p of list) {
    if (p.id === net.id) continue; ids.add(p.id);
    const r = mp.remotes.get(p.id);
    if (r && r.car === p.car && r.paint === p.paint && r.rim === p.rim) { if (r.name !== p.name) { r.name = p.name; mpLabel(r); } continue; }
    if (r) mpDropRemote(p.id);
    mpAddRemote(p);
  }
  for (const id of [...mp.remotes.keys()]) if (!ids.has(id)) mpDropRemote(id);
}
function mpApplySession(s) {
  if (!s) return; mp.session = s;
  if (!MODES[s.map] || !MODES[s.map].some(m => m[0] === s.mode)) return;
  if (s.sn && SEASONS[s.sn]) GAME.season = s.sn; if (s.wx && WEATHER[s.wx]) { GAME.weather = s.wx; if ((s.wx === 'snow' || s.wx === 'ice')) GAME.season = 'winter'; } if (s.night != null) GAME.night = !!s.night;
  setupSession(s.map, s.mode, GAME.paint);
  GAME.started = true; GAME.paused = false; $('intro').hidden = true; audio.start(); buildMenu();
  toast(s.mode === 'race' ? 'Гонка! Старт через 3 секунды' : 'Хост начал заезд');
}
function mpLeave() {
  net.leave(); for (const id of [...mp.remotes.keys()]) mpDropRemote(id);
  mp.session = null; mp.lastMe = ''; mp.fins.clear(); document.body.classList.remove('mpguest'); buildMenu();
  if (GAME.track) setupSession();
}
// ---------- random players: "Поехали" in the city also puts you into an open room ----------
online.no = /claude/i.test(location.hostname); addEventListener('securitypolicyviolation', e => { if (/peerjs/.test(e.blockedURI)) { online.no = true; mpBadge(); } });   // a page that may not reach the network
const onlineFits = () => online.on && !online.no && GAME.mapId === 'astana' && GAME.mode === 'free';
function onlineSync() {
  if (net.active && !net.pub) return;   // a room with friends stays as it is
  if (!onlineFits()) { clearTimeout(online.timer); if (net.pub || online.busy) onlineLeave(); return; }
  if (!net.pub && !online.busy) onlineGo();
}
function onlineLeave() { online.busy = false; net.leave(); for (const id of [...mp.remotes.keys()]) mpDropRemote(id); mp.lastMe = ''; mpRenderLobby(); }
async function onlineGo(quiet) {
  if (online.busy || net.active) return; online.busy = true; clearTimeout(online.timer); if (!quiet) mpStatus('Ищем игроков…'); mpBadge();
  const again = s => { online.timer = setTimeout(() => { if (onlineFits() && GAME.started && !net.active) onlineGo(true); }, s * 1000); };
  try {
    const r = await net.quick(mpMe()); online.busy = false; online.tries = 0; mp.lastMe = JSON.stringify(mpMe()); mpStatus(''); online.meet = r.host || quiet ? 0 : performance.now() + 20000;
    if (!quiet) toast(r.host ? 'Онлайн: пока никого, ждём игроков' : 'Онлайн: вы в общей комнате'); mpRenderLobby(); buildMenu();
  } catch (e) { online.busy = false; if (net.active || !onlineFits()) return; mpStatus('Онлайн сейчас недоступен, едете один', true); if (!quiet) toast('Онлайн недоступен, едете один'); mpBadge(); if (++online.tries < 6) again(30 * online.tries); }
}
// next to another player, on the road and not on top of anybody
function onlineMeet(id) {
  const near = [...mp.remotes.values()].filter(r => r.buf.length && r.buf[r.buf.length - 1].d[10] === GAME.mapId && performance.now() - r.buf[r.buf.length - 1].at < 4000); if (!near.length || !GAME.track.city) return false;
  mp.pickN = (mp.pickN || 0) + 1; const r = near.find(q => q.id === id) || near[mp.pickN % near.length], d = r.buf[r.buf.length - 1].d, busy = [...near.map(q => { const e = q.buf[q.buf.length - 1].d; return [e[0], e[1]]; }), ...(GAME.traffic?.cars || []).map(c => [c.x, c.y])];
  for (const k of [16, 26, -18, 38, 52, -30, 70]) { const p = GAME.track.respawnPose(d[0] - Math.cos(d[2]) * k, d[1] - Math.sin(d[2]) * k, d[2]); if (busy.some(b => Math.hypot(b[0] - p.x, b[1] - p.y) < 7)) continue; const c = GAME.player.car; c.reset(p.x, p.y, p.yaw); camPos.set(p.x - Math.cos(p.yaw) * 6.2, 2, -(p.y - Math.sin(p.yaw) * 6.2)); toast('Рядом ' + r.name); return true; }
  return false;
}
function mpBadge() {
  const b = $('mpbadge'); b.onclick = () => { if (net.pub && !onlineMeet()) toast('Пока никого нет, ждём игроков'); };
  if (net.pub) { const n = net.players.size; b.hidden = false; b.textContent = n > 1 ? `Онлайн: ${n} ${n < 5 ? 'игрока' : 'игроков'} · к игроку` : 'Онлайн: ждём игроков'; } else if (online.busy) { b.hidden = false; b.textContent = 'Ищем игроков…'; } else if (!net.active) b.hidden = true;
  if (online.no) $('onhint').textContent = 'Другие игроки доступны в версии игры на GitHub: здесь странице закрыта сеть.';
  $('online').hidden = online.no; $('online').innerHTML = [[1, 'Онлайн со всеми'], [0, 'Один']].map(([v, t]) => `<button class="chip${v === +online.on ? ' sel' : ''}" data-on="${v}">${t}</button>`).join('');
  $('online').querySelectorAll('[data-on]').forEach(q => q.onclick = () => { online.on = q.dataset.on === '1'; store.set('online', +online.on); if (GAME.started) onlineSync(); else if (!online.on && net.pub) onlineLeave(); mpBadge(); });
}
net.on.roster = list => { mpSyncRemotes(list); mpRenderLobby(); };
net.on.state = (id, m) => { const r = mp.remotes.get(id); if (!r || !m.d) return; if (online.meet && net.pub) { if (performance.now() < online.meet && GAME.started && !GAME.paused) { if (m.d[10] === GAME.mapId) { r.buf.push({ at: performance.now(), d: m.d }); online.meet = 0; onlineMeet(id); } } else if (performance.now() > online.meet) online.meet = 0; } r.buf.push({ at: performance.now(), d: m.d }); if (r.buf.length > 40) r.buf.shift(); r.p = m.p ?? r.p; if (m.f != null) r.fin = m.f; };
net.on.left = id => { const r = mp.remotes.get(id); if (r) toast(r.name + ' вышел'); mpDropRemote(id); };
net.on.session = s => mpApplySession(s);
net.on.finish = (id, t) => { mp.fins.set(id, t); const r = mp.remotes.get(id); if (r) { r.fin = t; toast(`${r.name} финишировал: ${fmtT(t)} с`); } };
net.on.closed = (msg, pub) => { if (pub) { for (const id of [...mp.remotes.keys()]) mpDropRemote(id); mpRenderLobby(); if (onlineFits()) { online.timer = setTimeout(() => { if (onlineFits() && !net.active) onlineGo(true); }, 300 + Math.random() * 2500); } return; } toast(msg); mpLeave(); };
net.on.status = msg => { $('mpstatus').textContent = msg; };
function mpStatus(t, err) { const el = $('mpstatus'); el.textContent = t; el.classList.toggle('err', !!err); }
async function mpHost() {
  if (net.pub || online.busy) onlineLeave();
  mpStatus('Создаём комнату…');
  try { const code = await net.host(mpMe()); mp.lastMe = JSON.stringify(mpMe()); mpStatus(''); buildMenu(); toast('Комната ' + code + ' — отправьте код друзьям'); }
  catch (e) { mpStatus('Не удалось создать комнату: ' + (e.type || e.message || e), true); }
}
async function mpJoin() {
  const code = $('mpcode').value.trim();
  if (!/^\d{4}$/.test(code)) { mpStatus('Код — 4 цифры', true); return; } if (net.pub || online.busy) onlineLeave();
  mpStatus('Подключаемся к комнате ' + code + '…');
  try { const s = await net.join(code, mpMe()); mp.lastMe = JSON.stringify(mpMe()); mpStatus(''); document.body.classList.add('mpguest'); buildMenu(); if (s) mpApplySession(s); else mpStatus('В комнате. Ждём, пока хост нажмёт «Поехали»'); }
  catch (e) { mpStatus(e.message || String(e), true); }
}
function mpRenderLobby() {
  const box = $('mp'); if (!box) return;
  mpBadge(); const inRoom = net.active && !net.pub;
  $('mpform').hidden = inRoom; $('mproom').hidden = !inRoom;
  if (!inRoom) return; $('mpbadge').hidden = false;
  const list = net.roster();
  $('mpcodeview').textContent = net.code;
  $('mplist').innerHTML = list.map(p => `<div class="mpp${p.id === net.id ? ' me' : ''}"><b>${esc(p.name)}${p.host ? ' · хост' : ''}${p.id === net.id ? ' (вы)' : ''}</b><span>${CARS[p.car] ? CARS[p.car].name : p.car}</span></div>`).join('');
  $('mphint').textContent = net.isHost ? 'Отправьте код друзьям. Карту и режим выбираете вы — когда все зашли, жмите «Поехали»: заезд начнётся у всех. Для гонки выберите «Кольцо» → «Гонка».' : 'Карту и режим выбирает хост. Машину и цвет выбирайте сами.';
  $('mpbadge').textContent = `Комната ${net.code} · ${list.length} ${list.length === 1 ? 'игрок' : list.length < 5 ? 'игрока' : 'игроков'}`;
}
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
$('mp').hidden = false; $('mpsect').hidden = false; mpBadge();
$('mpname').value = store.get('mpname', '');
$('mpname').oninput = () => { store.set('mpname', $('mpname').value.trim().slice(0, 16)); mpMeCheck(); };
$('mphost').onclick = () => mpHost();
$('mpjoin').onclick = () => mpJoin();
$('mpleave').onclick = () => mpLeave();
const lerpA = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
function mpFrame(dt, now) {
  if (!net.active) return;
  const P = GAME.player, c = P.car;
  if (now - mp.lastSend > 1000 / SEND_HZ && GAME.started) {
    mp.lastSend = now;
    const braking = P.ctl.brk > 0.05 && c.speed > 0.2 || (forced.on && forced.brk > 0.05) || ((c.reverse ? input.up : input.down) && c.speed < 0.2);
    const fl = (braking ? 1 : 0) | (GAME.lights ? 2 : 0) | (GAME.hazard || GAME.ind === -1 ? 4 : 0) | (GAME.hazard || GAME.ind === 1 ? 8 : 0) | (c.reverse ? 16 : 0) | (GAME.high ? 32 : 0);
    const r2 = v => Math.round(v * 100) / 100;
    net.send({ t: 'st', d: [r2(c.x), r2(c.y), Math.round(c.yaw * 1e4) / 1e4, r2(c.vx), r2(c.vy), Math.round(c.steer * 1e3) / 1e3, r2(c.ax), r2(c.ay), Math.round(c.rpm), fl, GAME.mapId], p: Math.round(P.total || 0), f: P.finished ? P.finishT : null });
  }
  if (P.finished && GAME.mode === 'race' && mp.myFin == null) { mp.myFin = P.finishT; mp.fins.set(net.id, P.finishT); net.send({ t: 'fin', time: P.finishT }); }
  const rt = now - MP_DELAY;
  for (const r of mp.remotes.values()) {
    if (!r.vis || !r.buf.length) continue;
    const B = r.buf, last = B[B.length - 1];
    if (now - last.at > 4000 || last.d[10] !== GAME.mapId) { r.vis.root.visible = false; continue; }
    let a = B[0], b = B[0];
    for (let i = B.length - 1; i >= 0; i--) if (B[i].at <= rt) { a = B[i]; b = B[Math.min(B.length - 1, i + 1)]; break; }
    const span = b.at - a.at, t = span > 0 ? Math.min(1, Math.max(0, (rt - a.at) / span)) : 1, A = a.d, D = b.d, g = r.ghost;
    const L = (i) => A[i] + (D[i] - A[i]) * t;
    g.x = L(0); g.y = L(1); g.yaw = lerpA(A[2], D[2], t); g.vx = L(3); g.vy = L(4); g.steer = L(5); g.ax = L(6); g.ay = L(7); g.rpm = L(8);
    g.speed = Math.hypot(g.vx, g.vy); const fl = D[9]; g.reverse = !!(fl & 16);
    if (dt > 0) for (let i = 0; i < 4; i++) g.wang[i] += g.vx / (i < 2 ? g.spec.rf : g.spec.rr) * dt;
    r.vis.root.visible = true;
    r.vis.update(g, dt, { lights: !!(fl & 2), high: !!(fl & 32), indL: !!(fl & 4), indR: !!(fl & 8), braking: !!(fl & 1), night: GAME.night }, GAME.simT);
  }
  if (GAME.resultShown && GAME.mode === 'race' && $('mpstand')) $('mpstand').innerHTML = mpStandings();
}
function mpDots() { const o = []; for (const r of mp.remotes.values()) if (r.vis && r.vis.root.visible) o.push({ car: { x: r.ghost.x, y: r.ghost.y }, isBot: true }); return o; }
function mpRaceEnts() { const o = []; for (const r of mp.remotes.values()) if (r.buf.length) o.push({ name: r.name, total: r.p, finished: r.fin != null, finishT: r.fin }); return o; }
function mpStandings() {
  const P = GAME.player, rows = [{ name: mpMe().name + ' (вы)', t: P.finished ? P.finishT : null }];
  for (const r of mp.remotes.values()) rows.push({ name: r.name, t: mp.fins.get(r.id) ?? r.fin });
  rows.sort((a, b) => (a.t ?? 1e9) - (b.t ?? 1e9));
  return rows.map((x, i) => `<span>${i + 1}. ${esc(x.name)} — ${x.t != null ? fmtT(x.t) + ' с' : 'едет…'}</span>`).join('');
}
function mpResultHtml() {
  const P = GAME.player; let place = 1;
  for (const r of mp.remotes.values()) { const t = mp.fins.get(r.id) ?? r.fin; if (t != null && t < P.finishT) place++; }
  return `<b>${place === 1 ? 'Победа!' : place + '-е место'}</b><span>Время: ${fmtT(P.finishT)} с · лучший круг ${fmtT(P.best)}</span><div id="mpstand" class="mpstand">${mpStandings()}</div>`;
}

function resize() { const w = innerWidth, h = innerHeight; gfx.resize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); document.body.classList.toggle('portrait', h > w); }
addEventListener('resize', resize); resize();
$('helpbtn').addEventListener('click', () => { $('help').hidden = !$('help').hidden; $('more').classList.remove('open'); });
$('help').addEventListener('click', () => { $('help').hidden = true; });
addEventListener('pointerdown', e => { if ($('more').classList.contains('open') && !e.target.closest('#more,#b-more')) { $('more').classList.remove('open'); $('b-more').setAttribute('aria-expanded', false); } });   // a touch anywhere else closes the list
$('b-more').addEventListener('click', () => { $('more').scrollTop = 0; const o = $('more').classList.toggle('open'); $('b-more').setAttribute('aria-expanded', o); });
requestAnimationFrame(frame);

// ---------- test hooks (automated browser tests) ----------
window.__game = {
  get state() {
    const P = GAME.player, car = P?.car; if (!car) return { loaded, errors: errors.slice() };
    return { loaded, started: GAME.started, map: GAME.mapId, mode: GAME.mode, phase: GAME.phase, simT: GAME.simT, x: car.x, y: car.y, yaw: car.yaw, kmh: car.vx * 3.6, rpm: car.rpm, gear: car.gear, reverse: car.reverse, lat: P.lat ?? 0,
      lights: GAME.lights, high: GAME.high, doors: P.vis.doorA, trunk: P.vis.trunkA, hood: P.vis.hoodA, bay: !!P.vis.bay, night: GAME.night, cam: GAME.cam, fps, esp: car.esp, ind: GAME.ind, hazard: GAME.hazard, odo: car.odo,
      chunks: GAME.track.road ? GAME.track.road.chunks.size : 0, errors: errors.slice(), smoke: smoke.live || 0, drift: GAME.drift, indHits: P.vis.indHits,
      ents: GAME.ents.map(e => ({ bot: e.isBot, x: e.car.x, y: e.car.y, kmh: e.car.vx * 3.6, total: e.total, laps: e.laps, best: e.best, finished: e.finished, finishT: e.finishT, lat: e.lat, drag: e.drag, maxLat: e.maxLat })),
      result: GAME.result ? { bot: GAME.result.winner.isBot, t: GAME.result.t } : null, falseStart: !!GAME.falseStart };
  },
  start() { startGame(); },
  dirt(v) { GAME.player.vis.dirt.amount = v; GAME.player.vis.ws?.setDirt(v * 0.9); }, wiper(m) { GAME.wiper = m; }, ws: () => GAME.player.vis.ws, vis: () => GAME.player.vis, ent: () => GAME.player, batt(v) { if (v != null) GAME.batt = v; return GAME.batt; }, noDraw(v) { GAME.noDraw = v; }, wash: { enter: () => washEnter(), exit: () => washExit(), mode: washM, step(dt) { washM.camera(camera, GAME.player.car, 0); washM.update(dt, camera, audio); }, st: () => GAME.track.washSt, aim(x, y, on = true) { washM.aim = [x, y]; washM.ptr = on ? { p: [x, y], spray: true, last: [0, 0] } : null; } }, tearStrut: i => tearStrut(GAME.player, i), setMods(o) { Object.assign(GAME.mods, o); applyGarage(); }, repair, crashTest(x, y, nx, ny, dv) { const c = GAME.player.car, a = Math.cos(c.yaw), b = Math.sin(c.yaw); GAME.player.crashT = 0; crash(GAME.player, c.x + x * a - y * b, c.y + x * b + y * a, nx * a - ny * b, nx * b + ny * a, dv); }, track: () => GAME.track, setRim(id) { GAME.rim = id; GAME.player.vis.setRims(id); }, setCam(i) { GAME.cam = i; GAME.look = null; }, setWeather(id) { setWeather(id, true); }, traffic: () => GAME.traffic, trafficMode(m) { GAME.trafficMode = m; makeTraffic(); }, heat: () => GAME.heat, kerbs: () => GAME.kerbN || 0, season(id) { if (id) setSeason(id, true); return GAME.season; }, weather, look(o) { GAME.look = o; },
  // video capture: stop the animation loop and render frames at a fixed time step, at full resolution, without the HUD
  manual(on) { GAME.manual = on; document.body.classList.toggle('rec', on); if (on) gfx.setScale(1); else { last = performance.now(); requestAnimationFrame(frame); } }, frameAt(t) { frame(t); }, setAuto(on) { GAME.autoPlayer = on; },
  online: () => ({ ...online, pub: !!net.pub, room: net.code }), goOnline: v => { online.on = v; onlineSync(); }, meet: () => onlineMeet(),
  net: () => ({ active: net.active, code: net.code, isHost: net.isHost, id: net.id, roster: net.roster(), session: mp.session, fins: [...mp.fins.values()],
    remotes: [...mp.remotes.values()].map(r => ({ name: r.name, car: r.car, vis: !!r.vis, visible: !!(r.vis && r.vis.root.visible), x: r.ghost ? +r.ghost.x.toFixed(2) : null, y: r.ghost ? +r.ghost.y.toFixed(2) : null, n: r.buf.length, fin: r.fin, ind: r.vis ? r.vis.L.indL.some(m => m.emissiveIntensity > 0) || r.vis.blinkOn : false })) }),
  mpHost: () => mpHost(), mpJoin: code => { $('mpcode').value = code; return mpJoin(); }, mpLeave: () => mpLeave(), mpName: n => { $('mpname').value = n; $('mpname').oninput(); },
  seat: SEAT, trafficOff() { GAME.traffic?.dispose(); GAME.traffic = null; }, gfx, upscale(u) { gfx.up = u; gfx.scale = 1; GAME.dyn = null; gfx.setQuality(gfx.q); resize(); }, lite(v) { GAME.forceLite = v; }, mpFinish(t) { GAME.player.finished = true; GAME.player.finishT = t; if (!GAME.result) GAME.result = { winner: GAME.player, t }; }, cams: () => CAMS.map((c, i) => ({ i, name: c.name, skip: !!c[GAME.carId]?.skip })),
  pick(nx, ny) {   // debug: which car mesh is under a screen point (NDC)
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(nx, ny), camera);
    const inv = GAME.player.vis.root.matrixWorld.clone().invert(); return rc.intersectObject(GAME.player.vis.root, true).slice(0, 4).map(h => ({ p: h.point.clone().applyMatrix4(inv).toArray().map(x => +x.toFixed(3)), nrm: h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld).transformDirection(inv).toArray().map(x => +x.toFixed(3)) : null, uv: h.uv ? [h.uv.x, h.uv.y].map(x => +x.toFixed(3)) : null, n: h.object.name, m: (Array.isArray(h.object.material) ? h.object.material[0] : h.object.material).name || h.object.material.type, op: h.object.material.opacity, tr: h.object.material.transparent, d: +h.distance.toFixed(2) }));
  },
  setup(map, mode, paint = 0) { GAME.mapId = map; GAME.mode = mode; setupSession(map, mode, paint); GAME.started = true; GAME.paused = false; $('intro').hidden = true; },
  renderer, gfx, audio: () => audio, washMode: () => washM,
  force(o) { Object.assign(forced, o); }, free: FREE, teleport(x, y, yaw) { GAME.player.car.reset(x, y, yaw); camPos.set(x - Math.cos(yaw) * 6.2, 2.0, -(y - Math.sin(yaw) * 6.2)); }, city: () => { const t = GAME.track; return t.city ? { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, buildings: t.buildingCount + (t.realHouses || 0), real: t.realHouses, ms: Math.round(t.buildMs), trees: t.treeCount, lamps: t.lampCount, colliders: t.colliders.length, patches: t.patchCount, tour: GAME.tour && { i: GAME.tour.i, done: GAME.tour.done, t: GAME.tour.t }, seen: [...GAME.seenLM] } : null; }, mu: () => GAME.player.car.surfaceMu.slice(), slip: () => { const c = GAME.player.car; return [Math.atan2(c.vy, Math.max(Math.abs(c.vx), 0.5)), c.r, c.speed]; }, setTune(p) { GAME.tunePreset = p; GAME.tune = { ...tunePresets(GAME.carId)[p][1] }; }, selectCar, T3: THREE, smokeObj: () => smoke, car: () => GAME.carId, carObj: () => GAME.player.car, visObj: () => GAME.player.vis, carReady: () => loaded && !!models[GAME.carId] && GAME.player?.car.spec.id === GAME.carId, tune: () => ({ ...GAME.player.car.tune, esp: GAME.player.car.esp }), trk: () => GAME.track, isWater: () => !!GAME.track.isWater?.(GAME.player.car.x, GAME.player.car.y), sceneStats: () => { const c = {}; GAME.track.group.traverse(o => { if (!o.isMesh) return; const k = (o.isInstancedMesh ? 'inst:' : '') + (o.material.name || o.material.type) ; c[k] = (c[k] || 0) + 1; }); return c; }, quality: q => { gfx.setQuality(q); applyShadowQuality(); resize(); applyView(); }, camPos: () => [camPos.x, camPos.y, camPos.z], key(k, v) { input[k] = v; }, command,
  auto(on) { GAME.autoPlayer = on; if (GAME.player) GAME.player.ai = null; },
  // run the full game logic (bots, collisions, laps, timing, drift) without rendering
  fast(seconds, step = 1 / 60) { for (let t = 0; t < seconds; t += step) { tick(step); for (const e of GAME.ents) { e.maxLat = Math.max(e.maxLat || 0, Math.abs(e.lat || 0)); e.vis.update(e.car, step, {}, GAME.simT); } smoke.update(step); if (GAME.traffic) GAME.traffic.update(step, GAME.player.car, GAME.ents.map(e => e.car), (GAME.trT = (GAME.trT || 0) + step), GAME.night, null); } },
  trunkBox() { const b = new THREE.Box3(); const t = GAME.player.vis.parts.Trunk; if (!t) return null; t.updateWorldMatrix(true, true); b.setFromObject(t); const r = GAME.player.vis.root.position; return { minY: b.min.y, maxY: b.max.y, cx: (b.min.x + b.max.x) / 2 - r.x, cz: (b.min.z + b.max.z) / 2 - r.z }; },
  doorBox(name) { const b = new THREE.Box3(); const d = GAME.player.vis.parts[name]; d.updateWorldMatrix(true, true); b.setFromObject(d, true); const r = GAME.player.vis.root.position; return { min: [b.min.x - r.x, b.min.y, b.min.z - r.z], max: [b.max.x - r.x, b.max.y, b.max.z - r.z] }; },
  autopilot(seconds, kmh = 120) {   // endless-road autopilot (kept from v1 tests)
    const P = GAME.player, car = P.car, tr = GAME.track;
    for (let t = 0; t < seconds; t += 0.02) {
      const n = tr.nearest(car.x, car.y, P.idx); P.idx = n.i;
      const j = Math.min(tr.pts.length - 1, n.i + Math.round((8 + car.speed * 0.5) / 2)), p = tr.pts[j];
      const tx = p.x - Math.sin(p.h) * -2.2, ty = p.y + Math.cos(p.h) * -2.2; let a = Math.atan2(ty - car.y, tx - car.x) - car.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
      const steer = Math.max(-0.5, Math.min(0.5, Math.atan2(2 * car.spec.wb * Math.sin(a), 8 + car.speed * 0.5)));
      const thr = car.vx * 3.6 < kmh - 2 ? 1 : 0.3, brk = car.vx * 3.6 > kmh + 6 ? 0.4 : 0;
      for (let k = 0; k < 40; k++) car.step(DT, thr, brk, steer, 0);
      tr.update(tr.pts[P.idx].s); P.n = n; P.lat = n.lat;
    }
  },
  simulate(seconds, thr = 0, brk = 0, steer = 0) { const car = GAME.player.car; for (let t = 0; t < seconds; t += DT) car.step(DT, thr, brk, steer, 0); },
};

if (new URLSearchParams(location.search).has('admin')) {
  const g = window.__game, toMap = (m, f) => () => { if (GAME.mapId !== m) g.setup(m, 'free'); f && f(); };
  initAdmin({ game: g, canvas: renderer.domElement, audio, weather: ORDER.map(id => [id, WEATHER[id].name]), cars: Object.entries(CARS).map(([id, c]) => [id, c.name]), tick: f => { adminTick = f; }, setSlow: v => { GAME.slow = v; }, setAuto: v => g.auto(v), isAuto: () => !!GAME.autoPlayer,
    snapshot() { gfx.render(); renderer.domElement.toBlob(b => { const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = 'w210.png'; l.click(); }); },
    places: [['Полигон', toMap('lot')], ['Кольцо', toMap('circuit')], ...Object.values(LM).map(l => [l.name, toMap('astana', () => { const p = GAME.track.respawnPose(l.p[0], l.p[1], 0); g.teleport(p.x, p.y, p.yaw); })]), ['Самомойка', () => { if (!GAME.track.washSt) g.setup('astana', 'free'); const e = GAME.track.washSt.entry(); g.teleport(e.x, e.y, e.yaw); }]] });
}
