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
  <p class="lede">Raiders live on the far bank of the river, and you've got a handful of berries. Build a life
    for yourself on this side, then go across and burn their camps. How you do it is up to you.</p>
  <div class="howto">
    <div><b>Getting about</b><span>Tap a hex to walk there. Drag to look around, and pinch (or press <kbd>+</kbd> and <kbd>-</kbd>) to zoom. A turn is nine hexes of walking, or three things done. There are twelve turns in a day and twelve in a night. You can walk one step up or two steps down, with or without a boat; anything steeper needs a ladder.</span></div>
    <div><b>Looking</b><span>Stand still and you look the place over. If you come back another day with a higher Mind, you may find things you missed. From high ground you can see a long way.</span></div>
    <div><b>Sitting</b><span>Some places are beautiful enough to sit in. Tap yourself to sit. It raises your Mind, and that's how you work out how to make tools.</span></div>
    <div><b>Fire</b><span>You can make a campfire on any flat ground with three branches and a flint. It lasts one night. You can cook on it, it keeps you warm, and animals won't come near it. Raiders can see it, though.</span></div>
    <div><b>Food</b><span>You eat from your pack by yourself, from the four numbered slots: slot 1 first, then 2, 3 and 4. Drag your food around to change the order. Anything outside those slots is saved for later. Cooked food gives you much more energy than raw food, and the first cooked dish of the day gives you something extra all day.</span></div>
    <div><b>Resting</b><span>When you're low on energy you can rest. One turn gives back 4 energy, or 6 beside a fire or at home. It saves food, but it doesn't heal you. Hearts come back when you sleep: 2 on bare ground, 5 by a fire, 6 in a tent, and 8 in a hut or a village bed. A salve, a bowl of stew or the herbalists help too.</span></div>
    <div><b>Your pack</b><span>Drag things to move them, or right-click one (or hold it) for more. A cart carries a lot, but it can't go up a ladder or in a boat. You can leave it standing somewhere with everything in it, and your journal will show you where.</span></div>
    <div><b>Tools</b><span>You have to learn to make the axe, the hammer and the knife. You can work each one out yourself or have a village show you. Stone axes break. A knife goes blunt instead, and you can sharpen it on any stone. Tools you worked out yourself get better every time you make one.</span></div>
    <div><b>Skills</b><span>You get better at things by doing them, but making the same thing again and again teaches you less each time. Mind is the slowest skill. It comes from exploring, from sitting, and a little from everything you do for the first time. Open Skills to see everything you can learn.</span></div>
    <div><b>A home</b><span>A tent, a hut, a house, or a cave if you can get its owner to leave. It's somewhere to sleep and to keep your things. Fields have to be within two hexes of a home.</span></div>
    <div><b>Villages</b><span>Villages don't deal with strangers. Bring them what they're short of once, and after that they'll trade with you, hire things out, teach you and give you a bed. Each kind of village has one thing you can't get anywhere else.</span></div>
    <div><b>Fighting</b><span>Nobody moves until you do. Red ground shows where they're about to hit, so step off it and they'll miss. Right after a miss is the best time to hit them. Tap a hex to step, tap an enemy to strike, or guard, throw a stone, or wait. The number on a hex is how much you'd get hurt there, and the number over an enemy is how much you'd hurt them. It helps to stand higher than they are. Stones can't get through trees. You can always walk away.</span></div>
    <div><b>Raids</b><span>Every fifth night the raiders may cross the river and go for whatever you built, starting with what's lit up. You'll see smoke on the day. Walls slow them down, a watchtower shoots at them, and they won't touch anything near a shrine.</span></div>
    <div><b>Fighters</b><span>Lay a feast, or light a fire near one of their camps, and people from the villages come to help. They can walk with you or hold a place. The note by the clock shows how long they'll stay. Tap it to give them orders, or to give them food or gold to stay longer.</span></div>
    <div><b>The cold</b><span>Sleeping outside in the cold costs you hearts. It's worse the higher up you are, and a little worse across the river. A fire, a roof, a village bed or a cloak keeps you warm.</span></div>
    <div><b>Thieves</b><span>From the third night after a raid, a thief may come over the river, and it's likelier every night. They want what's in your pack. You're safe behind a door or in a village, and a tent helps. A fire shows them where you are, and trees hide you. With a higher Mind you're more likely to wake up. Hit them once or twice and they'll drop your things and run. Anything they get away with is in their camp.</span></div>
    <div><b>Falling</b><span>If you fall you wake up at home the next morning. You keep your tools, and half of everything else is lying where you fell.</span></div>
    <div><b>Keys</b><span><kbd>I</kbd> pack, <kbd>C</kbd> craft, <kbd>B</kbd> build, <kbd>K</kbd> skills, <kbd>J</kbd> journal, <kbd>E</kbd> what you know of the land, <kbd>Z</kbd> sleep, <kbd>.</kbd> wait, <kbd>R</kbd> turn a wall before you place it. The arrows move along the row at the bottom, and <kbd>Space</kbd> does the middle one. In a fight: <kbd>G</kbd> guard, <kbd>T</kbd> throw, <kbd>Space</kbd> wait, <kbd>1</kbd> to <kbd>9</kbd> change weapon.</span></div>
  </div>`;
