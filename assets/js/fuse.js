// The fuse (7.2). One CSS variable --fuse (0..1) set in requestAnimationFrame after passive scroll events.
// 0 at the top of the page, 1 when #get enters the screen. Then the spark reaches the bomb, the bomb heats
// to white for 160 ms and one explosion plays behind the #get title, once per page load.
import { reduced } from './site.js?v=34d063add7';

export default function fuse() {
  const root = document.documentElement;
  const el = document.querySelector('[data-fuse]');
  const get = document.getElementById('get');
  const blast = document.querySelector('.get-blast');
  if (!el || !get) return;
  el.hidden = false;
  const marks = [...el.querySelectorAll('.fuse__mark')];
  const secs = marks.map((m) => document.getElementById(m.dataset.sec));
  let end = 1, raf = 0, done = false, tops = [];

  function measure() {
    const y = scrollY;
    end = Math.max(1, get.getBoundingClientRect().top + y - innerHeight);
    tops = secs.map((s) => s.getBoundingClientRect().top + y);
    // marker positions: where the spark is when the section reaches the middle of the screen
    marks.forEach((m, i) => { const at = Math.min(1, Math.max(0, (tops[i] - innerHeight / 2) / end)); m.style.setProperty('--at', at.toFixed(4)); m.classList.toggle('is-low', at > 0.6); });
    tick();
  }
  function tick() {
    raf = 0;
    const p = Math.min(1, Math.max(0, scrollY / end));
    root.style.setProperty('--fuse', p.toFixed(4));
    let cur = -1;
    for (let i = 0; i < tops.length; i++) if (scrollY + innerHeight / 2 >= tops[i]) cur = i;
    marks.forEach((m, i) => m.classList.toggle('is-current', i === cur));
    if (p >= 1 && !done) finale();
  }
  function finale() {
    done = true;
    el.classList.add('is-hot');                       // bomb heats to white, 160 ms
    if (reduced || !blast) return;
    setTimeout(() => blast.classList.add('is-on'), 160);
  }
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });
  addEventListener('resize', measure, { passive: true });
  new ResizeObserver(measure).observe(document.body);
  // the explosion strip loads only when #get gets close
  if (blast && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); blast.classList.add('is-ready'); } }, { rootMargin: '600px 0px' });
    io.observe(get);
  }
  measure();
}
