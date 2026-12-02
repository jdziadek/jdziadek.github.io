// Grid of cells (plan 8). Cell types: EMPTY, WALL (indestructible), SOLID (destructible obstacle),
// WATER (reserved for 1.2.0, unused). Out-of-bounds counts as WALL.
export const EMPTY = 0, WALL = 1, SOLID = 2, WATER = 3;

export function makeGrid(w, h) {
  return { w, h, cell: new Uint8Array(w * h), kind: new Array(w * h).fill(null) };
}
export const inside = (g, x, y) => x >= 0 && y >= 0 && x < g.w && y < g.h;
export const at = (g, x, y) => (inside(g, x, y) ? g.cell[y * g.w + x] : WALL);
export function set(g, x, y, type, kind = null) { g.cell[y * g.w + x] = type; g.kind[y * g.w + x] = kind; }
export const kindAt = (g, x, y) => (inside(g, x, y) ? g.kind[y * g.w + x] : null);

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// Breadth-first distance field from (sx, sy) over cells for which passable(x, y) is true. -1 = unreachable.
export function distances(g, sx, sy, passable) {
  const d = new Int16Array(g.w * g.h).fill(-1);
  if (!inside(g, sx, sy)) return d;
  const q = new Int32Array(g.w * g.h); let qh = 0, qt = 0;
  d[sy * g.w + sx] = 0; q[qt++] = sy * g.w + sx;
  while (qh < qt) {
    const i = q[qh++], x = i % g.w, y = (i / g.w) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inside(g, nx, ny)) continue;
      const j = ny * g.w + nx;
      if (d[j] !== -1 || !passable(nx, ny)) continue;
      d[j] = d[i] + 1; q[qt++] = j;
    }
  }
  return d;
}
// shortest path (list of cells, start excluded) or null
export function path(g, sx, sy, tx, ty, passable) {
  const d = distances(g, tx, ty, (x, y) => passable(x, y) || (x === sx && y === sy));
  if (d[sy * g.w + sx] < 0) return null;
  const out = []; let x = sx, y = sy;
  while (x !== tx || y !== ty) {
    let best = null;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inside(g, nx, ny)) continue;
      const v = d[ny * g.w + nx];
      if (v >= 0 && v === d[y * g.w + x] - 1) { best = [nx, ny]; break; }
    }
    if (!best) return null;
    [x, y] = best; out.push(best);
  }
  return out;
}
