// Keyboard, pointer and virtual stick (plan 8). Movement: WASD or arrows; Space places a bomb.
export function keyboard(target = window) {
  const down = new Set(); let bomb = false;
  const map = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  const kd = (e) => {
    if (map[e.code]) { down.add(map[e.code]); e.preventDefault(); }
    if (e.code === 'Space' || e.code === 'Enter') { if (!e.repeat) bomb = true; e.preventDefault(); }
  };
  const ku = (e) => { if (map[e.code]) down.delete(map[e.code]); };
  target.addEventListener('keydown', kd); target.addEventListener('keyup', ku);
  const blur = () => down.clear(); window.addEventListener('blur', blur);
  return {
    read() { const x = (down.has('r') ? 1 : 0) - (down.has('l') ? 1 : 0), y = (down.has('d') ? 1 : 0) - (down.has('u') ? 1 : 0); const b = bomb; bomb = false; return { x, y, bomb: b }; },
    press() { bomb = true; },
    off() { target.removeEventListener('keydown', kd); target.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); },
  };
}
// Virtual stick on the left part of an element. Only this element has touch-action: none.
export function stick(el, radius = 44) {
  const st = { active: false, ox: 0, oy: 0, dx: 0, dy: 0, r: radius, id: null };
  const pos = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  el.addEventListener('pointerdown', (e) => {
    const [x, y] = pos(e); if (x > el.clientWidth * 0.6 || st.active) return;
    st.active = true; st.id = e.pointerId; st.ox = x; st.oy = y; st.dx = st.dy = 0; el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!st.active || e.pointerId !== st.id) return;
    const [x, y] = pos(e); let dx = (x - st.ox) / radius, dy = (y - st.oy) / radius; const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; } st.dx = dx; st.dy = dy;
  });
  const end = (e) => { if (e.pointerId === st.id) { st.active = false; st.dx = st.dy = 0; } };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  return { state: st, read() { const l = Math.hypot(st.dx, st.dy); return l < 0.25 ? { x: 0, y: 0 } : { x: st.dx, y: st.dy }; } };
}
