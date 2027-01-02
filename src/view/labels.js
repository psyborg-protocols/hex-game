// labels.js
// What a thing is, when you point at it: one short line beside the bars.

import { neighbors } from '../world/hexgrid.js';
import { itemName, ITEMS, dayOf } from '../game/state.js';
import { guardsAt, KINDS } from '../game/raiders.js';
import { fuelLeft } from '../game/fires.js';
import { CROP_KINDS, ripensAt, yieldOf, waitingIn } from '../game/farm.js';
import { dueText } from '../game/jobs.js';
import { countItem } from '../game/inventory.js';
import { PLACES } from '../game/places.js';
import { isRaided, isTrusted, kindOf } from '../game/economy.js';

const SOIL = ['thin soil', 'fair soil', 'good soil', 'rich soil', 'black soil'];

/** How long a fire will burn, in words. */
export function fireWords(turns) {
  const days = turns / 24;
  if (turns <= 0) return 'The fire is out.';
  if (turns < 6) return 'The fire is burning low.';
  if (days < 1) return 'The fire will burn a while yet.';
  if (days < 2) return 'There is wood on the fire for a day or so.';
  if (days < 4) return 'There is wood on the fire for a few days.';
  return 'There is wood on the fire for many days.';
}

/** A field: what is in it, when, and what it has been given. */
export function fieldWords(map, state, col) {
  const f = col.feature;
  const soil = SOIL[Math.min(4, f.soil || 0)];
  if (!f.crop) return `An empty field with ${soil}. You can sow it again.`;
  const crop = CROP_KINDS[f.crop];
  if (f.ripe) return `${crop.name}, ready to pick. You'll get about ${yieldOf(map, state, col)}.`;
  return `${crop.name}, in ${soil}. Ready ${dueText(state, ripensAt(f))}. You'll get about ${yieldOf(map, state, col)}${f.weededOn !== dayOf(state).day && (f.weeded || 0) < 2 ? ', or more if you weed it' : ''}.`;
}

export function structureWords(map, state, col) {
  const f = col.feature;
  const hurt = f.hp < f.maxHp ? ` Damaged: ${f.hp} of ${f.maxHp}.` : '';
  switch (f.item) {
    case 'campfire':
    case 'hearth':
    case 'brick_furnace': return `${itemName(f.item)}. ${f.cold ? 'Cold.' : fireWords(fuelLeft(state, col))}${hurt}`;
    case 'coop': return `Coop. ${f.eggs ? `${f.eggs} egg${f.eggs > 1 ? 's' : ''}. ` : ''}${f.feed ? `Grain for ${f.feed} day${f.feed > 1 ? 's' : ''}.` : 'The hens need grain.'}${hurt}`;
    case 'hive':
    case 'net_set': { const w = waitingIn(col); return `${itemName(f.item)}. ${w ? `${w.qty} ${itemName(w.id).toLowerCase()}.` : 'Nothing in it yet.'}${hurt}`; }
    case 'cart_set': { const n = f.stash.filter(Boolean).length; return `My cart. ${n ? `There ${n === 1 ? 'is one thing' : `are ${n} things`} in it.` : 'It\'s empty.'}${hurt}`; }
    default: return `${itemName(f.item)}.${hurt || (f.stash ? ` ${f.stash.filter(Boolean).length} things inside.` : '')}`;
  }
}

/** The line for whatever is on a hex; '' when it is only ground. */
export function labelFor(g, col) {
  const { map, state, fx } = g;
  const u = [...state.units, ...state.animals].find(x => x.hp > 0 && x.q === col.q && x.r === col.r);
  if (u) return `${KINDS[u.kind].name}, ${u.hp} of ${u.maxHp}${KINDS[u.kind].dmg ? `. Hits for ${KINDS[u.kind].dmg}` : ''}${KINDS[u.kind].armour ? `. Armour ${KINDS[u.kind].armour}` : ''}`;
  const n = fx.hover;
  if (n?.kind === 'snare') return ['My snare. Nothing yet', "My snare. There's a rabbit in it", "My snare. It's been pulled off its peg"][n.variant];
  if (n?.kind === 'game') return n.ready ? 'A rabbit, and its burrow' : 'An empty burrow';
  if (n?.kind === 'cracked') return 'Cracked rock, ready to lift';
  if (n?.kind === 'cache') return 'Someone dug here and filled it in';
  if (n?.kind === 'ore') return 'A vein of ore';
  const f = col.feature;
  if (f?.type === 'village') return `${f.name}, ${kindOf(f).name.toLowerCase()}${isRaided(state, col.q, col.r) ? '. Raided, open again tomorrow' : isTrusted(state, col.q, col.r) ? '' : '. Strangers'}`;
  if (f?.type === 'camp') { const k = guardsAt(state, col); return `${f.name}${f.burned ? ', burned' : k ? `. ${k} on guard` : '. Nobody left'}`; }
  if (f?.type === 'place') return `${PLACES[f.place].name}${f.done ? '' : f.place === 'bear_cave' ? '. Something lives here' : ''}`;
  if (f?.type === 'field') return fieldWords(map, state, col);
  if (f?.type === 'structure' && f.item !== 'ladder') return structureWords(map, state, col);
  if (f?.type === 'crossing') return 'Where the raiders land their rafts';
  if (g.hoverCliff) return `A cliff face, ${g.hoverCliff.face.h - g.hoverCliff.foot.h} high`;
  if (map.spawn && col.q === map.spawn.q && col.r === map.spawn.r && !f) return 'A cold campfire';
  return '';
}

/** A wild thing or a raider, a good look at it, for a tap on a phone. */
export const toolWanted = (state, what) => `You need ${what} for that.`;
export const has = (state, id, n = 1) => countItem(state, id) >= n;
export const nearWater = (map, c) => neighbors(c.q, c.r).some(n => map.get(n.q, n.r)?.terrain === 'river');
export const iconOf = id => ITEMS[id]?.icon;
