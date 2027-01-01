// Place of the driver's eyes: moved with sliders, the view turned by dragging, both kept for every car.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ZERO = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 70 };
export class SeatCam {
  // ctx: on() is the cabin camera active, id() car, eye() stock eye, rear() is there a back seat; store: get/set
  constructor(cv, ctx, store) { this.ctx = ctx; this.store = store; this.all = store.get('seat', {}) || {}; this.$ = i => document.getElementById(i); this.drag(cv); this.ui(); }
  get s() { const k = this.ctx.id(); let s = this.all[k]; if (!s || typeof s !== 'object') s = this.all[k] = { ...ZERO }; for (const q in ZERO) if (!Number.isFinite(s[q])) s[q] = ZERO[q]; return s; }
  lim() { const z = this.ctx.eye()[2], a = Math.min(0, -2 * z), b = Math.max(0, -2 * z); return { x: [this.ctx.rear() ? -1.05 : -0.25, 0.25], y: [-0.22, 0.13], z: [a - 0.12, b + 0.12], fov: [40, 95] }; }
  put(o, quiet) { const s = this.s, L = this.lim(); Object.assign(s, o); for (const k in L) s[k] = clamp(s[k], ...L[k]); s.yaw = clamp(s.yaw, -2.9, 2.9); s.pitch = clamp(s.pitch, -1.1, 0.9); clearTimeout(this.tm); this.tm = setTimeout(() => this.store.set('seat', this.all), 400); if (!quiet) this.show(); }
  preset(n) { const z = this.ctx.eye()[2]; this.put({ ...ZERO, ...(n === 1 ? { z: -2 * z } : n === 2 ? { x: -0.95, y: 0.03, z: -2 * z } : {}) }); }
  // camera in the car frame [forward, up, right]
  view(off, look) { const s = this.s, d = [look[0] - off[0], look[1] - off[1], look[2] - off[2]], y = Math.atan2(d[2], d[0]) + s.yaw, p = Math.atan2(d[1], Math.hypot(d[0], d[2])) + s.pitch, o = [off[0] + s.x, off[1] + s.y, off[2] + s.z]; return { off: o, look: [o[0] + 6 * Math.cos(p) * Math.cos(y), o[1] + 6 * Math.sin(p), o[2] + 6 * Math.cos(p) * Math.sin(y)], fov: s.fov }; }
  drag(cv) {
    const P = new Map(); let d0 = 0, f0 = 70, tap = 0, moved = 0;
    cv.addEventListener('pointerdown', e => { if (!this.ctx.on()) return; if (e.isPrimary) P.clear(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) { const n = performance.now(); if (n - tap < 320 && moved < 12) { this.put({ yaw: 0, pitch: 0 }); tap = 0; } else tap = n; moved = 0; } else { const [a, b] = [...P.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); f0 = this.s.fov; } e.preventDefault(); });
    cv.addEventListener('pointermove', e => { const q = P.get(e.pointerId); if (!q || !this.ctx.on()) return; const dx = e.clientX - q[0], dy = e.clientY - q[1], s = this.s; q[0] = e.clientX; q[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (P.size === 1) { const k = 0.0045 * s.fov / 70; this.put({ yaw: s.yaw - dx * k, pitch: s.pitch + dy * k }, true); } else if (d0 > 0) { const [a, b] = [...P.values()]; this.put({ fov: f0 * d0 / Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) }); } e.preventDefault(); });
    const up = e => { P.delete(e.pointerId); d0 = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { if (!this.ctx.on()) return; this.put({ fov: this.s.fov * Math.exp(e.deltaY * 0.0008) }); e.preventDefault(); }, { passive: false });
  }
  ui() {
    const R = [['x', 'Назад / вперёд'], ['y', 'Ниже / выше'], ['z', 'Влево / вправо'], ['fov', 'Ближе / шире обзор']], p = this.$('seatui');
    p.innerHTML = '<div class="chips"><button class="chip" data-p="0">Водитель</button><button class="chip" data-p="1">Пассажир</button><button class="chip" data-p="2">Сзади</button></div>' + R.map(([k, n]) => `<label class="trow"><span>${n}<b data-v="${k}"></b></span><input type="range" data-k="${k}" aria-label="${n}"></label>`).join('') + '<div class="seathint">Тяни пальцем или мышкой по экрану, чтобы смотреть по сторонам. Двойной тап: взгляд прямо.</div><button class="chip sel" data-p="x">Готово</button>';
    p.addEventListener('input', e => { const k = e.target.dataset.k; if (k) this.put({ [k]: +e.target.value }); });
    p.addEventListener('click', e => { const n = e.target.dataset.p; if (n === 'x') this.open(false); else if (n) this.preset(+n); });
    this.$('seatbtn').onclick = () => this.open(p.hidden);
  }
  open(v) { this.$('seatui').hidden = !v; if (v) this.show(); else document.activeElement?.blur(); }
  show() { const p = this.$('seatui'); if (p.hidden) return; const s = this.s, L = this.lim(); p.querySelector('[data-p="2"]').hidden = !this.ctx.rear(); for (const k in L) { const i = p.querySelector(`[data-k=${k}]`); i.min = L[k][0]; i.max = L[k][1]; i.step = k === 'fov' ? 1 : 0.005; i.value = s[k]; p.querySelector(`[data-v=${k}]`).textContent = k === 'fov' ? Math.round(s.fov) + '°' : (s[k] > 0.002 ? '+' : '') + Math.round(s[k] * 100) + ' см'; } }
  tick() { const on = this.ctx.on(), k = on && this.ctx.id(); if (k === this.last) return; this.last = k; this.$('seatbtn').hidden = !on; document.body.classList.toggle('cabin', !!on); this.ctx.hud?.(); if (!on) this.open(false); else this.show(); }
}
