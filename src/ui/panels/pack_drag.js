// panels/pack_drag.js — picking a thing up in the pack and putting it somewhere else.
//
// The same gesture for a mouse and a finger: press, move, let go. A press that does
// not move is still a click or a tap, and a press held still is still the menu, so
// nothing the pack did before is in its way. While something is in your hand the
// pack is not redrawn (ui.js: `dragging`), and the wells it could go in are lit.

const FAR = { mouse: 6, pen: 8, touch: 10 };     // how far a press has to travel to be a drag, in px

/**
 * @param el      the pack
 * @param b       the well that can be picked up
 * @param opts    {picture, can(well) => boolean, drop(well), start(), end()}
 */
export function draggable(ui, el, b, { picture, can, drop, start }) {
  b.addEventListener('pointerdown', down => {
    if (down.button) return;
    let ghost = null, over = null;
    const wells = () => [...el.querySelectorAll('.well')];
    const at = e => {
      const w = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.well');
      return w && el.contains(w) && w !== b && can(w) ? w : null;
    };
    const lift = () => {
      start?.();
      ui.dragging = true;
      ghost = document.createElement('div');
      ghost.className = 'pack-ghost';
      ghost.innerHTML = picture;
      document.body.appendChild(ghost);
      b.classList.add('lifted');
      for (const w of wells()) if (w !== b && can(w)) w.classList.add('takes');
    };
    const move = e => {
      if (e.pointerId !== down.pointerId) return;
      if (!ghost) {
        if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < (FAR[e.pointerType] || 8)) return;
        lift();
      }
      // Held a little above a fingertip, so that you can see it.
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY - (e.pointerType === 'touch' ? 26 : 0)}px`;
      const now = at(e);
      if (now !== over) { over?.classList.remove('over-me'); now?.classList.add('over-me'); over = now; }
    };
    const stop = e => {
      if (e.pointerId !== undefined && e.pointerId !== down.pointerId) return;
      for (const [k, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', cancel]]) document.removeEventListener(k, f);
      removeEventListener('blur', cancel);
      if (!ghost) return false;
      ghost.remove();
      b.classList.remove('lifted');
      for (const w of wells()) w.classList.remove('takes', 'over-me');
      ui.dragging = false;
      // The click that follows a drag is not a click.
      const eat = c => { c.stopPropagation(); c.preventDefault(); };
      addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', eat, true), 60);
      return true;
    };
    const up = e => { if (e.pointerId !== down.pointerId) return; const to = ghost ? at(e) : null; if (stop(e) && to) drop(to); };
    const cancel = e => { stop(e); };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', cancel);
    addEventListener('blur', cancel);
  });
}
