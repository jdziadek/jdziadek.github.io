// Upgrade rules for the planner (plan 7.8), pure functions without DOM. Source: RpgBuild.cs at e4ec8681 (OfferFailure,
// EarnedPoints, MaxCardOffers, ReactionActive in Has()), same rules for the Tesla tree at release/1.2.0.
//   rank < maxRank; first rank: points spent in the tree >= the tier gate (0/1/3/5/8), at least ONE connected parent taken,
//   every `requires` taken, no excluded node taken (the two tier V keystones exclude each other); points up to EarnedPoints(30).
//   Reaction: active when both of its trees have at least `needs` (4) points.
//   Frost, Napalm, Mega bomb (and Tesla) are not offered before level 5; unspent points are kept, so this limits when, not what.
export const spentIn = (D, R, tree) => D.nodes.reduce((n, x) => n + (x.tree === tree ? R[x.id] || 0 : 0), 0);
export const spent = (D, R) => D.nodes.reduce((n, x) => n + (R[x.id] || 0), 0);
export const node = (D, id) => D.nodes.find((x) => x.id === id);

// null when one more rank of `id` can be taken, otherwise the reason: points | max | gate | parent | requires | excl
export function addFailure(D, R, id) {
  const s = node(D, id); if (!s) return 'unknown';
  const r = R[id] || 0;
  if (r >= s.max) return 'max';
  if (spent(D, R) >= D.rules.points) return 'points';
  if (r === 0) {
    if (spentIn(D, R, s.tree) < D.rules.gates[s.tier]) return 'gate';
    if (s.parents.length && !s.parents.some((p) => (R[p] || 0) > 0)) return 'parent';
    if (s.requires.some((p) => !(R[p] > 0))) return 'requires';
    if (s.excludes.some((p) => (R[p] || 0) > 0)) return 'excl';
  }
  return null;
}
// a build is valid when it can be bought one rank at a time under the rules (the constraints only grow with purchases,
// so buying anything that is allowed, until nothing is, finds an order if one exists)
export function valid(D, R) {
  const cur = {}; let left = 0;
  for (const s of D.nodes) { const want = R[s.id] || 0; if (want < 0 || want > s.max) return false; left += want; }
  if (left > D.rules.points) return false;
  let moved = true;
  while (moved && left > 0) {
    moved = false;
    for (const s of D.nodes) if ((cur[s.id] || 0) < (R[s.id] || 0) && !addFailure(D, cur, s.id)) { cur[s.id] = (cur[s.id] || 0) + 1; left--; moved = true; }
  }
  return left === 0;
}
export function add(D, R, id) { const why = addFailure(D, R, id); if (why) return why; R[id] = (R[id] || 0) + 1; return null; }
export function removeFailure(D, R, id) {
  if (!(R[id] > 0)) return 'none';
  const next = { ...R, [id]: R[id] - 1 };
  return valid(D, next) ? null : 'remove';
}
export function remove(D, R, id) { const why = removeFailure(D, R, id); if (why) return why; R[id]--; if (!R[id]) delete R[id]; return null; }
export const reactionOn = (D, R, rc) => rc.trees.every((t) => spentIn(D, R, t) >= rc.needs);

// build link: "<data version>-<one base36 digit per node rank, in the fixed node order of the data>"
export function encode(D, R) { return D.v + '-' + D.nodes.map((s) => (R[s.id] || 0).toString(36)).join(''); }
export function decode(D, code) {
  const m = /^(\d+)-([0-9a-z]+)$/.exec(code || ''); if (!m || +m[1] !== D.v || m[2].length !== D.nodes.length) return null;
  const R = {};
  for (let i = 0; i < D.nodes.length; i++) { const r = parseInt(m[2][i], 36); if (r > D.nodes[i].max) return null; if (r) R[D.nodes[i].id] = r; }
  return valid(D, R) ? R : null;
}
// level reached after `points` card picks (EarnedPoints(level) >= points)
export function levelFor(D, points) { let l = 1; while (l < D.rules.maxLevel && D.rules.earned[l - 1] < points) l++; return l; }
// tier I cards a level-up may offer: not taken yet, allowed now, late trees from level 5
export function cardPool(D, R, trees) {
  const level = levelFor(D, spent(D, R) + 1);
  return D.nodes.filter((s) => s.tier === 0 && trees.includes(s.tree) && !(R[s.id] > 0) && !addFailure(D, R, s.id) && (level >= D.rules.lateLevel || !D.rules.lateTrees.includes(s.tree)));
}
