// words.js — everything a thing says about itself, in two voices.
//
//   SAYS    the Wanderer, looking at what is in their hands or standing in front
//           of them, thinking out loud. Whole relaxed sentences. They guess, hope,
//           grumble and plan. Used in the pack and out in the world.
//   CLEAR   the craft and build lists, the stalls and the skill tree, where you are
//           choosing: what the thing does for you, with the numbers, and what it is
//           needed for. Plain, and spoken to "you".
//   AND     a line of character under the clear one, only where there is a good one.
//
// A SAYS line may be a function of `k`, a few facts about this player (item_words.js).
// It is read whenever you point at the thing, so it has to stay true from the first
// minute you own it to the last.

export const SAYS = {
  // ------------------------------------------------------------------ found
  berries: 'Wild berries. I could probably live on these for a while...',
  grain: k => (k.home
    ? 'I could bake some of this, and keep the rest back for planting.'
    : "Wild grain. I'd plant some if I had a place of my own. I suppose I could chew on it if I got really hungry."),
  beans: k => (k.home
    ? "Beans. They're good for the soil, so I might plant them where I had grain last time."
    : "Wild beans. I'll hang on to these, they'd be good in a stew."),
  pumpkin: "This thing weighs a ton! At least I don't have to cook it, and it won't go bad on me.",
  herb: k => (k.mind >= 2
    ? 'These are the ones that are good for cuts. I could boil some up and make a salve.'
    : "I think this is one of the ones that's good for cuts. I'm not sure what you're supposed to do with it, though..."),
  honey: 'Wild honey. I could eat it all now...',
  egg: "It's still warm. I could eat it now, or I could save it and try baking a cake.",
  meat: 'Raw meat. I should probably cook this...',
  fish: 'A fresh fish. It would be better cooked...',
  branch: k => (k.litFire
    ? 'A dry branch. I could probably make a handle out of this...'
    : 'A dry branch. I could probably start a fire with this...'),
  log: 'Wood. I could do anything with this!',
  reed: k => (k.made('cord')
    ? 'Reeds. I could probably weave a basket out of these...'
    : 'Reeds. I could probably twist these into cord...'),
  stone: k => (k.has('bone_knife')
    ? 'A rock. I like to keep one on me for sharpening the knife.'
    : 'A rock. I could always throw it at someone.'),
  flint: k => (k.litFire
    ? "A sharp flintstone. I don't like going anywhere without one."
    : 'A sharp flintstone. I could start a fire with this.'),
  clay: k => (k.forging >= 1
    ? "More clay. I'm going to need piles of it if I want enough bricks for anything."
    : 'River clay. I could probably shape a pot out of this...'),
  bone: k => (k.has('bone_knife')
    ? 'A good long bone. I could carve a fish hook out of it.'
    : 'A good long bone. If I rubbed it on a stone for long enough, I might get an edge on it...'),
  hide: k => (!k.has('bone_knife')
    ? "A good thick deer hide. I can't do much with it until I have a knife to cut it with."
    : k.made('tent') || k.made('boots')
      ? "Another good hide. I'm saving these up for some armour."
      : 'A good thick deer hide. If I can get a few more of these I could make myself a tent, or maybe some decent boots...'),
  ore: k => (k.smelted
    ? 'Iron ore. It takes two lumps of this to get one ingot, so I need to keep digging.'
    : "There's iron in this, I can see it shining. I have no idea how I'm going to get it out, though."),

  // ------------------------------------------------------------ materials
  cord: k => (k.snares ? 'Good strong cord. I go through so much of this stuff.' : 'Cord. I could probably set a snare with this...'),
  plank: 'Nice straight planks. I could build something decent with these.',
  block: "I got this one nice and square. I'm going to need a lot more of them.",
  brick: "They came out slightly wonky, but they're bricks.",
  ingot: "Iron. Actual iron! I don't have much of it, so I want to think hard about what I make.",
  axe_head: "The head came off my axe. It's still good, I just need another branch and some cord.",
  lime: "The masons gave me a whole speech about this stuff. If I work it into a wall, it'll be twice as hard to knock down.",

  // ----------------------------------------------------------------- food
  meal: 'A hot meal. It smells wonderful.',
  bread: 'Fresh bread. I always get further on a day when I start with this.',
  stew: "It stuck to the pot a little, but there's plenty of it. I'll want some of this in me before I get into another fight.",
  cake: "It's a cake, and I made it, and I'm not sharing.",
  broth: "It tastes awful, but it does keep me awake. I'll save it for a night when I don't want to lie down.",
  salve: "I hope I won't need this. It stings, but it works.",

  // ---------------------------------------------------------------- tools
  bone_knife: k => (k.dull
    ? "My knife's gone blunt, and it's ruining the hides. I just need a stone to sharpen it on."
    : "It's only a sharpened bone, but I can skin a deer with it. Before I had this I just tore the hide to pieces."),
  stone_axe: 'A stone axe. I could probably bring down a tree with this...',
  stone_hammer: 'A stone hammer. I could probably cut stone into blocks with this...',
  fishing_rod: 'I should find a good fishing spot.',
  pot: "A clay pot. I can finally make stew. I'd better not drop it.",
  wood_tongs: "These are going to burn through sooner or later. I'd better have everything ready before I start.",
  iron_tongs: "Proper tongs. I don't have to rush any more, these aren't going to catch fire.",
  iron_hammer: 'This feels so much better than the stone one. I think I could build a real house with it.',
  iron_axe: "I don't think this one's ever going to break. I get two logs out of every tree now, too.",
  pickaxe: "It goes through rock like it's nothing. I wouldn't want to be on the other end of it.",
  saw: "I get four planks out of a log with this. I don't want to think about how much wood I wasted before.",
  bellows: "I just keep pumping while the iron melts. It gets so hot that I get an extra ingot out of it.",
  boat: 'I can carry it, and it can carry me. I keep bumping into trees with it, though.',

  // ----------------------------------------------------------------- gear
  basket: 'A woven basket. I can carry more now.',
  cart: "I can fit nearly everything I own in this. I'll never get it up a ladder, though, so I might have to leave it at the bottom now and then.",
  staff: 'A good stick will help me walk. I suppose I could push a raider over with it, too.',
  spear: "I like not having to get so close. If something runs at me, I can just stand still and hold it out in front.",
  bow: "I've been practising on trees. I need some room to use it, and it takes me a moment to get the next arrow ready.",
  yew_bow: "This is the nicest thing I own. I can hit things that don't even know I'm there.",
  sword: k => `${k.made('sword') ? "I can't believe I actually made a sword!" : "I can't believe I have a real sword!"} It's heavier than I expected. If someone swings at me while I'm guarding, I should be able to hit them right back.`,
  shield: "It's just some planks and a hide, but it'll stop a club if I get it up in time.",
  hide_armor: "It's stiff, and it still smells like deer. I'd much rather they hit this than me, though.",
  iron_mail: "It's so heavy. I can hardly feel it when they hit me, though.",
  boots: "My feet are so much happier. I can walk all day in these.",
  cloak: "It's so warm. Once I put this on I'm never taking it off.",
  whetstone: 'I can get a really good edge with this. My knife should stay sharp for longer, too.',
  dog: "We're friends now, apparently. It hears things before I do.",
  tent: "I can just roll it up and take it with me. I have to sleep with my knees up, but it's dry.",
  hen: 'I own chickens now. They need a coop, and some grain, and they will not stop looking at me.',
  skep_empty: 'It looks like a hat for a giant. I need to go and find some bees.',
  wild_skep: "I caught them! I only got stung a little. I'd better get them home before they change their minds.",
  skep: "It's a basket full of bees. I want to put it down somewhere with flowers, and I want to do it soon.",
  net: 'I need to find somewhere narrow to hang this. Then I can leave it overnight and see what I get.',

  // ----------------------------------------------------------- structures
  campfire: "I can cook on this, and I won't freeze tonight. I do wonder who else can see it.",
  hearth: 'A warm hearth. Somewhere to cook, and to rest.',
  brick_furnace: "I can melt iron in this, and it still bakes my bread. I'm pretty proud of it.",
  stone_furnace: "It gets hot enough for iron, but it eats so much wood. I can't cook on it, either, it burns everything.",
  tent_set: 'Home, for now.',
  cart_set: "I hope everything's still in there.",
  hut: 'I built this! I can leave my things here, and shut the door, and actually sleep.',
  house: "I can't get over how big it is. And there's a friend here to look after things when I'm away.",
  field: "My own field. I always get more out of it when I come back and weed it.",
  coop: "As long as I remember to bring them grain, there's an egg for me in the morning. I do worry about the wild dogs.",
  hive: 'They seem happy here. Everything I plant next to them comes up better.',
  net_set: "I'll come back in the morning and see what's in it.",
  palisade: "A boar can't get past this. Raiders can, but they'll have to chop at it first, and I'll hear them.",
  stone_wall: "I can climb up on top of this and they can't. I'd much rather fight from up there.",
  watchtower: "I can see right across the river from the top. If they're coming, I'll know a day early.",
  shrine: "I like sitting here. The raiders won't come anywhere near it, and I don't really know why.",
  ladder: 'It wobbles near the top, but it holds.',
  bridge: "I can just walk across now. I suppose the raiders can too...",
};

/** Said as something happens, where no one thing is being pointed at. */
export const SAID = {
  noKnife: 'I got some meat, but I tore the hide to pieces. I need a knife if I want to get one off whole.',
  dullKnife: 'I only got about half the hides off. This knife needs sharpening.',
};

// By recipe first, and then by the thing itself: two ways to make planks are two different choices.
export const CLEAR = {
  // ------------------------------------------------------------------ wood
  cord_reed: 'Twists two reeds into two lengths of cord. Most tools and gear need some, and one length makes a snare for rabbits.',
  cord_hide: 'Cuts one hide into four lengths of cord, for when there are no reeds around.',
  basket: 'Wear it for 6 more pack slots. You also pick a few more berries, grain and beans.',
  fishing_rod: 'Catch fish from any bank. A spot needs a while to recover after you fish it.',
  staff: 'Walk 2 more hexes each turn while you hold it. In a fight it hits for 1 and pushes an enemy back a step.',
  stone_axe: 'Fells trees for logs, which you need for planks, huts, boats and bridges. Hits for 3. It wears out and breaks, but the more of them you make, the longer they last.',
  haft_axe: 'Ties a loose axe head to a new handle. The axe is as good as it was before it broke.',
  spear: 'Hits for 2 from two hexes away. Guard with it, and anything that charges you runs onto the point and takes 3.',
  weave_skep: 'An empty hive, woven from reeds. Take it to a wild nest, smoke the bees with a fire, and you can carry the swarm home. You need Homesteading 3 to catch them.',
  split_planks: 'Splits a log into two planks. You need them for ladders, shields, boats, watchtowers and houses.',
  saw_planks: 'Saws a log into four planks instead of two.',
  palisade: "A wall that animals can't get past. Raiders have to stop and chop through it. Put it where they would come: a gap, a bridge, the edge of a field.",
  ladder: 'Climb a cliff face you could not otherwise. It reaches 3 steps up at Wood Crafting 3, 5 steps at level 4, and any cliff at level 5.',
  bow: 'Shoots for 2 at anything 2 to 4 hexes away, then takes a turn to reload. Hunt deer before they run, and rabbits without spending cord.',
  shield: 'Worn on your other arm. While you guard, it stops one hit completely every turn.',
  wood_tongs: 'Hold hot metal, so you can smelt ore and make iron tongs or a hammer. They burn through after three uses.',
  boat: 'Carry it and you can row across rivers and lakes.',
  watchtower: 'Shoots any raider within 3 hexes, and warns you of raids a day early. The higher the ground, the more you see from it.',
  bridge: 'Spans the river for good, from one bank to the other. Raiders can use it too.',
  cart: "14 more pack slots, and you travel roads with half the effort. You can't take it up a ladder, but you can leave it anywhere with everything in it and come back for it.",

  // ----------------------------------------------------------------- stone
  stone_hammer: 'Cuts stone blocks, breaks stone out of a cliff and digs ore slowly. Hits for 2 and stuns. It can break, but less often the more of them you make.',
  cut_block: 'Cuts two stones into one block. You need blocks for furnaces, walls, shrines and houses.',
  master_block: 'Cuts one block from every stone, with nothing wasted.',
  stone_furnace: "Smelts ore into iron without needing any bricks. It burns twice the wood of a brick furnace, and you can't cook on it.",
  wedge_planks: "Splits a log into two planks with a hammer and a stone, so you don't need an axe.",
  stone_hearth: 'The same as a brick hearth: bake, cook, rest, and wake here if you fall. Built from stone blocks, for when you have no bricks.',
  stone_wall: 'A wall twice as tough as a palisade. You can climb up and fight from the top, where you hit harder and get hit softer.',
  whetstone: 'Keep it in your pack and every edge lasts longer, and hits harder right after an enemy has swung and missed. You need one to make an iron axe or a sword. It is never used up.',
  shrine: "Raiders won't come within 3 hexes of it. Every morning it teaches you a little Mind and finds something in the land around it, further off the higher it stands.",

  // ------------------------------------------------------------------ home
  campfire: 'Cook on it, fire clay in it, and sleep beside it without freezing. A night there gives you 5 hearts back. Beasts stay away from it, but raiders can see it from 7 hexes off. It burns for about 14 hours.',
  cook_meat: 'Roasted meat restores 4 energy instead of 2.',
  cook_fish: 'Roasted fish restores 4 energy instead of 2.',
  bone_knife: 'Takes whole hides off the animals you kill. Without a knife you only get the meat and bones. You need hides for a tent, boots and armour. It goes blunt with use, and any stone in your pack sharpens it again.',
  field: 'Sow two grain, beans, pumpkins or herbs, and harvest two or three days later. It has to be within 2 hexes of your home, and good soil gives more.',
  tent: "A home you can carry. Pitch it anywhere flat to sleep out of the cold, and pack it up again in the morning. You wake with 6 hearts back. It won't keep a thief out.",
  hut: 'Home. Sleep here and no thief or cold can reach you. You wake with 8 hearts back and 6 more energy for the day. It also holds 16 slots of your things.',
  hearth: 'A fire you can keep burning for good. Bake bread and cake here, cook, and rest beside it for more energy. If you fall, this is where you wake up.',
  bread: 'Restores 4 energy. If it is the first dish you eat in a day, you walk a third further all day.',
  stew: 'Restores 7 energy. If it is the first dish you eat in a day, you get 3 more hearts for the day and heal 3.',
  boots: 'Walk 2 more hexes each turn.',
  brick_furnace: 'Built up from a hearth. It smelts ore into iron, and you can still cook and bake on it.',
  cake: 'Restores 5 energy. If it is the first dish you eat in a day, you get four jobs done in the time three would take.',
  broth: 'Restores 3 energy. If it is the first dish you eat in a day, you can stay up all night without getting tired, and enemies have to be closer to notice you.',
  hide_armor: 'Takes 1 off every hit while you wear it.',
  coop: 'Home for two hens. Bring them grain and they lay an egg every day, and the fields beside them get richer. Wild dogs will come after them.',
  hive: 'Gives you honey every other day, and every field beside it grows one more of whatever you sowed. With a meadow beside it you get one more honey each time.',
  hive_wild: 'Sets down the swarm you caught. You get honey every other day, and every field beside it grows one more of whatever you sowed. With a meadow beside it you get one more honey each time.',
  net_set: 'Catches two fish every night. It needs narrow water, with land on at least two sides.',
  house: 'Turns your hut into a house. You heal fully overnight, wake with 8 more energy, store 32 slots, and can keep fields up to 3 hexes away. Somebody moves in and looks after the farm while you are gone, as long as there is food in the store.',
  feast: 'Every village that trusts you sends people. You get all your hearts and energy back, and up to 8 fighters stay with you for two days. Tell them to follow you or to hold a place, and give them food or gold to keep them longer.',

  // ----------------------------------------------------------------- forge
  pot: 'You need it to cook stew and broth, and to mix salve. It may crack in the fire, less often as your Forging goes up.',
  brick: 'Fires three bricks at a time, for a hearth or a brick furnace. They may crack in the fire, less often as your Forging goes up.',
  smelt: 'Melts two ore into one ingot of iron. You need a furnace, tongs to hold the metal, and wood to burn.',
  iron_tongs: 'Hold hot metal, and never burn through. You need them to forge a sword or iron mail.',
  iron_hammer: 'Hits for 3 and stuns, cuts blocks, digs ore, and never breaks. You need it to build a house and to forge a sword or iron mail.',
  iron_axe: 'Fells two logs at a time and never breaks. It hits for 4, the hardest hit of any weapon.',
  saw: 'Saws a log into four planks instead of two. No axe needed.',
  pickaxe: 'Mines ore three times faster than a hammer, and takes twice the stone out of a cliff. Hits for 3, straight through armour.',
  sword: 'Hits for 3. Guard when someone swings at you and you hit straight back for 3.',
  iron_mail: 'Takes 2 off every hit while you wear it.',

  // ------------------------------------------------------------------ mind
  salve: 'Heals 5 hearts. Put it on whenever you need it. In a fight it goes on by itself when you are badly hurt.',

  // ------------------------------------ found, or sold, and never in a recipe
  berries: 'Restores 1 energy. You can eat them raw.',
  grain: 'Bake it into bread, sow it in a field, or feed it to hens. Raw, it only restores 1 energy.',
  beans: 'Cook them in a stew, or sow them to make tired soil good again. Raw, they only restore 1 energy.',
  pumpkin: 'Restores 3 energy without being cooked. Sow it, or put it in a stew instead of beans.',
  herb: 'Goes into salve, broth and shrines. It can be sown beside trees or water.',
  honey: 'Restores 3 energy. You can eat it raw, or bake it into a cake.',
  egg: 'Restores 1 energy. You can eat it, or bake it into a cake instead of honey.',
  meat: 'Restores 2 energy raw and 4 roasted. You need it for stew.',
  fish: 'Restores 2 energy raw and 4 roasted. It works in a stew instead of meat.',
  branch: 'For fires, handles, and almost everything you make early on.',
  log: 'For planks, huts, palisades and boats. It also burns for a whole day.',
  reed: 'Twist it into cord, or weave it into a basket.',
  stone: 'For tools, and for cutting into blocks. Keep one in your pack to sharpen a knife.',
  flint: 'You need it to light a fire. It also makes spear points and whetstones.',
  clay: 'Fire it into pots and bricks.',
  bone: 'For a knife, a fishing rod or a broth.',
  hide: 'For a tent, boots, armour and shields. You can only take one off an animal if you have a knife.',
  ore: 'Smelt two of these into one iron ingot.',
  cord: 'Ties things together. Most tools and gear need some, and one length makes a snare.',
  plank: 'For ladders, shields, boats, watchtowers and houses.',
  block: 'For furnaces, walls, shrines and houses.',
  ingot: 'For every iron tool, the sword, iron mail and the cart.',
  axe_head: 'Tie it to a branch and you have your axe back.',
  lime: 'Work it into a stone wall, a stone furnace, a shrine or a house, and it takes twice as much to break down. Only the masons make it.',
  meal: 'Restores 4 energy.',
  bellows: 'Keep it in your pack and every smelt gives you one more ingot. Only the smiths make it.',
  yew_bow: 'Shoots for 3 at anything 2 to 6 hexes away, then takes a turn to reload. Only the woodcutters make it.',
  cloak: "A wool cloak and hood, dyed your colour. Put it on and it is yours for good: the cold can't hurt you when you sleep outside.",
  dog: 'Follows you, bites in a fight, guards your field if you ask, and wakes you when something comes in the night.',
  hen: 'You need two to fill a coop. They lay an egg a day for a handful of grain. Only the farmers sell them.',
  skep_empty: 'An empty hive woven from reeds, for catching wild bees in.',
  wild_skep: 'A swarm you caught yourself. Set it down by your fields.',
  skep: 'Set it down by your fields for a hive: honey every other day, and one more from every field beside it. A meadow beside it gives you more honey. Only the herbalists sell it.',
  net: 'Set it across narrow water and it catches two fish every night. Only the fishers sell it.',
};

/** Under the clear line, a little of who is making it. Few, and only the good ones. */
export const AND = {
  boat: 'I can carry it, and it can carry me.',
  tent: 'A home I can roll up and take with me.',
  broth: "It tastes awful, but I don't know what else would keep me awake.",
  cake: "I've been thinking about cake for days.",
  feast: "I'm going to have to borrow plates.",
  sword: "This is the hardest thing I've ever tried to make.",
};

/** The three tools you have to work out, or be taught: what you are thinking, and plainly what it gets you. */
export const WAYS_SAY = {
  axe: { line: "I think it's all about how you tie it. If the stone can't move, it should hold.", opens: 'Fell trees for logs. That gets you planks, a hut, ladders and a boat.' },
  hammer: { line: "It needs a flat face and a really tight binding, or I'll just hurt my hand.", opens: 'Cut blocks, quarry cliffs and dig ore. That gets you a furnace with no bricks, and stone walls.' },
  knife: { line: "If I rub a bone on a flat stone for long enough, it has to get sharp eventually.", opens: 'Take whole hides from animals. That gets you a tent, boots, armour and a spear.' },
};

/** The first dish of a day: its name on the badge, and what you say as you eat it. */
export const DISH_SAY = {
  bread: { name: 'Bread for the road', line: 'I could walk all day on this.', does: 'you walk a third further all day' },
  stew: { name: 'A full belly', line: 'I feel so much better with that stew in me.', does: 'you get 3 more hearts for the day, and heal 3' },
  cake: { name: 'A sweet start', line: "I had cake for breakfast. I'm going to get so much done today.", does: 'you get four jobs done in the time of three' },
  broth: { name: 'Wide awake', line: "That was horrible, but I'm wide awake now.", does: 'you can stay up all night without getting tired' },
};

export const CROP_CLEAR = {
  grain: 'For bread, cakes and hens. Wears the soil out by one each time.',
  beans: 'For stew. Makes the soil one better each time.',
  pumpkin: 'Big, and filling without cooking. Wears the soil out by one, and boars come for them.',
  herb: 'For salve, broth and a shrine. Only grows beside trees or water.',
};

/** Said now and then, to somebody struggling with something that has an answer (thoughts.js). */
export const TIPS = {
  legs_both: { when: 'After a long day on foot, with no staff and no boots', say: 'My legs ache. A good walking stick would help, and so would some decent boots.' },
  legs_boots: { when: 'The same, with a staff but no boots', say: "I've walked such a long way today, and my feet are killing me. I need a pair of boots." },
  legs_staff: { when: 'The same, with boots but no staff', say: "I've been on my feet all day. I should make myself a walking stick." },
  armour: { when: 'Badly hurt in a second fight with nothing on but a shirt', say: 'I keep getting hurt. I should be wearing something thicker than this shirt.' },
  cloak: { when: 'After a second night of cold, if a village sells cloaks', say: 'I was freezing again last night. I think one of the villages sells warm cloaks.' },
  door: { when: 'Robbed twice, with no hut', say: "That's twice now someone's gone through my things while I was asleep. I need a door I can shut." },
  axes: { when: 'A third broken axe', say: "That's three axes I've broken. Maybe the woodcutters could show me what I'm doing wrong." },
  raw: { when: 'Eating raw meat or fish for the third time', say: 'I have to stop eating this raw. I would get twice as much out of it if I made a fire.' },
  snare: { when: 'Something in a snare, not far off', say: "I think there's something in my snare." },
  blunt: { when: 'A blunt knife, and no stone in the pack', say: "My knife's blunt again. I need to start carrying a stone around with me." },
};
