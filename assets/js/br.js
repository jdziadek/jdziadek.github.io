// Battle Royale match model (plan 7.6). An illustration of the rules, not a game simulation: 50 dots, the player's dot in the
// action colour, the zone (line #5CD08C) closing in four phases to a seeded random point; dots outside the zone and in
// encounters drop out. The whole match is computed at "Drop" as a 10 Hz timeline, so the range input can scrub it.
import { reduced } from './site.js?v=34d063add7';

import { HZ, EDGE, model, zoneAt, aliveAt, placeOf } from './br-model.js?v=34d063add7';

export default function br(fig) {
  const L = JSON.parse(fig.dataset.i18n);
  const box = fig.querySelector('.br-map__img'), drops = [...fig.querySelectorAll('[data-drop]')];
  const go = fig.querySelector('[data-br-go]'), count = fig.querySelector('[data-br-count]'), range = fig.querySelector('[data-br-time]');
  const tiles = [...document.querySelectorAll('#battle-royale [data-rule]')];
  const cv = document.createElement('canvas'); cv.className = 'br-canvas'; cv.setAttribute('aria-hidden', 'true'); box.append(cv);
  const end = document.createElement('div'); end.className = 'br-end plate plate--tight'; end.hidden = true; end.setAttribute('role', 'status'); box.append(end);
  const css = getComputedStyle(document.body), ACTION = css.getPropertyValue('--action').trim() || '#E3A548', ZONE = css.getPropertyValue('--zone').trim() || '#5CD08C';
  let drop = 0, m = null, t = 0, playing = false, raf = 0, last = 0, visible = true, seed = 1;
  const select = (i) => { drop = i; drops.forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i ? 0 : -1; }); if (!playing) drawIdle(); };
  drops.forEach((b, i) => {
    b.disabled = false; b.addEventListener('click', () => select(i));
    b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const k = (i + d + 8) % 8; select(k); drops[k].focus(); } });
  });
  const size = () => { const r = box.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); draw(); };
  new ResizeObserver(size).observe(box);
  function drawIdle() {
    const g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
    const [ex, ey] = EDGE[drop]; dot(g, ex * W, ey * H, W, ACTION, true);
  }
  function dot(g, x, y, W, fill, me, a = 1) {
    const r = W * (me ? 0.016 : 0.010);
    g.globalAlpha = a; g.fillStyle = '#050806'; g.beginPath(); g.arc(x, y, r + Math.max(1.5, W * 0.004), 0, 7); g.fill();
    g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  function draw() {
    if (!m) { drawIdle(); return; }
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, f = Math.min(m.F - 1, t * HZ), f0 = Math.floor(f), u = f - f0, f1 = Math.min(m.F - 1, f0 + 1);
    g.clearRect(0, 0, W, H);
    const z = zoneAt(m.C, t, m.seconds, m.phases);
    // outside the zone: darker (even-odd fill), the zone line in the zone colour, the next circle dashed
    g.fillStyle = 'rgba(5,8,6,.58)'; g.beginPath(); g.rect(0, 0, W, H); g.moveTo(z.c[0] * W + z.c[2] * W, z.c[1] * H); g.arc(z.c[0] * W, z.c[1] * H, z.c[2] * W, 0, Math.PI * 2); g.fill('evenodd');
    if (z.next && z.phase <= m.phases) { g.setLineDash([W * 0.012, W * 0.01]); g.strokeStyle = 'rgba(238,230,208,.55)'; g.lineWidth = Math.max(1, W * 0.003); g.beginPath(); g.arc(z.next[0] * W, z.next[1] * H, z.next[2] * W, 0, 7); g.stroke(); g.setLineDash([]); }
    g.strokeStyle = ZONE; g.lineWidth = Math.max(2, W * 0.006); g.beginPath(); g.arc(z.c[0] * W, z.c[1] * H, z.c[2] * W, 0, 7); g.stroke();
    for (let i = m.n - 1; i >= 0; i--) {
      const gone = m.out[i], fx = m.X[f0 * m.n + i] * (1 - u) + m.X[f1 * m.n + i] * u, fy = m.Y[f0 * m.n + i] * (1 - u) + m.Y[f1 * m.n + i] * u;
      if (gone <= f) {   // drop-out: a short fading ring, then nothing
        const age = (f - gone) / HZ; if (age > 0.5) continue;
        const gx = m.X[Math.floor(gone) * m.n + i] * W, gy = m.Y[Math.floor(gone) * m.n + i] * H;
        g.globalAlpha = 1 - age / 0.5; g.strokeStyle = i === 0 ? ACTION : '#B7BEAB'; g.lineWidth = Math.max(1.5, W * 0.004); g.beginPath(); g.arc(gx, gy, W * (0.012 + age * 0.03), 0, 7); g.stroke(); g.globalAlpha = 1;
        continue;
      }
      dot(g, fx * W, fy * H, W, i === 0 ? ACTION : '#EEE6D0', i === 0);
    }
    const a = aliveAt(m, f); count.textContent = `${a} / ${m.n}`;
    if (document.activeElement !== range) range.value = Math.round(t * 10);
    // rule tiles (shown once the 1.2.0 gate opens): level early, zone while it shrinks, self-bomb in the middle, win at the end
    tiles.forEach((el) => { const id = el.dataset.rule; el.classList.toggle('is-on', id === 'level' ? t < 8 : id === 'zone' ? z.shrinking : id === 'selfBomb' ? t >= 8 && !z.shrinking && t < m.seconds - 4 : t >= m.seconds - 4); });
    const done = t >= m.seconds - 0.001;
    if (done && end.hidden) {
      const p = placeOf(m);
      end.innerHTML = `<p class="br-end__place"><span class="t-label">${L.place}</span> <span class="t-num">#${p}</span></p>${p === 1 ? `<p class="t-caption">${L.win}</p>` : ''}<button class="btn" type="button" data-br-again><span class="btn__label">${L.again}</span></button>`;
      end.hidden = false; end.querySelector('[data-br-again]').addEventListener('click', () => start(true));
    } else if (!done) end.hidden = true;
  }
  function frame(now) {
    raf = 0; if (!visible || document.hidden || !playing) { last = 0; return; }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now; t = Math.min(m.seconds, t + dt);
    if (t >= m.seconds) playing = false;
    draw(); if (playing) raf = requestAnimationFrame(frame);
  }
  const run = () => { if (!raf && playing && visible && !document.hidden) raf = requestAnimationFrame(frame); };
  function start(again) {
    seed = again ? seed + 1 : (Date.now() & 0xffff) || 1;
    m = model({ drop, seed, n: 50, seconds: +range.max / 10, phases: 4 }); t = 0; playing = true; end.hidden = true; range.disabled = false; last = 0;
    fig.classList.add('is-live');
    if (reduced) { /* user-started: still runs, without any extra motion effects */ }
    draw(); run(); if (again) go.focus();
  }
  go.disabled = false; go.addEventListener('click', () => start(false));
  range.addEventListener('input', () => { if (!m) return; t = +range.value / 10; if (t < m.seconds) { playing = true; run(); } draw(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(box);
  document.addEventListener('visibilitychange', run);
  select(0); size();
  window.__br = { get model() { return m; }, get t() { return t; }, set t(v) { t = v; playing = false; draw(); }, start: (d, s) => { if (d != null) select(d); seed = s || 1; m = model({ drop, seed, n: 50, seconds: 40, phases: 4 }); t = 0; playing = true; range.disabled = false; fig.classList.add('is-live'); draw(); run(); } };
}
