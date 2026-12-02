// Screenshot strip (7.9): previous/next on PC, click opens the 1280 px image in a <dialog>.
// Keyboard: Esc closes (native), arrows move, focus returns to the screenshot that opened it.
import { reduced } from './site.js?v=34d063add7';

export default function gallery(strip) {
  const items = [...strip.querySelectorAll('[data-shot]')];
  const nav = document.querySelector('.strip-nav');
  const dlg = document.querySelector('.shot-dialog');
  if (nav) {
    nav.hidden = false;
    const btns = nav.querySelectorAll('[data-strip]');
    const step = () => (items[0] ? items[0].parentElement.getBoundingClientRect().width + 14 : 400);
    btns.forEach((b) => b.addEventListener('click', () => strip.scrollBy({ left: step() * +b.dataset.strip, behavior: reduced ? 'auto' : 'smooth' })));
    const upd = () => { btns[0].disabled = strip.scrollLeft < 4; btns[1].disabled = strip.scrollLeft + strip.clientWidth > strip.scrollWidth - 4; };
    strip.addEventListener('scroll', upd, { passive: true }); upd();
  }
  if (!dlg || !dlg.showModal) return;
  const img = dlg.querySelector('img'), cap = dlg.querySelector('.shot-dialog__cap');
  let at = 0, opener = null;
  const show = (i) => {
    at = (i + items.length) % items.length;
    const a = items[at], alt = a.querySelector('img').alt;
    img.src = a.dataset.shot; img.alt = alt; cap.textContent = alt;
  };
  items.forEach((a, i) => a.addEventListener('click', (e) => { e.preventDefault(); opener = a; show(i); dlg.showModal(); }));
  dlg.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => show(at + +b.dataset.move)));
  dlg.querySelector('[data-close]').addEventListener('click', () => dlg.close());
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1); }
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { if (opener) opener.focus(); });
}
