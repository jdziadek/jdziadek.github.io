// Battle Royale match model (plan 7.6), pure functions: the zone circles and the 10 Hz timeline of 50 dots. No DOM.
export const HZ = 10;
export const EDGE = [[0.27, 0.06], [0.71, 0.06], [0.94, 0.27], [0.94, 0.71], [0.71, 0.94], [0.27, 0.94], [0.06, 0.71], [0.06, 0.27]];   // play.edge.0..7
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// zone circles C0..C4 (centre x, y, radius); each phase holds, then shrinks into the next circle
export function zones(r, phases = 4) {
  const C = [[0.5, 0.5, 0.72]], radii = [0.72, 0.46, 0.28, 0.14, 0.035];
  for (let k = 1; k <= phases; k++) {
    const [cx, cy, cr] = C[k - 1], nr = radii[k], a = r() * Math.PI * 2, d = r() * (cr - nr) * 0.85;
    C.push([Math.min(0.92, Math.max(0.08, cx + Math.cos(a) * d)), Math.min(0.92, Math.max(0.08, cy + Math.sin(a) * d)), nr]);
  }
  return C;
}
export function zoneAt(C, t, seconds, phases = 4) {
  const per = (seconds - 4) / phases, hold = per * 0.35;
  const k = Math.min(phases - 1, Math.floor(t / per)), u = t - k * per;
  if (t >= per * phases) return { c: C[phases], phase: phases, shrinking: false };
  const f = u < hold ? 0 : (u - hold) / (per - hold), e = f * f * (3 - 2 * f), a = C[k], b = C[k + 1];
  return { c: [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e], phase: k + 1, shrinking: f > 0, next: b };
}

// the whole match: positions per frame, frame of elimination per dot (Infinity = winner)
export function model({ drop = 0, seed = 1, n = 50, seconds = 40, phases = 4 } = {}) {
  const r = rng(seed), C = zones(r, phases), F = seconds * HZ + 1;
  const X = new Float32Array(F * n), Y = new Float32Array(F * n), out = new Float64Array(n).fill(Infinity), cause = new Array(n).fill(null);
  const x = [], y = [], vx = new Float32Array(n), vy = new Float32Array(n), outside = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const e = i === 0 ? EDGE[drop] : (r() < 0.45 ? EDGE[Math.floor(r() * 8)] : null);
    x.push(e ? e[0] + (r() - 0.5) * 0.12 : 0.08 + r() * 0.84); y.push(e ? e[1] + (r() - 0.5) * 0.12 : 0.08 + r() * 0.84);
  }
  const target = (t) => Math.max(1, Math.round(1 + (n - 1) * Math.pow(1 - Math.min(1, t / (seconds - 3)), 1.6)));
  let alive = n;
  for (let f = 0; f < F; f++) {
    const t = f / HZ, z = zoneAt(C, t, seconds, phases).c;
    if (f > 0) for (let i = 0; i < n; i++) {
      if (out[i] < f) continue;
      const dx = z[0] - x[i], dy = z[1] - y[i], d = Math.hypot(dx, dy) || 1, pull = d > z[2] * 0.8 ? 0.06 : 0.012;
      vx[i] = vx[i] * 0.8 + ((r() - 0.5) * 0.02 + dx / d * pull * 0.1); vy[i] = vy[i] * 0.8 + ((r() - 0.5) * 0.02 + dy / d * pull * 0.1);
      x[i] = Math.min(0.98, Math.max(0.02, x[i] + vx[i])); y[i] = Math.min(0.98, Math.max(0.02, y[i] + vy[i]));
      outside[i] = d > z[2] ? outside[i] + 1 / HZ : 0;
    }
    if (f > 2 * HZ) {   // encounters: two dots close together, one drops out
      const floor = Math.max(1, target(t) - 2);   // natural drop-outs never run far ahead of the curve
      for (let i = 0; i < n && alive > floor; i++) for (let j = i + 1; j < n && alive > floor; j++) {
        if (out[i] <= f || out[j] <= f) continue;
        if (Math.hypot(x[i] - x[j], y[i] - y[j]) < 0.035 && r() < 0.18) { const k = r() < 0.5 ? i : j; out[k] = f; cause[k] = 'fight'; alive--; }
      }
      for (let i = 0; i < n && alive > floor; i++) if (out[i] > f && outside[i] > 1.6) { out[i] = f; cause[i] = 'zone'; alive--; }
      // keep the count on a smooth curve to one survivor at the end: the dot nearest to another one loses the encounter
      while (alive > target(t) + 1) {
        let best = -1, bd = Infinity;
        for (let i = 0; i < n; i++) { if (out[i] <= f) continue; for (let j = 0; j < n; j++) if (j !== i && out[j] > f) { const d = Math.hypot(x[i] - x[j], y[i] - y[j]) + r() * 0.05; if (d < bd) { bd = d; best = r() < 0.5 ? i : j; } } }
        if (best < 0) break; out[best] = f; cause[best] = 'fight'; alive--;
      }
    }
    for (let i = 0; i < n; i++) { X[f * n + i] = x[i]; Y[f * n + i] = y[i]; }
  }
  return { n, F, X, Y, out, cause, C, seconds, phases };
}
export const aliveAt = (m, f) => { let a = 0; for (let i = 0; i < m.n; i++) if (m.out[i] > f) a++; return a; };
export const placeOf = (m) => (m.out[0] === Infinity ? 1 : aliveAt(m, m.out[0] - 1));

