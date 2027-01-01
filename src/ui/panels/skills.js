// panels/skills.js — five skills, nought to five, and what each level opened.

import { SKILLS, MAX_LEVEL } from '../../game/state.js';
import { levelOf, progress, abilitiesAt, skillIcon, abilityIcon, skillName, worksIn, worksForNext, wantsBreadth } from '../../game/skills.js';
import { WAYS, gradeWords } from '../../game/ways.js';
import { escapeHtml } from '../ui.js';

/** What stands between you and the next level: the work, and how many different things. */
function wanting(state, skill) {
  const level = levelOf(state, skill);
  if (level >= MAX_LEVEL) return 'There is nothing left to learn but by doing.';
  if (skill === 'mind') return 'Look about you. Sit where it is quiet. Get up high. Do a thing you have never done. This is the slowest of the five.';
  const want = worksForNext(level, skill), have = worksIn(state, skill);
  const short = wantsBreadth(state, skill);
  if (short) return `My hands are ready. I need to make ${short === 1 ? 'one more thing' : `${short} more things`} I have not made before.`;
  return want > have ? `${have} different things made, of the ${want} the next level wants.` : '';
}

const waysKnown = state => Object.entries(state.ways || {}).map(([id, w]) => {
  const way = WAYS[id];
  return `<li><img class="px" src="${way.icon}" alt=""> <b>${escapeHtml(way.name)}</b> <span class="dim">${w.how === 'own' ? 'worked out' : 'shown'}. ${escapeHtml(gradeWords(w.grade, way.makes))}</span></li>`;
}).join('');

export const skillsPanel = {
  title: () => 'Skills',

  render(game) {
    const { state } = game;
    const free = game.sim.insights();
    const ways = waysKnown(state);
    const head = `${free ? `<p class="insight-ready">${free === 1 ? 'Something has' : `${free} things have`} come clear to me. <button data-insight>Work it out</button></p>` : ''}
      ${ways ? `<ul class="ways">${ways}</ul>` : ''}`;
    return head + SKILLS.map(skill => {
      const level = levelOf(state, skill);
      const levels = Array.from({ length: MAX_LEVEL + 1 }, (_, l) => {
        // What the next level opens is told; past that, only that there is more.
        const shown = l <= level + 1;
        const lines = shown ? abilitiesAt(skill, l).map(t => `<li>${escapeHtml(t)}</li>`).join('') : '<li>&hellip;</li>';
        return `<div class="ability${l <= level ? '' : ' locked'}"><img src="${abilityIcon(skill, l)}" alt="" width="24" height="24"><div><b>${l}</b><ul>${lines}</ul></div></div>`;
      }).join('');
      return `<section class="skill-block">
        <header><img src="${skillIcon(skill)}" alt="" width="28" height="28"><h3>${escapeHtml(skillName(skill))}</h3><b>${level}</b></header>
        <div class="xp-bar"><i style="width:${Math.round(progress(state, skill) * 100)}%"></i></div>
        <p class="dim wanting">${wanting(state, skill)}</p>
        <div class="abilities">${levels}</div>
      </section>`;
    }).join('');
  },

  bind(game, body) {
    body.querySelector('[data-insight]')?.addEventListener('click', () => game.ui.openPanel('insight'));
  },
};
