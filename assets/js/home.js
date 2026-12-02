// Studio home: catalog bands (6.3), intro on logo click (6.2). Loaded as a module on the home page.
import { reduced, saveData, isTouch } from './site.js?v=34d063add7';

const body = document.body;
const bands = [...document.querySelectorAll('[data-band]')];
let openBand = null, timer = 0;

function setTheme(theme) { body.dataset.theme = theme || 'studio'; }
function open(band) {
  if (openBand === band) return;
  bands.forEach((b) => { if (b !== band) close(b); });
  openBand = band;
  band.classList.add('is-open'); band.classList.remove('is-shut');
  band.querySelector('[data-band-link]').setAttribute('aria-expanded', 'true');
  setTheme(band.dataset.band);
  playClip(band);
}
function close(band) {
  band.classList.remove('is-open'); band.classList.add('is-shut');
  band.querySelector('[data-band-link]').setAttribute('aria-expanded', 'false');
  if (openBand === band) { openBand = null; setTheme(null); }
}
function playClip(band) {
  const v = band.querySelector('video');
  if (!v || v.dataset.done) return;
  v.dataset.done = '1';
  if (reduced || saveData) { v.poster = v.dataset.last; return; }   // still frame, no motion
  v.src = v.dataset.src;
  v.play().catch(() => { v.poster = v.dataset.last; });
}
for (const band of bands) {
  const link = band.querySelector('[data-band-link]');
  link.setAttribute('aria-expanded', 'false');
  if (!isTouch) {
    band.addEventListener('mouseenter', () => { clearTimeout(timer); timer = setTimeout(() => open(band), 150); });
    band.addEventListener('mouseleave', () => { clearTimeout(timer); timer = setTimeout(() => close(band), 150); });
  }
  band.addEventListener('focusin', () => open(band));
  band.addEventListener('focusout', (e) => { if (!band.contains(e.relatedTarget)) close(band); });
  // tap on a collapsed band expands it instead of navigating
  band.addEventListener('click', (e) => {
    if (!band.classList.contains('is-open')) { e.preventDefault(); open(band); }
  });
}
// phones: the first band starts expanded (6.3)
if (bands[0] && matchMedia('(max-width: 1023px)').matches) open(bands[0]);

// DeadWorld band: hand the page over to its theme while the pointer or finger is on it
const dw = document.querySelector('[data-band-dw]');
if (dw) {
  dw.addEventListener('pointerenter', () => { bands.forEach(close); setTheme(dw.dataset.bandDw); });
  dw.addEventListener('pointerleave', () => { if (!openBand) setTheme(null); });
}

// intro: click on the logo plays it in place, with sound, and a close button
const play = document.querySelector('[data-intro]');
const box = document.querySelector('.home-hero__intro');
if (play && box) {
  const v = box.querySelector('video'), x = box.querySelector('.intro-close');
  const stop = () => { v.pause(); box.hidden = true; play.focus(); };
  play.addEventListener('click', () => {
    if (!v.src) v.src = play.dataset.intro;
    v.currentTime = 0; box.hidden = false; v.play().catch(() => {}); x.focus();
  });
  x.addEventListener('click', stop);
  v.addEventListener('ended', stop);
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') stop(); });
}
