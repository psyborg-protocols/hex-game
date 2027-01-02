// skill_tree.js — every ability in the game, as a picture on the tree.
//
// Each node is one thing you can do once a skill reaches a level. Most of them are
// recipes, and take their cost, tools and second skill from RECIPES, so the tree can
// never say something the workshop does not. `does` is what it is for (by default
// the recipe's own clear line in words.js) and `how` is where you go and what you
// press. Both are written to be read once, by somebody who has never done it.
//
//   id      also its picture, icons/abilities/<id>.svg, unless it has a recipe or an `icon`
//   needs   another skill it waits on, [[skill, level]], where no recipe says so
//   from    the node that leads to it: a line is drawn between them

import { RECIPES, ITEMS } from './game_data.js';
import { CLEAR } from './words.js';

const N = (id, level, from, how, extra = {}) => ({ id, level, from: [].concat(from || []), how, ...extra });

export const TREE = {
  woodcrafting: [
    N('gather_wood', 0, null, 'Walk onto the ground you want and press the button that appears. Branches lie in any wood or meadow, and reeds grow on low banks beside water. A picked spot fills up again after a day or two.',
      { name: 'Branches and Reeds', icon: 'branch', does: 'Pick up branches and cut reeds. Almost everything you make early on starts with these.' }),
    N('cord_reed', 0, 'gather_wood', 'Open Craft and choose Wood Crafting. You can do it anywhere, and it is worth keeping four or five lengths in the pack.', { name: 'Twist Cord' }),
    N('snare', 0, 'cord_reed', 'Rabbits live in burrows, on grass and in the woods. Stand on the same hex as a burrow and press Set a Snare, then go away for half a day. If you come back to a rabbit in the loop, take it. If the loop is lying on the ground, it got away, and you get the cord back. A burrow stays where it is, and another rabbit moves in after a day.',
      { name: 'Set a Snare', does: 'Catches rabbits while you are somewhere else. A rabbit is meat and a bone, and a hide too if you have a knife.', uses: { cord: 1 } }),
    N('stone_axe', 0, 'cord_reed', "Knowing how to make an axe doesn't come from a level. Choose the axe when something comes clear to you (Mind 1), or have the woodcutters teach you once they trust you. Your first tries may break while you make them."),
    N('basket', 1, 'gather_wood', 'Make it under Craft, then open your pack and put it on your back.'),
    N('fishing_rod', 1, 'cord_reed', 'Carry it and stand beside any water. The bone for the hook comes from any animal.'),
    N('staff', 1, 'gather_wood', 'Hold it in your hand to get the longer walk. In a fight, use it to push an enemy off a ledge or into the river.'),
    N('spear', 1, 'cord_reed', 'Hold it, and press Guard when something lowers its head to charge. You need a knife to shape the shaft.'),
    N('weave_skep', 1, 'basket', 'Weave it, then look for a wild nest in the woods. Catching the swarm is a Homesteading ability.', { name: 'Weave a Skep' }),
    N('saw_planks', 1, null, 'Forge a saw first (Forging 3), or borrow the one at a woodcutters\u2019 village. With a saw this works from Wood Crafting 1.'),
    N('split_planks', 2, 'stone_axe', 'You need a log and an axe. Each stroke can break a stone axe, so split your planks before you go far from home.'),
    N('palisade', 2, 'stone_axe', 'Open Build and pick a hex beside you. It turns to join the walls next to it, and you can turn it yourself before you put it up.'),
    N('prop_mine', 2, 'split_planks', 'If you find an old mine in the side of a cliff, stand at its mouth with the planks and the cord and press the button. You need a hammer or a pickaxe to dig once you are in.',
      { name: 'Prop the Old Mine', does: "Puts new beams in a mine that has fallen in. Then you can dig iron ore there, even if you can't read the rock yet.", uses: { plank: 4, cord: 1 }, also: 'With Stoneworking 3 you can do it with four blocks instead.' }),
    N('mend_tower', 2, 'split_planks', 'If you find a fallen watchtower, stand beside it with the wood and press the button.',
      { name: 'Raise the Fallen Tower', does: 'Builds the stair again in an old watchtower. It works like one of your own: you see a long way, and hear of raids a day early.', uses: { log: 2, plank: 2, cord: 1 }, also: 'With Stoneworking 3 you can do it with five blocks instead.' }),
    N('ladder', 3, 'split_planks', 'Stand at the foot of the cliff, open Build, and choose the top of the cliff. It costs one plank and one length of cord, and another plank for every step up. High places show you the most of the land.'),
    N('bow', 3, 'split_planks', "Hold it and keep your distance: you can't shoot anybody right beside you. Trees stop arrows."),
    N('shield', 3, 'split_planks', "Put it on your other arm, and press Guard on the turn you're about to be hit."),
    N('wood_tongs', 3, 'split_planks', 'Green wood takes a while to catch fire. You learn that by working wood and keeping a hearth, so it needs both. Keep the tongs in your pack and stand by a furnace: they let you smelt at any Forging level.', { needs: [['homesteading', 2]], also: 'Forging 2 teaches you the same trick.' }),
    N('boat', 4, 'ladder', "Make it under Craft and keep it in your pack. Walk into the water and you'll row. You can only get in or out where the bank is no more than one step above the water."),
    N('watchtower', 4, 'ladder', 'Open Build and pick the highest ground you can. It looks after everything within 3 hexes, so put it where your home is in reach.'),
    N('long_ladder', 4, 'ladder', 'Build it the same way as any ladder. It costs another plank for every step.', { name: 'Longer Ladders', does: 'Your ladders reach cliffs up to 5 steps high instead of 3.' }),
    N('bridge', 5, 'boat', 'Stand on the bank, open Build, and choose the water in front of you. It costs two planks for every hex of water, so look for somewhere narrow.'),
    N('cart', 5, 'boat', 'Put it on your back like a basket. To leave it, press Leave the Cart. At the foot of a ladder you will be asked if you want to leave it there.'),
    N('any_ladder', 5, 'long_ladder', 'Build it the same way as any ladder.', { name: 'Up Any Cliff', does: 'Your ladders reach any cliff in the world, the highest summit included. From there you can see nearly everything.' }),
  ],

  stoneworking: [
    N('gather_stone', 0, null, 'Stand on rocky ground or loose stones and press the button. Flint turns up when you look around on stony ground.', { name: 'Stone and Flint', icon: 'stone', does: 'Pick up stones for tools and blocks, and flint for lighting fires.' }),
    N('stone_hammer', 0, 'gather_stone', "Knowing how to make a hammer doesn't come from a level. Choose the hammer when something comes clear to you, or have the masons teach you once they trust you. To get stone out of a cliff, stand at its foot and press Quarry."),
    N('whetstone', 1, 'gather_stone', "Make it once and keep it. If you don't have one, the masons lend theirs and the smiths have one by the forge."),
    N('cut_block', 1, 'stone_hammer', 'You need a hammer or a pickaxe. Blocks are heavy work, so make them near where you want to build.'),
    N('stone_furnace', 2, 'cut_block', 'Build it where the ore is, so you only have to carry the iron home.'),
    N('stone_hearth', 2, 'cut_block', 'Build it in the middle of where you want to live. You can sow fields within 2 hexes of it, even before you have a hut.'),
    N('wedge_planks', 2, 'stone_hammer', 'You need a log, one stone and a hammer. The stone gets used up. This is the way to planks if you never learned the axe.'),
    N('stone_wall', 3, 'cut_block', 'Open Build and pick a hex beside you. It turns to join the walls next to it. Stand on it during a raid, and let them come to you.'),
    N('mend_bridge', 3, 'cut_block', 'If you find a broken bridge on the river, stand at the end of it with the blocks and press the button.',
      { name: 'Mend the Old Bridge', does: 'Puts the middle back in a broken bridge, so you can walk over the river.', uses: { block: 5 }, also: 'With Wood Crafting 4 you can do it with six planks and two cords instead.' }),
    N('shrine', 4, 'stone_wall', 'Put it on high ground near the home you want to protect. It needs Mind 2 as well, because you have to know what makes a place quiet.'),
    N('master_block', 5, 'shrine', 'It replaces the old way of cutting a block. There is nothing to choose.', { name: 'Nothing Wasted', does: 'You get a whole block out of every single stone, instead of one block from two.' }),
  ],

  homesteading: [
    N('campfire', 0, null, 'You need three branches, and a flint to strike a light. Open Build and pick a hex beside you. Press Add Wood to keep it going.'),
    N('cook_meat', 0, 'campfire', 'Stand beside a burning fire and open Craft. Roast what you catch before you need it: you eat on your own as you walk.', { name: 'Roast', does: 'Roasted meat or fish feeds you twice as well as raw.' }),
    N('bone_knife', 0, null, "Knowing how to make a knife doesn't come from a level. Choose the knife when something comes clear to you, or have the herbalists or the fishers teach you once they trust you. Once it is blunt, press Sharpen with a stone in your pack."),
    N('read_land', 1, 'campfire', "There's nothing to press. It works every time you look around a new place, and every level of Mind you gain from now on makes it stronger.", { name: 'Read the Land', does: 'You notice more of what is hidden around you: herbs, flint, clay, wild grain, buried things. Before this, a good look shows you less than half of it.' }),
    N('field', 1, 'read_land', 'Open Build and choose what to sow. Come back once while it grows and weed it, and you get one more. Grain and pumpkins wear the soil out and beans make it good again, so take turns.'),
    N('tent', 1, 'bone_knife', 'Make it under Craft. Then open your pack and use it to pitch it. To move on, empty it, stand beside it and press Roll Up the Tent.'),
    N('net_set', 1, null, 'Buy the net from a fishing village first. Then stand beside narrow water and open Build.'),
    N('hut', 2, 'field', 'Pick somewhere with good soil around it and water close by. Raiders go for homes first, so think about what is between you and the river.'),
    N('hearth', 2, 'campfire', 'Fire some bricks first (Forging 1). It burns whatever wood you give it, so keep a few logs close by.', { name: 'Brick Hearth' }),
    N('bread', 2, 'hearth', 'Stand beside a hearth with the grain and open Craft. Put a loaf in the first food slot and you will eat it for breakfast.'),
    N('stew', 2, 'hearth', 'You need a clay pot and any fire. Meat or fish goes in, with beans or pumpkin. Eat it on a day you expect a fight.'),
    N('boots', 2, 'tent', 'You need a knife to cut the hides. Put them on in your pack.'),
    N('coop', 2, 'field', 'Buy two hens from a farming village first. Build the coop beside your fields, and give them grain when you pass by.'),
    N('hive', 2, 'field', 'Buy a skep of bees from a herbalists\u2019 village, and set it down with as many of your fields touching it as you can.', { name: 'Keep Bees' }),
    N('fire_setting', 2, 'campfire', 'Build a campfire right at the foot of a cliff and let it burn for four hours, or sleep beside it. The rock splits. Then stand where the fire was and press Pull the Cracked Rock.',
      { name: 'Fire-setting', does: 'Heat cracks rock. A fire against a cliff gives you four stones without a hammer, and two ore as well if there is iron in the rock.', needs: [['mind', 2]], uses: { branch: 3 } }),
    N('catch_swarm', 3, 'hive', 'Weave an empty skep first (Wood Crafting 1). Find a wild nest, light a campfire beside it so the smoke makes them slow, and wait for evening, when they are all at home. In the middle of the day half of them are out and you will probably lose the swarm.',
      { name: 'Catch a Swarm', does: 'Takes a wild nest of bees home with you, so you can have a hive without buying one. The nest is gone from the tree afterwards, whether you catch them or not. If they get away, you still have the empty skep.', uses: { skep_empty: 1 } }),
    N('brick_furnace', 3, 'hearth', 'Stand beside your hearth and open Build. It takes the place of the hearth, and you lose nothing.'),
    N('cake', 3, 'bread', 'Stand beside a hearth. Honey comes from wild nests or your own hive, and eggs from hens.'),
    N('broth', 3, 'stew', 'You need a pot and any fire. Save it for a night when you have to be outside, like the last nights before a raid.'),
    N('hide_armor', 3, 'boots', 'You need a knife, and four good hides. A sharp knife gets you there twice as fast as a blunt one.'),
    N('house', 4, 'hut', 'Stand beside your hut and open Build. You need an iron hammer and the stone to build with, which is why this waits on Forging 2 and Stoneworking 3. Leave grain and food in the store for whoever moves in.'),
    N('good_hands', 4, 'field', "There's nothing to press. It counts for every field you harvest from now on.", { name: 'A Full Harvest', icon: 'grain', does: 'Every field you harvest gives you one more.' }),
    N('feast', 5, 'house', 'Stand beside your hut or house with all the food and open Craft. Do it just before a raid, or the day you set out for their camps.'),
  ],

  forging: [
    N('gather_clay', 0, null, 'Stand on a low bank beside water and press Dig Clay. A bed holds six loads or more.', { name: 'River Clay', icon: 'clay', does: 'Dig clay for pots and bricks.' }),
    N('pot', 0, 'gather_clay', 'Stand beside a fire and open Craft. If it cracks you lose the clay, so dig some extra.'),
    N('brick', 1, 'pot', 'Stand beside any fire, a campfire will do. A hearth takes six bricks and a furnace eight.'),
    N('mend_forge', 1, 'brick', 'If you find a cold smithy in the trees, stand beside it with the bricks and the clay and press the button.',
      { name: 'Light the Cold Smithy', does: 'Gets an abandoned furnace going again. You can smelt there, and there may be something useful under the bench.', uses: { brick: 5, clay: 2 }, also: 'With Stoneworking 2 you can do it with four blocks and two clay instead.' }),
    N('smelt', 2, 'brick', "Stand beside a burning furnace with the ore and your tongs, and open Craft. If you're not Forging 2 yet, green-wood tongs let you do it anyway (Wood Crafting 3 and Homesteading 2)."),
    N('iron_tongs', 2, 'smelt', 'It takes tongs to make tongs: use a green-wood pair, or the smiths\u2019. This is a good thing to spend your first ingot on.'),
    N('iron_hammer', 2, 'smelt', 'Forge it at a furnace, with tongs and any hammer.'),
    N('saw', 3, 'iron_hammer', 'Forge it at a furnace, with tongs and a hammer. Get it before you start on a boat, a bridge or a house.'),
    N('pickaxe', 3, 'iron_hammer', 'Forge it at a furnace, with tongs and a hammer. Bring it to fight anybody wearing mail.'),
    N('iron_axe', 3, 'iron_hammer', "Forge it at a furnace, with tongs, a hammer and a whetstone. You don't need to know how to make a stone axe."),
    N('sword', 4, 'iron_axe', 'Forge it at a furnace, with iron tongs, an iron hammer and a whetstone. In a fight, Guard is how you use it: wait for the blow.'),
    N('iron_mail', 4, 'iron_hammer', 'Forge it at a furnace, with iron tongs and an iron hammer. Wear it when you go to their camps.'),
    N('more_iron', 5, 'sword', "There's nothing to press. It works at every furnace.", { name: 'One Ingot More', does: 'Every smelt gives you one more ingot from the same ore.' }),
  ],

  mind: [
    N('look', 0, null, 'Stand still on new ground for a moment and you do it by yourself. Where it is quiet, or the view is good, press Sit a While: that teaches you the most.', { name: 'Look Around', does: 'Finds what is hidden where you stand, like herbs, flint and clay, and teaches you a little Mind.' }),
    N('insight_1', 1, 'look', 'Press Work Something Out and choose the axe, the hammer or the knife. You get better by making real ones, and the first few may break in your hands.', { name: 'First Insight', does: 'You work out how to make one of the three tools by yourself, without anybody teaching you.' }),
    N('read_slinger', 1, 'look', 'In a fight, the hex the stone will land on is marked. Step off it.', { name: 'Read a Slinger', does: 'You see where a slinger is going to throw before the stone leaves the sling.' }),
    N('insight_2', 2, 'insight_1', 'Press Work Something Out and choose again. If you find the standing stones, sitting among them gives you one of these early.', { name: 'Second Insight', does: 'You work out a second tool.' }),
    N('salve', 2, 'look', 'Stand beside a fire with a pot and two herbs, and open Craft. Keep one or two in your pack whenever you leave home.'),
    N('dog', 2, 'look', 'Wild dogs come out of the woods at night. Get within three hexes of one with meat or fish in your pack, and hold it out instead of fighting.', { name: 'Win Over a Dog', does: 'A wild dog that trusts you is yours for good. It bites in a fight, guards a field, and wakes you when something comes in the night.' }),
    N('read_brute', 2, 'read_slinger', "In a fight, the three hexes it will smash are marked. It's slow, so step aside, and hit it right after it has swung and missed.", { name: 'Read a Brute', does: 'You see where a brute is going to swing before it does.' }),
    N('insight_3', 3, 'insight_2', 'Press Work Something Out.', { name: 'Third Insight', does: 'You work out the last tool, so you can make all three.' }),
    N('read_rock', 3, 'look', 'Walk near bare rock and cliffs. When there is iron close by, a Read the Rock button appears: press it and the vein is marked. Dig it with a hammer or a pickaxe.', { name: 'Read the Rock', does: 'You can see iron in the rock. Until now the only ore you could find was in an old mine, or by cracking the cliff with fire and hoping.' }),
    N('read_warlord', 3, 'read_brute', 'In a fight, the hexes the Warlord is about to hit are marked, the same as for anybody else.', { name: 'Read the Warlord', does: 'You see what the Warlord is going to do before it happens.' }),
    N('far_sight', 4, 'read_rock', "There's nothing to press. Climb something high and look.", { name: 'See Further', does: 'You see a third further from high ground, and villages that trust you tell you about more of the land around them.' }),
    N('light_sleeper', 5, 'far_sight', "There's nothing to press. Every level of Mind helps a little with this already: your chance of waking is 10% to begin with and 25% at Mind 1.", { name: 'Wake at a Footstep', does: 'If a thief comes while you sleep outside, you have a 95% chance of waking up, and you can fight for your things.' }),
    N('foresee', 5, 'far_sight', "There's nothing to press. It does the same as a watchtower, wherever you are.", { name: 'A Day\u2019s Warning', does: 'You know a raid is coming a day sooner, so you have time to get home.' }),
  ],
};

/** What a skill is for, and how it grows: on its medallion. */
export const SKILL_TEXT = {
  woodcrafting: { does: 'Tools, planks, walls, ladders and boats.', how: 'It grows when you gather wood and when you make things out of it. Making something new teaches you more than making the same thing again.' },
  stoneworking: { does: 'Blocks, furnaces, walls, and getting stone out of a cliff.', how: 'It grows when you gather stone, quarry, and build with blocks. Sharpening a knife counts too.' },
  homesteading: { does: 'Fires, food, hides, fields, and a home.', how: 'It grows when you forage, hunt, cook, farm and build a home.' },
  forging: { does: 'Clay first, then bricks, then iron.', how: 'It grows when you dig clay, fire pots and bricks, mine ore and work iron.' },
  mind: { does: 'Finding things, working things out, and seeing what an enemy is about to do.', how: 'It grows when you look around, sit in quiet places, get up high, and do anything for the first time. It is the slowest of the five, and it helps all the others.' },
};

// The ones with a picture of their own (tools/ability_icons.mjs). The rest wear the thing they make.
const DRAWN = new Set(('snare weave_skep split_planks saw_planks wedge_planks prop_mine mend_tower long_ladder any_ladder stone_hearth '
  + 'mend_bridge master_block read_land fire_setting catch_swarm feast mend_forge more_iron look insight_1 insight_2 insight_3 '
  + 'read_slinger read_brute read_warlord read_rock far_sight light_sleeper foresee').split(' '));

const nodeOf = (skill, n) => {
  const recipe = RECIPES[n.id] || null;
  const out = recipe ? Object.keys(recipe.output)[0] : null;
  return Object.freeze({
    ...n, skill, recipe: recipe?.id || null, item: out || null,
    name: n.name || recipe?.name || n.id,
    does: n.does || CLEAR[n.id] || CLEAR[out] || '',
    icon: DRAWN.has(n.id) ? `icons/abilities/${n.id}.svg` : n.icon ? `icons/${n.icon}.svg` : ITEMS[out || n.id].icon,
  });
};

export const NODES = Object.entries(TREE).flatMap(([skill, list]) => list.map(n => nodeOf(skill, n)));
export const NODE = Object.fromEntries(NODES.map(n => [n.id, n]));
