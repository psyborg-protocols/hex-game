# What the simulated games showed

`tools/bot` plays through the same rules as the page (`src/game/sim.js`), with nothing
hidden from it that a player would not see, and nothing given to it. It is a plain
player: careful, a little slow, and it goes for the camps as soon as it dares.

## Whole games: 200, to day 65 at most

Forty worlds, five ways of playing each. These are for the second version, with the bone
knife, the whetstone and the axe head in it. The first version had 80 games.

| Path | First tool | Won | Middle day won | Quickest and slowest |
|---|---|---|---|---|
| Wild | axe, hammer, knife | 38 of 40 | 39 | 22 to 59 |
| Wild | knife, axe, hammer | 31 of 40 | 41 | 30 to 58 |
| Wild | hammer, axe, knife | 33 of 40 | 43 | 24 to 64 |
| Village | axe, knife, hammer | 29 of 40 | 36 | 18 to 62 |
| Village | knife, axe, hammer | 36 of 40 | 36 | 14 to 64 |
| **Wild, all** | | **102 of 120** | **40** | 22 to 64 |
| **Village, all** | | **65 of 80** | **36** | 14 to 64 |

Nothing broke. The 33 unfinished games were still going on day 65. No world was lost in all
five games, so it is the player that is slow there and not the world that is shut. It fell
29 times in 200 games.

The bone knife made a knife-first game nine days slower than an axe-first one, because the
old flint knife had been teaching Stoneworking on the quiet. Two small things put it right:
a bone in the ashes at the start, and grinding an edge counting as stonework. On the same
forty worlds, knife first without villages now ends on day 41, where the first version took
until day 46. Axe first with villages went the other way, from 34 won to 29, and two days
later. Some of that is luck in so few games and some is real: it is the start to watch.

## When things happen (middle day)

| | Wild | Village |
|---|---|---|
| First fire | 1 | 1 |
| First tool | 2 | 2 |
| First field | 2 | 2 |
| A home | 4 | 5 |
| A furnace | 6 | 8 |
| Up the first ladder | 10 | 14 |
| Iron tools | 15 | 13 |
| Over the river | 26 | 17 |
| First camp burned | 32 | 27 |

The village path gets iron sooner (it hires a hammer and uses the smiths' forge) and a
furnace of its own later. That is the difference the two were meant to have.

Over the river: 84 games by the old bridge, mended; 71 by boat; 40 some other way
(the ferry, mostly). No first tool is the right one, and no crossing is the only one.

## Fights (40 of each, a player who watches the ground)

Won out of a hundred. The rest is mostly walking away; deaths are after the stroke.

| Carrying | 2 raiders | 3 raiders | A camp | A late raid | The hold | A bear |
|---|---|---|---|---|---|---|
| Nothing | 98 | 83 | 55 / 5 | 0 / 10 | 0 / 20 | 0 / 28 |
| Bone knife | 100 | 100 | 98 | 13 / 13 | 0 / 60 | 35 / 5 |
| Staff | 100 | 98 | 90 | 0 / 3 | 0 / 33 | 30 |
| Stone hammer | 100 | 100 | 95 | 38 / 13 | 0 / 53 | 95 |
| Spear | 100 | 100 | 98 | 80 / 18 | 0 / 78 | 100 |
| Spear, bow, hide | 100 | 100 | 100 | 100 | 30 / 30 | 100 |
| Axe, shield, hide | 100 | 100 | 95 | 75 | 8 / 18 | 98 |
| Iron axe, mail | 100 | 100 | 95 | 98 | 78 / 3 | 100 |
| Sword, shield, mail | 100 | 100 | 95 | 93 | 90 | 100 |

In the released game bare hands beat two raiders 5 times in a hundred whatever you did,
and the best iron beat the hold 7 times. Somebody who only swings at the nearest thing
still loses the hold more often than not, in the best there is.

## What it changed

- Food, tools and fields were rebalanced until both paths came out within a few days of
  each other.
- It stranded itself on an island. There is now always a way home, and it costs you.
- Fights could stand still for ever. Foes now press if nobody has moved for a while.
- Raiders could stay on your bank after dawn. They go home.
- Four goods could be bought, worked and sold back at a small profit. Their prices moved.
- The knife did nothing in a fight the stone axe did not do better. It now kills what has
  just missed.

## What it does not show

The simulated player crosses as soon as it can, so it hardly touches the last third of
the crafts. In 200 games it never built a house, a hive, a shrine or a plank bridge,
built three coops, made two swords and one broth, and it never tied a fallen axe head
back on. Each of those has a test that it does its job; whether each comes at a good
moment is for a person to say. It also cannot say whether any of this is fun.
