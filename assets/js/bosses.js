// Boss stage (plan 7.7). Dark plate with a cell grid, the selected boss idling at 12 fps, four tabs. "Show an attack": plain red
// warning cells for 1.2 s, the attack clip timed so its hit lands when the warning ends (it starts `windup` seconds earlier, as in
// the game), then a hit flash on those cells. Cell patterns and windups: src/data/dead-fuse.mjs (from the boss code at e4ec8681).
// A boss atlas loads when its tab is selected.
import { reduced } from './site.js?v=34d063add7';
import { loadAtlases, loadImage } from './sim/sprites.js?v=34d063add7';

const COLS = 18, ROWS = 8, WARN = 1.2, FLASH = 0.2;
let bossMeta = null;
const metaOnce = () => bossMeta || (bossMeta = fetch('/assets/sprites/bosses/bosses.json').then((r) => r.json()));
const atlas = (name) => new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = rej; im.src = `/assets/sprites/bosses/${name}.webp`; });
const cache = {};

// cells of a move, boss footprint at (x0, y0), facing +y (towards the soldier)
export function areaCells(b, x0, y0) {
  const a = b.area, out = [];
  if (a.kind === 'front') { for (let y = y0 + b.foot; y < y0 + b.foot + a.d; y++) for (let x = x0 + a.shift; x < x0 + a.shift + a.w; x++) out.push([x, y]); }
  else if (a.kind === 'ring') {
    for (let y = y0 - a.r; y <= y0 + b.foot - 1 + a.r; y++) for (let x = x0 - a.r; x <= x0 + b.foot - 1 + a.r; x++) {
      if (x >= x0 && x < x0 + b.foot && y >= y0 && y < y0 + b.foot) continue; out.push([x, y]);
    }
  }
  return out;
}

export default async function bosses(fig) {
  const list = JSON.parse(fig.dataset.bosses);
  const frame = fig.querySelector('.boss-frame'), tabs = [...fig.querySelectorAll('[data-boss]')], btn = fig.querySelector('[data-boss-attack]');
  const [meta, A] = await Promise.all([metaOnce(), loadAtlases(['soldier'])]);
  const cv = document.createElement('canvas'); cv.className = 'boss-canvas'; cv.setAttribute('role', 'img'); frame.append(cv);
  let cur = list[0], img = null, t = 0, last = 0, raf = 0, visible = true, attackAt = -1, T = 32, ox = 0, oy = 0, dpr = 1;
  const g = cv.getContext('2d');
  const size = () => { const r = frame.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round((r.width - 6) * dpr); cv.height = Math.round((r.height - 6) * dpr); T = Math.floor(Math.min(cv.width / COLS, cv.height / ROWS)); ox = Math.floor((cv.width - T * COLS) / 2); oy = Math.floor((cv.height - T * ROWS) / 2); draw(); };
  new ResizeObserver(size).observe(frame);
  const place = (b) => { const x0 = Math.floor((COLS - b.foot) / 2), y0 = 2; return { x0, y0, cells: areaCells(b, x0, y0) }; };
  async function select(i, focus) {
    cur = list[i]; attackAt = -1;
    tabs.forEach((tb, k) => { tb.setAttribute('aria-selected', String(k === i)); tb.tabIndex = k === i ? 0 : -1; });
    frame.setAttribute('aria-labelledby', tabs[i].id); cv.setAttribute('aria-label', cur.name);
    if (focus) tabs[i].focus();
    btn.disabled = true;
    img = cache[cur.atlas] || null;
    if (!img) { try { img = cache[cur.atlas] = await atlas(cur.atlas); } catch (e) { img = null; } }
    if (list[i] === cur) { btn.disabled = !img; frame.classList.add('is-live'); go(); }
  }
  tabs.forEach((tb, i) => {
    tb.disabled = false;
    tb.addEventListener('click', () => select(i));
    tb.addEventListener('keydown', (e) => {
      const k = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
      if (k !== null) { e.preventDefault(); select((k + tabs.length) % tabs.length, true); }
    });
  });
  btn.addEventListener('click', () => { if (attackAt < 0 || t - attackAt > WARN + 1.4) { attackAt = t; go(); } });
  function cellRect(x, y) { return [ox + x * T, oy + y * T, T, T]; }
  function draw() {
    const W = cv.width, H = cv.height; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    g.fillStyle = '#0D130F'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(238,230,208,.07)'; g.lineWidth = 1;
    g.beginPath(); for (let x = 0; x <= COLS; x++) { g.moveTo(ox + x * T + 0.5, oy); g.lineTo(ox + x * T + 0.5, oy + ROWS * T); } for (let y = 0; y <= ROWS; y++) { g.moveTo(ox, oy + y * T + 0.5); g.lineTo(ox + COLS * T, oy + y * T + 0.5); } g.stroke();
    if (!cur) return;
    const { x0, y0, cells } = place(cur), m = meta[cur.id.replace('mother', 'mother')], at = attackAt >= 0 ? t - attackAt : -1;
    // warning cells: one style for every boss
    if (at >= 0 && at < WARN) {
      for (const [x, y] of cells) { const [rx, ry] = cellRect(x, y); g.fillStyle = 'rgba(219,90,64,.42)'; g.fillRect(rx + 1, ry + 1, T - 1, T - 1); g.strokeStyle = 'rgba(219,90,64,.9)'; g.strokeRect(rx + 1.5, ry + 1.5, T - 2, T - 2); }
    }
    // hit: the warned cells flare once (lighter red) and are gone within 0.2 s
    if (at >= WARN && at < WARN + FLASH) {
      const a = 1 - (at - WARN) / FLASH;
      for (const [x, y] of cells) { const [rx, ry] = cellRect(x, y); g.fillStyle = `rgba(240,141,118,${0.75 * a})`; g.fillRect(rx + 1, ry + 1, T - 1, T - 1); }
    }
    // soldier outside the cells, facing the boss
    const sx = x0 + cur.foot + 3, sy = ROWS - 1;
    const sm = A.meta.soldier.anims.idle, ks = T / A.meta.soldier.tile * 2.5, fr = Math.floor(t * 6) % sm.frames;
    g.fillStyle = 'rgba(3,6,4,.5)'; g.beginPath(); g.ellipse(ox + (sx + 0.5) * T, oy + (sy + 0.75) * T, T * 0.34, T * 0.12, 0, 0, 7); g.fill();
    g.drawImage(A.soldier, fr * sm.cell[0], sm.y['4'], sm.cell[0], sm.cell[1], ox + (sx + 0.5) * T - sm.pivot[0] * ks, oy + (sy + 0.75) * T - sm.pivot[1] * ks, sm.cell[0] * ks, sm.cell[1] * ks);
    // boss: idle at 12 fps, the attack clip from (WARN - windup) on
    if (img && m) {
      const startClip = WARN - cur.windup, atk = m.anims.attack, idle = m.anims.idle;
      let row = idle, f = Math.floor(t * 12) % idle.frames;
      if (at >= startClip) { const k = Math.floor((at - startClip) * 12 * atk.frames / atk.srcFrames); if (k < atk.frames) { row = atk; f = k; } }
      const h = T * (cur.foot + 1.3) * 1.55, k = h / m.cell[1];
      const px = ox + (x0 + cur.foot / 2) * T, py = oy + (y0 + cur.foot * 0.62) * T;
      g.fillStyle = 'rgba(3,6,4,.55)'; g.beginPath(); g.ellipse(px, oy + (y0 + cur.foot * 0.9) * T, T * cur.foot * 0.48, T * cur.foot * 0.18, 0, 0, 7); g.fill();
      g.drawImage(img, f * m.cell[0], row.y, m.cell[0], m.cell[1], px - m.pivot[0] * k, py - m.pivot[1] * k, m.cell[0] * k, m.cell[1] * k);
    }
  }
  function tick(now) {
    raf = 0; if (!visible || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (!reduced || attackAt >= 0) t += dt;   // reduced motion: idle stands still, an attack still plays when asked for
    if (attackAt >= 0 && t - attackAt > WARN + 1.4) { attackAt = -1; }
    draw(); raf = requestAnimationFrame(tick);
  }
  function go() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; go(); }).observe(frame);
  document.addEventListener('visibilitychange', go);
  size(); await select(0);
  window.__bosses = { select: (i) => select(i), attack: () => { attackAt = t; go(); }, hold: (v) => { if (v != null) { t = attackAt + v; } }, get t() { return t; }, set t(v) { t = v; }, freeze(at) { attackAt = 0; t = at; visible = false; draw(); }, resume() { visible = true; go(); } };
}
