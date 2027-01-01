// panels/skills.js — the skill tree.
//
// Five branches side by side on a computer, one at a time on a phone. Each reads
// down from its skill, a band for each level: what you can do is in colour, what
// comes next is pale, and past that there are only shapes, so you know that there
// is more and not what it is. Point at a picture (or tap it) for what it does, how
// you do it, what it takes, and how you get to it from here. While one is open,
// the work that goes into it from other branches is lit.

import { SKILLS, MAX_LEVEL, ITEMS, itemName } from '../../game/state.js';
import { levelOf, progress, skillIcon, skillName } from '../../game/skills.js';
import { countItem } from '../../game/inventory.js';
import { WAYS, gradeWords } from '../../game/ways.js';
import {
  NODES, NODE, SKILL_TEXT, standing, hidden, howFar, towards, costOf, otherSkills, feeds, leadsTo, layout, links,
} from '../../game/tree.js';
import { asideWords } from '../../game/item_words.js';
import { escapeHtml } from '../ui.js';

const narrow = () => innerWidth < 760;
const pic = (src, cls = 'px') => `<img class="${cls}" src="${src}" alt="" draggable="false">`;

const waysKnown = state => Object.entries(state.ways || {}).map(([id, w]) => {
  const way = WAYS[id];
  return `<li>${pic(way.icon)} <b>${escapeHtml(way.name)}</b> <span class="dim">${w.how === 'own' ? 'worked out' : 'taught'}. ${escapeHtml(gradeWords(w.grade, way.makes))}</span></li>`;
}).join('');

/** A stepped line from one picture to the one it leads to, drawn behind them both. */
function line(a, b, r, cls) {
  const y0 = a.y + r, y1 = b.y - r, mid = Math.round(y1 - Math.min(9, (y1 - y0) / 2));
  return `<path class="${cls}" fill="none" stroke="${cls.includes('lit') ? '#b98a3e' : '#4a4033'}" stroke-width="2" d="M${a.x} ${y0}V${a.x === b.x ? y1 : `${mid}H${b.x}V${y1}`}"/>`;
}

function nodeButton(state, n, at, size) {
  const is = standing(state, n), dark = hidden(state, n);
  const wants = dark ? [] : otherSkills(n).filter(([s, l]) => is !== 'done' || levelOf(state, s) < l);
  const label = dark ? `Something for ${skillName(n.skill)} ${n.level}` : n.name;
  return `<button type="button" class="node ${is}${dark ? ' dark' : ''}" data-node="${n.id}" style="left:${Math.round(at.x - size / 2)}px;top:${Math.round(at.y - size / 2)}px" aria-label="${escapeHtml(label)}">
    ${pic(n.icon)}${wants.length ? `<span class="badge">${pic(skillIcon(wants[0][0]))}</span>` : ''}</button>`;
}

/** What a picture says of itself. */
function nodeWords(state, n) {
  const name = skillName(n.skill);
  if (hidden(state, n)) {
    return `<h4>${escapeHtml(name)} ${n.level}</h4><p>There is something here. You find out what it is once you reach ${escapeHtml(name)} ${n.level - 1}, or if you come across one before then.</p>`;
  }
  const { uses, swaps, tools, on } = costOf(n);
  const chip = (id, qty, extra = '') => `<span class="ingredient${countItem(state, id) < qty ? ' short' : ''}" title="${escapeHtml(itemName(id))}">${pic(ITEMS[id].icon)} ${qty}${extra}</span>`;
  const cost = Object.entries(uses).map(([id, qty]) => chip(id, qty, (swaps[id] || []).map(x => ` <span class="dim">or</span> ${pic(ITEMS[x].icon)}`).join(''))).join('');
  const tool = tools.map(t => `<span class="tool">${t.slice(0, 2).map(id => pic(ITEMS[id].icon)).join('<span class="dim">or</span>')} ${escapeHtml(t.slice(0, 2).map(itemName).join(' or '))}</span>`).join('');
  const others = otherSkills(n).map(([s, l]) => `<span class="tool${levelOf(state, s) < l ? ' short' : ''}">${pic(skillIcon(s))} ${escapeHtml(skillName(s))} ${l}</span>`).join('');
  const aside = n.recipe ? asideWords(n.item, n.recipe) : '';
  const small = ids => ids.map(id => { const x = NODE[id], d = hidden(state, x); return `<button type="button" class="jump${d ? ' dark' : ''}" data-jump="${id}" title="${escapeHtml(d ? `Something for ${skillName(x.skill)} ${x.level}` : x.name)}">${pic(x.icon)}</button>`; }).join('');
  const up = [...n.from, ...feeds(n)], down = leadsTo(n);
  const row = (word, html) => (html ? `<div class="tree-row"><span class="dim">${word}</span>${html}</div>` : '');
  return `<h4>${escapeHtml(n.name)} <span class="dim">${escapeHtml(name)} ${n.level}</span></h4>
    <p>${escapeHtml(n.does)}</p>
    ${aside ? `<p class="aside">${escapeHtml(aside)}</p>` : ''}
    <p class="how">${escapeHtml(n.how)}${n.also ? ` ${escapeHtml(n.also)}` : ''}</p>
    ${row('Uses', cost)}${row(on ? 'Needs' : 'With', `${on ? `<span class="tool">${pic(ITEMS[on].icon)} ${escapeHtml(itemName(on))}</span>` : ''}${tool}`)}${row('Also needs', others)}
    ${row('Comes from', small(up))}${row('Leads to', small(down))}
    <p class="far ${standing(state, n)}">${escapeHtml(howFar(state, n))}</p>`;
}

function skillWords(state, skill) {
  const level = levelOf(state, skill), t = SKILL_TEXT[skill];
  return `<h4>${escapeHtml(skillName(skill))} <span class="dim">level ${level} of ${MAX_LEVEL}</span></h4><p>${escapeHtml(t.does)}</p><p class="how">${escapeHtml(t.how)}</p>
    <p class="far">${level >= MAX_LEVEL ? 'You have learned everything there is to learn here.' : `Next is level ${level + 1}. ${escapeHtml(towards(state, skill))}`}</p>`;
}

export const skillsPanel = {
  title: () => 'Skills',
  frame: 'tree',

  render(game, props = {}) {
    const { state } = game;
    const phone = narrow();
    const shown = phone ? [props.skill || (props.skill = SKILLS.includes(game.ui.lastSkill) ? game.ui.lastSkill : SKILLS[0])] : SKILLS;
    const size = phone ? 52 : 40;
    const L = phone ? layout(shown, { cell: Math.floor((Math.min(innerWidth, 560) - 62) / 4), row: 82, gutter: 24, gap: 0, top: 12, bandGap: 12 })
      : layout(shown, { cell: 45, row: 52, gutter: 22, gap: 16, top: 88 });
    const free = game.sim.insights();
    const ways = waysKnown(state);
    const tabs = phone ? `<div class="tabs tree-tabs">${SKILLS.map(s => `<button class="tab${s === shown[0] ? ' on' : ''}" data-skill="${s}" aria-label="${escapeHtml(skillName(s))}">${pic(skillIcon(s))}<b>${levelOf(state, s)}</b></button>`).join('')}</div>` : '';

    const bands = L.bands.map(b => `<div class="band" style="top:${b.y - 4}px;height:${b.h + 2}px"><b>${b.level}</b></div>`).join('');
    const reached = L.columns.map(c => {
      const l = levelOf(state, c.skill), last = L.bands[l];
      return `<div class="reached" style="left:${c.x}px;width:${c.w}px;top:${L.bands[0].y - 4}px;height:${last.y + last.h + 2 - L.bands[0].y + 4}px"></div>`;
    }).join('');
    const r = size / 2 - 1;
    const wires = L.columns.flatMap(c => links(c.skill).map(([f, t]) => {
      const a = f ? L.at[f] : { x: c.cx, y: L.bands[0].y - 8 - r };
      if (!f && phone) return '';
      const lit = standing(state, NODE[t]) === 'done' && (!f || standing(state, NODE[f]) === 'done');
      return line(a, L.at[t], r, `wire${lit ? ' lit' : ''}`);
    })).join('');
    const heads = L.columns.map(c => {
      const level = levelOf(state, c.skill);
      const bar = `<span class="xp-bar"><i style="width:${Math.round(progress(state, c.skill) * 100)}%"></i></span>`;
      return phone ? '' : `<button type="button" class="medal" data-medal="${c.skill}" style="left:${c.x}px;width:${c.w}px">${pic(skillIcon(c.skill))}<span><b>${escapeHtml(skillName(c.skill))}</b>${bar}</span><em>${level}</em></button>`;
    }).join('');
    const level = levelOf(state, shown[0]);
    const phoneHead = phone ? `<div class="tree-head"><button type="button" class="medal" data-medal="${shown[0]}">${pic(skillIcon(shown[0]))}<span><b>${escapeHtml(skillName(shown[0]))}</b><span class="xp-bar"><i style="width:${Math.round(progress(state, shown[0]) * 100)}%"></i></span></span><em>${level}</em></button></div>` : '';
    const names = phone ? NODES.filter(n => n.skill === shown[0]).map(n => `<span class="node-name${hidden(state, n) ? ' dim' : ''}" style="left:${Math.round(L.at[n.id].x - 44)}px;top:${Math.round(L.at[n.id].y + size / 2 - 6)}px"><i>${hidden(state, n) ? '?' : escapeHtml(n.name)}</i></span>`).join('') : '';
    const lift = phone ? 10 : 0;
    const nodes = L.columns.flatMap(c => NODES.filter(n => n.skill === c.skill).map(n => nodeButton(state, n, { x: L.at[n.id].x, y: L.at[n.id].y - lift }, size))).join('');

    return `${free ? `<p class="insight-ready">${free === 1 ? 'Something has just made sense to me.' : 'A few things have just made sense to me.'} <button data-insight>Work something out</button></p>` : ''}
      ${ways ? `<ul class="ways">${ways}</ul>` : ''}${tabs}${phoneHead}
      <div class="tree-scroll"><div class="tree${phone ? ' phone' : ''}" style="width:${L.width}px;height:${L.height}px">
        ${bands}${reached}<svg class="wires" width="${L.width}" height="${L.height}" aria-hidden="true">${phone ? `<g transform="translate(0 -${lift})">${wires}</g>` : wires}<g class="cross"></g></svg>${heads}${nodes}${names}
      </div></div>
      <div class="tree-tip" role="status" hidden></div>`;
  },

  bind(game, body, props = {}) {
    const { state } = game;
    body.querySelector('[data-insight]')?.addEventListener('click', () => game.ui.openPanel('insight'));
    for (const t of body.querySelectorAll('[data-skill]')) {
      t.addEventListener('click', () => { props.skill = game.ui.lastSkill = t.dataset.skill; props.open = null; game.ui.refreshPanel(); body.scrollTop = 0; });
    }
    const tip = body.querySelector('.tree-tip'), tree = body.querySelector('.tree'), phone = narrow();
    const buttons = Object.fromEntries([...body.querySelectorAll('[data-node]')].map(b => [b.dataset.node, b]));
    let pinned = null;

    const spot = id => { const b = buttons[id]; return b && { x: parseFloat(b.style.left) + b.offsetWidth / 2, y: parseFloat(b.style.top) + b.offsetHeight / 2 }; };
    const clear = () => {
      tip.hidden = true;
      tree.querySelector('.cross').innerHTML = '';
      for (const b of tree.querySelectorAll('.kin, .open')) b.classList.remove('kin', 'open');
    };
    const show = (el, html, id = null) => {
      clear();
      el.classList.add('open');
      tip.innerHTML = html;
      tip.hidden = false;
      if (id) {
        const n = NODE[id];
        for (const f of n.from) buttons[f]?.classList.add('kin');
        for (const f of leadsTo(n)) if (!hidden(state, NODE[f])) buttons[f]?.classList.add('kin');
        // What other branches put into it: dashed lines across, only while you look.
        const wires = [...feeds(n).map(f => [f, id]), ...leadsTo(n).filter(t => NODE[t].skill !== n.skill && !hidden(state, NODE[t])).map(t => [id, t])];
        const dash = (p, q) => `<path fill="none" stroke="#ffe7a8" stroke-width="2" stroke-dasharray="2 5" d="M${p.x} ${p.y}L${q.x} ${q.y}"/>`;
        // And a whole skill it waits on, by a line to that skill's own badge.
        const skills = otherSkills(n).map(([s]) => { const m = tree.querySelector(`[data-medal="${s}"]`); if (!m) return ''; m.classList.add('kin'); return dash({ x: parseFloat(m.style.left) + parseFloat(m.style.width) / 2, y: 70 }, spot(id)); }).join('');
        tree.querySelector('.cross').innerHTML = skills + wires.map(([a, b]) => { const p = spot(a), q = spot(b); if (!p || !q) return ''; buttons[a].classList.add('kin'); buttons[b].classList.add('kin'); return dash(p, q); }).join('');
      }
      for (const j of tip.querySelectorAll('[data-jump]')) j.addEventListener('click', () => jump(j.dataset.jump));
      if (phone) return;
      // Beside the picture, on whichever side there is room.
      const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
      let x = r.right + 10;
      if (x + t.width > innerWidth - 8) x = r.left - t.width - 10;
      tip.style.left = `${Math.round(Math.max(8, x))}px`;
      tip.style.top = `${Math.round(Math.max(8, Math.min(innerHeight - t.height - 8, r.top - 12)))}px`;
    };
    const jump = id => {
      const n = NODE[id];
      if (!buttons[id]) { props.skill = game.ui.lastSkill = n.skill; props.open = id; game.ui.refreshPanel(); return; }
      pin(id);
    };
    const words = id => nodeWords(state, NODE[id]);
    const pin = id => {
      pinned = id;
      show(buttons[id], words(id), id);
      tip.classList.add('pinned');
      if (phone) buttons[id].scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    };
    const unpin = () => { pinned = null; tip.classList.remove('pinned'); clear(); };

    for (const [id, b] of Object.entries(buttons)) {
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !pinned) show(b, words(id), id); });
      b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !pinned) clear(); });
      b.addEventListener('focus', () => { if (!pinned) show(b, words(id), id); });
      b.addEventListener('blur', () => { if (!pinned) clear(); });
      b.addEventListener('click', e => { e.stopPropagation(); if (pinned === id) unpin(); else pin(id); });
    }
    for (const m of body.querySelectorAll('[data-medal]')) {
      const html = () => skillWords(state, m.dataset.medal);
      m.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !pinned) show(m, html()); });
      m.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !pinned) clear(); });
      m.addEventListener('click', e => { e.stopPropagation(); pinned = m; show(m, html()); tip.classList.add('pinned'); });
    }
    body.addEventListener('click', e => { if (pinned && !tip.contains(e.target)) unpin(); });
    if (props.open && buttons[props.open]) { const id = props.open; props.open = null; pin(id); }
  },
};
