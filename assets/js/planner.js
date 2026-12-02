// Upgrade cards, trees, reactions and the build link (plan 7.8). Data: /assets/data/planner.<lang>.json (export-game-data.mjs),
// rules: plan-rules.js. Loads when the section comes within 600 px; the static screenshots stay until then.
import { addFailure, add, remove, removeFailure, spent, spentIn, reactionOn, encode, decode, cardPool, node } from './plan-rules.js?v=34d063add7';

const SIX = ['bombs', 'survival', 'mobility', 'frost', 'napalm', 'mega'];   // card pick: the six 1.1.1 trees
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (s, ...a) => a.reduce((x, v, i) => x.replace(`{${i}}`, v), s);

export default async function planner(el) {
  const slot = el.matches('.planner-slot') ? el : el.querySelector('.planner-slot');
  const L = JSON.parse(slot.dataset.i18n), lang = slot.dataset.lang;
  const D = await (await fetch(`/assets/data/planner.${lang}.json${new URL(import.meta.url).search}`)).json();
  const icons = new Image(); icons.src = '/assets/sprites/perks.webp'; await icons.decode().catch(() => {});
  const rows = Math.ceil(icons.naturalHeight / D.icon.size) || 6;
  let R = {}, tree = D.trees[0].id, sel = null, sheetOpen = false;
  const icon = (el, i) => { el.style.backgroundPosition = `${(i % D.icon.cols) / (D.icon.cols - 1) * 100}% ${Math.floor(i / D.icon.cols) / (rows - 1) * 100}%`; el.style.backgroundSize = `${D.icon.cols * 100}% auto`; };
  const treeOf = (id) => D.trees.find((t) => t.id === id);
  const narrow = () => matchMedia('(max-width: 599px)').matches;

  // ---------- trees
  slot.innerHTML = `<div class="planner plate">
  <div class="tree-tabs" role="tablist" aria-label="${esc(L['df.sec.trees'])}">${D.trees.map((t, i) => `<button class="tree-tab" type="button" role="tab" id="tree-${t.id.replace(':', '')}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tree="${t.id}"><span class="ico" data-icon="${D.nodes.find((n) => n.tree === t.id && n.tier === 0).icon}"></span><span class="tree-tab__name">${esc(t.name)}</span></button>`).join('')}<button class="tree-tab tree-tab--rx" type="button" role="tab" id="tree-rx" aria-selected="false" tabindex="-1" data-tree="rx"><span class="tree-tab__name">${esc(L['reactions'])}</span></button></div>
  <div class="planner__body">
    <div class="tree-board" role="tabpanel" tabindex="-1"></div>
    <aside class="node-info" aria-live="polite"></aside>
  </div>
  <div class="planner__bar"><p class="plan-points"><span class="t-num" data-points></span></p><p class="plan-hint t-caption">${esc(L['plan.hint'])}</p>
    <div class="plan-btns"><button class="btn" type="button" data-copy><svg class="icon" aria-hidden="true"><use href="#i-copy"></use></svg><span class="btn__label">${esc(L['plan.copy'])}</span></button><button class="btn" type="button" data-reset><svg class="icon" aria-hidden="true"><use href="#i-reset"></use></svg><span class="btn__label">${esc(L['plan.reset'])}</span></button></div></div>
</div>`;
  const board = slot.querySelector('.tree-board'), info = slot.querySelector('.node-info'), tabs = [...slot.querySelectorAll('.tree-tab')];
  slot.querySelectorAll('.ico[data-icon]').forEach((el) => icon(el, +el.dataset.icon));
  const pointsEl = slot.querySelector('[data-points]');

  function reason(id) {
    const why = addFailure(D, R, id), s = node(D, id);
    if (!why) return '';
    if (why === 'gate') return fmt(L['plan.need.gate'], D.rules.gates[s.tier]);
    if (why === 'excl') return fmt(L['plan.need.excl'], s.excludes.map((x) => node(D, x).name).join(', '));
    return L[{ points: 'plan.need.points', max: 'plan.need.max', parent: 'plan.need.parent', requires: 'plan.need.parent' }[why]] || '';
  }
  function renderTree() {
    tabs.forEach((b) => { const on = b.dataset.tree === tree; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    board.setAttribute('aria-labelledby', 'tree-' + tree.replace(':', ''));
    slot.querySelector('.planner').classList.toggle('is-rx', tree === 'rx');
    if (tree === 'rx') { renderReactions(); return; }
    const t = treeOf(tree), ns = D.nodes.filter((n) => n.tree === tree), cols = Math.max(...ns.map((n) => n.col)) + 1;
    board.style.setProperty('--tree', t.color);
    board.innerHTML = `<svg class="tree-lines" aria-hidden="true"></svg>` + ROMAN.map((r, tier) => {
      const row = ns.filter((n) => n.tier === tier).sort((a, b) => a.col - b.col);
      const cells = row.map((n, k) => (k ? (tier === 4 ? `<span class="or t-label" aria-hidden="true">${esc(L['perks.or'])}</span>` : '') : '') + nodeHtml(n, cols)).join('');
      return `<div class="tier" data-tier="${tier}"><span class="tier__n t-num" aria-label="${esc(fmt(L['plan.tier'], r))}">${r}</span><div class="tier__nodes tier__nodes--${row.length}">${cells}</div></div>`;
    }).join('');
    board.querySelectorAll('.ico[data-icon]').forEach((el) => icon(el, +el.dataset.icon));
    requestAnimationFrame(lines);
    paint();
  }
  function nodeHtml(n) {
    return `<button class="node" type="button" data-node="${n.id}" aria-describedby="node-info-name"><span class="node__slot"><span class="ico" data-icon="${n.icon ?? 0}"></span></span><span class="pips" aria-hidden="true">${'<i></i>'.repeat(n.max)}</span><span class="vh node__label"></span></button>`;
  }
  function paint() {
    pointsEl.textContent = fmt(L['cards.points'], `${spent(D, R)} / ${D.rules.points}`);
    board.querySelectorAll('[data-node]').forEach((b) => {
      const n = node(D, b.dataset.node), r = R[n.id] || 0, why = addFailure(D, R, n.id);
      b.classList.toggle('is-taken', r > 0); b.classList.toggle('is-locked', r === 0 && !!why); b.classList.toggle('is-sel', sel === n.id);
      b.querySelectorAll('.pips i').forEach((p, k) => p.classList.toggle('on', k < r));
      b.querySelector('.node__label').textContent = `${n.name}, ${fmt(L['perks.rank'], r, n.max)}${r === 0 && why ? '. ' + reason(n.id) : ''}`;
    });
    lines(); details();
    const code = encode(D, R), url = spent(D, R) ? '#b=' + code : location.pathname + location.search;
    if ((location.hash || '') !== (spent(D, R) ? '#b=' + code : '')) history.replaceState(null, '', url);
  }
  function lines() {
    const svg = board.querySelector('.tree-lines'); if (!svg) return;
    const br = board.getBoundingClientRect(); svg.setAttribute('viewBox', `0 0 ${br.width} ${br.height}`); svg.setAttribute('width', br.width); svg.setAttribute('height', br.height);
    let d = '', on = '';
    for (const n of D.nodes.filter((x) => x.tree === tree)) for (const p of n.parents) {
      const a = board.querySelector(`[data-node="${p}"] .node__slot`), b = board.querySelector(`[data-node="${n.id}"] .node__slot`); if (!a || !b) continue;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const x1 = ra.left + ra.width / 2 - br.left, y1 = ra.bottom - br.top + 12, x2 = rb.left + rb.width / 2 - br.left, y2 = rb.top - br.top, my = Math.round(y2 - 10);
      const seg = `M${x1} ${y1}V${my}H${x2}V${y2}`;
      if (R[p] > 0 && R[n.id] > 0) on += seg; else d += seg;
    }
    svg.innerHTML = `<path d="${d}" class="ln"/><path d="${on}" class="ln ln--on"/>`;
  }
  function details() {
    if (tree === 'rx') return;
    let n = sel && node(D, sel); if (!n || n.tree !== tree) n = D.nodes.find((x) => x.tree === tree && x.tier === 0); if (!n) return;
    const r = R[n.id] || 0, why = reason(n.id), late = D.rules.lateTrees.includes(n.tree) && n.tier === 0;
    info.innerHTML = `<div class="node-info__head"><span class="node__slot node__slot--big"><span class="ico" data-icon="${n.icon ?? 0}"></span></span><div><h4 class="t-sub" id="node-info-name">${esc(n.name)}</h4>
  <p class="node-info__tags">${n.kind === 'bomb' ? '' : `<span class="tag tag--quiet">${esc(n.kind === 'active' ? L['perks.active'] : L['perks.passive'])}</span>`}${n.cd ? `<span class="tag tag--quiet">${esc(fmt(L['perks.cooldown'], String(n.cd).replace('.', lang === 'pl' ? ',' : '.')))}</span>` : ''}</p></div></div>
  <p class="node-info__rank t-num">${esc(fmt(L['perks.rank'], r, n.max))}</p>
  <p class="node-info__fx">${esc(n.effect)}</p>${why && r < n.max ? `<p class="node-info__why t-caption">${esc(why)}</p>` : ''}${late && !r ? `<p class="node-info__why t-caption">${esc(L['plan.need.level'])}</p>` : ''}
  <button class="btn sheet-close" type="button" data-sheet-close aria-label="${esc(L['ui.close'])}"><svg class="icon" aria-hidden="true"><use href="#i-close"></use></svg></button>`;
    info.querySelectorAll('.ico[data-icon]').forEach((el) => icon(el, +el.dataset.icon));
    info.querySelector('[data-sheet-close]').addEventListener('click', () => sheet(false));
    if (sheetOpen) info.querySelector('[data-sheet-close]').focus();
  }
  function renderReactions() {
    board.style.removeProperty('--tree');
    board.innerHTML = `<ul class="rx">${D.reactions.map((rc) => {
      const on = reactionOn(D, R, rc);
      return `<li class="rx__item${on ? ' is-on' : ''}"><span class="node__slot"><span class="ico" data-icon="${rc.icon ?? 0}"></span></span><div class="rx__text"><h4 class="t-sub">${esc(rc.name)}</h4>
  <p class="rx__state"><span class="tag ${on ? 'tag--ready' : 'tag--quiet'}">${on ? '<svg class="icon" aria-hidden="true"><use href="#i-check"></use></svg>' : ''}${esc(on ? L['reaction.on'] : L['reaction.off'])}</span>${rc.trees.map((t) => `<span class="rx__need t-caption${spentIn(D, R, t) >= rc.needs ? ' ok' : ''}">${esc(fmt(L['reaction.progress'], treeOf(t).name, Math.min(spentIn(D, R, t), rc.needs), rc.needs))}</span>`).join('')}</p>
  <p class="t-caption">${esc(rc.effect)}</p></div></li>`; }).join('')}</ul>`;
    board.querySelectorAll('.ico[data-icon]').forEach((el) => icon(el, +el.dataset.icon));
    info.innerHTML = ''; pointsEl.textContent = fmt(L['cards.points'], `${spent(D, R)} / ${D.rules.points}`);
  }
  // phones: the details are a bottom sheet; while open, focus stays inside it and returns to the node on close
  let opener = null;
  function sheet(open) {
    const was = sheetOpen; sheetOpen = open && narrow(); slot.classList.toggle('sheet-open', sheetOpen);
    info.setAttribute('role', sheetOpen ? 'dialog' : 'region'); if (sheetOpen) info.setAttribute('aria-modal', 'true'); else info.removeAttribute('aria-modal');
    if (sheetOpen && !was) { opener = document.activeElement; requestAnimationFrame(() => info.querySelector('[data-sheet-close]')?.focus()); }
    if (!sheetOpen && was && opener) { opener.focus(); opener = null; }
  }
  document.addEventListener('focusin', (e) => { if (sheetOpen && !info.contains(e.target)) info.querySelector('[data-sheet-close]')?.focus(); });
  info.addEventListener('keydown', (e) => {
    if (!sheetOpen || e.key !== 'Tab') return;
    const f = [...info.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')]; if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  function select(id) { sel = id; paint(); }
  function inc(id) { const why = add(D, R, id); select(id); if (!why) cards(); flash(id, why); if (narrow()) sheet(true); }
  function dec(id) { const why = remove(D, R, id); select(id); if (!why) cards(); else if (why === 'remove') info.insertAdjacentHTML('beforeend', `<p class="node-info__why t-caption">${esc(L['plan.need.remove'])}</p>`); if (narrow()) sheet(true); }
  function flash(id, why) { const b = board.querySelector(`[data-node="${id}"]`); if (b && why) { b.classList.remove('is-no'); void b.offsetWidth; b.classList.add('is-no'); } }

  tabs.forEach((b, i) => {
    b.addEventListener('click', () => { tree = b.dataset.tree; sel = null; sheet(false); renderTree(); });
    b.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); const n = tabs[(i + k + tabs.length) % tabs.length]; n.click(); n.focus(); } });
  });
  let press = 0, pressed = false;
  board.addEventListener('click', (e) => { const b = e.target.closest('[data-node]'); if (!b) return; if (pressed) { pressed = false; return; } if (e.shiftKey && e.detail === 0) dec(b.dataset.node); else inc(b.dataset.node); });
  board.addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-node]'); if (!b) return; e.preventDefault(); dec(b.dataset.node); });
  board.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-node]'); if (!b || e.button !== 0) return; clearTimeout(press); press = setTimeout(() => { pressed = true; dec(b.dataset.node); }, 500); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => board.addEventListener(ev, () => clearTimeout(press)));
  board.addEventListener('focusin', (e) => { const b = e.target.closest('[data-node]'); if (b && sel !== b.dataset.node) select(b.dataset.node); });
  board.addEventListener('keydown', (e) => {
    const b = e.target.closest('[data-node]'); if (!b) return;
    if (e.key === 'Backspace' || (e.key === 'Enter' && e.shiftKey)) { e.preventDefault(); dec(b.dataset.node); return; }
    const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!mv) return;
    e.preventDefault();
    const all = [...board.querySelectorAll('[data-node]')], me = node(D, b.dataset.node);
    const pos = (n) => { const r = all.find((x) => x.dataset.node === n.id).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const [mx, my] = pos(me); let best = null, bd = Infinity;
    for (const x of all) { if (x === b) continue; const [px, py] = pos(node(D, x.dataset.node)), dx = px - mx, dy = py - my; if (mv[0] ? Math.sign(dx) !== mv[0] || Math.abs(dy) > Math.abs(dx) : Math.sign(dy) !== mv[1] || Math.abs(dx) > Math.abs(dy) * 1.5) continue; const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = x; } }
    if (best) best.focus();
  });
  slot.querySelector('[data-reset]').addEventListener('click', () => { R = {}; sel = null; renderTree(); cards(); });
  const copyBtn = slot.querySelector('[data-copy]');
  copyBtn.addEventListener('click', async () => {
    const url = location.origin + location.pathname + (spent(D, R) ? '#b=' + encode(D, R) : '');
    try { await navigator.clipboard.writeText(url); } catch (e) { const ta = document.createElement('textarea'); ta.value = url; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch (_) {} ta.remove(); }
    const lab = copyBtn.querySelector('.btn__label'); lab.textContent = L['plan.copied']; clearTimeout(copyBtn._t); copyBtn._t = setTimeout(() => { lab.textContent = L['plan.copy']; }, 2000);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetOpen) sheet(false); });
  new ResizeObserver(() => lines()).observe(board);

  // ---------- card pick: four tier I cards, the picked one lands as rank 1 in its tree
  const cardsFrame = document.querySelector('[data-cards]');
  const cardsBox = document.createElement('div'); cardsBox.className = 'cards';
  if (cardsFrame) { cardsFrame.replaceWith(cardsBox); }
  function cards() {
    if (!cardsBox.isConnected) return;
    const pool = cardPool(D, R, SIX);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const pick = pool.slice(0, D.rules.offers);
    cardsBox.innerHTML = `<p class="cards__title t-sub">${esc(L['cards.title'])}</p><ul class="cards__row">${pick.map((n) => { const t = treeOf(n.tree);
      return `<li><button class="card" type="button" data-card="${n.id}"><span class="card__line"></span><span class="card__tree t-label">${esc(t.name)}</span><span class="card__top"><span class="node__slot"><span class="ico" data-icon="${n.icon ?? 0}"></span></span><span class="pips" aria-hidden="true">${'<i></i>'.repeat(n.max)}</span></span><span class="card__name">${esc(n.name)}</span><span class="card__fx">${esc(n.effect)}</span></button></li>`; }).join('')}</ul>`;
    cardsBox.querySelectorAll('[data-card]').forEach((b) => { b.querySelector('.card__line').style.background = treeOf(node(D, b.dataset.card).tree).color; });
    cardsBox.querySelectorAll('.ico[data-icon]').forEach((el) => icon(el, +el.dataset.icon));
  }
  cardsBox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-card]'); if (!b) return;
    const id = b.dataset.card; if (add(D, R, id)) return;
    tree = node(D, id).tree; sel = id; renderTree(); cards();
    const nb = board.querySelector(`[data-node="${id}"]`); if (nb) { nb.classList.add('is-new'); setTimeout(() => nb.classList.remove('is-new'), 900); }
    cardsBox.querySelector('[data-card]')?.focus();
  });

  // ---------- build link
  const load = () => { const m = /^#b=(.+)$/.exec(location.hash); if (!m) return false; const got = decode(D, m[1]); if (!got) return false; R = got; const first = D.nodes.find((n) => R[n.id]); if (first) tree = first.tree; return true; };
  load(); renderTree(); cards();
  addEventListener('hashchange', () => { if (load()) { renderTree(); cards(); } });
  slot.classList.add('is-live');
  window.__planner = { get ranks() { return R; }, D, code: () => encode(D, R), tree: (id) => { tree = id; renderTree(); }, select };
}
