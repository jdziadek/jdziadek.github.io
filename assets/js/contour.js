// DeadWorld band (6.4): contour map of unknown terrain, drawn once on canvas.
// Seeded value noise -> marching squares isolines, 1 px in --rule-strong. The map shows at 8 %;
// a lantern of about 170 px around the pointer (or finger) shows it fully. Still and centred with reduced motion.
import { reduced } from './site.js?v=34d063add7';

function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
function noise2(seed) {
  const r = rng(seed), N = 256, g = new Float32Array(N * N);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    const a = g[(yi & 255) * N + (xi & 255)], b = g[(yi & 255) * N + ((xi + 1) & 255)];
    const c = g[((yi + 1) & 255) * N + (xi & 255)], d = g[((yi + 1) & 255) * N + ((xi + 1) & 255)];
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}
function field(w, h, step) {
  const n = noise2(1207), cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1, f = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * step / 170, y = j * step / 170;
    f[j * cols + i] = n(x, y) * 0.6 + n(x * 2.1 + 9, y * 2.1 + 3) * 0.28 + n(x * 4.3 + 21, y * 4.3 + 11) * 0.12;
  }
  return { f, cols, rows };
}
function drawMap(ctx, w, h, color) {
  const step = 6, { f, cols, rows } = field(w, h, step);
  ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath();
  for (let L = 0.22; L < 0.8; L += 0.045) {
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
      const a = f[j * cols + i], b = f[j * cols + i + 1], c = f[(j + 1) * cols + i + 1], d = f[(j + 1) * cols + i];
      const k = (a > L) | ((b > L) << 1) | ((c > L) << 2) | ((d > L) << 3);
      if (k === 0 || k === 15) continue;
      const x = i * step, y = j * step, t = (p, q) => (L - p) / (q - p);
      const top = [x + step * t(a, b), y], right = [x + step, y + step * t(b, c)], bot = [x + step * t(d, c), y + step], left = [x, y + step * t(a, d)];
      const seg = { 1: [left, top], 2: [top, right], 3: [left, right], 4: [right, bot], 5: [left, top, right, bot], 6: [top, bot], 7: [left, bot],
        8: [bot, left], 9: [bot, top], 10: [top, right, bot, left], 11: [bot, right], 12: [right, left], 13: [right, top], 14: [top, left] }[k];
      for (let s = 0; s < seg.length; s += 2) { ctx.moveTo(seg[s][0], seg[s][1]); ctx.lineTo(seg[s + 1][0], seg[s + 1][1]); }
    }
  }
  ctx.stroke();
}

export default function contour(band) {
  const canvas = band.querySelector('canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const map = document.createElement('canvas'), mctx = map.getContext('2d');
  let W = 0, H = 0, dpr = 1, lx = -1, ly = -1, raf = 0;
  const R = 170;
  function size() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = band.clientWidth; H = band.clientHeight;
    for (const c of [canvas, map]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMap(mctx, W, H, getComputedStyle(band).getPropertyValue('--rule-strong').trim() || '#4A5A62');
    if (lx < 0) { lx = W / 2; ly = H / 2; }
    paint();
  }
  function paint() {
    raf = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 0.08; ctx.drawImage(map, 0, 0);           // the faint whole map
    ctx.globalAlpha = 1;
    ctx.save();                                                   // the lantern: full map inside a soft circle
    const g = ctx.createRadialGradient(lx * dpr, ly * dpr, R * dpr * 0.55, lx * dpr, ly * dpr, R * dpr);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath(); ctx.arc(lx * dpr, ly * dpr, R * dpr, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(map, 0, 0);
    ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    // keep the faint map under the lantern edge
    ctx.globalCompositeOperation = 'destination-over'; ctx.globalAlpha = 0.08; ctx.drawImage(map, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  const move = (e) => {
    const r = band.getBoundingClientRect(); lx = e.clientX - r.left; ly = e.clientY - r.top;
    if (!raf) raf = requestAnimationFrame(paint);
  };
  if (!reduced) {
    band.addEventListener('pointermove', move, { passive: true });
    band.addEventListener('pointerdown', move, { passive: true });
  }
  new ResizeObserver(() => { lx = -1; size(); }).observe(band);
}
