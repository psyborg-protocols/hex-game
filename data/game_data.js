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

// What a thing says about itself is all in words.js, in two voices.

import { CLEAR, WAYS_SAY, DISH_SAY, CROP_CLEAR } from './words.js';

const I = (id, name, kind, extra = {}) => ({
  id, name, kind, stack: kind === 'tool' || kind === 'gear' ? 1 : 30,
  icon: `icons/${extra.iconId || id}.svg`, desc: CLEAR[id] || '', ...extra,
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
  berries: I('berries', 'Berries', 'raw', { food: 1 }),
  grain:   I('grain', 'Grain', 'raw', { food: 1, stack: 40, seed: 'grain' }),
  beans:   I('beans', 'Beans', 'raw', { food: 1, stack: 40, seed: 'beans' }),
  pumpkin: I('pumpkin', 'Pumpkin', 'raw', { food: 3, stack: 5, seed: 'pumpkin' }),
  herb:    I('herb', 'Herb', 'raw', { stack: 20, seed: 'herb' }),
  honey:   I('honey', 'Honey', 'raw', { food: 3, stack: 20 }),
  egg:     I('egg', 'Egg', 'raw', { food: 1, stack: 12 }),
  meat:    I('meat', 'Raw Meat', 'raw', { food: 2, stack: 20 }),
  fish:    I('fish', 'Fish', 'raw', { food: 2, stack: 20 }),
  branch:  I('branch', 'Branch', 'raw'),
  log:     I('log', 'Log', 'raw', { stack: 20 }),
  reed:    I('reed', 'Reed', 'raw'),
  stone:   I('stone', 'Stone', 'raw'),
  flint:   I('flint', 'Flint', 'raw', { stack: 20 }),
  clay:    I('clay', 'Clay', 'raw'),
  bone:    I('bone', 'Bone', 'raw', { stack: 20 }),
  hide:    I('hide', 'Hide', 'raw', { stack: 20 }),
  ore:     I('ore', 'Ore', 'raw', { stack: 20 }),

  // ------------------------------------------------------------ materials
  cord:    I('cord', 'Cord', 'material'),
  plank:   I('plank', 'Plank', 'material'),
  block:   I('block', 'Stone Block', 'material', { iconId: 'stone_block' }),
  brick:   I('brick', 'Brick', 'material'),
  ingot:   I('ingot', 'Ingot', 'material', { stack: 20 }),
  axe_head: I('axe_head', 'Axe Head', 'material', { stack: 5 }),
  lime:    I('lime', 'Lime', 'material', { stack: 20, only: 'masons' }),

  // ----------------------------------------------------------------- food
  meal:    I('meal', 'Roast', 'food', { food: 4, stack: 20, iconId: 'cooked_meat' }),
  bread:   I('bread', 'Bread', 'food', { food: 4, stack: 20, dish: 'bread' }),
  stew:    I('stew', 'Stew', 'food', { food: 7, stack: 10, dish: 'stew' }),
  cake:    I('cake', 'Sweet Cake', 'food', { food: 5, stack: 10, dish: 'cake' }),
  broth:   I('broth', 'Bone Broth', 'food', { food: 3, stack: 10, dish: 'broth' }),
  salve:   I('salve', 'Salve', 'food', { heal: 5, stack: 10 }),

  // ---------------------------------------------------------------- tools
  bone_knife:  I('bone_knife', 'Bone Knife', 'tool', { slot: 'hand', weapon: { dmg: 1, open: 5, wears: true } }),
  stone_axe:    I('stone_axe', 'Stone Axe', 'tool', { slot: 'hand', weapon: { dmg: 3, wears: true } }),
  stone_hammer: I('stone_hammer', 'Stone Hammer', 'tool', { slot: 'hand', weapon: { dmg: 2, stun: true, wears: true } }),
  fishing_rod:  I('fishing_rod', 'Fishing Rod', 'tool'),
  pot:          I('pot', 'Clay Pot', 'tool'),
  wood_tongs:   I('wood_tongs', 'Green-wood Tongs', 'tool', { iconId: 'bone_tongs' }),
  iron_tongs:   I('iron_tongs', 'Iron Tongs', 'tool', { iconId: 'tongs' }),
  iron_hammer:  I('iron_hammer', 'Iron Hammer', 'tool', { slot: 'hand', iconId: 'hammer', weapon: { dmg: 3, stun: true } }),
  iron_axe:     I('iron_axe', 'Iron Axe', 'tool', { slot: 'hand', iconId: 'axe', weapon: { dmg: 4 } }),
  pickaxe:      I('pickaxe', 'Pickaxe', 'tool', { slot: 'hand', weapon: { dmg: 3, pierce: true } }),
  saw:          I('saw', 'Iron Saw', 'tool'),
  bellows:      I('bellows', 'Bellows', 'tool', { only: 'smiths' }),
  boat:         I('boat', 'Boat', 'tool'),

  // ----------------------------------------------------------------- gear
  basket:     I('basket', 'Basket', 'gear', { slot: 'pack', slots: 6 }),
  cart:       I('cart', 'Cart', 'gear', { slot: 'pack', slots: 14 }),
  staff:      I('staff', 'Staff', 'gear', { slot: 'hand', moveBonus: 2, iconId: 'staff', weapon: { dmg: 1, push: true } }),
  spear:      I('spear', 'Spear', 'gear', { slot: 'hand', weapon: { dmg: 2, reach: 2, brace: 3 } }),
  bow:        I('bow', 'Bow', 'gear', { slot: 'hand', weapon: { dmg: 2, ranged: [2, 4], reload: 1 } }),
  yew_bow:    I('yew_bow', 'Yew Bow', 'gear', { slot: 'hand', only: 'woodcutters', iconId: 'yew_bow', weapon: { dmg: 3, ranged: [2, 6], reload: 1 } }),
  sword:      I('sword', 'Sword', 'gear', { slot: 'hand', weapon: { dmg: 3, riposte: 3 } }),
  shield:     I('shield', 'Wooden Shield', 'gear', { slot: 'offhand', guard: true }),
  hide_armor: I('hide_armor', 'Hide Armour', 'gear', { slot: 'body', armor: 1 }),
  iron_mail:  I('iron_mail', 'Iron Mail', 'gear', { slot: 'body', armor: 2 }),
  boots:      I('boots', 'Hide Boots', 'gear', { slot: 'feet', moveBonus: 2 }),
  cloak:      I('cloak', 'Hooded Cloak', 'gear', { don: true }),
  whetstone:  I('whetstone', 'Whetstone', 'gear'),
  dog:        I('dog', 'Dog', 'gear'),
  tent:       I('tent', 'Hide Tent', 'gear', { placeable: true, iconId: 'tent' }),
  hen:        I('hen', 'Hens', 'gear', { stack: 2, only: 'farmers' }),
  skep:       I('skep', 'Bee Skep', 'gear', { only: 'herbalists' }),
  skep_empty: I('skep_empty', 'Empty Skep', 'gear'),
  wild_skep:  I('wild_skep', 'Skep of Wild Bees', 'gear', { iconId: 'skep_wild' }),
  net:        I('net', 'Fishing Net', 'gear', { only: 'fishers' }),

  // ----------------------------------------------------------- structures
  campfire:      I('campfire', 'Campfire', 'structure', { hp: 3, iconId: 'hearth' }),
  hearth:        I('hearth', 'Hearth', 'structure', { hp: 8, iconId: 'clay_oven' }),
  brick_furnace: I('brick_furnace', 'Brick Furnace', 'structure', { hp: 10, iconId: 'kiln' }),
  stone_furnace: I('stone_furnace', 'Stone Furnace', 'structure', { hp: 22, iconId: 'stone_oven' }),
  tent_set:      I('tent_set', 'Tent', 'structure', { hp: 6, iconId: 'tent', home: true, stash: 6 }),
  cart_set:      I('cart_set', 'Cart', 'structure', { hp: 6, iconId: 'cart', stash: 14 }),
  hut:           I('hut', 'Hut', 'structure', { hp: 14, iconId: 'cabin', home: true, stash: 16 }),
  house:         I('house', 'House', 'structure', { hp: 30, iconId: 'stone_house', home: true, stash: 32 }),
  field:         I('field', 'Field', 'structure', { hp: 4 }),
  coop:          I('coop', 'Coop', 'structure', { hp: 5, iconId: 'coop' }),
  hive:          I('hive', 'Hive', 'structure', { hp: 4, iconId: 'skep' }),
  net_set:       I('net_set', 'Net', 'structure', { hp: 3, iconId: 'net' }),
  palisade:      I('palisade', 'Palisade', 'structure', { hp: 9, iconId: 'wood_fence', wall: true }),
  stone_wall:    I('stone_wall', 'Stone Wall', 'structure', { hp: 20, wall: true, stand: true }),
  watchtower:    I('watchtower', 'Watchtower', 'structure', { hp: 12 }),
  shrine:        I('shrine', 'Shrine', 'structure', { hp: 16 }),
  ladder:        I('ladder', 'Ladder', 'structure'),
  bridge:        I('bridge', 'Bridge', 'structure'),
};

/** What the first dish you eat in a day does for that day. */
export const DISHES = {
  bread: { ...DISH_SAY.bread, walk: 1 / 3 },
  stew:  { ...DISH_SAY.stew, hp: 3, heal: 3 },
  cake:  { ...DISH_SAY.cake, work: 1 / 3 },
  broth: { ...DISH_SAY.broth, awake: true },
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
  hen: 10, skep: 20, net: 16, skep_empty: 5, wild_skep: 12,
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
const CUTTER = ['iron_hammer', 'stone_hammer', 'pickaxe'];

const R = (id, name, skill, level, inputs, output, extra = {}) =>
  ({ id, name, skill, level, inputs, output, xp: extra.xp ?? (level + 1) * 3, ...extra });
const build = { category: 'build' };

export const RECIPES = {
  // ======================================================== WOOD CRAFTING
  cord_reed:    R('cord_reed', 'Twist Cord', 'woodcrafting', 0, { reed: 2 }, { cord: 2 }, { xp: 3 }),
  cord_hide:    R('cord_hide', 'Cut Hide Cord', 'woodcrafting', 0, { hide: 1 }, { cord: 4 }, { xp: 3, tools: ['bone_knife'] }),
  weave_skep:   R('weave_skep', 'Weave a Skep', 'woodcrafting', 1, { reed: 6, cord: 1 }, { skep_empty: 1 }, { xp: 4 }),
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
  cut_block:    R('cut_block', 'Cut a Block', 'stoneworking', 1, { stone: 2 }, { block: 1 }, { xp: 3, tools: [CUTTER] }),
  stone_furnace:R('stone_furnace', 'Stone Furnace', 'stoneworking', 2, { block: 6, clay: 2 }, { stone_furnace: 1 }, { xp: 20, ...build }),
  wedge_planks: R('wedge_planks', 'Split Planks with Wedges', 'stoneworking', 2, { log: 1, stone: 1 }, { plank: 2 }, { xp: 4, tools: [HAMMER] }),
  stone_hearth: R('stone_hearth', 'Stone Hearth', 'stoneworking', 2, { block: 5 }, { hearth: 1 }, { xp: 10, ...build }),
  stone_wall:   R('stone_wall', 'Stone Wall', 'stoneworking', 3, { block: 2 }, { stone_wall: 1 }, { xp: 8, ...build }),
  whetstone:    R('whetstone', 'Whetstone', 'stoneworking', 1, { stone: 2, flint: 1 }, { whetstone: 1 }),
  shrine:       R('shrine', 'Shrine', 'stoneworking', 4, { block: 5, herb: 3 }, { shrine: 1 }, { xp: 20, ...build, needs: ['skill:mind:2'] }),
  master_block: R('master_block', 'Cut a Block, Nothing Wasted', 'stoneworking', 5, { stone: 1 }, { block: 1 }, { xp: 2, tools: [CUTTER] }),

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
  hive_wild:    R('hive_wild', 'Set the Wild Hive', 'homesteading', 2, { wild_skep: 1 }, { hive: 1 }, { xp: 10, ...build }),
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
  axe:    { id: 'axe', name: 'the axe', makes: 'stone_axe', icon: 'icons/stone_axe.svg', ...WAYS_SAY.axe },
  hammer: { id: 'hammer', name: 'the hammer', makes: 'stone_hammer', icon: 'icons/stone_hammer.svg', ...WAYS_SAY.hammer },
  knife:  { id: 'knife', name: 'the knife', makes: 'bone_knife', icon: 'icons/bone_knife.svg', ...WAYS_SAY.knife },
};

/** The five skills. What each level opens is on the tree (skill_tree.js). */
export const SKILL_INFO = {
  woodcrafting: { name: 'Wood Crafting' },
  stoneworking: { name: 'Stoneworking' },
  homesteading: { name: 'Homesteading' },
  forging: { name: 'Forging' },
  mind: { name: 'Mind' },
};

/** Different things made in a skill before it will go past a level: [to reach 1, 2, 3, 4, 5]. */
export const WORKS_FOR = [0, 2, 3, 5, 6];

/** The four crops. `sheet` draws it; `days` to ripen; `soil` what it does to the ground. */
export const CROPS = {
  grain:   { id: 'grain', name: 'Grain', item: 'grain', days: 2, soil: -1, base: 3, desc: CROP_CLEAR.grain },
  beans:   { id: 'beans', name: 'Beans', item: 'beans', days: 2, soil: 1, base: 2, desc: CROP_CLEAR.beans },
  pumpkin: { id: 'pumpkin', name: 'Pumpkins', item: 'pumpkin', days: 3, soil: -1, base: 1, lure: 2, desc: CROP_CLEAR.pumpkin },
  herb:    { id: 'herb', name: 'Herbs', item: 'herb', days: 2, soil: 0, base: 2, shade: true, desc: CROP_CLEAR.herb },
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
    seen: "There's an old mine in the cliff here. The props have rotted through, and half the roof is on the floor.",
    ways: [{ skill: 'woodcrafting', level: 2, inputs: { plank: 4, cord: 1 }, word: 'prop it with planks' },
      { skill: 'stoneworking', level: 3, inputs: { block: 4 }, word: 'hold it up with blocks' }],
    done: "The roof's holding. I can see iron in the walls already.",
    gives: { ore: 3 }, vein: 10,
  },
  old_bridge: {
    name: 'The Broken Bridge',
    seen: "There used to be a bridge here. Both ends are still standing, but the middle's in the river.",
    ways: [{ skill: 'stoneworking', level: 3, inputs: { block: 5 }, word: 'rebuild the middle on stone blocks' },
      { skill: 'woodcrafting', level: 4, inputs: { plank: 6, cord: 2 }, word: 'lay planks across it' }],
    done: "It's holding. I can walk to the other side now, and I suppose they can walk over here.",
  },
  cold_forge: {
    name: 'The Cold Smithy',
    seen: "It's an old smithy with no roof left. The furnace is cracked, but I think I could fix it.",
    ways: [{ skill: 'forging', level: 1, inputs: { brick: 5, clay: 2 }, word: 'line it with new bricks' },
      { skill: 'stoneworking', level: 2, inputs: { block: 4, clay: 2 }, word: 'patch it with blocks' }],
    done: 'It works. I found a pair of iron tongs under the bench, too, and they still look fine.',
    gives: { iron_tongs: 1 },
  },
  old_tower: {
    name: 'The Fallen Watchtower',
    seen: 'This must have been a watchtower. The stairs have all fallen in.',
    ways: [{ skill: 'woodcrafting', level: 2, inputs: { log: 2, plank: 2, cord: 1 }, word: 'build new stairs' },
      { skill: 'stoneworking', level: 3, inputs: { block: 5 }, word: 'rebuild it in stone' }],
    done: 'I can see all of their fires from up here.',
  },
  standing_stones: {
    name: 'The Standing Stones',
    seen: "Someone dragged these stones all the way up here. I'd love to know why.",
    done: 'I sat there until I started to understand the marks. They show you how to make something.',
  },
  lost_garden: {
    name: 'The Lost Garden',
    seen: "There's something orange growing on that island. It looks like someone planted it.",
    done: "There are pumpkins growing everywhere, and bees living in the old wall. This must have been someone's garden.",
    gives: { pumpkin: 4, honey: 3 },
  },
  bear_cave: {
    name: "The Bear's Cave",
    seen: "There's a dry cave here, and there are some very big paw prints outside it.",
    done: "It's dry, it goes a long way back, and the bear's gone. I could live here.",
  },
};
