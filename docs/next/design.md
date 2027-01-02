# The next update: design

Written before the code, from the Dec 31 notes. It rebuilds the rules (skills, items, recipes,
world, resources, prices, both paths, combat) and keeps the engine, the art and the voice.
Numbers live in `data/game_data.js`, `src/game/tuning.js` and `src/game/fight.js`; where this
text and the data disagree, the data was changed by the simulated games (see `results.md`).

## 1. The laws

Every rule below is held by a test in `tests/laws.test.mjs`.

1. **Every thing opens something.** No item without a use that nothing else has.
2. **No two routes are the same.** Two ways to one end differ in cost, place, risk or what else they give.
3. **No dead ends.** From any world the game can be won by at least one road, and every gate has two keys.
4. **Both paths stand.** A player who never trades and one who lives in the villages both win.
5. **No pump.** Nothing can be bought, worked and sold back at a profit in the villages alone.
6. **A place matters.** Every structure is better in one place than another.

## 2. How it pulls you on (instead of chapters)

There is no goal list. The world shows you a thing before you can have it, and the thing that
opens it belongs to another skill. One turn of the wheel:

> Mind shows you a peak. Wood Crafting makes the ladder. The view from the top grows Mind, and
> shows an old mine. Planks prop it. Its ore wants a furnace, which wants bricks or blocks...

### Short (within a day)
| You see | What opens it | It shows you |
|---|---|---|
| Reeds on a shore, a rabbit on the grass | cord (Wood 0) for a snare | meat, which wants a fire |
| A cold camp, dusk coming | three branches and a flint | light keeps the dogs off, and is seen across the river |
| A hill with a long view | nothing but the walk | finds below, smoke of a village, a cliff you cannot climb |
| A log lying in the wood | nothing, but only one | an axe would mean a wood full of them |

### Medium (a moon or so)
| You see | Mix that opens it | It shows you |
|---|---|---|
| A bare height with stones standing on it | Wood 3 ladder | an insight: a tool-way you never learned, and the far bank |
| A mouth in a cliff, its props rotted | Wood 2 planks, or Stone 3 blocks | ore, with no need to read the rock |
| A cold smithy in the trees | clay and Forging 1, or blocks and Stone 2 | a furnace, and iron tongs nobody could make without tongs |
| An island with something growing on it | a boat (Wood 4, or the fishers) | pumpkins and wild bees, for your own fields |
| Boar in your grain | a fence (Wood 2), a fire, or a dog (Mind 2) | that a field is a place to hold |
| Hens in one village and nowhere else | trust, coin, and grain to spare | eggs, dung for the field, and foxes' work for the dogs |
| A broken bridge | Stone 3, or Wood 4 | the far bank, for you and for them |

### Long (the whole game)
- **Smoke across the river.** Three camps, seen from any height on the bank from the first day.
- **A house.** Wants fields (Homesteading), blocks (Stone 3), planks (Wood 2) and a forged hammer
  (Forging 2). It brings someone to live with you who keeps the fields while you are away.
- **The crown.** The highest ground, out of reach of any but the best ladder; from there the whole
  world lies open.
- **Each trade's end**: a bridge, a shrine, a sword, a feast for every village that knows you.

What you have seen and could not reach is kept in *What I have seen* (the journal): the
Wanderer's own words, no boxes to tick.

## 3. Skills

Five skills, 0 to 5. A level wants work (xp) **and breadth**: enough *different* things made in
that skill (2, 3, 5, 6 for levels 2 to 5). Any of them will do, so a scarce world never locks a
level, but making cord forty times does not make a carpenter. Making the same thing again
teaches less each time. (This is the answer to "should levels want particular items": yes, but
the player picks which.)

| | Wood Crafting | Stoneworking | Homesteading | Forging | Mind |
|---|---|---|---|---|---|
| 0 | branches, reeds, **cord** | stones, flint | berries, a **fire**, roast, *bone knife* | dig clay, a **pot** | look around you |
| 1 | basket, rod, staff, spear, *stone axe* | *hammer*, **whetstone**, **blocks** | **Read the Land**, a field, a hide tent | **bricks** | first insight |
| 2 | planks, palisade, prop the mine | **stone furnace**, split planks with wedges | **hut**, **hearth**, bread, stew, boots | smelt, iron tongs, iron hammer | second insight, salve, dogs trust you, fire-setting |
| 3 | **ladder**, bow, shield, green-wood tongs | wall, mend the bridge, prop the mine | **brick furnace**, cake, broth, hide armour, coop, hive | iron axe, pickaxe, saw | third insight, **Read the Rock** |
| 4 | boat, watchtower, longer ladders | shrine | **house** | sword, mail | see a third further |
| 5 | bridge, cart, any cliff | a block from every stone | the **feast** | an extra ingot every smelt | you wake at a footstep, and hear of a raid a day sooner |

### Read the Land
The perk at Homesteading 1 (the notes ask for a name). Before it, a look at a hex finds about a
third of what is there whatever your Mind. After it, every level of Mind finds a tenth more. Its
sister, **Read the Rock** (Mind 3), does the same for ore.

### How Mind grows
Mind ties into everything, so it is the slowest of the five to level. It had been the quickest.
- **Exploring** teaches it: new ground, a find, a view, an old place, sitting where it is beautiful.
- **Every first** teaches it a little, once each: each kind of thing made, each thing built, each
  crop sown, an old place mended, rock split by fire, an edge ground, each trade a village offers
  tried, each kind of beast or raider beaten, the river crossed, a dog won over.
- **Level 1 is quick** and comes from looking about, on the first day or the second. Firsts alone take
  you only half way there, so the game begins with a walk and not at a workbench. After that each level is
  long: the second in about a week, the third in about three.
- Because the later levels are so far off, the three insights sit at 1, 2 and 3. Nobody waits for
  the slowest skill in the game to be let near a tool.

### Insight, and the three Ways
An axe, a hammer and a knife are not recipes you have; they are **Ways** you know.
- **Taught**: the woodcutters teach the axe, the masons the hammer, the herbalists and fishers the
  knife, for coin, once they trust you. A taught tool never fails in the making and starts good,
  but there is a ceiling to what you are shown.
- **Worked out**: at Mind 1, 2 and 3 you have an insight, and choose which Way to work out. The
  first ones break in your hands. Each one made is better, to a higher ceiling than the taught.
- The standing stones give one insight more, to whoever gets up to them.

So a wanderer who trades with nobody has one Way early, two by the middle and three only at the
end, and each pair is a different game:
| Way | Opens | Without it |
|---|---|---|
| Axe | logs, planks, hut, ladder, boat | logs only from deadfall and trade; tent, not hut |
| Hammer | blocks, quarry, stone furnace, walls, slow ore | bricks instead; ore from the old mine or the coldest way, by fire |
| Knife | hides from everything, tent, spear, boots, hide armour, bow | meat but no hides |

**Stone axe**: every stroke may break it. At first about 0 to 2 logs an axe, and two in five break
on the first stroke; a master's lasts five or six. Iron never breaks. That is the wall between the
stone days and the iron ones. **It comes apart two ways.** The binding gives, and you keep the head
and the handle and want only cord; or the head flies off into the trees and you keep the handle.
The head is a thing of its own, and carries the skill that went into it: tie it to a new handle and
it is as good as it was. A practised axe loses its head less often (six in ten at first, one in ten
in the end), and a head can be tied on by anyone, without the Way.

**Bone knife**: the hunter's tool, bone and wood, ground to an edge on a stone you keep. It is the
one tool you look after rather than replace. It never breaks, in the making or in use: after half a
dozen jobs it goes **dull**, and a dull knife tears half of what it takes and is worth less in a
fight. Any stone in the pack puts the edge back, for a moment's work, and is still a stone. Each
time you do it you do it better, the edge lasts longer, and in the end you get one hide more off
every big animal. Bone comes off anything you take, so a rabbit in a snare is a knife, and there is
one bone in the ashes of the campfire you wake beside, for whoever thinks of the knife first.
Grinding an edge is stonework as well as the hunter's: the knife is a way into Stoneworking for
somebody with no hammer, which is what the knife-first game was short of.

**Whetstone**: a finer stone (two stones and a flint, Stoneworking 1). An edge made on one lasts a
third longer. **Iron will not take an edge without it**: an iron axe and a sword both want one to
hand, and neither uses it up. Hammers and tongs have no edge and do not ask. The masons lend theirs
for a couple of coins once they trust you, and the smiths have one standing at the forge, so nobody
on the village road has to make one. Flint keeps its own work: fire, spears, the whetstone.

### Shortcuts (every skill has a way in from two others)
| Into | From | How |
|---|---|---|
| Forging | Wood 3 + Homesteading 2 | green-wood tongs: smelt at any Forging level |
| Forging | Stone 2 | a stone furnace, with no bricks at all |
| Forging | exploring | the cold smithy, and its iron tongs |
| Stoneworking | Homesteading 2 + Mind 2 | fire-setting: a fire against rock cracks it, no hammer |
| Stoneworking | knife | grinding an edge on a stone counts as a work in stone |
| Stoneworking | Forging 2 | an iron hammer cuts blocks with no Hammer Way |
| Wood Crafting | Stone 2 | wedges split planks with no axe |
| Wood Crafting | Forging 3 | a saw: four planks a log; an iron axe needs no Way |
| Homesteading | Forging 1 | bricks make the hearth |
| Homesteading | knife | a tent is a home before a hut can be |
| Wood Crafting | anyone's axe head | tie it on: a stone axe with no Axe Way |
| Mind | Wood 3 | ladders reach the views that teach most |
| Mind | Stone 4 | a shrine teaches a little every day |

Circles kept on purpose: tongs make tongs, a hammer makes the iron hammer, a pickaxe digs the ore
for a pickaxe, a house wants the forge and the forge wants a fed smith.

## 4. The world

Smaller (radius 22, about 1,500 hexes, was 2,100) and deeper.

- **Finds.** Every hex has its own store of hidden things, up to a cap set by its ground, and each
  is hidden more or less well. A first look finds the plain ones. Coming back on another day with
  more Mind, or with luck, finds the rest. From high ground you look at everything below at half
  strength, and it counts a quarter towards Mind.
- **Each world is short of something.** Two kinds of find are scarce and one is plentiful, picked
  by the seed; four of the six kinds of village exist; five of the seven old places. A world may
  have no smith, no clay to speak of, no mine.
- **Old places** (five of seven): the old mine, the broken bridge, the cold smithy, the fallen
  watchtower, the standing stones, the lost garden, the bear's cave. One of a kind, each opened by
  a different mix, each giving what nothing else does.
- **The mine and the cave are in the rock.** The world always sets them at the foot of a real
  cliff that faces you, three levels of bare stone or more, and cuts one if it has to, never at the
  price of a way up or a way through.
- **Heights** come in three reaches (up to 3, 5, any), matched to ladders at Wood 3, 4 and 5.

## 5. Structures

| Structure | What it opens | Why the place matters | What it costs you | Ties |
|---|---|---|---|---|
| **Campfire** (anywhere) | roast, bricks, warmth, cracks rock beside it | against a cliff it quarries; near a camp the villages see the smoke | burns out in the night; raiders and hunters see the light | Home 0, Mind 2 |
| **Hearth** | bread, stew, cake, broth; you wake here | the middle of a home | wood every day | Forging 1 or Stone 1 |
| **Brick furnace** | smelting, and it still cooks | it *is* the hearth, so iron comes home | breaks easily when raided | Forging 1 + Home 3 |
| **Stone furnace** | smelting | put it at the ore | twice the wood, cooks nothing | Stone 2 |
| **Tent** | a home you can carry | wherever you are going | holds little, tears easily | knife |
| **Hut** | a stash, a full night's rest, fields round it | near water and meadow | it is what raiders come for | Wood, axe |
| **House** (from a hut) | a hand who keeps field, coop and fire; fields three hexes out | where the fields are | feeds two mouths; the first thing raiders want | Home 4, Stone 3, Forging 2 |
| **Field** | bread, beans, pumpkins, herbs | soil, water, near home, near the coop | seed, days, and something always wants to eat it | see below |
| **Coop** | an egg a day for each handful of grain; dung for the next field | beside a field | grain; wild dogs come for it | farmers only |
| **Hive** | honey every other day; the fields round it set better | among fields and meadow | nothing, but boar love it | the herbalists' bees, or a wild swarm you caught, just as good |
| **Net** | two fish every dawn | narrow water | it is swept away by a raid crossing there | fishers only |
| **Palisade** | keeps out boar and raiders; joins whatever wall is beside it | a gap, a bridge, a pass, not a ring | two logs a hex, and it burns | Wood 2 |
| **Stone wall** | the same, and you can stand on it: high ground where you want it | where you mean to fight | blocks | Stone 3 |
| **Watchtower** | sees a raid a day sooner, shoots what comes near | high ground sees further | planks | Wood 4 |
| **Shrine** | raiders will not come near; a little Mind each day; you wake there | the higher it stands, the further it keeps watch for finds | herbs and blocks | Stone 4 + Mind 2 |
| **Ladder / bridge** | heights; the far bank | the raiders use bridges too | planks | Wood 3, 5 |

### Fields
Four crops, and which one you sow is the choice:
| Crop | Days | Soil | For |
|---|---|---|---|
| Grain | 2 | takes one | bread, cakes, hens |
| Beans | 2 | gives one back | stew |
| Pumpkins | 3 | takes one | big, keep for ever, need no cooking; boar come from miles off |
| Herbs | 2 | none, but only beside trees or water | salve, broth, shrine |

Soil is what the ground gives: a meadow is good, grass fair, the rest poor; water beside it is one
better. What you reap is the soil, plus a day's weeding if you gave it one, plus the hive, plus
your skill. Grain after grain runs a field down; beans or the hens bring it back. So two or three
fields worked in turn beat six left alone, and where the hut stands decides which hexes they are.

## 6. Animals (each wants a different approach)

| Animal | Where | How | Gives what nothing else does |
|---|---|---|---|
| Rabbit | a burrow on grass or in the woods, always in the same place, and more of them near where you wake | hang a snare over the burrow and come back in half a day, or shoot | the easy first meat; another moves in after a day |
| Deer | wood's edge | bolts if you come near over open ground; come through the trees, or shoot | two or three hides at once |
| Boar | deep woods, your fields | charges in a line: step aside and it is open | the most meat; the danger to farms |
| Wild dog | the woods at night | keeps off from fire; feed it (Mind 2) | a friend |
| Bear | its cave | smoke it out with a fire at the mouth, or fight it | the cave (a home already made), honey, a great hide |
| Hens | **one village only** | trust and coin | eggs |
| Bees | wild in the woods; a skep from the herbalists | smoke, or be stung; smoke, an evening and a skep of your own to take them home | honey |
| Fish | water you know | rod, or the net | needs no hunting |

## 7. Food (each dish for a different plan)

Food still feeds you by itself. The first cooked dish you eat in a day also sets the day:
| Dish | From | The day it gives you |
|---|---|---|
| Roast | any meat or fish, any fire | nothing more than a full belly |
| **Bread** | grain | the long road: a third further each turn |
| **Stew** | meat or fish, and beans or pumpkin; a pot | a fight: three more health, and three healed |
| **Cake** | grain, with honey or eggs | a day's work: four things done in the time of three |
| **Broth** | bones and herbs, a pot | a night abroad: no bedtime, and foes see you late |

Food is eaten from the four numbered slots at the foot of the pack, 1 first, and you put it in the
order you like by dragging it. Food anywhere else is saved until those are empty and you are nearly
worn out. An empty slot remembers what you last kept there. There is no eat button.

### Rest, and hearts
A turn of rest gives back 4 energy, or 6 beside a fire or at home: about two turns' work for one turn
sitting down. One press is one turn. It is there for when the food runs low, and it comes before the
food, so a rest saves a meal. By day the button shows once you are half spent.

It gives no hearts. Those come from a night's sleep (2 on bare ground, 5 by a fire, 6 in a tent, 8 in
a cave, a hut or a village bed, all of them in a house), from a salve (5, whenever you like, and by
itself in a fight), from stew (3) and from the herbalists.

### The pack
Everything in it can be moved: dragged with a mouse or a finger, or moved from its menu. Gear goes on
and comes off the same way.

### The cart
Fourteen more slots, on the ground. It does not go up a ladder and it does not fit in a boat; the
fishers' ferry takes it. At the foot of a ladder or at the water, or from the pack anywhere, you leave
it standing with what is in it, and the journal says where. From the third night, if it stands in the
open with something in it, a thief may go through it, at half the chance he has of finding you; near a
home, a shrine, a tower or fighters he leaves it be. You are told this as you leave it.

### One step up, two down
For walking, and now also in and out of a boat. Only a ladder is steeper. In 200 worlds every camp,
village and place can still be reached by water, with no bank changed (`tools/reach.mjs`).

## 8. The two paths

**The village road.** A favour wins trust; then the stalls, work for wages, the masters' teaching,
tools hired by the day, and what stands in the village: the farmers' oven, the smiths' forge, the
woodcutters' saw, the masons' yard, the fishers' ferry, the herbalists' still. Each village also
has one thing found nowhere else in the world:
| Village | Teaches | Hires out | On the spot | Only here |
|---|---|---|---|---|
| Farmers | - | cart | oven, pot | **hens** |
| Woodcutters | Axe | iron axe | saw | **yew bow** |
| Masons | Hammer | pickaxe, **whetstone** | hammer | **lime** (walls twice as strong) |
| Fishers | Knife | boat | ferry, fire | **net** |
| Herbalists | Knife | pot | pot, fire, healing | **bees** that make honey every other day |
| Smiths | - | iron hammer | furnace, tongs, whetstone | **bellows** (an ingot more) |

What it costs: coin, which has to be earned; a village buys only what its purse holds until market day;
hired tools go back; and the raids fall on villages that you now need.

**The wild road.** Nobody to buy from and nobody to lose. Everything is made, so everything breaks
at first; you will not have all three Ways until late; and your home is the only thing they can
come for. Its own strengths: a higher ceiling on every tool, the dog, fire-setting, the tent, the
old places, and nothing owed.

Both are open all the time and can be mixed; neither can do everything.

## 9. Combat

**What was wrong.** Fights ran themselves. You stood still, swung on a timer and rolled dice, so
the gear you came with had decided it: a stone axe always beat one raider and nearly never three,
a knife was no better than fists, the best iron in the game lost to the Warlord nine times in ten,
and where you stood, how high, what you had eaten and what you knew changed nothing.

**What it is now.** When a foe comes near, the world goes by **beats**, and nothing moves until
you do.
- Every foe shows what it is about to do: the hex it will strike, the line it will charge, the
  stone in the air. You get one act: step, strike, guard, throw, shoot, wait. Then it all happens.
- **No dice.** A blow on a hex you have left hits nothing, and whoever swung is **open** for a beat.
- **The ground fights.** Higher ground hits one harder and is hit one softer. Trees stop arrows and
  stones. A push off a ledge hurts by the drop; into water it takes a foe out of the fight a while.
  Beasts will not come beside a fire. Walls are yours to stand behind, or on.
- **Weapons differ in kind, not size.** Staff pushes. Knife kills what is open. Spear reaches two,
  and stops what walks onto it. Hammer staggers. Stone axe hits hard and may break. Iron axe hits
  hardest. Bow wants distance. Sword answers a blow it guards.
- **Foes differ too.** Raiders come straight on. Slingers keep away and throw. Brutes wind up and
  smash three hexes. The Warlord lunges, sweeps and calls. Boar charge. Dogs circle.
- **Mind reads them.** Anyone can read a raider. A slinger wants Mind 1, a brute 2, the Warlord 3;
  before that you know something is coming, not where.
- Your other skills come with you: stew, salve, boots, a wall you built, a fire you lit, a dog, the
  villages that saw your smoke.

**The raids** come on the fifth night (it was the third). There are fewer of them, so each is the size it
would have been on that day before: two, four, five, seven, and eight at most. **The camps** grow
once a moon for as long as they are left.

### The nights between
Sleeping outside gets worse as the raid draws near.

| Night | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| A thief finds you, asleep in the open | no | no | 35 in 100 | 60 | 75, and the raid |

- **Mind decides what happens then.** With none you wake 10 times in 100; at Mind 1 to 5 it is 25,
  42, 60, 78 and 95. If you sleep on, he takes some coin and up to half a pile of one thing, and
  you find out in the morning. He never takes a tool, or anything lent to you.
- **If you wake, you fight him**, one against one. He has a knife and no heart for it: he runs after
  one hit or two. Hit him, and he drops what he took. Let him get clear, and it is gone. One time
  in three he is already running when you open your eyes.
- **What he takes goes to his camp**, and comes back when you burn it.
- **You are told.** From the third evening there are footprints at dusk, the beads under the moon
  are ringed in amber, and the button says that you would be risking it.
- **A door stops him**: hut, house, your cave, a bed in a village. So does a shrine or a watchtower
  close by, or militia beside you. A dog wakes you a little oftener.
- **A tent counts as outside, at half the chance.** It is a hide and a knot, and has no door. If it
  counted as a home, a few hides on day two would end the danger for good.
- **A fire shows him where you are** (15 more in 100). Among trees with no fire you are half as easy to
  find. So on the last nights a fire is warmth against thieves, which is a choice.

### Cold
A night in the open can cost up to three hearts, and the chance depends on where you lie: 7 in 100 each
turn on the valley floor, 2 more for every level above it, and 2 more across the river. On a real
height it is about three times the valley's. A fire, a roof, a village bed or a cloak stops all of it, anywhere.
The Wanderer says so before dark when they are up high, and the first time they are across the
river at dusk, and on a height the button says Sleep in the Bitter Cold.

### Those who come to help
A feast brings up to eight for two days, a fire near a camp up to four for one. A note by the clock says
how many there are and how long they have; tap it, or one of them, for orders. They walk with you or
hold a place. Holding, they go four hexes out to meet raiders and come back. An hour away from you is
one exchange of blows, and they hit for one where beside you they hit for two; a wall beside them takes
one off what they are hit for. Another day costs 3 coin or 4 energy of food each, then 5 or 6, then 7
or 8, and after three they go home whatever you offer. A meal also heals them. Six hours before they go
they say so, and nobody leaves in the middle of a fight. They do not attack camps without you.

With nobody else there, over sixteen worlds (things lost of three, `hut, hearth, coop`):

| Raid | nobody | four hold it | eight hold it |
|---|---|---|---|
| Second moon, 4 raiders | 2.1 | 0.6, none left standing | 0, three left |
| Fourth moon, 7 raiders | 2.3 | 0.6, none left | 0.1, two left |
| Sixth moon, 8 raiders | 2.3 | 1.1, none left | 0.3, one left |

So a feast saves your home once, and it is spent.

## 10. Prices

Base price is worked out from labour, at about a coin for an act of work, with a craft adding at
most half of what went into it. Villages sell their own goods under base and buy at half base
(a third for what they make themselves), so nothing can be bought, worked and sold in a circle.
A village's purse is small, and fills every third day, which is market day there. (It used to be tied to
the moon, which is longer now.)

## 11. Cut, merged, renamed

- Woodworking is **Wood Crafting** (cord too). Metalworking is **Forging** (clay too).
- Cut: kiln and workbench (stations are Campfire, Hearth, Furnace), amulet, leather pack, rations,
  rally banner (smoke does it), herb seeds (sow the herb), the five chapters and their goals.
- Merged: walking stick into the staff.
- The flint knife is a bone knife.
- New: brick, spear, axe head, bone, iron hammer, lime, honey, egg, beans, pumpkin, cake, broth, tent, house, coop,
  hive, net, two furnaces, yew bow, bellows, hens, bees.

## 12. The calls that are easiest to overrule

1. The five chapters and on-screen goals are gone.
2. Levels want breadth as well as xp.
3. Three Ways (axe, hammer, knife), taught or worked out, rather than plain recipes.
4. Combat is by beats, with no dice.
5. Four dishes that set the day; four crops with soil.
6. Six animals, and one thing found only at each kind of village (hens at the farmers').
7. The world is about a third smaller.
8. Cloak: still only from villages, as you asked before.

From your second round of notes:

9. The knife is bone and wood, belongs to the hunter's skill (Homesteading), and goes dull instead of
   breaking. With a stone in the pack it sharpens itself before a job, for half an hour, so it never
   becomes a chore; without one you feel it.
10. Two ways for an axe to break, and the head is an item. The handle is only a branch: a handle of its
    own would be one more thing in the pack that does what a branch does.
11. A whetstone for iron edges only, lent by the masons rather than sold, and never used up.
12. The mine and the cave always have a cliff. Worlds already begun are changed to suit when they are
    opened: rock is raised behind the mine if that shuts nobody in, or an unvisited mine is moved to
    the nearest cliff.
13. The art rules (docs/next/art.md): the colours and the light of your own sheets.
14. One bone in the ashes at the start, and grinding an edge counts as stonework. Both are there so that
    a knife-first game keeps up with an axe-first one.

From your third round of notes:

15. Five nights between raids, and not four.
16. Raids are as strong by the day as they were, so there are fewer of them and each is larger than the
    one before by more.
17. A tent counts as sleeping outside, at half the chance.
18. A thief takes goods and coin but never a tool, and what he takes can be won back from his camp.
19. What counts as a first, and that firsts alone take you only half way to Mind 1.
20. The insights moved to Mind 1, 2 and 3, and the top of Mind is now waking at a footstep and
    knowing of a raid a day sooner.
21. The standing stones are the first ring, lightly edited, because you liked it best: the same six and
    the same heights, a little straighter, the points worn down, and the same marks cut in the stone
    where they used to glow. A doorway, a loose ring of blunt stones and one great stone were drawn and dropped.

From your fourth round of notes:

22. The cart does not go in a boat either. You only named ladders; the ferry takes it.
23. A thief may rob a cart left in the open, from the third night.
24. Fighters: the prices above, three extra days at the most, half strength without you, and you have to
    be within four hexes to give them orders.
25. Wild bees take Homesteading 3, a woven skep, a fire beside the nest, and an evening (85 in 100; 45 in
    the middle of the day). The nest is gone either way. They help the fields as much as the herbalists'
    bees and make as much honey (you asked for that). What the herbalists sell is not having to catch them.
26. Which way a wall runs is only how it looks: it fills its hex whichever way it faces.
27. Tips are said at most three times, never two days running, and never about a thing you have.
28. Two voices: the Wanderer in the pack and the world, and plain words that say "you" in menus and
    whenever the game refuses or explains.
29. The boots no longer say that they climb steeper. They never should have, and the two hexes stay.

## 13. With friends

Your idea is the heart of it: nobody waits for anybody during the day. Each of you plays your own
hours, and the end of the day, when everybody drops, is where you come together again.

**The day.** Your hours are yours. What is near you (raiders, animals, your fighters) moves on your
hours; what is near nobody moves on the slowest player's; if two of you are equally near, one of you
carries it, always the same one. Sleep, fires, farms and the moon are settled once, at the shared
morning. Whoever finishes first sleeps and is told who the morning is waiting for. If the last one has
put the phone down for a minute, the others may go on without them.

**The night of a raid.** You may play up to dusk at your own pace. They only set out when it is night for
all of you, and until it is over nobody gets more than two hours ahead.

**Fighting side by side.** A fight takes in every friend within three hexes of a foe, or beside a friend
who is fighting. Nothing happens until each of you has done one thing; then they answer, all at once. You
see what they are about to do before you choose, as you do alone. Take longer than 20 seconds and you are
taken to be standing your guard. More friends bring more raiders: 30 in 100 more for each, up to twelve,
and one more guard at each camp.

**Going down.** With a friend still up you are down, not done for: a friend beside you with a hand free
can get you up with three hearts, and if they win without you, you get up with one. If all of you go down,
each of you falls. A fall before dusk costs eight hours and not the whole day, so that nobody has to
sit and watch.

**What is shared, together.** The land, houses, chests, carts, fields, hives, hens, villages' trust and
their stock. Your own: pack, purse, skills, insights, journal, the land you have seen, the dog, tools on loan
and shifts at a craftsman's. Loot is on the ground for whoever takes it. Fighters follow whoever called
them; one posted somewhere answers to any of you. There is one thief a night, not one each.

**A race.** Whoever burns a camp has a point, and the Warlord's Hold is worth two; a tie goes to
whoever burned the Hold. What you build is yours: nobody else can open it, sleep in it or mend it, but they can
break it down (a hut takes seven hours with bare hands and three with an axe or a hammer, a house about
twice that), and then
what was in it is on the ground. Crops, eggs and honey go to whoever gets there first. Villages know
each of you separately.

**Fighting each other.** Both choose in secret: a strike gets in before a lunge, a lunge goes through a
guard and catches whoever steps back, a guard turns a strike and gives a heart of it back, and stepping
back gets you away from a strike and out of it. What you carry and wear counts as it does against a
raider. Whoever goes down falls, and nobody can go for them again until the next day.

**Coming late, and learning.** You come in at this morning with what everybody starts with, and learn
half as fast again until you are within three levels of the others.

**Lines that break.** A player who loses the line is shown as lost, the others play on, and everything they
did is there when they are back. Loading the page again puts you straight back. If the host goes
without a word the others give them a quarter of a minute and then the world goes on in the next one's browser; a
host who comes back after that comes in as a guest. Each of you has a copy, kept apart from your own
game, which you can open alone later.

Easiest to overrule: two hours' lead on the night of a raid; 20 seconds to choose; 30 in 100 more
raiders for each of you; eight hours for a fall; no fighting each other unless it is a race; the Hold at two points;
half as fast again for whoever comes late.
