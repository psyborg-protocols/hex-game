// panels/message.js — the big moments: the opening, a death, a victory, help.

import { escapeHtml } from '../ui.js';

export const messagePanel = {
  title: props => escapeHtml(props.title || ''),

  render(game, props) {
    const buttons = (props.buttons || [{ label: 'Continue', act: 'close' }])
      .map((b, i) => `<button class="big${i === 0 ? ' primary' : ''}" data-act="${i}">${escapeHtml(b.label)}</button>`).join('');
    return `<div class="message">${props.html || ''}</div><div class="message-buttons">${buttons}</div>`;
  },

  bind(game, body, props) {
    const buttons = props.buttons || [{ label: 'Continue', act: 'close' }];
    for (const el of body.querySelectorAll('[data-act]')) {
      el.addEventListener('click', () => {
        const b = buttons[+el.dataset.act];
        game.ui.sticky = false;
        game.ui.closePanel();
        b.run?.();
      });
    }
  },
};

/** The first screen. Friendly, offhand, and short; the world does the rest. */
export const OPENING = `
  <p class="lede">Well, here you are: a quiet valley, a cold campfire with a bone in the ashes, a
    handful of berries and the clothes on your back. The land is good, the villages are friendly enough once they know you,
    and the river keeps the raiders on the far bank, mostly.</p>
  <ul class="opening">
    <li>Tap the land to walk.</li>
    <li>Stand still a while to look around you.</li>
    <li>Tap what you find to use it.</li>
  </ul>`;

export const HOW_TO_PLAY = `
  <p class="lede">Raiders hold the far bank of the river. You hold a handful of berries. Build a life
    on this side, then go over and put out their fires. How is up to you.</p>
  <div class="howto">
    <div><b>Getting about</b><span>Tap a hex to walk there. Drag to look round, pinch (or <kbd>+</kbd> and <kbd>-</kbd>) to come closer. Nine hexes walked or three things done is a turn; twelve turns make a day, and twelve a night.</span></div>
    <div><b>Looking</b><span>Stand still and you look the place over. Come back another day with a clearer Mind, and you may see what you missed. From high ground you see the country below you.</span></div>
    <div><b>Sitting</b><span>Some places are worth sitting in. Tap yourself. It clears the Mind, and a clear Mind is how you work out how things are made.</span></div>
    <div><b>Fire</b><span>Three branches and a flint, and you can have a campfire anywhere flat. It lasts the night. It cooks, it keeps you warm, and nothing on four legs comes near it. Others can see it too.</span></div>
    <div><b>Food</b><span>You eat from your pack by yourself, a bite a turn. Raw food keeps you going slowly; cooked food keeps you going. The first cooked dish of the day sets the day: bread to walk, cake to work, stew to fight, broth to stay awake. Tap a dish in your pack to put it by for morning.</span></div>
    <div><b>Tools</b><span>The axe, the hammer and the knife are each a thing to be learned: worked out by yourself, or shown by a village. A stone axe comes apart: sometimes the head is still good, sometimes it is gone. A knife goes dull, and any stone brings it back. What you worked out yourself gets better every time. An iron edge starts on a whetstone.</span></div>
    <div><b>Skills</b><span>Doing teaches. Doing the same thing again teaches less, so the next level wants you to have made different things. Mind is the slowest. It comes of going and looking, and a little from every thing done for the first time.</span></div>
    <div><b>A home</b><span>A tent, a hut, a house, or a cave if you can get the owner to leave. Somewhere to sleep, to keep things, and to have fields beside: a field wants a home within two hexes, good soil, and somebody to weed it.</span></div>
    <div><b>Villages</b><span>A village does not deal with a stranger. Bring what it is short of, once, and it will trade, hire, lend, teach and put you up. Each kind has one thing you will find nowhere else. Its purse is not deep.</span></div>
    <div><b>A fight</b><span>Nothing moves until you do. They show you what they mean to do: red ground is where it lands. Tap a hex to step, tap one of them to strike, or guard, throw, wait. If you are not standing there when it lands, it hits nothing, and whoever swung is wide open. A number on a hex is what being there would cost you; over one of them, what your blow would do. Higher ground is worth an axe. Trees stop stones. Beasts will not come beside a fire. You can always walk away.</span></div>
    <div><b>The moon</b><span>Every fifth night they may come over the river, for whatever you built that burns brightest. The day of it, there is smoke. Walls hold them, a tower shoots, and they will not go near a shrine.</span></div>
    <div><b>The cold</b><span>A night in the open costs hearts. It is worse the higher you lie, and a little worse across the river. A fire, a roof, a village bed or a cloak stops it, wherever you are.</span></div>
    <div><b>Thieves</b><span>From the third night one or two come over ahead of the rest, and each night they are bolder. They want what is in your pack. Behind a door or in a village you are safe; a tent is half as safe as it looks. A fire shows them where you are, and trees hide you if you sit in the dark. The clearer your Mind, the likelier you wake. Hit him once or twice and he drops it and runs. What gets away is in his camp.</span></div>
    <div><b>Falling</b><span>You wake at home the next morning. Your tools stay with you; half of the rest lies where you fell.</span></div>
    <div><b>Keys</b><span><kbd>I</kbd> pack, <kbd>C</kbd> craft, <kbd>B</kbd> build, <kbd>K</kbd> skills, <kbd>J</kbd> what I have seen, <kbd>E</kbd> what I know of the land, <kbd>Z</kbd> sleep, <kbd>.</kbd> wait. The arrows turn the row at the foot, <kbd>Space</kbd> does the middle one. In a fight: <kbd>G</kbd> guard, <kbd>T</kbd> throw, <kbd>Space</kbd> wait, <kbd>1</kbd> to <kbd>9</kbd> change weapon.</span></div>
  </div>`;
