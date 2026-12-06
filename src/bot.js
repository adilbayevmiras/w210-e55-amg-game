// AI driver: pure-pursuit steering on a racing line + speed profile from the car's own grip limits.
// It drives the same physics Car as the player (same engine, gearbox, tyres) — no cheating.
import { WB, G } from './physics.js';

export class Bot {
  constructor(track, { latG = 0.84, brakeG = 0.86, laneOffset = 0, skill = 1.0 } = {}) {
    this.track = track; this.latG = latG * skill; this.brakeG = brakeG * skill; this.offset = laneOffset; this.base = laneOffset; this.idx = 0;
    this.travel = 0; this.stuckT = 0; this.revT = 0;
    this.buildProfile();
  }
  buildProfile() {
    const pts = this.track.pts, N = pts.length, closed = this.track.closed;
    // smooth curvature (racing line cuts a little: use 1.6x radius on the line vs centreline)
    const k = pts.map(p => Math.abs(p.k || 0));
    // conservative: the tightest curvature within +-10 m (the bot drives near the centreline, it does not cut apexes)
    const ks = k.map((_, i) => { let m = 0; for (let j = -5; j <= 5; j++) { const q = closed ? (i + j + N) % N : Math.max(0, Math.min(N - 1, i + j)); m = Math.max(m, k[q]); } return m; });
    this.v = ks.map(kk => Math.min(80, Math.sqrt(this.latG * G / Math.max(kk, 1e-5))));
    const ds = N > 1 ? pts[1].s - pts[0].s : 2;
    for (let pass = 0; pass < (closed ? 2 : 1); pass++)
      for (let j = N - 1; j >= 0; j--) { const i = j, nx = closed ? (i + 1) % N : Math.min(N - 1, i + 1); this.v[i] = Math.min(this.v[i], Math.sqrt(this.v[nx] ** 2 + 2 * this.brakeG * G * ds)); }
  }
  // returns {thr, brk, steer}
  drive(car, dt, others = []) {
    const tr = this.track, pts = tr.pts, N = pts.length;
    const n = tr.nearest(car.x, car.y, this.idx); this.idx = n.i;
    this.travel += car.speed * dt;
    // --- stuck against a wall / car: back out for a moment
    if (this.revT > 0) {
      this.revT -= dt; car.setReverse(true);
      let a0 = Math.atan2(Math.sin(pts[n.i].h - car.yaw), Math.cos(pts[n.i].h - car.yaw));
      if (this.revT <= 0) car.setReverse(false);
      return { thr: 0.6, brk: 0, steer: -Math.sign(a0 || 1) * 0.45 };
    }
    // --- lane: keep the grid lane at the start, then the racing line; dodge other cars
    const half = (tr.width || 9) / 2 - 1.4;
    let target = this.base * Math.max(0, 1 - this.travel / 250);
    const cy = Math.cos(car.yaw), sy = Math.sin(car.yaw);
    for (const o of others) {
      const dx = cy * (o.x - car.x) + sy * (o.y - car.y), dy = -sy * (o.x - car.x) + cy * (o.y - car.y);
      const closing = car.vx - (o.vx * Math.cos(o.yaw - car.yaw));
      if (dx > -1 && dx < 16 && Math.abs(dy) < 2.8 && closing > -1) target = (n.lat + (dy > 0 ? -3.2 : 3.2));   // pass on the free side
      else if (Math.abs(dx) < 5.5 && Math.abs(dy) < 3.0) target = n.lat - Math.sign(dy || 1) * 1.6;            // side by side: give room
    }
    target = Math.max(-half, Math.min(half, target));
    this.offset += Math.max(-2.0 * dt, Math.min(2.0 * dt, target - this.offset));
    const look = 5 + car.speed * 0.30, ds = pts[1] ? pts[1].s - pts[0].s : 2;
    const j = tr.closed ? (n.i + Math.round(look / ds)) % N : Math.min(N - 1, n.i + Math.round(look / ds));
    const p = pts[j]; const off = this.offset;
    const tx = p.x - Math.sin(p.h) * off, ty = p.y + Math.cos(p.h) * off;
    let a = Math.atan2(ty - car.y, tx - car.x) - car.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    const wb = car.spec?.wb || WB; let steer = Math.atan2(2 * wb * Math.sin(a), look);
    const dmax = Math.min(0.55, (car.spec?.cla > 0 ? 2.1 : 1.25) * G * wb / Math.max(car.speed, 1) ** 2); steer = Math.max(-dmax, Math.min(dmax, steer));
    const k2 = tr.closed ? (n.i + Math.round((car.speed * 0.25 + 2) / ds)) % N : Math.min(N - 1, n.i + Math.round((car.speed * 0.25 + 2) / ds));
    const vt = this.v[k2];
    let thr, brk;
    if (car.speed < vt - 1.5) { thr = 1; brk = 0; } else if (car.speed > vt + 0.8) { thr = 0; brk = Math.min(1, (car.speed - vt) * 0.35 + 0.35); } else { thr = 0.45; brk = 0; }
    // recover if pointing the wrong way
    if (Math.abs(a) > 1.2 && car.speed < 4) { thr = 0.6; steer = Math.sign(a) * 0.5; }
    // stuck detection: pressing on but not moving
    if (thr > 0.4 && car.speed < 1.0) { this.stuckT += dt; if (this.stuckT > 1.5) { this.stuckT = 0; this.revT = 1.6; } } else this.stuckT = 0;
    if (car.reverse) car.setReverse(false);
    return { thr, brk, steer };
  }
}
