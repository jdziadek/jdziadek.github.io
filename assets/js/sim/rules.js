// Pure game logic for the web demos (plan 8). No DOM. A simplified model, not a port of the game.
// step(state, dt, input) advances the state in place and returns the list of events of that step.
// Deterministic for a given seed and input sequence. Values: see CFG and docs/STATUS.md (sources in the 1.1.1 build).
import { makeGrid, at, set, kindAt, inside, distances, EMPTY, WALL, SOLID } from './grid.js?v=34d063add7';

export const CFG = {
  fuse: 2.0, fuseMega: 2.8,            // RpgBuild.Fuse() at e4ec8681: 2 s, mega 2.8 s
  range: 2, megaRangeBonus: 1,          // Gameplay.json player.startRange, bomb.megaRangeBonus
  damage: { standard: 40, frost: 35, napalm: 25, mega: 65 },   // bomb.baseDamage, perk frost:0, perk napalm:0, bomb.megaDamage
  selfBlast: 1.0,                       // 1.1.1 has no self-blast reduction (0.5 arrives with 1.2.0)
  chainDelay: 0.15,                     // bomb.blastWindow
  frostChill: 3.5, chillSlow: 0.3,      // bomb.frostChillSeconds; 30 % slow (perk frost:0)
  fireTick: 0.5, fireDamage: 10, fireSeconds: 2.5, fireFalloff: 0.15,  // perk napalm:0 (10 per 0.5 s for 2.5 s, shorter at the edges)
  soot: 7, crater: 7,                   // plan 7.5
  cloudSeconds: 5, cloudDps: 4,         // plan 7.5 (5 s); 4 damage/s as the game's toxic cloud (perk napalm:17)
  playerHp: 100, playerSpeed: 3.2, sight: 3,      // player.startHp, baseMoveSpeed, baseSight
  zombieHp: 40, zombieSpeed: 1.5, melee: 10, meleeCooldown: 1, reach: 1.2,   // demo HP (one blast); zombies.normalSpeed, normalMelee, meleeCooldown, meleeReachSq 1.44
  radius: 0.3,
  // Tesla bomb (preview item, release/1.2.0 RpgBuildTesla.cs and the Tesla bomb perk text): 30 damage, range 2, fuse 1.6 s, no fire; lightning
  // jumps from each hit enemy to the nearest enemy not yet hit within reach (distance squared 5 = 2 cells incl. a knight's move),
  // 60 % damage, at most 2 jumps, not through walls (Visibility.ClearRay), each generation 0.07 s later. Shock: zombie attack
  // interrupted for 0.85 s, 25 % slow for 1 s. Arc drawn for 0.3 s (AddTeslaArc).
  tesla: { fuse: 1.6, damage: 30, arcFactor: 0.6, jumps: 2, reachSq: 5, step: 0.07, shock: 0.85, slow: 0.25, slowSeconds: 1, arcSeconds: 0.3 },
};

export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function newState({ w, h, seed = 1, mode = 'round' }) {
  return {
    mode, t: 0, seed, rnd: rng(seed), grid: makeGrid(w, h), cfg: CFG,
    player: null, zombies: [], bombs: [], blasts: [], fires: [], ice: [], decals: [], barrels: [], clouds: [], pickups: [], arcs: [], strikes: [],
    wrecks: [], result: null, bombsUsed: 0, nextId: 1,
  };
}
export const tileOf = (e) => [Math.floor(e.x), Math.floor(e.y)];

export function addPlayer(s, x, y) {
  s.player = { x: x + 0.5, y: y + 0.5, hp: CFG.playerHp, dir: 's', moving: false, stock: 1, cap: 1, range: CFG.range, alive: true, lastHit: null, chill: 0, onBomb: null, deadAt: 0 };
  return s.player;
}
export function addZombie(s, x, y, opts = {}) {
  const z = { id: s.nextId++, x: x + 0.5, y: y + 0.5, hp: CFG.zombieHp, dir: 's', alive: true, atk: 0, atkAnim: 0, chill: 0, shock: 0, slowUntil: 0, still: !!opts.still, home: [x, y], deadAt: 0, moving: false };
  s.zombies.push(z); return z;
}
export function addBarrel(s, x, y, color) { s.barrels.push({ x, y, color, alive: true }); }

const bombAt = (s, x, y) => s.bombs.find((b) => b.x === x && b.y === y);
const barrelAt = (s, x, y) => s.barrels.find((b) => b.alive && b.x === x && b.y === y);
function solidFor(s, x, y, who) {
  const c = at(s.grid, x, y);
  if (c === WALL || c === SOLID) return true;
  if (barrelAt(s, x, y)) return true;
  const b = bombAt(s, x, y);
  if (b && !(who && who.onBomb === b)) return true;
  return false;
}

export function placeBomb(s, x, y, type = 'standard', owner = null) {
  if (!inside(s.grid, x, y) || at(s.grid, x, y) !== EMPTY || bombAt(s, x, y) || barrelAt(s, x, y)) return null;
  if (owner) { if (owner.stock <= 0 || !owner.alive) return null; owner.stock--; }
  const fuse = type === 'mega' ? CFG.fuseMega : type === 'tesla' ? CFG.tesla.fuse : CFG.fuse;
  const b = { id: s.nextId++, x, y, type, owner, fuse, total: fuse,
    range: (owner ? owner.range : CFG.range) + (type === 'mega' ? CFG.megaRangeBonus : 0) };
  s.bombs.push(b); s.bombsUsed++;
  if (owner) owner.onBomb = b;
  return b;
}

function damage(s, ev, target, amount, source) {
  if (!target.alive) return;
  const self = source && source.owner && source.owner === target;
  const dmg = self ? amount * CFG.selfBlast : amount;
  target.hp -= dmg;
  if (target === s.player) target.lastHit = self ? 'own' : (source && source.kind) || 'other';
  if (target.hp <= 0) {
    target.hp = 0; target.alive = false; target.deadAt = s.t;
    ev.push({ type: target === s.player ? 'player-dead' : 'zombie-dead', cause: target === s.player ? target.lastHit : null, id: target.id });
  } else ev.push({ type: 'hit', who: target === s.player ? 'player' : 'zombie', amount: dmg });
}

function explode(s, b, ev) {
  s.bombs.splice(s.bombs.indexOf(b), 1);
  if (b.owner) { b.owner.stock = Math.min(b.owner.cap, b.owner.stock + 1); if (b.owner.onBomb === b) b.owner.onBomb = null; }
  const cells = [{ x: b.x, y: b.y, d: 0 }];
  const hitBarrels = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let i = 1; i <= b.range; i++) {
      const x = b.x + dx * i, y = b.y + dy * i, c = at(s.grid, x, y);
      if (c === WALL) break;
      if (c === SOLID) { destroy(s, x, y, ev); cells.push({ x, y, d: i }); break; }   // destroys one obstacle and stops on it
      const br = barrelAt(s, x, y);
      if (br) { hitBarrels.push(br); cells.push({ x, y, d: i }); break; }
      cells.push({ x, y, d: i });
      const other = bombAt(s, x, y);
      if (other && other.fuse > CFG.chainDelay) { other.fuse = CFG.chainDelay; ev.push({ type: 'chain', x, y }); }
    }
  }
  const blast = { type: b.type, x: b.x, y: b.y, cells, t: s.t, owner: b.owner, kind: 'blast' };
  s.blasts.push(blast);
  ev.push({ type: 'blast', bomb: b.type, x: b.x, y: b.y, cells: cells.length });
  if (b.type === 'mega') ev.push({ type: 'shake', ms: 180 });
  const inBlast = (e) => { const [tx, ty] = tileOf(e); return cells.some((c) => c.x === tx && c.y === ty); };
  const dmg = b.type === 'tesla' ? CFG.tesla.damage : CFG.damage[b.type];
  const hit = [];
  for (const z of s.zombies) if (z.alive && inBlast(z)) { hit.push(z); damage(s, ev, z, dmg, blast); if (b.type === 'frost' && z.alive) z.chill = s.t + CFG.frostChill; if (b.type === 'tesla') shock(s, z); }
  if (b.type === 'tesla') teslaChain(s, b, hit, ev);
  if (s.player && inBlast(s.player)) { damage(s, ev, s.player, dmg, blast); if (b.type === 'frost' && s.player.alive) s.player.chill = s.t + CFG.frostChill; }
  for (const c of cells) {
    if (b.type === 'standard') s.decals.push({ x: c.x, y: c.y, kind: 'soot', until: s.t + CFG.soot, t: s.t });
    if (b.type === 'mega') s.decals.push({ x: c.x, y: c.y, kind: c.d === 0 ? 'crater' : 'soot', until: s.t + CFG.crater, t: s.t });
    if (b.type === 'frost') { s.ice.push({ x: c.x, y: c.y, until: s.t + CFG.frostChill, t: s.t, d: c.d }); s.fires = s.fires.filter((f) => f.x !== c.x || f.y !== c.y); }
    if (b.type === 'napalm' && at(s.grid, c.x, c.y) === EMPTY) s.fires.push({ x: c.x, y: c.y, t: s.t, until: s.t + CFG.fireSeconds * (1 - CFG.fireFalloff * c.d), next: s.t + CFG.fireTick, owner: b.owner, kind: 'fire' });
  }
  for (const br of hitBarrels) barrelBurst(s, br, ev, b.owner);
}

// ---------- Tesla: chain lightning (RpgBuildTesla.cs TeslaChain / FindTeslaTarget at release/1.2.0)
function shock(s, z) { const T = CFG.tesla; z.shock = s.t + T.shock; z.atk = Math.max(z.atk, s.t + T.shock); z.slowUntil = s.t + T.slowSeconds; }
// line of sight between two cell centres: walls and obstacles block (sampled every 0.1 cell)
export function clearRay(s, x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 10);
  for (let i = 1; i < n; i++) {
    const x = Math.floor(x0 + 0.5 + (x1 - x0) * i / n), y = Math.floor(y0 + 0.5 + (y1 - y0) * i / n);
    if ((x !== x0 || y !== y0) && (x !== x1 || y !== y1)) { const c = at(s.grid, x, y); if (c === WALL || c === SOLID) return false; }
  }
  return true;
}
function teslaChain(s, b, hit, ev) {
  const T = CFG.tesla;
  if (!hit.length) return;
  const done = new Set(hit.map((z) => z.id));
  const queue = hit.map((z) => ({ z, x: Math.floor(z.x), y: Math.floor(z.y), gen: 0 }))
    .sort((p, q) => ((p.x - b.x) ** 2 + (p.y - b.y) ** 2) - ((q.x - b.x) ** 2 + (q.y - b.y) ** 2) || p.z.id - q.z.id);
  let used = 0;
  for (let head = 0; head < queue.length && used < T.jumps; head++) {
    const src = queue[head];
    let best = null, bd = Infinity;
    for (const z of s.zombies) {
      if (!z.alive || done.has(z.id)) continue;
      const zx = Math.floor(z.x), zy = Math.floor(z.y), d = (zx - src.x) ** 2 + (zy - src.y) ** 2;
      if (d > T.reachSq || d > bd || (d === bd && best && z.id >= best.id)) continue;
      if (!clearRay(s, src.x, src.y, zx, zy)) continue;
      best = z; bd = d;
    }
    if (!best) continue;
    used++; done.add(best.id);
    const link = { z: best, x: Math.floor(best.x), y: Math.floor(best.y), gen: src.gen + 1 };
    s.strikes.push({ at: s.t + T.step * link.gen, from: [src.x, src.y], to: link, damage: T.damage * T.arcFactor, owner: b.owner });
    ev.push({ type: 'arc', from: [src.x, src.y], to: [link.x, link.y], gen: link.gen });
    queue.push(link);
  }
}

function barrelBurst(s, br, ev, owner) {
  br.alive = false;
  ev.push({ type: 'barrel', color: br.color, x: br.x, y: br.y });
  if (br.color === 'red') {          // fire
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = br.x + dx, y = br.y + dy;
      if (at(s.grid, x, y) === EMPTY) s.fires.push({ x, y, t: s.t, until: s.t + CFG.fireSeconds, next: s.t + CFG.fireTick, owner, kind: 'fire' });
    }
    s.blasts.push({ type: 'standard', x: br.x, y: br.y, cells: [{ x: br.x, y: br.y, d: 0 }], t: s.t, kind: 'blast' });
  } else if (br.color === 'green') { // poison cloud, 3x3
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = br.x + dx, y = br.y + dy;
      if (at(s.grid, x, y) !== WALL) s.clouds.push({ x, y, t: s.t, until: s.t + CFG.cloudSeconds, kind: 'cloud', owner });
    }
  } // blue: nothing
}

function destroy(s, x, y, ev) {
  const kind = kindAt(s.grid, x, y);
  set(s.grid, x, y, EMPTY);
  s.wrecks.push({ x, y, kind, t: s.t });
  ev.push({ type: 'destroyed', x, y, kind });
  if (kind === 'loot') s.pickups.push({ x, y, kind: 'bomb' });
}

function moveEntity(s, e, vx, vy, dt) {
  const r = CFG.radius;
  const blocked = (nx, ny) => {
    for (const [cx, cy] of [[nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r]]) {
      const tx = Math.floor(cx), ty = Math.floor(cy);
      if (solidFor(s, tx, ty, e)) return true;
    }
    return false;
  };
  let nx = e.x + vx * dt;
  if (!blocked(nx, e.y)) e.x = nx;
  else if (vy === 0) { // slide around corners toward the cell centre
    const cy = Math.floor(e.y) + 0.5, off = cy - e.y;
    if (Math.abs(off) > 0.02) { const ny = e.y + Math.sign(off) * Math.min(Math.abs(off), Math.abs(vx) * dt); if (!blocked(e.x, ny)) e.y = ny; }
  }
  let ny = e.y + vy * dt;
  if (!blocked(e.x, ny)) e.y = ny;
  else if (vx === 0) {
    const cx = Math.floor(e.x) + 0.5, off = cx - e.x;
    if (Math.abs(off) > 0.02) { const nx2 = e.x + Math.sign(off) * Math.min(Math.abs(off), Math.abs(vy) * dt); if (!blocked(nx2, e.y)) e.x = nx2; }
  }
}
const dirOf = (vx, vy, d) => (Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'e' : 'w') : vy !== 0 ? (vy > 0 ? 's' : 'n') : d);

export function step(s, dt, input = {}) {
  const ev = [];
  if (s.result) return ev;
  s.t += dt;
  const p = s.player;
  // player
  if (p && p.alive) {
    let vx = input.x || 0, vy = input.y || 0;
    const len = Math.hypot(vx, vy);
    if (len > 1) { vx /= len; vy /= len; }
    const sp = CFG.playerSpeed * (p.chill > s.t ? 1 - CFG.chillSlow : 1);
    p.moving = len > 0.1;
    if (p.moving) { p.dir = dirOf(vx, vy, p.dir); moveEntity(s, p, vx * sp, vy * sp, dt); }
    if (p.onBomb) { const [tx, ty] = tileOf(p); if (tx !== p.onBomb.x || ty !== p.onBomb.y) { const r = CFG.radius; if (Math.floor(p.x - r) !== p.onBomb.x && Math.floor(p.x + r) !== p.onBomb.x || Math.floor(p.y - r) !== p.onBomb.y && Math.floor(p.y + r) !== p.onBomb.y) p.onBomb = null; } }
    if (input.bomb) { const [tx, ty] = tileOf(p); const b = placeBomb(s, tx, ty, input.bombType || 'standard', p); if (b) ev.push({ type: 'placed', x: tx, y: ty }); }
    const [px, py] = tileOf(p);
    const pk = s.pickups.findIndex((k) => k.x === px && k.y === py);
    if (pk >= 0) { s.pickups.splice(pk, 1); p.cap++; p.stock++; ev.push({ type: 'pickup' }); }
  }
  // bombs
  for (const b of [...s.bombs]) { b.fuse -= dt; }
  let guard = 0;
  while (guard++ < 64) { const b = s.bombs.find((x) => x.fuse <= 0); if (!b) break; explode(s, b, ev); }
  // Tesla strikes land one generation after another
  for (const k of [...s.strikes]) {
    if (s.t < k.at) continue;
    s.strikes.splice(s.strikes.indexOf(k), 1);
    const z = k.to.z; if (!z.alive) continue;
    s.arcs.push({ x0: k.from[0], y0: k.from[1], x1: Math.floor(z.x), y1: Math.floor(z.y), t: s.t, gen: k.to.gen, seed: s.nextId++ });
    damage(s, ev, z, k.damage, { kind: 'tesla', owner: k.owner }); shock(s, z);
  }
  // zombies
  const passable = (x, y) => !solidFor(s, x, y, null);
  const field = p && p.alive ? distances(s.grid, ...tileOf(p), passable) : null;
  for (const z of s.zombies) {
    if (!z.alive) {
      if (s.mode === 'yard' && s.t - z.deadAt > 4) { Object.assign(z, { alive: true, hp: CFG.zombieHp, x: z.home[0] + 0.5, y: z.home[1] + 0.5, chill: 0 }); ev.push({ type: 'respawn', id: z.id }); }
      continue;
    }
    z.moving = false;
    if (z.still || !field || !p.alive) continue;
    const dist = Math.hypot(p.x - z.x, p.y - z.y);
    const slow = (z.chill > s.t ? 1 - CFG.chillSlow : 1) * (z.slowUntil > s.t ? 1 - CFG.tesla.slow : 1);
    if (z.shock > s.t) continue;   // shocked: attack interrupted
    if (dist <= CFG.reach) {
      z.dir = dirOf(p.x - z.x, p.y - z.y, z.dir);
      if (s.t >= z.atk) { z.atk = s.t + CFG.meleeCooldown / slow; z.atkAnim = s.t; damage(s, ev, p, CFG.melee, { kind: 'zombie' }); }
      continue;
    }
    const [zx, zy] = tileOf(z), w = s.grid.w;
    let target = null, best = field[zy * w + zx] < 0 ? 1e9 : field[zy * w + zx];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = zx + dx, ny = zy + dy;
      if (!inside(s.grid, nx, ny)) continue;
      const v = field[ny * w + nx];
      if (v >= 0 && v < best) { best = v; target = [nx, ny]; }
    }
    let tx, ty;
    if (target) { tx = target[0] + 0.5; ty = target[1] + 0.5; } else if (best === 0) { tx = p.x; ty = p.y; } else continue;
    // align to the corridor first, then step
    let vx = tx - z.x, vy = ty - z.y;
    if (Math.abs(vx) > 0.05 && Math.abs(vy) > 0.05) { if (Math.abs(z.x - (zx + 0.5)) > 0.05 && target && target[1] !== zy) { vx = zx + 0.5 - z.x; vy = 0; } else if (target && target[0] !== zx) { vy = zy + 0.5 - z.y; vx = 0; } }
    const l = Math.hypot(vx, vy) || 1;
    z.dir = dirOf(vx, vy, z.dir); z.moving = true;
    moveEntity(s, z, vx / l * CFG.zombieSpeed * slow, vy / l * CFG.zombieSpeed * slow, dt);
  }
  // fires, clouds
  for (const f of s.fires) {
    if (s.t >= f.next && s.t < f.until) {
      f.next += CFG.fireTick;
      for (const e of [p, ...s.zombies]) { if (!e || !e.alive) continue; const [ex, ey] = tileOf(e); if (ex === f.x && ey === f.y) damage(s, ev, e, CFG.fireDamage, f); }
    }
  }
  for (const c of s.clouds) {
    for (const e of [p, ...s.zombies]) { if (!e || !e.alive) continue; const [ex, ey] = tileOf(e); if (ex === c.x && ey === c.y && s.t < c.until) damage(s, ev, e, CFG.cloudDps * dt, c); }
  }
  s.fires = s.fires.filter((f) => s.t < f.until);
  s.clouds = s.clouds.filter((c) => s.t < c.until);
  s.ice = s.ice.filter((c) => s.t < c.until);
  s.decals = s.decals.filter((c) => s.t < c.until);
  s.blasts = s.blasts.filter((b) => s.t - b.t < 1.2);
  s.wrecks = s.wrecks.filter((b) => s.t - b.t < 0.5);
  s.arcs = s.arcs.filter((a) => s.t - a.t < CFG.tesla.arcSeconds);
  // end of round
  if (s.mode === 'round') {
    if (p && !p.alive) s.result = { win: false, cause: p.lastHit === 'own' ? 'own' : 'overrun', time: s.t, bombs: s.bombsUsed };
    else if (s.zombies.length && s.zombies.every((z) => !z.alive)) s.result = { win: true, time: s.t, bombs: s.bombsUsed };
    if (s.result) ev.push({ type: 'end', ...s.result });
  }
  return ev;
}

// ---------- levels
export function roundLevel(w, h, seed) {
  const s = newState({ w, h, seed, mode: 'round' });
  const r = s.rnd, g = s.grid;
  const px = Math.floor(w / 2), py = Math.floor(h / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x % 2 === 1 && y % 2 === 1) { set(g, x, y, WALL, r() < 0.3 ? 'tires' : 'wall'); continue; }
    if (Math.abs(x - px) + Math.abs(y - py) <= 2) continue;
    if (r() < 0.42) set(g, x, y, SOLID, r() < 0.5 ? 'pallet' : 'crate');
  }
  addPlayer(s, px, py);
  // loot: one green chest on a free destructible spot
  const solids = []; for (let i = 0; i < w * h; i++) if (g.cell[i] === SOLID) solids.push(i);
  const li = solids[Math.floor(r() * solids.length)]; g.kind[li] = 'loot';
  // five zombies in the corners and edges, on free cells
  const spots = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [Math.floor(w / 2), 0]];
  for (const [zx, zy] of spots) { set(g, zx, zy, EMPTY); addZombie(s, zx, zy); }
  return s;
}

export function yardLevel(seed = 7) {
  const w = 11, h = 7, s = newState({ w, h, seed, mode: 'yard' }), g = s.grid;
  const walls = [[1, 1, 'wall'], [3, 1, 'tires'], [7, 1, 'wall'], [9, 1, 'tires'], [1, 5, 'tires'], [5, 3, 'wall'], [9, 5, 'wall'], [3, 5, 'wall'], [7, 5, 'tires']];
  for (const [x, y, k] of walls) set(g, x, y, WALL, k);
  const solids = [[4, 0, 'pallet'], [6, 0, 'crate'], [0, 3, 'crate'], [2, 2, 'pallet'], [8, 2, 'crate'], [10, 3, 'pallet'], [4, 4, 'crate'], [6, 6, 'pallet'], [2, 6, 'crate'], [8, 4, 'pallet']];
  for (const [x, y, k] of solids) set(g, x, y, SOLID, k);
  // (7,3) and (6,4) are one diagonal apart: a Tesla at (7,2) hits (7,3) and its lightning jumps to (6,4)
  addZombie(s, 3, 3, { still: true }); addZombie(s, 7, 3, { still: true }); addZombie(s, 6, 4, { still: true });
  addBarrel(s, 2, 4, 'red'); addBarrel(s, 5, 1, 'green'); addBarrel(s, 9, 3, 'blue');
  return s;
}
// restore destroyed obstacles in the yard (Reset yard)
export function resetYard(s) { const n = yardLevel(s.seed); Object.assign(s, n); return s; }
