// "Play a round here" (plan 7.4). Loaded only after the click. The board takes the place of the hero art;
// the hero keeps its height and only the board has touch-action: none.
import { reduced } from './site.js?v=34d063add7';
import { roundLevel, step } from './sim/rules.js?v=34d063add7';
import { makeView, fit, draw } from './sim/render.js?v=34d063add7';
import { loadAtlases } from './sim/sprites.js?v=34d063add7';
import { keyboard, stick } from './sim/input.js?v=34d063add7';

const DT = 1 / 60;
export default async function startRound(btn) {
  const hero = document.querySelector('.df-hero');
  const stage = hero.querySelector('[data-round]');
  const L = JSON.parse(stage.dataset.i18n);
  const touch = matchMedia('(pointer: coarse)').matches;
  const [cols, rows] = touch && innerWidth < 700 ? [9, 11] : [15, 9];
  btn.disabled = true;
  const A = await loadAtlases(['world', 'soldier', 'zombie', 'fx-blast']);
  btn.disabled = false;
  stage.innerHTML = `<div class="round plate">
  <canvas class="round__board" role="img" aria-label="${L.board}" tabindex="0"></canvas>
  <div class="round__hud" aria-hidden="true">
    <div class="hud-plate"><span class="vh">${L.hp}</span><span class="hp"><span class="hp__fill"></span></span><span class="t-num hp__num">100</span></div>
    <div class="hud-plate"><span class="hud-bomb"></span><span class="t-num" data-stock>1</span><span class="hud-gap"></span><span class="t-num" data-time>0:00</span></div>
  </div>
  <p class="round__hint hud-plate">${touch ? L.touch : L.keys}</p>
  <button class="round__bomb" type="button" aria-label="${L.place}"${touch ? '' : ' hidden'}><span class="slot"><img src="/assets/img/bomb-standard.webp" alt="" width="128" height="128"></span></button>
  <button class="round__close btn" type="button" aria-label="${L.close}"><svg class="icon" aria-hidden="true"><use href="#i-close"></use></svg></button>
  <div class="round__end plate" hidden role="status"></div>
</div>`;
  hero.classList.add('is-playing'); stage.hidden = false; btn.hidden = true;
  const canvas = stage.querySelector('canvas'), view = makeView(canvas, cols, rows);
  const box = stage.querySelector('.round');
  const content = hero.querySelector('.df-hero__logo');
  const size = () => {
    if (innerWidth < 1024) { const hr = hero.getBoundingClientRect(), cr = content.getBoundingClientRect(); stage.style.bottom = Math.max(0, hr.bottom - cr.top + 10) + 'px'; }
    const r = stage.getBoundingClientRect();
    fit(view, r.width - 22, r.height - 22);
  };
  size(); addEventListener('resize', size);
  const keys = keyboard(window), pad = touch ? stick(canvas, 46) : null;
  const bombBtn = stage.querySelector('.round__bomb');
  bombBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.press(); });
  bombBtn.addEventListener('click', () => keys.press());
  let s, acc = 0, last = 0, raf = 0, visible = true, shown = 0, hintTimer = 0;
  const hpFill = stage.querySelector('.hp__fill'), hpNum = stage.querySelector('.hp__num'), stockEl = stage.querySelector('[data-stock]'), timeEl = stage.querySelector('[data-time]');
  const hint = stage.querySelector('.round__hint'), end = stage.querySelector('.round__end');
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function reset() {
    s = roundLevel(cols, rows, (Date.now() & 0xffff) || 1); acc = 0; end.hidden = true; hint.hidden = false; shown = 0;
    clearTimeout(hintTimer); hintTimer = setTimeout(() => { hint.hidden = true; }, 3000);
    canvas.focus({ preventScroll: true });
  }
  function finish(r) {
    const store = document.querySelector('[data-device="android"]') ? document.querySelector('.df-hero [data-store="gp"]') : document.querySelector('[data-device="ios"]') ? document.querySelector('.df-hero [data-store="as"]') : document.querySelector('.df-hero [data-cta="get-hero"]');
    end.innerHTML = `<h2 class="t-sub">${r.win ? L.win : r.cause === 'own' ? L.own : L.overrun}</h2>
<dl class="round__stats"><div><dt>${L.time}</dt><dd class="t-num">${fmt(r.time)}</dd></div><div><dt>${L.bombs}</dt><dd class="t-num">${r.bombs}</dd></div></dl>
<div class="round__btns"><button class="btn" type="button" data-again>${L.again}</button>${store ? `<a class="btn" href="${store.getAttribute('href')}"${store.getAttribute('rel') ? ' rel="noopener"' : ''}><span class="btn__label">${store.textContent.trim()}</span></a>` : ''}</div>
<p class="t-caption">${L.full}</p>`;
    hint.hidden = true; clearTimeout(hintTimer); end.hidden = false; end.querySelector('[data-again]').addEventListener('click', reset); end.querySelector('[data-again]').focus();
  }
  function frame(now) {
    raf = 0; if (!visible || document.hidden) { last = 0; return; }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : DT; last = now; acc += dt;
    while (acc >= DT) {
      const k = keys.read(), j = pad ? pad.read() : { x: 0, y: 0 };
      const ev = step(s, DT, { x: k.x || j.x, y: k.y || j.y, bomb: k.bomb });
      for (const e of ev) { if (e.type === 'shake') view.shakeUntil = performance.now() + e.ms; if (e.type === 'end') setTimeout(() => finish(e), 700); }
      acc -= DT;
    }
    draw(view, s, A, { darkness: true, reduced, stick: pad && pad.state.active ? pad.state : null });
    const p = s.player;
    if (Math.ceil(p.hp) !== shown) { shown = Math.ceil(p.hp); hpFill.style.transform = `scaleX(${Math.max(0, p.hp) / 100})`; hpNum.textContent = shown; }
    stockEl.textContent = p.stock; timeEl.textContent = fmt(s.result ? s.result.time : s.t);
    raf = requestAnimationFrame(frame);
  }
  const go = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; go(); }).observe(box);
  document.addEventListener('visibilitychange', go);
  stage.querySelector('.round__close').addEventListener('click', () => {
    cancelAnimationFrame(raf); raf = 0; keys.off(); removeEventListener('resize', size);
    stage.hidden = true; stage.innerHTML = ''; stage.style.bottom = ''; hero.classList.remove('is-playing'); btn.hidden = false; btn.focus();
    window.__round = null;
  });
  reset(); go();
  window.__round = { get state() { return s; } };   // read-only handle for automated tests
}
