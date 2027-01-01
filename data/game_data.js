// game_data.js — Across the River
// Every item, recipe, skill level and village in the game.
//
// DESIGN LAWS (docs/next/design.md; held by tests/laws.test.mjs):
//   - Every thing opens something. If two items did the same job, one was cut.
//   - No two routes are the same. Two ways to one end differ in cost, place,
//     risk, or what else they give.
//   - Every gate has two keys, and at least two skills lead into every other.
//   - Every structure is better in one place than another.
//   - Nothing can be bought, worked and sold back at a profit in the villages.
//   - Food is never "used". Carry it and it feeds you as you work.
//
// `tools` entries: an item id, or an array meaning any one of them. A tool that
//   is a structure means "stand next to one", or at a village that has one.
// `needs` entries: 'skill:<skill>:<level>', 'way:<id>', 'green' (the green-wood
//   shortcut) or 'built:<item>'; nested arrays are any-of.
// `way`: the tool-way you must know to make it (WAYS below).
// `kind`: raw | material | food | tool | gear | structure.

const I = (id, name, kind, extra = {}) => ({
  id, name, kind, stack: kind === 'tool' || kind === 'gear' ? 1 : 30,
  icon: `icons/${extra.iconId || id}.svg`, ...extra,
});

/**
 * `weapon`: how a thing fights (src/game/fight.js). They differ in kind, not size.
 *   dmg      what a plain blow takes
 *   open     what it takes from a foe that has just missed (dmg + 1 if not said)
 *   reach    hexes away it strikes (1 if not said)
 *   push     drives the foe back a hex
 *   stun     knocks the foe's next act out of it
 *   pierce   takes no notice of armour
 *   ranged   [nearest, farthest]: shot, not swung
 *   reload   beats before it can be used again
 *   brace    what a foe takes that steps in reach while you guard
 *   riposte  what a foe takes whose blow you guard
 *   wears    each blow may break it, as each stroke of work may
 */
export const ITEMS = {
  // ------------------------------------------------------------------ raw
  berries: I('berries', 'Berries', 'raw', { food: 1, desc: 'Wild berries. I could probably live on these for a while...' }),
  grain:   I('grain', 'Grain', 'raw', { food: 1, stack: 40, seed: 'grain', desc: 'Bread, seed for a field, and what hens live on.' }),
  beans:   I('beans', 'Beans', 'raw', { food: 1, stack: 40, seed: 'beans', desc: 'Good in a pot. Where they grow, the ground is better for it.' }),
  pumpkin: I('pumpkin', 'Pumpkin', 'raw', { food: 3, stack: 5, seed: 'pumpkin', desc: 'Heavy, and it keeps for ever. I could eat this without a fire.' }),
  herb:    I('herb', 'Herb', 'raw', { stack: 20, seed: 'herb', desc: 'A healing herb. It grows in the shade, or near water.' }),
  honey:   I('honey', 'Honey', 'raw', { food: 3, stack: 20, desc: 'Wild honey. I could eat it all now...' }),
  egg:     I('egg', 'Egg', 'raw', { food: 1, stack: 12, desc: 'Still warm.' }),
  meat:    I('meat', 'Raw Meat', 'raw', { food: 2, stack: 20, desc: 'Raw meat. I should probably cook this...' }),
  fish:    I('fish', 'Fish', 'raw', { food: 2, stack: 20, desc: 'A fresh fish. It would be better cooked...' }),
  branch:  I('branch', 'Branch', 'raw', { desc: 'A dry branch. I could probably start a fire with a few of these...' }),
  log:     I('log', 'Log', 'raw', { stack: 20, desc: 'Wood. I could do anything with this!' }),
  reed:    I('reed', 'Reed', 'raw', { desc: 'Reeds. I could probably twist these into cord...' }),
  stone:   I('stone', 'Stone', 'raw', { desc: 'A good throwing size.' }),
  flint:   I('flint', 'Flint', 'raw', { stack: 20, desc: 'A sharp flintstone. With this and dry wood, I can have a fire anywhere.' }),
  clay:    I('clay', 'Clay', 'raw', { desc: 'River clay. I could probably shape a pot out of this...' }),
  bone:    I('bone', 'Bone', 'raw', { stack: 20, desc: 'A long bone, picked clean. It would hold an edge, or make a hook.' }),
  hide:    I('hide', 'Hide', 'raw', { stack: 20, desc: 'A tough hide. It takes a knife to get one off whole.' }),
  ore:     I('ore', 'Ore', 'raw', { stack: 20, desc: 'Iron ore. It wants a furnace, and something to hold it with.' }),

  // ------------------------------------------------------------ materials
  cord:    I('cord', 'Cord', 'material', { desc: 'Cord. I could probably set a snare with this...' }),
  plank:   I('plank', 'Plank', 'material', { desc: 'Good straight planks.' }),
  block:   I('block', 'Stone Block', 'material', { iconId: 'stone_block', desc: 'Dressed stone. It stands where you put it.' }),
  brick:   I('brick', 'Brick', 'material', { desc: 'Fired clay. It holds the heat.' }),
  ingot:   I('ingot', 'Ingot', 'material', { stack: 20, desc: 'Iron. It took everything I know to get this.' }),
  axe_head: I('axe_head', 'Axe Head', 'material', { stack: 5, desc: 'The head is the hard part. Tied to a branch, it is an axe again.' }),
  lime:    I('lime', 'Lime', 'material', { stack: 20, only: 'masons', desc: 'The masons burn it. A wall laid in lime stands twice as long.' }),

  // ----------------------------------------------------------------- food
  meal:    I('meal', 'Roast', 'food', { food: 4, stack: 20, iconId: 'cooked_meat', desc: 'A hot meal. It smells wonderful.' }),
  bread:   I('bread', 'Bread', 'food', { food: 4, stack: 20, dish: 'bread', desc: 'Light to carry. On a day that starts with bread, I walk further.' }),
  stew:    I('stew', 'Stew', 'food', { food: 7, stack: 10, dish: 'stew', desc: 'It sticks to the ribs. A good thing to have eaten before a fight.' }),
  cake:    I('cake', 'Sweet Cake', 'food', { food: 5, stack: 10, dish: 'cake', desc: 'Grain and something sweet. The work goes quicker after.' }),
  broth:   I('broth', 'Bone Broth', 'food', { food: 3, stack: 10, dish: 'broth', desc: 'Bitter, and it keeps you awake. For a night abroad.' }),
  salve:   I('salve', 'Salve', 'food', { heal: 5, stack: 10, desc: 'For wounds. I will use it when I need it.' }),

  // ---------------------------------------------------------------- tools
  bone_knife:  I('bone_knife', 'Bone Knife', 'tool', { slot: 'hand', weapon: { dmg: 1, open: 5, wears: true }, desc: 'Bone, ground thin and bound to a handle. It will take a hide off whole.' }),
  stone_axe:    I('stone_axe', 'Stone Axe', 'tool', { slot: 'hand', weapon: { dmg: 3, wears: true }, desc: 'A stone axe. It will bring down a tree, if it holds.' }),
  stone_hammer: I('stone_hammer', 'Stone Hammer', 'tool', { slot: 'hand', weapon: { dmg: 2, stun: true, wears: true }, desc: 'A stone hammer. I could probably square a block with this...' }),
  fishing_rod:  I('fishing_rod', 'Fishing Rod', 'tool', { desc: 'I should find a good fishing spot.' }),
  pot:          I('pot', 'Clay Pot', 'tool', { desc: 'For stew, broth and salve.' }),
  wood_tongs:   I('wood_tongs', 'Green-wood Tongs', 'tool', { iconId: 'bone_tongs', desc: 'Green wood does not burn at once. Good for a few heats.' }),
  iron_tongs:   I('iron_tongs', 'Iron Tongs', 'tool', { iconId: 'tongs', desc: 'They will not burn. It took tongs to make them.' }),
  iron_hammer:  I('iron_hammer', 'Iron Hammer', 'tool', { slot: 'hand', iconId: 'hammer', weapon: { dmg: 3, stun: true }, desc: 'A forged hammer. With this I could raise a proper house.' }),
  iron_axe:     I('iron_axe', 'Iron Axe', 'tool', { slot: 'hand', iconId: 'axe', weapon: { dmg: 4 }, desc: 'It does not break. Two logs where there was one.' }),
  pickaxe:      I('pickaxe', 'Pickaxe', 'tool', { slot: 'hand', weapon: { dmg: 3, pierce: true }, desc: 'It goes through rock, and mail.' }),
  saw:          I('saw', 'Iron Saw', 'tool', { desc: 'Four planks out of a log instead of two.' }),
  bellows:      I('bellows', 'Bellows', 'tool', { only: 'smiths', desc: 'Only the smiths make these. The iron runs better for it.' }),
  boat:         I('boat', 'Boat', 'tool', { desc: 'I can carry it, and it can carry me.' }),

  // ----------------------------------------------------------------- gear
  basket:     I('basket', 'Basket', 'gear', { slot: 'pack', slots: 6, desc: 'A woven basket. I can carry more now.' }),
  cart:       I('cart', 'Cart', 'gear', { slot: 'pack', slots: 14, desc: 'It carries half a house, and rolls well on a road.' }),
  staff:      I('staff', 'Staff', 'gear', { slot: 'hand', moveBonus: 2, iconId: 'staff', weapon: { dmg: 1, push: true }, desc: 'A good stick. It helps on the road, and keeps things at a distance.' }),
  spear:      I('spear', 'Spear', 'gear', { slot: 'hand', weapon: { dmg: 2, reach: 2, brace: 3 }, desc: 'Longer than their arms.' }),
  bow:        I('bow', 'Bow', 'gear', { slot: 'hand', weapon: { dmg: 2, ranged: [2, 4], reload: 1 }, desc: 'For what will not let me come near.' }),
  yew_bow:    I('yew_bow', 'Yew Bow', 'gear', { slot: 'hand', only: 'woodcutters', iconId: 'yew_bow', weapon: { dmg: 3, ranged: [2, 6], reload: 1 }, desc: 'The woodcutters season the yew for years. There is no bow like it.' }),
  sword:      I('sword', 'Sword', 'gear', { slot: 'hand', weapon: { dmg: 3, riposte: 3 }, desc: 'It answers.' }),
  shield:     I('shield', 'Wooden Shield', 'gear', { slot: 'offhand', guard: true, desc: 'Behind this, one blow in a beat is no blow at all.' }),
  hide_armor: I('hide_armor', 'Hide Armour', 'gear', { slot: 'body', armor: 1, desc: 'Stiff, and it smells. Every blow lands softer.' }),
  iron_mail:  I('iron_mail', 'Iron Mail', 'gear', { slot: 'body', armor: 2, desc: 'Heavy, and worth it.' }),
  boots:      I('boots', 'Hide Boots', 'gear', { slot: 'feet', moveBonus: 2, sure: true, desc: 'Good stitching. I can take a steeper step in these.' }),
  cloak:      I('cloak', 'Hooded Cloak', 'gear', { don: true, desc: 'A wool cloak and hood, dyed your colour. Put it on and it is yours for good. It keeps off the night chill.' }),
  whetstone:  I('whetstone', 'Whetstone', 'gear', { desc: 'An iron edge starts on this. Any edge I have lasts longer for it.' }),
  dog:        I('dog', 'Dog', 'gear', { desc: 'A friend. It hears things before I do.' }),
  tent:       I('tent', 'Hide Tent', 'gear', { placeable: true, iconId: 'tent', desc: 'A home I can roll up and take with me.' }),
  hen:        I('hen', 'Hens', 'gear', { stack: 2, only: 'farmers', desc: 'They want a coop, and grain, and something between them and the dogs.' }),
  skep:       I('skep', 'Bee Skep', 'gear', { only: 'herbalists', desc: 'It hums. I should set it down somewhere with flowers.' }),
  net:        I('net', 'Fishing Net', 'gear', { only: 'fishers', desc: 'Set across narrow water, it fishes while I sleep.' }),

  // ----------------------------------------------------------- structures
  campfire:      I('campfire', 'Campfire', 'structure', { hp: 3, iconId: 'hearth', desc: 'Warmth, a roast, and light. Others can see the light too.' }),
  hearth:        I('hearth', 'Hearth', 'structure', { hp: 8, iconId: 'clay_oven', desc: 'A fire that stays. This is where I wake.' }),
  brick_furnace: I('brick_furnace', 'Brick Furnace', 'structure', { hp: 10, iconId: 'kiln', desc: 'Hot enough for iron, and it still bakes bread.' }),
  stone_furnace: I('stone_furnace', 'Stone Furnace', 'structure', { hp: 22, iconId: 'stone_oven', desc: 'Hot enough for iron. It eats wood, and cooks nothing.' }),
  tent_set:      I('tent_set', 'Tent', 'structure', { hp: 6, iconId: 'tent', home: true, stash: 6, desc: 'Home, for now.' }),
  hut:           I('hut', 'Hut', 'structure', { hp: 14, iconId: 'cabin', home: true, stash: 16, desc: 'A door that shuts. Home.' }),
  house:         I('house', 'House', 'structure', { hp: 30, iconId: 'stone_house', home: true, stash: 32, desc: 'Stone below, timber above, and somebody else at the table.' }),
  field:         I('field', 'Field', 'structure', { hp: 4, desc: 'What I put in the ground, and what the ground gives back.' }),
  coop:          I('coop', 'Coop', 'structure', { hp: 5, iconId: 'coop', desc: 'Hens. They pay for their grain.' }),
  hive:          I('hive', 'Hive', 'structure', { hp: 4, iconId: 'skep', desc: 'Everything nearby flowers better.' }),
  net_set:       I('net_set', 'Net', 'structure', { hp: 3, iconId: 'net', desc: 'It fishes while I sleep.' }),
  palisade:      I('palisade', 'Palisade', 'structure', { hp: 9, iconId: 'wood_fence', wall: true, desc: 'Nothing on legs comes through this without an axe.' }),
  stone_wall:    I('stone_wall', 'Stone Wall', 'structure', { hp: 20, wall: true, stand: true, desc: 'I can stand on it. They cannot.' }),
  watchtower:    I('watchtower', 'Watchtower', 'structure', { hp: 12, desc: 'I see them light their fires the day before.' }),
  shrine:        I('shrine', 'Shrine', 'structure', { hp: 16, desc: 'A quiet place. They will not come near it.' }),
  ladder:        I('ladder', 'Ladder', 'structure', { desc: 'Up.' }),
  bridge:        I('bridge', 'Bridge', 'structure', { desc: 'Across. It works both ways.' }),
};

/** What the first dish you eat in a day does for that day. */
export const DISHES = {
  bread: { name: 'Bread for the road', walk: 1 / 3, line: 'Bread in the morning. I could walk all day on this.' },
  stew:  { name: 'A full belly', hp: 3, heal: 3, line: 'That stew has put some iron in me.' },
  cake:  { name: 'A sweet start', work: 1 / 3, line: 'The work will go quicker today.' },
  broth: { name: 'Wide awake', awake: true, line: 'Bitter. I will not want my bed tonight.' },
};

/** Coin for one, before a village has its say (economy.js). Worked out from the labour in it. */
export const ITEM_BASE_PRICES = {
  berries: 1, grain: 1, beans: 3, pumpkin: 4, herb: 3, honey: 5, egg: 2, meat: 3, fish: 3,
  branch: 1, log: 5, reed: 1, stone: 1, flint: 2, clay: 1, bone: 2, hide: 4, ore: 7,
  cord: 1, plank: 3, block: 3, brick: 1, ingot: 20, lime: 6, axe_head: 5,
  meal: 5, bread: 3, stew: 9, cake: 7, broth: 7, salve: 9,
  bone_knife: 7, stone_axe: 9, stone_hammer: 8, fishing_rod: 6, pot: 6,
  wood_tongs: 6, iron_tongs: 28, iron_hammer: 30, iron_axe: 32, pickaxe: 52, saw: 32, bellows: 40, boat: 42,
  basket: 10, cart: 60, staff: 5, spear: 9, bow: 14, yew_bow: 58, sword: 80, shield: 18,
  hide_armor: 24, iron_mail: 110, boots: 14, cloak: 18, whetstone: 9, dog: 40, tent: 26,
  hen: 10, skep: 20, net: 16,
};

/** How much a structure takes before raiders tear it down. */
export const STRUCTURE_HP = Object.fromEntries(
  Object.values(ITEMS).filter(i => i.kind === 'structure' && i.hp).map(i => [i.id, i.hp]));

/** Stations, by what they can do. */
const FIRE = ['campfire', 'hearth', 'brick_furnace'];
const HEARTH = ['hearth', 'brick_furnace'];
const FURNACE = ['brick_furnace', 'stone_furnace'];
const TONGS = ['iron_tongs', 'wood_tongs'];
const AXE = ['iron_axe', 'stone_axe'];
const HAMMER = ['iron_hammer', 'stone_hammer'];
const DRESSER = ['iron_hammer', 'stone_hammer', 'pickaxe'];

const R = (id, name, skill, level, inputs, output, extra = {}) =>
  ({ id, name, skill, level, inputs, output, xp: extra.xp ?? (level + 1) * 3, ...extra });
const build = { category: 'build' };

export const RECIPES = {
  // ======================================================== WOOD CRAFTING
  cord_reed:    R('cord_reed', 'Twist Cord', 'woodcrafting', 0, { reed: 2 }, { cord: 2 }, { xp: 3 }),
  cord_hide:    R('cord_hide', 'Cut Hide Cord', 'woodcrafting', 0, { hide: 1 }, { cord: 4 }, { xp: 3, tools: ['bone_knife'] }),
  basket:       R('basket', 'Basket', 'woodcrafting', 1, { reed: 5, branch: 2 }, { basket: 1 }),
  fishing_rod:  R('fishing_rod', 'Fishing Rod', 'woodcrafting', 1, { branch: 1, cord: 1, bone: 1 }, { fishing_rod: 1 }, { xp: 5 }),
  staff:        R('staff', 'Staff', 'woodcrafting', 1, { branch: 2, cord: 1 }, { staff: 1 }, { xp: 5 }),
  stone_axe:    R('stone_axe', 'Stone Axe', 'woodcrafting', 0, { stone: 2, branch: 1, cord: 1 }, { stone_axe: 1 }, { xp: 5, way: 'axe' }),
  haft_axe:     R('haft_axe', 'Tie On an Axe Head', 'woodcrafting', 0, { axe_head: 1, branch: 1, cord: 1 }, { stone_axe: 1 }, { xp: 1 }),
  spear:        R('spear', 'Spear', 'woodcrafting', 1, { branch: 2, flint: 1, cord: 1 }, { spear: 1 }, { tools: ['bone_knife'] }),
  split_planks: R('split_planks', 'Split Planks', 'woodcrafting', 2, { log: 1 }, { plank: 2 }, { xp: 4, tools: [AXE] }),
  saw_planks:   R('saw_planks', 'Saw Planks', 'woodcrafting', 1, { log: 1 }, { plank: 4 }, { xp: 4, tools: ['saw'] }),
  palisade:     R('palisade', 'Palisade', 'woodcrafting', 2, { log: 2 }, { palisade: 1 }, { xp: 6, ...build }),
  ladder:       R('ladder', 'Ladder', 'woodcrafting', 3, { plank: 1, cord: 1 }, { ladder: 1 }, { xp: 10, ...build, perRise: { plank: 1 } }),
  bow:          R('bow', 'Bow', 'woodcrafting', 3, { log: 1, cord: 3 }, { bow: 1 }, { tools: [['bone_knife', ...AXE]] }),
  shield:       R('shield', 'Wooden Shield', 'woodcrafting', 3, { plank: 3, hide: 1 }, { shield: 1 }),
  wood_tongs:   R('wood_tongs', 'Green-wood Tongs', 'woodcrafting', 1, { branch: 3, cord: 1 }, { wood_tongs: 1 }, { needs: [['green', 'skill:forging:2']] }),
  boat:         R('boat', 'Boat', 'woodcrafting', 4, { plank: 5, log: 2, cord: 3 }, { boat: 1 }, { xp: 18 }),
  watchtower:   R('watchtower', 'Watchtower', 'woodcrafting', 4, { log: 3, plank: 4, cord: 2 }, { watchtower: 1 }, { xp: 16, ...build }),
  bridge:       R('bridge', 'Bridge', 'woodcrafting', 5, { log: 2 }, { bridge: 1 }, { xp: 25, ...build, perSpan: { plank: 2 } }),
  cart:         R('cart', 'Cart', 'woodcrafting', 5, { plank: 6, log: 2, ingot: 1 }, { cart: 1 }, { xp: 20 }),

  // ======================================================== STONEWORKING
  stone_hammer: R('stone_hammer', 'Stone Hammer', 'stoneworking', 0, { stone: 2, branch: 1, cord: 1 }, { stone_hammer: 1 }, { xp: 5, way: 'hammer' }),
  cut_block:    R('cut_block', 'Dress a Block', 'stoneworking', 1, { stone: 2 }, { block: 1 }, { xp: 3, tools: [DRESSER] }),
  stone_furnace:R('stone_furnace', 'Stone Furnace', 'stoneworking', 2, { block: 6, clay: 2 }, { stone_furnace: 1 }, { xp: 20, ...build }),
  wedge_planks: R('wedge_planks', 'Split Planks with Wedges', 'stoneworking', 2, { log: 1, stone: 1 }, { plank: 2 }, { xp: 4, tools: [HAMMER] }),
  stone_hearth: R('stone_hearth', 'Stone Hearth', 'stoneworking', 2, { block: 5 }, { hearth: 1 }, { xp: 10, ...build }),
  stone_wall:   R('stone_wall', 'Stone Wall', 'stoneworking', 3, { block: 2 }, { stone_wall: 1 }, { xp: 8, ...build }),
  whetstone:    R('whetstone', 'Whetstone', 'stoneworking', 1, { stone: 2, flint: 1 }, { whetstone: 1 }),
  shrine:       R('shrine', 'Shrine', 'stoneworking', 4, { block: 5, herb: 3 }, { shrine: 1 }, { xp: 20, ...build, needs: ['skill:mind:2'] }),
  master_block: R('master_block', 'Dress a Block, Nothing Wasted', 'stoneworking', 5, { stone: 1 }, { block: 1 }, { xp: 2, tools: [DRESSER] }),

  // ======================================================== HOMESTEADING
  campfire:     R('campfire', 'Campfire', 'homesteading', 0, { branch: 3 }, { campfire: 1 }, { xp: 4, ...build, tools: ['flint'] }),
  cook_meat:    R('cook_meat', 'Roast Meat', 'homesteading', 0, { meat: 1 }, { meal: 1 }, { xp: 2, tools: [FIRE] }),
  cook_fish:    R('cook_fish', 'Roast Fish', 'homesteading', 0, { fish: 1 }, { meal: 1 }, { xp: 2, tools: [FIRE] }),
  bone_knife:   R('bone_knife', 'Bone Knife', 'homesteading', 0, { bone: 1, branch: 1 }, { bone_knife: 1 }, { xp: 5, way: 'knife', tools: [['stone', 'whetstone']] }),
  field:        R('field', 'Sow a Field', 'homesteading', 1, {}, { field: 1 }, { xp: 6, ...build, seed: 2 }),
  tent:         R('tent', 'Hide Tent', 'homesteading', 1, { hide: 4, branch: 4, cord: 2 }, { tent: 1 }, { xp: 10, tools: ['bone_knife'] }),
  hut:          R('hut', 'Hut', 'homesteading', 2, { log: 5, reed: 4, cord: 2 }, { hut: 1 }, { xp: 16, ...build, tools: [AXE] }),
  hearth:       R('hearth', 'Brick Hearth', 'homesteading', 2, { brick: 6, branch: 2 }, { hearth: 1 }, { xp: 10, ...build }),
  bread:        R('bread', 'Bake Bread', 'homesteading', 2, { grain: 3 }, { bread: 2 }, { xp: 4, tools: [HEARTH] }),
  stew:         R('stew', 'Stew', 'homesteading', 2, { meat: 1, beans: 1 }, { stew: 1 }, { xp: 6, tools: ['pot', FIRE], swaps: { meat: ['fish'], beans: ['pumpkin'] } }),
  boots:        R('boots', 'Hide Boots', 'homesteading', 2, { hide: 2, cord: 1 }, { boots: 1 }, { tools: ['bone_knife'] }),
  brick_furnace:R('brick_furnace', 'Brick Furnace', 'homesteading', 3, { brick: 8, clay: 2 }, { brick_furnace: 1 }, { xp: 18, ...build, on: 'hearth', needs: ['skill:forging:1'] }),
  cake:         R('cake', 'Sweet Cake', 'homesteading', 3, { grain: 2, honey: 1 }, { cake: 2 }, { xp: 6, tools: [HEARTH], swaps: { honey: ['egg'] } }),
  broth:        R('broth', 'Bone Broth', 'homesteading', 3, { herb: 1, bone: 1 }, { broth: 1 }, { xp: 5, tools: ['pot', FIRE] }),
  hide_armor:   R('hide_armor', 'Hide Armour', 'homesteading', 3, { hide: 4, cord: 2 }, { hide_armor: 1 }, { tools: ['bone_knife'] }),
  coop:         R('coop', 'Coop', 'homesteading', 2, { hen: 2, branch: 6, cord: 2 }, { coop: 1 }, { xp: 12, ...build }),
  hive:         R('hive', 'Set the Hive', 'homesteading', 2, { skep: 1 }, { hive: 1 }, { xp: 10, ...build }),
  net_set:      R('net_set', 'Set the Net', 'homesteading', 1, { net: 1, branch: 2 }, { net_set: 1 }, { xp: 8, ...build }),
  house:        R('house', 'House', 'homesteading', 4, { block: 6, plank: 6, cord: 2 }, { house: 1 }, { xp: 40, ...build, on: 'hut', tools: ['iron_hammer'], needs: ['skill:stoneworking:3'] }),
  feast:        R('feast', 'Lay a Feast', 'homesteading', 5, { bread: 3, stew: 3, cake: 2 }, {}, { xp: 20, tools: [['house', 'hut']], effect: 'feast' }),

  // ============================================================= FORGING
  pot:          R('pot', 'Clay Pot', 'forging', 0, { clay: 3 }, { pot: 1 }, { xp: 5, tools: [FIRE], cracks: true }),
  brick:        R('brick', 'Fire Bricks', 'forging', 1, { clay: 3 }, { brick: 3 }, { xp: 4, tools: [FIRE], cracks: true }),
  smelt:        R('smelt', 'Smelt Iron', 'forging', 0, { ore: 2 }, { ingot: 1 }, { xp: 9, fuel: 1, tools: [FURNACE, TONGS], needs: [['skill:forging:2', 'green']] }),
  iron_tongs:   R('iron_tongs', 'Iron Tongs', 'forging', 2, { ingot: 1 }, { iron_tongs: 1 }, { tools: [FURNACE, TONGS, HAMMER] }),
  iron_hammer:  R('iron_hammer', 'Iron Hammer', 'forging', 2, { ingot: 1, branch: 1 }, { iron_hammer: 1 }, { tools: [FURNACE, TONGS, HAMMER] }),
  iron_axe:     R('iron_axe', 'Iron Axe', 'forging', 3, { ingot: 1, plank: 1 }, { iron_axe: 1 }, { tools: [FURNACE, TONGS, HAMMER, 'whetstone'] }),
  saw:          R('saw', 'Iron Saw', 'forging', 3, { ingot: 1, plank: 1 }, { saw: 1 }, { tools: [FURNACE, TONGS, HAMMER] }),
  pickaxe:      R('pickaxe', 'Pickaxe', 'forging', 3, { ingot: 2, branch: 1 }, { pickaxe: 1 }, { tools: [FURNACE, TONGS, HAMMER] }),
  sword:        R('sword', 'Sword', 'forging', 4, { ingot: 3, hide: 1 }, { sword: 1 }, { xp: 20, tools: [FURNACE, 'iron_tongs', 'iron_hammer', 'whetstone'] }),
  iron_mail:    R('iron_mail', 'Iron Mail', 'forging', 4, { ingot: 4, hide: 2 }, { iron_mail: 1 }, { xp: 22, tools: [FURNACE, 'iron_tongs', 'iron_hammer'] }),

  // ================================================================ MIND
  salve:        R('salve', 'Mix Salve', 'mind', 2, { herb: 2 }, { salve: 1 }, { xp: 0, tools: ['pot', FIRE] }),
};

/** The tool-ways: how to make an axe, a hammer, a knife (src/game/ways.js). */
export const WAYS = {
  axe:    { id: 'axe', name: 'the axe', makes: 'stone_axe', icon: 'icons/stone_axe.svg',
    line: 'Stone bound to wood. The weight has to sit just so...',
    opens: 'Trees come down. Planks, a hut, a ladder, a boat.' },
  hammer: { id: 'hammer', name: 'the hammer', makes: 'stone_hammer', icon: 'icons/stone_hammer.svg',
    line: 'A flat face, a tight binding, and a rock splits where I tell it...',
    opens: 'Rock comes apart. Blocks, a furnace, walls, a slow way to ore.' },
  knife:  { id: 'knife', name: 'the knife', makes: 'bone_knife', icon: 'icons/bone_knife.svg',
    line: 'Rubbed long enough on a flat stone, a bone takes an edge...',
    opens: 'Hides come off whole. A tent, boots, armour, a spear.' },
};

/** One line per level: what reaching it opens up. */
export const SKILL_INFO = {
  woodcrafting: {
    name: 'Wood Crafting',
    0: ['Gather branches and reeds. Twist cord, and set a snare with it.'],
    1: ['Basket, fishing rod, staff. A spear, with a knife.'],
    2: ['Split planks with an axe. Palisades. Prop an old mine.'],
    3: ['Ladders, for a cliff up to three high.', 'Bow and shield. Green-wood tongs, if you know your hearth.'],
    4: ['A boat. A watchtower.', 'Ladders up to five high.'],
    5: ['A bridge over the river. A cart.', 'A ladder up anything.'],
  },
  stoneworking: {
    name: 'Stoneworking',
    0: ['Gather stone and flint.'],
    1: ['A whetstone: an iron edge wants one.', 'Dress stone into blocks, with a hammer.'],
    2: ['The Stone Furnace, and a hearth of blocks.', 'Split planks with wedges, without an axe.'],
    3: ['Stone walls.', 'Mend the old bridge. The footings of a house.'],
    4: ['A shrine, with a quiet mind.'],
    5: ['A block from every stone.'],
  },
  homesteading: {
    name: 'Homesteading',
    0: ['Light a fire anywhere. Roast meat and fish.', 'A bone knife, once you know the way of it.'],
    1: ['Read the Land: your Mind now sees what the ground is hiding.', 'Sow a field near home. A tent, with a knife.'],
    2: ['A hut. A brick hearth: bread, and stew in a pot.', 'Boots. Keep hens, if you find them, and bees.', 'With Mind 2: crack rock with fire.'],
    3: ['Turn the hearth into a Brick Furnace.', 'Sweet cake, bone broth, hide armour.'],
    4: ['Make the hut a house, and someone comes to live there.'],
    5: ['A feast, for every village that knows you.'],
  },
  forging: {
    name: 'Forging',
    0: ['Dig clay. Fire a pot, if it does not crack.'],
    1: ['Bricks.'],
    2: ['Smelt iron. Iron tongs, iron hammer.'],
    3: ['Saw and pickaxe. An iron axe, with a whetstone to edge it.'],
    4: ['Mail. A sword, with a whetstone.'],
    5: ['One ingot more from every smelt.'],
  },
  mind: {
    name: 'Mind',
    0: ['Stand still, and look around you.'],
    1: ['An insight: work out one tool for yourself.'],
    2: ['A second insight.', 'Salve. A wild dog may trust you.'],
    3: ['A third insight.', 'Read the Rock: ore shows itself.'],
    4: ['You see a good deal further from a height.'],
    5: ['Nothing comes up on you: you wake at a footstep, and you know of a raid the day before.'],
  },
};

/** Different things made in a skill before it will go past a level: [to reach 1, 2, 3, 4, 5]. */
export const WORKS_FOR = [0, 2, 3, 5, 6];

/** The four crops. `sheet` draws it; `days` to ripen; `soil` what it does to the ground. */
export const CROPS = {
  grain:   { id: 'grain', name: 'Grain', item: 'grain', days: 2, soil: -1, base: 3, desc: 'Bread, cakes, hens. It takes something out of the ground.' },
  beans:   { id: 'beans', name: 'Beans', item: 'beans', days: 2, soil: 1, base: 2, desc: 'For stew. They put back what grain takes.' },
  pumpkin: { id: 'pumpkin', name: 'Pumpkins', item: 'pumpkin', days: 3, soil: -1, base: 1, lure: 2, desc: 'Big, and they keep. Boar will come a long way for them.' },
  herb:    { id: 'herb', name: 'Herbs', item: 'herb', days: 2, soil: 0, base: 2, shade: true, desc: 'Only beside trees or water.' },
};

/**
 * The villages. Each teaches, hires out, keeps something you can use on the
 * spot, and has one thing found nowhere else (`only`).
 */
export const VILLAGE_KINDS = {
  farmers:     { name: 'Farmers', sells: ['grain', 'beans', 'pumpkin', 'bread', 'cloak', 'hen'], only: 'hen',
    amenities: ['hearth', 'pot'], hires: { cart: 4 }, teaches: null, spot: 'the bread oven' },
  woodcutters: { name: 'Woodcutters', sells: ['log', 'plank', 'cord', 'staff', 'stone_axe', 'shield', 'yew_bow'], only: 'yew_bow',
    amenities: ['saw', 'stone_axe'], hires: { iron_axe: 5 }, teaches: 'axe', spot: 'the saw pit' },
  masons:      { name: 'Masons', sells: ['stone', 'block', 'clay', 'brick', 'stone_hammer', 'lime'], only: 'lime',
    amenities: ['stone_hammer'], hires: { pickaxe: 6, whetstone: 2 }, teaches: 'hammer', spot: 'the yard' },
  fishers:     { name: 'Fishers', sells: ['fish', 'reed', 'cord', 'fishing_rod', 'boat', 'net'], only: 'net',
    amenities: ['campfire'], hires: { boat: 6 }, teaches: 'knife', ferry: 3, spot: 'the ferry' },
  herbalists:  { name: 'Herbalists', sells: ['herb', 'salve', 'honey', 'bone_knife', 'cloak', 'skep'], only: 'skep',
    amenities: ['campfire', 'pot'], hires: { pot: 1 }, teaches: 'knife', heals: 4, spot: 'the still' },
  smiths:      { name: 'Smiths', sells: ['ore', 'ingot', 'iron_tongs', 'iron_axe', 'sword', 'bellows'], only: 'bellows',
    amenities: ['stone_furnace', 'iron_tongs', 'whetstone'], hires: { iron_hammer: 4 }, teaches: null, fee: 2, spot: 'the forge' },
};

/** What a master asks to teach a Way, in coin. */
export const LESSON_PRICE = 16;

/**
 * What a village asks of a stranger before it will trust them. `easy` ones need
 * no tool, and the first village you deal with asks one of those.
 */
export const FAVOUR_POOL = [
  { item: 'berries', qty: 6, word: 'berries', easy: true },
  { item: 'branch', qty: 6, word: 'firewood', easy: true },
  { item: 'stone', qty: 6, word: 'stones', easy: true },
  { item: 'reed', qty: 6, word: 'reeds', easy: true },
  { item: 'flint', qty: 2, word: 'flint', easy: true },
  { item: 'clay', qty: 4, word: 'clay', easy: true },
  { item: 'log', qty: 2, word: 'timber' },
  { item: 'fish', qty: 3, word: 'fish' },
  { item: 'meat', qty: 2, word: 'meat' },
  { item: 'hide', qty: 1, word: 'hides' },
];

/**
 * Work in the villages (src/game/jobs.js). One job per village kind; herbalists
 * do not hire. A shift is half a day. Rank is earned by time served, not XP.
 */
export const JOB_XP_CAP = 3;
export const JOB_SHIFT_TURNS = 6;
export const JOB_XP_PER_SHIFT = 5;
export const JOB_RANKS = {
  apprentice: { shifts: 3 },
  journeyman: { shifts: 6, errands: 1 },
};

export const VILLAGE_JOBS = {
  farmers: {
    id: 'bakery', name: 'Bakery', master: 'baker', skill: 'homesteading',
    pay: 5, goods: { bread: 2 }, gift: 'hen', giftQty: 2, shift: 'day',
    errands: {
      1: { bring: { berries: 6 } },
      2: { bring: { grain: 6 } },
      3: { bring: { bread: 4 } },
    },
    thanks: { bread: 2 },
  },
  fishers: {
    id: 'inn', name: 'Inn', master: 'innkeeper', skill: 'homesteading',
    pay: 4, bed: true, gift: 'net', shift: 'evening',
    errands: {
      1: { bring: { fish: 3 }, lend: ['fishing_rod'] },
      2: { bring: { meat: 2 }, lend: ['bow'] },
      3: { bring: { meal: 2 } },
    },
    thanks: { meal: 1 },
  },
  woodcutters: {
    id: 'carpenter', name: "Carpenter's Shop", master: 'carpenter', skill: 'woodcrafting',
    pay: 5, gift: 'saw', shift: 'day',
    errands: {
      1: { bring: { log: 3 }, lend: [['stone_axe', 'iron_axe']] },
      2: { bring: { plank: 4 }, lend: [['stone_axe', 'iron_axe']] },
      3: { bring: { bow: 1 }, lend: ['bone_knife'] },
    },
  },
  masons: {
    id: 'mason', name: "Mason's Yard", master: 'mason', skill: 'stoneworking',
    pay: 5, gift: 'pickaxe', shift: 'day',
    errands: {
      1: { bring: { stone: 6 } },
      2: { bring: { block: 3 }, lend: [['stone_hammer', 'pickaxe']] },
      3: { bring: { block: 6 }, lend: [['stone_hammer', 'pickaxe']] },
    },
  },
  smiths: {
    id: 'smithy', name: 'Smithy', master: 'smith', skill: 'forging',
    pay: 5, gift: 'iron_hammer', shift: 'day',
    errands: {
      1: { bring: { log: 3 }, lend: ['iron_axe'] },
      2: { bring: { stone: 8 }, lend: ['pickaxe'] },
      3: { bring: { ore: 2 }, lend: ['pickaxe'], needs: 'skill:mind:3' },
    },
  },
};

/**
 * The old places: one of a kind, five of the seven in any world. Each is opened
 * by a different mix, and gives what nothing else does (src/game/places.js).
 */
export const PLACES = {
  old_mine: {
    name: 'The Old Mine',
    seen: 'A mouth in the cliff, and the props rotted through. Somebody used to go in there.',
    ways: [{ skill: 'woodcrafting', level: 2, inputs: { plank: 4, cord: 1 }, word: 'prop it with planks' },
      { skill: 'stoneworking', level: 3, inputs: { block: 4 }, word: 'pillar it with blocks' }],
    done: 'The roof holds. There is iron in the walls, plain as day.',
    gives: { ore: 3 }, vein: 10,
  },
  old_bridge: {
    name: 'The Broken Bridge',
    seen: 'A bridge, once. Both ends of it still stand. The middle is in the river.',
    ways: [{ skill: 'stoneworking', level: 3, inputs: { block: 5 }, word: 'set the middle on piers of stone' },
      { skill: 'woodcrafting', level: 4, inputs: { plank: 6, cord: 2 }, word: 'deck it with planks' }],
    done: 'It holds. The far bank is a walk away, and so am I from them.',
  },
  cold_forge: {
    name: 'The Cold Smithy',
    seen: 'A smithy with no roof and no fire. The furnace is cracked, but it is a furnace.',
    ways: [{ skill: 'forging', level: 1, inputs: { brick: 5, clay: 2 }, word: 'reline it with brick' },
      { skill: 'stoneworking', level: 2, inputs: { block: 4, clay: 2 }, word: 'patch it with blocks' }],
    done: 'It draws. And under the bench, a pair of iron tongs, no worse for the years.',
    gives: { iron_tongs: 1 },
  },
  old_tower: {
    name: 'The Fallen Watchtower',
    seen: 'Somebody watched the river from here. The stair is gone.',
    ways: [{ skill: 'woodcrafting', level: 2, inputs: { log: 2, plank: 2, cord: 1 }, word: 'build the stair again' },
      { skill: 'stoneworking', level: 3, inputs: { block: 5 }, word: 'raise it in stone' }],
    done: 'From up here I can see their fires.',
  },
  standing_stones: {
    name: 'The Standing Stones',
    seen: 'Stones, standing, up where nothing grows. Nobody carried them there for nothing.',
    done: 'I sat until the stones made sense. I know something now that I did not work out myself.',
  },
  lost_garden: {
    name: 'The Lost Garden',
    seen: 'Something orange, growing on that island. That is no wild plant.',
    done: 'Pumpkins, run wild, and bees in the old wall. Somebody kept this once.',
    gives: { pumpkin: 4, honey: 3 },
  },
  bear_cave: {
    name: "The Bear's Cave",
    seen: 'A dry cave, and tracks in front of it as wide as my two hands.',
    done: 'It is dry, and deep, and mine. I could live here.',
  },
};
