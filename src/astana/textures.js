// Procedural canvas textures for the Astana landmarks (no image files: everything is drawn here).
import * as THREE from 'three';

const cache = {};
function make(key, w, h, draw, { repeat = [1, 1], srgb = true, wrap = true } = {}) {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.repeat.set(repeat[0], repeat[1]);
  cache[key] = t; return t;
}
const grain = (g, w, h, a = 10) => { const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * a; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0); };
function archPath(g, x, y, w, h) { const r = w / 2; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + r); g.arc(x + r, y + r, r, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); }
function pointedArch(g, x, y, w, h) { const r = w * 0.62; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w * 0.5); g.arc(x + w - r, y + w * 0.5, r, Math.PI, Math.PI * 1.5 + 0.35, false); g.arc(x + r, y + w * 0.5, r, Math.PI * 1.5 - 0.35, 0, false); g.lineTo(x + w, y + h); g.closePath(); }
// Kazakh "koshkar muiz" (ram's horn) motif
function ramHorn(g, cx, cy, s, col, lw) {
  g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round';
  for (const sx of [-1, 1]) {
    g.beginPath(); g.moveTo(cx, cy + s * 0.5); g.quadraticCurveTo(cx, cy - s * 0.1, cx + sx * s * 0.35, cy - s * 0.3);
    g.arc(cx + sx * s * 0.5, cy - s * 0.2, s * 0.18, sx > 0 ? Math.PI * 1.25 : -Math.PI * 0.25, sx > 0 ? Math.PI * 2.6 : -Math.PI * 1.6, sx < 0); g.stroke();
  }
}

export const T = {
  // white mosque wall bay: tall pointed-arch window with gold frame, small upper window, base plinth
  mosqueWall: () => make('mw', 256, 512, (g, w, h) => {
    g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); grain(g, w, h, 6);
    g.fillStyle = '#e6e1d6'; g.fillRect(0, h - 40, w, 40);
    g.fillStyle = '#d4af5a'; pointedArch(g, 62, 120, 132, 310); g.fill();
    g.fillStyle = '#1f3a52'; pointedArch(g, 72, 132, 112, 292); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(72 + i * 28, 190); g.lineTo(72 + i * 28, 424); g.stroke(); }
    g.fillStyle = '#d4af5a'; pointedArch(g, 98, 30, 60, 70); g.fill(); g.fillStyle = '#29475f'; pointedArch(g, 104, 36, 48, 60); g.fill();
    g.fillStyle = '#d9c38a'; g.fillRect(0, 0, w, 10);
  }),
  drumWin: () => make('dw', 256, 256, (g, w, h) => {
    g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#d4af5a'; g.fillRect(0, 0, w, 22); g.fillRect(0, h - 16, w, 16);
    g.fillStyle = '#c9a24c'; pointedArch(g, 78, 50, 100, 170); g.fill(); g.fillStyle = '#20384c'; pointedArch(g, 88, 60, 80, 156); g.fill();
    for (let i = 0; i < 8; i++) ramHorn(g, 16 + i * 32, 11, 14, '#fff7dc', 2);
  }),
  // main dome: white with a gold lattice crown and a gold base ring (lathe UV: v = 0 at the base)
  mosqueDome: () => make('md', 512, 512, (g, w, h) => {
    g.fillStyle = '#f6f5f1'; g.fillRect(0, 0, w, h); grain(g, w, h, 5);
    const top = h * 0.36; const gr = g.createLinearGradient(0, 0, 0, top); gr.addColorStop(0, '#e9c25e'); gr.addColorStop(1, '#c99a3a'); g.fillStyle = gr; g.fillRect(0, 0, w, top * 0.55);
    g.strokeStyle = '#d6aa48'; g.lineWidth = 6;
    for (let i = 0; i <= 16; i++) { const x = i * w / 16; g.beginPath(); g.moveTo(x, top * 0.5); g.quadraticCurveTo(x + w / 32, top, x, top * 1.25); g.stroke(); }
    for (let i = 0; i < 16; i++) { const x = (i + 0.5) * w / 16; g.beginPath(); g.arc(x, top * 0.95, 9, 0, 7); g.stroke(); }
    g.fillStyle = '#d4af5a'; g.fillRect(0, h - 26, w, 26); g.fillStyle = '#f6f5f1'; g.fillRect(0, h - 18, w, 4);
  }),
  smallDome: () => make('sd', 128, 128, (g, w, h) => {
    g.fillStyle = '#f6f5f1'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6ac4c'; g.fillRect(0, 0, w, h * 0.18); g.fillRect(0, h - 12, w, 12);
    g.strokeStyle = '#d6ac4c'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * w / 8, h * 0.18); g.lineTo(i * w / 8 + 8, h * 0.4); g.stroke(); }
  }),
  mosaic: () => make('mz', 256, 512, (g, w, h) => {
    g.fillStyle = '#0f4c6e'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) { g.fillStyle = (x + y) % 64 ? '#1a6f8f' : '#2a8fae'; g.beginPath(); g.moveTo(x + 16, y); g.lineTo(x + 32, y + 16); g.lineTo(x + 16, y + 32); g.lineTo(x, y + 16); g.fill(); g.fillStyle = '#e8c766'; g.beginPath(); g.arc(x + 16, y + 16, 3, 0, 7); g.fill(); }
    g.strokeStyle = '#e2bd5e'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
    g.fillStyle = '#5a3a1e'; archPath(g, 70, 300, 116, 212); g.fill(); g.strokeStyle = '#e2bd5e'; g.lineWidth = 6; archPath(g, 70, 300, 116, 212); g.stroke();
  }),
  arcade: () => make('ar', 256, 256, (g, w, h) => {
    g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#cfa955'; g.fillRect(0, 0, w, 14);
    g.fillStyle = '#d9b968'; pointedArch(g, 44, 50, 168, 206); g.fill(); g.fillStyle = '#3d4a52'; pointedArch(g, 54, 60, 148, 196); g.fill();
  }),
  stone: (rx = 1, ry = 1) => make('st' + rx + ry, 256, 256, (g, w, h) => {
    g.fillStyle = '#e7dfcf'; g.fillRect(0, 0, w, h); grain(g, w, h, 12);
    g.strokeStyle = 'rgba(120,105,85,0.35)'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 32) % 2 ? 0 : 32; x <= w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } }
  }, { repeat: [rx, ry] }),
  inscription: () => make('ins', 1024, 192, (g, w, h) => {
    g.fillStyle = '#e4dbc8'; g.fillRect(0, 0, w, h); grain(g, w, h, 8);
    g.strokeStyle = '#a8864a'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#b8924c'; g.font = 'bold 112px Montserrat, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('МӘҢГІЛІК ЕЛ', w / 2, h / 2 + 6);
    g.fillStyle = 'rgba(255,240,200,0.45)'; g.fillText('МӘҢГІЛІК ЕЛ', w / 2 - 2, h / 2 + 3);
  }, { wrap: false }),
  frieze: () => make('fr', 512, 64, (g, w, h) => {
    g.fillStyle = '#ddd2bc'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) ramHorn(g, 32 + i * 64, 34, 44, '#9c7b43', 5);
    g.fillStyle = '#9c7b43'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
  }),
  // relief niche: standing figure (mother, batyr, elder, soldier) framed by ornament
  relief: (k) => make('rl' + k, 256, 512, (g, w, h) => {
    g.fillStyle = '#dccfb6'; g.fillRect(0, 0, w, h); grain(g, w, h, 10);
    g.fillStyle = '#c3b293'; archPath(g, 28, 30, 200, 452); g.fill();
    g.fillStyle = '#9c8058';
    const cx = 128; g.beginPath(); g.arc(cx, 128, 26, 0, 7); g.fill();
    g.beginPath(); g.moveTo(cx - 34, 160); g.lineTo(cx + 34, 160); g.lineTo(cx + (k === 0 ? 64 : 44), 440); g.lineTo(cx - (k === 0 ? 64 : 44), 440); g.fill();
    if (k === 1) { g.fillRect(cx + 40, 150, 8, 260); g.beginPath(); g.moveTo(cx - 30, 100); g.lineTo(cx, 70); g.lineTo(cx + 30, 100); g.fill(); }    // batyr: spear and helmet
    if (k === 2) { g.fillRect(cx - 64, 180, 8, 260); }                                                                                      // elder: staff
    if (k === 3) { g.fillRect(cx + 30, 170, 40, 10); }                                                                                       // soldier
    if (k === 0) { g.beginPath(); g.arc(cx + 30, 230, 20, 0, 7); g.fill(); }                                                               // mother with child
    ramHorn(g, cx, 470, 50, '#8e744c', 4);
  }, { wrap: false }),
  gold: () => make('gd', 256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#f0cf73'); gr.addColorStop(0.5, '#c9973c'); gr.addColorStop(1, '#eccb6a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); grain(g, w, h, 14); }),
  // Baiterek sphere: chameleon gold glass in a fine frame
  goldGlass: () => make('gg', 512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6d77e'); gr.addColorStop(0.5, '#e0a93e'); gr.addColorStop(1, '#f2c75e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(110,70,20,0.55)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }),
  etfe: () => make('et', 512, 512, (g, w, h) => {
    g.fillStyle = '#e8eef2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,105,118,0.55)'; g.lineWidth = 2.5;
    for (let i = -w; i < w * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h * 0.6, h); g.stroke(); g.beginPath(); g.moveTo(i, 0); g.lineTo(i - h * 0.6, h); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, Math.random() * h, 6, 3);
  }),
  akordaWall: () => make('ak', 256, 256, (g, w, h) => {
    g.fillStyle = '#f3f1ec'; g.fillRect(0, 0, w, h); grain(g, w, h, 5);
    g.fillStyle = '#e4e0d6'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 10, h);
    g.fillStyle = '#2d3c48'; for (let y = 24; y < h - 20; y += 58) for (let x = 22; x < w; x += 64) { g.fillRect(x, y, 30, 38); }
    g.fillStyle = '#d2b25c'; g.fillRect(0, 0, w, 6);
  }),
  blueDome: () => make('bd', 512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5b8fe0'); gr.addColorStop(1, '#1f4f9e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e2bb55'; for (let i = 0; i < 16; i++) g.fillRect(i * w / 16, 0, 7, h); g.fillRect(0, h - 30, w, 30); g.fillRect(0, 0, w, 40);
    for (let i = 0; i < 16; i++) { g.beginPath(); g.arc((i + 0.5) * w / 16, h * 0.62, 7, 0, 7); g.fill(); }
  }),
  pyramidStone: () => make('ps', 512, 512, (g, w, h) => {
    g.fillStyle = '#d8cdb6'; g.fillRect(0, 0, w, h); grain(g, w, h, 12);
    g.strokeStyle = 'rgba(110,95,70,0.45)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = 'rgba(40,55,70,0.75)'; for (let y = 64; y < h; y += 128) g.fillRect(0, y, w, 10);
  }),
  stainedGlass: () => make('sg', 512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#2e6fc0'); gr.addColorStop(0.55, '#f3d24b'); gr.addColorStop(1, '#fff6c8'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.92)';
    for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = h * 0.25 + Math.random() * h * 0.7, s = 8 + Math.random() * 10; g.beginPath(); g.ellipse(x, y, s, s * 0.4, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - s * 1.6, y - s); g.quadraticCurveTo(x, y - s * 0.2, x + s * 1.6, y - s); g.lineTo(x, y); g.fill(); }
    g.strokeStyle = 'rgba(40,40,60,0.6)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }),
  sphereGrid: () => make('sp', 1024, 512, (g, w, h) => {
    g.fillStyle = '#16324a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${60 + Math.random() * 40},${110 + Math.random() * 50},${150 + Math.random() * 60},0.35)`; g.fillRect(Math.random() * w, Math.random() * h, 16, 12); }
    g.strokeStyle = 'rgba(190,220,240,0.85)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }),
  sphereGlow: () => make('sgl', 1024, 512, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7fd8ff'; g.lineWidth = 2; for (let x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }),
  goldBands: () => make('gb', 64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#b8862e'); gr.addColorStop(0.5, '#f4d47a'); gr.addColorStop(1, '#b8862e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(70,45,10,0.6)'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 3); g.fillRect(0, 0, 3, h);
  }),
  blueGlass: () => make('bg', 128, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, h, w, 0); gr.addColorStop(0, '#1d3d5c'); gr.addColorStop(1, '#4f7fa6'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(220,235,245,0.6)'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 2); for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h);
  }),
  paving: () => make('pv', 256, 256, (g, w, h) => {
    g.fillStyle = '#b9b5ad'; g.fillRect(0, 0, w, h); grain(g, w, h, 14);
    g.strokeStyle = 'rgba(80,78,72,0.35)'; g.lineWidth = 1.5; for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  }),
};
