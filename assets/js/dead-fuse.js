// Dead Fuse page: sticky bar (7.1); fuse (7.2) and gallery (7.9) load on demand.
import { load } from './site.js?v=34d063add7';
const bar = document.querySelector('[data-sticky]');
const hero = document.querySelector('.df-hero');
const get = document.getElementById('get');
if (bar && hero && get && 'IntersectionObserver' in window) {
  let heroIn = true, getIn = false;
  const set = () => { const show = !heroIn && !getIn; bar.hidden = false; bar.classList.toggle('is-on', show); bar.inert = !show; };
  new IntersectionObserver(([e]) => { heroIn = e.isIntersecting; set(); }, { threshold: 0 }).observe(hero);
  new IntersectionObserver(([e]) => { getIn = e.isIntersecting; set(); }, { threshold: 0 }).observe(get);
}
if (document.querySelector('[data-fuse]')) load('fuse').then((m) => m.default());
const strip = document.querySelector('.strip');
if (strip) {
  const go = () => load('gallery').then((m) => m.default(strip));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); go(); } }, { rootMargin: '600px 0px' });
    io.observe(strip);
  } else go();
}

// hero round: opt-in, the module and its atlases load only after the click
const roundBtn = document.querySelector('[data-demo="round"]');
if (roundBtn) { roundBtn.hidden = false; roundBtn.addEventListener('click', () => load('round').then((m) => m.default(roundBtn))); }
