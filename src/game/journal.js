// journal.js
// What I have seen.
//
// There is no list of goals. There is what the Wanderer has come across and
// could not reach, or has begun and not finished, in their own words, newest
// first. An entry can be answered later (the mine you could not get into, the
// day you did), and then it says so and moves down. Nothing has a box to tick.

import { dayOf } from './state.js';

/** Note a thing once. Returns the entry if it is new. */
export function note(state, id, text, extra = {}) {
  state.journal ||= [];
  if (state.journal.some(e => e.id === id)) return null;
  const e = { id, text, day: dayOf(state).day, ...extra };
  state.journal.push(e);
  return e;
}

/** What came of it. */
export function answer(state, id, text) {
  const e = (state.journal || []).find(x => x.id === id);
  if (!e) return note(state, id, text, { done: true });
  if (e.done) return null;
  e.done = true;
  e.after = text;
  e.doneDay = dayOf(state).day;
  return e;
}

export const noted = (state, id) => (state.journal || []).some(e => e.id === id);

/** The open ones, newest first, then the ones that came to something. */
export function pages(state) {
  const all = [...(state.journal || [])];
  return {
    open: all.filter(e => !e.done).reverse(),
    done: all.filter(e => e.done).sort((a, b) => (b.doneDay || b.day) - (a.doneDay || a.day)),
  };
}
