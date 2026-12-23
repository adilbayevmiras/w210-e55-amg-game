// Exhaust sound built from firing pulses: every cylinder fires in its real order into the pipe of its bank, the pipes ring (reflections at the
// tail end), both tails mix. A few loops are rendered once at reference revs and cross-faded / pitch-shifted while driving.
// bank string = which side each firing goes to; the uneven L-R pattern of a cross-plane V8 is what makes the burble.
export const LAYOUT = {
  8: 'RLRRLRLL',      // M113: 1-5-4-2-6-3-7-8, cylinders 1-4 right, 5-8 left
  6: 'RLRLRL', 4: 'RRRR', 10: 'RLRLRLRLRL',
};
export function renderLoop({ rpm, cyl = 8, cycles = 10, rate = 44100, pipe = [2.55, 2.95], bright = 0.5, rough = 0.10, seed = 7 }) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const T = 120 / rpm, N = Math.round(T * cycles * rate), out = [new Float32Array(N), new Float32Array(N)], seq = LAYOUT[cyl], amp = Array.from({ length: cyl }, () => 1 + (rnd() - 0.5) * 0.16), late = Array.from({ length: cyl }, () => (rnd() - 0.5) * 0.004);
  const src = [new Float32Array(N), new Float32Array(N)];
  for (let c = 0; c < cycles; c++) for (let k = 0; k < cyl; k++) {
    const b = seq[k] === 'R' ? 0 : 1, t0 = (c + (k + late[k] * cyl * 0.5) / cyl) * T + (rnd() - 0.5) * T * 0.0015, a = amp[k] * (1 + (rnd() - 0.5) * rough), i0 = Math.round(t0 * rate), len = Math.round(rate * Math.min(0.030, T * 0.24)); let nz = 0;
    for (let i = 0; i < len; i++) { const t = i / rate, rise = 1 - Math.exp(-t / 0.0007), blow = Math.exp(-t / 0.0036), tail = 0.35 * Math.exp(-t / 0.011) * Math.sin(2 * Math.PI * 88 * t); nz += ((rnd() * 2 - 1) - nz) * 0.35; src[b][((i0 + i) % N + N) % N] += a * (rise * blow + tail + nz * 0.20 * blow); }
  }
  for (let b = 0; b < 2; b++) {
    // pipe: open end reflects inverted and loses highs; a second, shorter resonator is the silencer
    const D = Math.round(2 * pipe[b] / 520 * rate), D2 = Math.round(2 * 0.72 / 480 * rate), buf = new Float32Array(D), buf2 = new Float32Array(D2); let p = 0, p2 = 0, lp = 0, lp2 = 0, y1 = 0, y2 = 0, hp = 0, xp = 0; const k1 = 0.16 + 0.34 * bright, k2 = 0.22 + 0.5 * bright;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) {   // the second pass starts with ringing pipes, so the loop point is seamless
      let x = src[b][i]; lp += (buf[p] - lp) * k1; x -= 0.62 * lp; buf[p] = x; p = (p + 1) % D; lp2 += (buf2[p2] - lp2) * 0.3; x -= 0.34 * lp2; buf2[p2] = x; p2 = (p2 + 1) % D2;
      y1 += (x - y1) * k2; y2 += (y1 - y2) * k2; hp = 0.996 * (hp + y2 - xp); xp = y2; if (pass) out[b][i] = Math.tanh(hp * 1.5);
    }
  }
  let rms = 0; for (let i = 0; i < N; i++) rms += out[0][i] ** 2 + out[1][i] ** 2; const g = 0.20 / Math.sqrt(rms / N / 2 || 1); const L = new Float32Array(N), R = new Float32Array(N); for (let i = 0; i < N; i++) { L[i] = g * (0.72 * out[1][i] + 0.42 * out[0][i]); R[i] = g * (0.72 * out[0][i] + 0.42 * out[1][i]); }
  return { L, R, N, rpm };
}
export const BANDS = [700, 1300, 2200, 3500, 5200];
// loudness of each band at some revs: equal-power cross-fade between neighbours
export function bandGains(rpm) { const g = BANDS.map(() => 0); let i = 0; while (i < BANDS.length - 1 && rpm > BANDS[i + 1]) i++; if (rpm <= BANDS[0]) g[0] = 1; else if (i === BANDS.length - 1) g[i] = 1; else { const t = (rpm - BANDS[i]) / (BANDS[i + 1] - BANDS[i]); g[i] = Math.cos(t * Math.PI / 2); g[i + 1] = Math.sin(t * Math.PI / 2); } return g; }
