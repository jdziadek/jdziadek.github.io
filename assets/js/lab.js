// Bomb yard (plan 7.5). Loads when the section comes within 600 px of the screen. Click a cell, or use the
// arrow keys and Enter / Space, to place the selected bomb.
import { reduced } from './site.js?v=34d063add7';
import { yardLevel, step, placeBomb } from './sim/rules.js?v=34d063add7';
import { makeView, fit, draw } from './sim/render.js?v=34d063add7';
import { loadAtlases } from './sim/sprites.js?v=34d063add7';

const DT = 1 / 60;
export default async function lab(frame) {
  const sec = frame.closest('section');
  const A = await loadAtlases(['world', 'zombie', 'fx-blast', 'fx-yard']);
  if (sec.querySelector('[data-bomb="tesla"]')) A.teslaBody = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = '/assets/img/bomb-tesla.webp'; });
  const canvas = document.createElement('canvas');
  canvas.className = 'yard__board'; canvas.tabIndex = 0; canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', frame.dataset.label || '');
  frame.classList.add('is-live'); frame.append(canvas);
  let s = yardLevel(7), type = 'standard', cursor = [5, 3], focused = false, acc = 0, last = 0, raf = 0, visible = true, hold = null;
  const view = makeView(canvas, 11, 7);
  const size = () => { const r = frame.getBoundingClientRect(); fit(view, r.width - 6, r.height - 6); };
  size(); new ResizeObserver(size).observe(frame);
  // slots become a working radio group
  const slots = [...sec.querySelectorAll('[data-bomb]')], line = sec.querySelector('.slots__fx');
  const select = (b) => {
    type = b.dataset.bomb;
    slots.forEach((x) => { const on = x === b; x.setAttribute('aria-checked', on); x.tabIndex = on ? 0 : -1; x.querySelector('.slot').classList.toggle('slot--on', on); });
    line.innerHTML = `<strong>${b.dataset.name}</strong> ${b.dataset.fx}`;
  };
  slots.forEach((b, i) => {
    b.disabled = false; b.tabIndex = i === 0 ? 0 : -1;
    b.addEventListener('click', () => select(b));
    b.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (d) { e.preventDefault(); const n = slots[(i + d + slots.length) % slots.length]; select(n); n.focus(); }
    });
  });
  const place = (x, y) => { placeBomb(s, x, y, type); go(); };
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect(); const x = Math.floor((e.clientX - r.left) / view.tile), y = Math.floor((e.clientY - r.top) / view.tile);
    cursor = [x, y]; place(x, y);
  });
  canvas.addEventListener('focus', () => { focused = true; go(); });
  canvas.addEventListener('blur', () => { focused = false; go(); });
  canvas.addEventListener('keydown', (e) => {
    const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (m) { e.preventDefault(); cursor = [Math.max(0, Math.min(10, cursor[0] + m[0])), Math.max(0, Math.min(6, cursor[1] + m[1]))]; go(); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); place(...cursor); }
  });
  const reset = sec.querySelector('[data-yard-reset]');
  reset.hidden = false; reset.addEventListener('click', () => { s = yardLevel(7); go(); });
  const action = getComputedStyle(document.body).getPropertyValue('--action').trim();
  function tick(now) {
    raf = 0; if (!visible || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : DT; last = now; acc += dt;
    while (acc >= DT) { if (hold && hold(s)) { acc = 0; break; } for (const e of step(s, DT, {})) if (e.type === 'shake') view.shakeUntil = performance.now() + e.ms; acc -= DT; }
    draw(view, s, A, { reduced, cursor: focused ? cursor : null, cursorColor: action });
    raf = requestAnimationFrame(tick);
  }
  function go() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; go(); }).observe(frame);
  document.addEventListener('visibilitychange', go);
  go();
  // automated screenshots only: hold(fn) stops the clock while fn(state) is true
  window.__yard = { hold: (fn) => { hold = fn || null; }, get state() { return s; }, place: (x, y, t) => { if (t) select(slots.find((b) => b.dataset.bomb === t)); place(x, y); } };
}
