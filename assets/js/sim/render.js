// Canvas 2D drawing of a sim state (plan 8). Layers: ground, marks, objects and characters sorted by Y,
// effects, darkness, cursor. All art comes from the game's atlases.
import { at, kindAt, WALL, SOLID } from './grid.js?v=34d063add7';

const DIR_ROW = { s: '0', e: '2', n: '4', w: '6' };
// Characters: the game draws a soldier about one cell wide and taller than a cell (checked against store shots 01-02).
const CHAR_SCALE = 2.5;
function shadow(ctx, cx, cy, rx, ry, a = 0.5) {
  ctx.save(); ctx.fillStyle = `rgba(3,6,4,${a})`; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

// Tesla lightning (preview item): a jittered polyline, bone-white core with a cold blue edge, re-jittered every 50 ms,
// gone after the arc time. No glow, no blur.
function bolt(ctx, x0, y0, x1, y1, T, seed, a, reduced) {
  const len = Math.hypot(x1 - x0, y1 - y0); if (len < 1) return;
  const n = Math.max(3, Math.round(len / (T * 0.28))), nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  let r = (seed * 2654435761 + (reduced ? 0 : Math.floor(performance.now() / 50)) * 40503) >>> 0;
  const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296) - 0.5;
  const pts = [[x0, y0]];
  for (let i = 1; i < n; i++) { const k = i / n, j = rnd() * T * 0.36 * Math.sin(Math.PI * k); pts.push([x0 + (x1 - x0) * k + nx * j, y0 + (y1 - y0) * k + ny * j]); }
  pts.push([x1, y1]);
  const path = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts) ctx.lineTo(p[0], p[1]); };
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.globalAlpha = a; ctx.strokeStyle = 'rgba(110,180,240,.9)'; ctx.lineWidth = Math.max(2, T * 0.11); path(); ctx.stroke();
  ctx.strokeStyle = '#EEE6D0'; ctx.lineWidth = Math.max(1, T * 0.035); path(); ctx.stroke();
  ctx.restore();
}

export function makeView(canvas, cols, rows) {
  return { canvas, ctx: canvas.getContext('2d'), cols, rows, tile: 32, dpr: 1, shakeUntil: 0 };
}
export function fit(view, cssW, cssH) {
  view.tile = Math.floor(Math.min(cssW / view.cols, cssH / view.rows));
  view.dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = view.tile * view.cols, h = view.tile * view.rows;
  view.canvas.width = Math.round(w * view.dpr); view.canvas.height = Math.round(h * view.dpr);
  view.canvas.style.width = w + 'px'; view.canvas.style.height = h + 'px';
}

function item(ctx, A, key, x, y, w, h) {
  const r = A.meta.world.items[key]; if (!r) return;
  ctx.drawImage(A.world, r[0], r[1], r[2], r[3], x, y, w, h);
}
function fxFrame(ctx, A, sheetName, sheet, i, cx, cy, size) {
  const m = A.meta[sheetName][sheet]; if (!m) return;
  const img = A[sheetName]; if (!img) return;
  ctx.drawImage(img, i * m.cell, m.y, m.cell, m.cell, cx - size / 2, cy - size / 2, size, size);
}
function charFrame(ctx, A, who, anim, dir, f, x, y, scale) {
  const m = A.meta[who].anims[anim]; if (!m) return;
  const fi = Math.max(0, Math.min(m.frames - 1, f));
  ctx.drawImage(A[who], fi * m.cell[0], m.y[DIR_ROW[dir]], m.cell[0], m.cell[1], x - m.pivot[0] * scale, y - m.pivot[1] * scale, m.cell[0] * scale, m.cell[1] * scale);
}

export function draw(view, s, A, opts = {}) {
  const { ctx, tile: T, dpr } = view;
  const t = s.t;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  let sx = 0, sy = 0;
  if (!opts.reduced && performance.now() < view.shakeUntil) { sx = (Math.random() - 0.5) * T * 0.18; sy = (Math.random() - 0.5) * T * 0.18; }
  ctx.translate(sx, sy);
  const W = view.cols * T, H = view.rows * T, kf = T / 64;
  const ks = A.soldier ? T / A.meta.soldier.tile * CHAR_SCALE : 1, kz = A.zombie ? T / A.meta.zombie.tile * CHAR_SCALE : 1;
  // ground: the game's seamless ground, 4x4 tiles per image
  // ground: cached once per size
  if (!view.ground || view.groundT !== T) {
    const gc = view.ground = document.createElement('canvas'); view.groundT = T;
    gc.width = Math.round(W * dpr); gc.height = Math.round(H * dpr); const gx = gc.getContext('2d'); gx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = A.meta.world.items.ground;
    for (let y = 0; y < view.rows; y += 4) for (let x = 0; x < view.cols; x += 4) gx.drawImage(A.world, g[0], g[1], g[2], g[3], x * T, y * T, 4 * T, 4 * T);
  }
  ctx.drawImage(view.ground, 0, 0, W, H);
  // marks on the ground
  for (const d of s.decals) {
    const left = d.until - t; ctx.globalAlpha = Math.min(1, left / 1.5) * 0.9;
    if (d.kind === 'crater' && A['fx-yard']) fxFrame(ctx, A, 'fx-yard', 'mega', 15, (d.x + 0.5) * T, (d.y + 0.5) * T, T * 1.5);
    else if (A['fx-yard']) { const m = A.meta['fx-yard'].scorch; ctx.drawImage(A['fx-yard'], 0, m.y, m.cell, m.cell, d.x * T - T * 0.1, d.y * T - T * 0.1, T * 1.2, T * 1.2); }
    else { ctx.fillStyle = 'rgba(5,8,6,.55)'; ctx.fillRect(d.x * T + T * 0.1, d.y * T + T * 0.1, T * 0.8, T * 0.8); }
  }
  for (const c of s.ice) {
    const left = c.until - t; ctx.globalAlpha = Math.min(1, left / 0.8) * Math.min(1, (t - c.t) / (0.08 + c.d * 0.06));
    fxFrame(ctx, A, 'fx-yard', 'frost', 8 + ((c.x * 7 + c.y * 3) % 4), (c.x + 0.5) * T, (c.y + 0.5) * T, T * 1.25);
  }
  ctx.globalAlpha = 1;
  // objects and characters, sorted by their foot line
  const list = [];
  for (let y = 0; y < view.rows; y++) for (let x = 0; x < view.cols; x++) {
    const c = at(s.grid, x, y);
    if (c === WALL || c === SOLID) list.push({ y: y + 0.99, f: () => {
      const kd = kindAt(s.grid, x, y) || (c === WALL ? 'wall' : 'crate');
      shadow(ctx, (x + 0.5) * T, (y + 0.9) * T, T * 0.48, T * 0.16, kd === 'wall' ? 0.35 : 0.5);
      if (kd === 'tires') item(ctx, A, 'tires', x * T, (y + 1) * T - T * 1.25, T, T * 1.25);
      else item(ctx, A, kd, x * T, y * T, T, T);
    } });
  }
  for (const w of s.wrecks) list.push({ y: w.y + 0.98, f: () => { const st = t - w.t < 0.25 ? 1 : 2; ctx.globalAlpha = 1 - (t - w.t) / 0.5; item(ctx, A, (w.kind === 'loot' ? 'crate' : w.kind || 'crate') + st, w.x * T, w.y * T, T, T); ctx.globalAlpha = 1; } });
  for (const b of s.barrels) if (b.alive) list.push({ y: b.y + 0.95, f: () => { shadow(ctx, (b.x + 0.5) * T, (b.y + 0.92) * T, T * 0.36, T * 0.13); item(ctx, A, 'barrel-' + b.color, b.x * T + T * 0.1, b.y * T, T * 0.8, T); } });
  for (const p of s.pickups) list.push({ y: p.y + 0.9, f: () => item(ctx, A, 'bomb-standard', p.x * T + T * 0.2, p.y * T + T * 0.15 + Math.sin(t * 4) * T * 0.04, T * 0.6, T * 0.6) });
  for (const b of s.bombs) list.push({ y: b.y + 0.9, f: () => {
    const bw = T * 0.7, x = b.x * T + (T - bw) / 2;
    shadow(ctx, (b.x + 0.5) * T, (b.y + 0.88) * T, T * 0.26, T * 0.1);
    if (b.type === 'mega') { item(ctx, A, 'bomb-mega', x, b.y * T + T * 0.2, bw, bw); return; }
    if (b.type === 'tesla') { if (A.teslaBody) ctx.drawImage(A.teslaBody, x, b.y * T + T * 0.22, bw, bw); return; }
    const r = A.meta.world.items['fuse-' + b.type]; const fw = r[2] / 12, f = Math.floor(t * 12) % 12;
    ctx.drawImage(A.world, r[0] + f * fw, r[1], fw, r[3], x, b.y * T + T * 0.9 - bw * 2, bw, bw * 2);
  } });
  const chill = (e) => e.chill > t;
  for (const z of s.zombies) {
    if (!z.alive && t - z.deadAt > 3) continue;
    list.push({ y: z.y + 0.25, f: () => {
      let anim = 'walk', fr;
      if (!z.alive) { anim = 'dying'; fr = Math.floor((t - z.deadAt) * 12); ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - z.deadAt - 2)); }
      else if (t - z.atkAnim < 0.5) { anim = 'attack'; fr = Math.floor((t - z.atkAnim) * 12); }
      else fr = Math.floor(t * (z.moving ? 10 : 3) + z.id * 3) % 8;
      if (chill(z) && z.alive) ctx.filter = 'saturate(.4) hue-rotate(170deg) brightness(1.15)';
      else if (z.shock > t && z.alive) ctx.filter = (opts.reduced || Math.floor(t * 20) % 2) ? 'saturate(.3) brightness(1.35)' : 'saturate(.6) brightness(1.1)';
      if (z.alive) shadow(ctx, z.x * T, (z.y + 0.25) * T, T * 0.36, T * 0.13);
      charFrame(ctx, A, 'zombie', anim, z.dir, fr, z.x * T, (z.y + 0.25) * T, kz);
      ctx.filter = 'none'; ctx.globalAlpha = 1;
    } });
  }
  const p = s.player;
  if (p && A.soldier) list.push({ y: p.y + 0.25, f: () => {
    let anim = p.moving ? 'run' : 'idle', fr = Math.floor(t * (p.moving ? 12 : 6)) % (p.moving ? 8 : 6);
    if (!p.alive) { anim = 'dying'; fr = Math.floor((t - p.deadAt) * 12); }
    if (chill(p) && p.alive) ctx.filter = 'saturate(.4) hue-rotate(170deg) brightness(1.15)';
    if (p.alive) shadow(ctx, p.x * T, (p.y + 0.25) * T, T * 0.34, T * 0.12);
    charFrame(ctx, A, 'soldier', anim, p.dir, fr, p.x * T, (p.y + 0.25) * T, ks);
    ctx.filter = 'none';
  } });
  list.sort((a, b) => a.y - b.y).forEach((o) => o.f());
  // night grade (the game's world is lit like a night yard): darken with a cool green-black tint
  ctx.save();
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(112,130,118)'; ctx.fillRect(0, 0, W, H);
  // warm light from fire and blasts: world lighting drawn in the scene
  ctx.globalCompositeOperation = 'screen';
  const pool = (cx, cy, r, a) => { const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, `rgba(255,150,60,${a})`); gr.addColorStop(0.5, `rgba(200,90,30,${a * 0.4})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(cx - r, cy - r, r * 2, r * 2); };
  for (const f of s.fires) pool((f.x + 0.5) * T, (f.y + 0.5) * T, T * 1.6, 0.32 * Math.min(1, (f.until - t) / 0.6));
  for (const b of s.blasts) { const a = t - b.t; if (a < 0.6 && b.type !== 'tesla') pool((b.x + 0.5) * T, (b.y + 0.5) * T, T * (b.type === 'mega' ? 4 : 3), (b.type === 'frost' ? 0.25 : 0.7) * (1 - a / 0.6)); }
  for (const b of s.bombs) if (b.type !== 'mega' && b.type !== 'tesla') pool((b.x + 0.5) * T, (b.y + 0.15) * T, T * 0.7, 0.35);
  ctx.restore();
  // fire and clouds
  for (const f of s.fires) {
    const left = f.until - t; ctx.globalAlpha = Math.min(1, left / 0.4);
    fxFrame(ctx, A, 'fx-yard', 'napalm', 4 + (Math.floor(t * 10) + f.x + f.y) % 4, (f.x + 0.5) * T, (f.y + 0.35) * T, T * 1.5);
  }
  for (const c of s.clouds) {
    const left = c.until - t; ctx.globalAlpha = Math.min(0.75, left / 1.2, (t - c.t) * 2);
    ctx.filter = 'hue-rotate(75deg) saturate(2.2) brightness(.9)';
    fxFrame(ctx, A, 'fx-blast', 'blast', 9 + (Math.floor(t * 4) + c.x + c.y) % 4, (c.x + 0.5) * T, (c.y + 0.5) * T, T * 1.6);
    ctx.filter = 'none';
  }
  ctx.globalAlpha = 1;
  // blasts
  for (const b of s.blasts) {
    const age = t - b.t;
    for (const c of b.cells) {
      const a = age - c.d * 0.03; if (a < 0) continue;
      const cx = (c.x + 0.5) * T, cy = (c.y + 0.5) * T;
      if (b.type === 'frost') { const f = Math.floor(a * 16); if (f < 8) fxFrame(ctx, A, 'fx-yard', 'frost', c.d === 0 ? f : Math.min(3, f), cx, cy, T * (c.d === 0 ? 2.2 : 1.4)); }
      else if (b.type === 'napalm') { const f = Math.floor(a * 14); if (f < 4) fxFrame(ctx, A, 'fx-yard', 'napalm', f, cx, cy, T * (c.d === 0 ? 2.2 : 1.5)); }
      else if (b.type === 'tesla') { const f = Math.floor(a * 18); if (f < 10) { ctx.globalAlpha = f < 5 ? 0.85 : 0.5 * (1 - (f - 5) / 5); ctx.filter = 'saturate(0) brightness(1.25)'; fxFrame(ctx, A, 'fx-blast', 'blast', f, cx, cy, T * (c.d === 0 ? 1.7 : 1.1)); ctx.filter = 'none'; ctx.globalAlpha = 1; } }
      else if (b.type === 'mega' && c.d === 0) { const f = Math.floor(a * 14); if (f < 8) fxFrame(ctx, A, 'fx-yard', 'mega', f, cx, cy, T * 3.2); }
      else { const f = Math.floor(a * 18); if (f < 14) { ctx.globalAlpha = f < 7 ? 1 : 0.55 * (1 - (f - 7) / 7); fxFrame(ctx, A, 'fx-blast', 'blast', f, cx, cy, T * (c.d === 0 ? 2.2 : 1.5)); ctx.globalAlpha = 1; } }
    }
  }
  // Tesla: the pulse runs along the cross arms, then lightning between hit enemies
  for (const b of s.blasts) {
    if (b.type !== 'tesla') continue; const age = t - b.t; if (age > 0.22) continue;
    const ends = {}; for (const c of b.cells) { if (!c.d) continue; const k = Math.sign(c.x - b.x) + ',' + Math.sign(c.y - b.y); if (!ends[k] || ends[k].d < c.d) ends[k] = c; }
    Object.values(ends).forEach((c, i) => bolt(ctx, (b.x + 0.5) * T, (b.y + 0.5) * T, (c.x + 0.5) * T, (c.y + 0.5) * T, T, b.x * 31 + b.y * 17 + i, 1 - age / 0.22, opts.reduced));
  }
  for (const a of s.arcs || []) bolt(ctx, (a.x0 + 0.5) * T, (a.y0 + 0.4) * T, (a.x1 + 0.5) * T, (a.y1 + 0.4) * T, T, a.seed, Math.min(1, 1.6 * (1 - (t - a.t) / s.cfg.tesla.arcSeconds)), opts.reduced);
  // vignette toward the edges
  { const r = Math.hypot(W, H) / 2, gr = ctx.createRadialGradient(W / 2, H / 2, r * 0.45, W / 2, H / 2, r);
    gr.addColorStop(0, 'rgba(5,8,6,0)'); gr.addColorStop(1, 'rgba(5,8,6,.7)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
  // darkness outside the sight radius (hero round)
  if (opts.darkness && p) {
    // player.baseSight = 3: three cells fully clear, then a falloff of about one cell. The mask is drawn once per size.
    const R = (s.cfg.sight + 1.2) * T;
    if (!view.mask || view.maskT !== T) {
      const m = view.mask = document.createElement('canvas'); view.maskT = T; const sz = Math.ceil(R * 2 * dpr);
      m.width = m.height = sz; const mc = m.getContext('2d');
      const gr = mc.createRadialGradient(sz / 2, sz / 2, s.cfg.sight * T * dpr, sz / 2, sz / 2, R * dpr);
      gr.addColorStop(0, 'rgba(5,8,6,0)'); gr.addColorStop(1, 'rgba(5,8,6,.86)'); mc.fillStyle = gr; mc.fillRect(0, 0, sz, sz);
    }
    const x0 = p.x * T - R, y0 = p.y * T - R, x1 = x0 + 2 * R, y1 = y0 + 2 * R;
    ctx.drawImage(view.mask, x0, y0, 2 * R, 2 * R);
    ctx.fillStyle = 'rgba(5,8,6,.86)';
    ctx.fillRect(0, 0, W, Math.max(0, y0)); ctx.fillRect(0, y1, W, Math.max(0, H - y1));
    ctx.fillRect(0, Math.max(0, y0), Math.max(0, x0), Math.min(H, y1) - Math.max(0, y0)); ctx.fillRect(x1, Math.max(0, y0), Math.max(0, W - x1), Math.min(H, y1) - Math.max(0, y0));
  }
  // keyboard cursor (yard)
  if (opts.cursor) {
    const [cx, cy] = opts.cursor;
    ctx.lineWidth = 2; ctx.strokeStyle = opts.cursorColor || '#E3A548';
    ctx.strokeRect(cx * T + 2, cy * T + 2, T - 4, T - 4);
  }
  if (opts.stick) {
    const st = opts.stick; ctx.setTransform(dpr, 0, 0, dpr, -sx * dpr, -sy * dpr);
    ctx.globalAlpha = 0.8; ctx.lineWidth = 3; ctx.strokeStyle = '#050806'; ctx.fillStyle = 'rgba(18,26,21,.8)';
    ctx.beginPath(); ctx.arc(st.ox, st.oy, st.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#B7BEAB'; ctx.beginPath(); ctx.arc(st.ox + st.dx * st.r, st.oy + st.dy * st.r, st.r * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
