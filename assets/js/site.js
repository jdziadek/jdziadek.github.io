// Shared entry, every page (< 6 KB). Motion and data preferences, and on-demand modules:
// an element with data-module="name" loads /assets/js/name.js when it comes within 600 px of the screen.
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const saveData = !!(navigator.connection && navigator.connection.saveData);
export const isTouch = matchMedia('(hover: none)').matches;
const v = new URL(import.meta.url).search;
export function load(name) { return import(`/assets/js/${name}.js${v}`); }
const els = document.querySelectorAll('[data-module]');
if (els.length) {
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); load(e.target.dataset.module).then((m) => m.default && m.default(e.target)); }
  }, { rootMargin: '600px 0px' }) : null;
  els.forEach((el) => (io ? io.observe(el) : load(el.dataset.module).then((m) => m.default && m.default(el))));
}
