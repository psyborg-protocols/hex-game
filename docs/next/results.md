# What the simulated games showed

`tools/bot` plays through the same rules as the page (`src/game/sim.js`), with nothing
hidden from it that a player would not see, and nothing given to it. It is a plain
player: careful, a little slow, and it goes for the camps as soon as it dares.

## Whole games: 80, to day 65 at most

Sixteen worlds, five ways of playing each.

| Path | First tool | Won | Middle day won | Quickest and slowest |
|---|---|---|---|---|
| Wild | axe, hammer, knife | 15 of 16 | 35 | 22 to 54 |
| Wild | knife, axe, hammer | 13 of 16 | 36 | 27 to 51 |
| Wild | hammer, axe, knife | 14 of 16 | 39 | 17 to 53 |
| Village | axe, knife, hammer | 14 of 16 | 40 | 14 to 50 |
| Village | knife, axe, hammer | 13 of 16 | 38 | 20 to 51 |
| **Wild, all** | | **42 of 48** | **36** | 17 to 54 |
| **Village, all** | | **27 of 32** | **39** | 14 to 51 |

Nobody got stuck for good and nothing broke. The 11 unfinished games were still going
on day 65, in four worlds (one of them, `game3`, every time); every camp in all sixteen
worlds can be reached, so it is the player that is slow there and not the world that is shut.
It fell 8 times in 80 games.

## When things happen (middle day)

| | Wild | Village |
|---|---|---|
| First fire | 1 | 1 |
| First tool | 2 | 2 |
| First field | 2 | 2 |
| A home | 4 | 5 |
| A furnace | 6 | 9 |
| Up the first ladder | 9 | 12 |
| Iron tools | 16 | 11 |
| Over the river | 21 | 19 |
| First camp burned | 26 | 25 |

The village path gets iron sooner (it hires a hammer and uses the smiths' forge) and a
furnace of its own later. That is the difference the two were meant to have.

Over the river: 38 games by the old bridge, mended; 27 by boat; 15 some other way
(the ferry, mostly). No first tool is the right one, and no crossing is the only one.

## Fights (40 of each, a player who watches the ground)

Won out of a hundred. The rest is mostly walking away; deaths are after the stroke.

| Carrying | 2 raiders | 3 raiders | A camp | A late raid | The hold | A bear |
|---|---|---|---|---|---|---|
| Nothing | 98 | 83 | 55 / 5 | 0 / 8 | 0 / 23 | 0 / 28 |
| Flint knife | 100 | 100 | 98 | 13 / 10 | 0 / 65 | 35 / 5 |
| Staff | 100 | 98 | 90 | 0 / 5 | 0 / 33 | 30 |
| Stone hammer | 100 | 100 | 95 | 38 / 13 | 0 / 50 | 95 |
| Spear | 100 | 100 | 98 | 80 / 18 | 0 / 83 | 100 |
| Spear, bow, hide | 100 | 100 | 100 | 100 | 30 / 30 | 100 |
| Axe, shield, hide | 100 | 100 | 95 | 88 | 5 / 20 | 100 |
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
- The flint knife did nothing in a fight the stone axe did not do better. It now kills
  what has just missed.

## What it does not show

The simulated player crosses as soon as it can, so it hardly touches the last third of
the crafts. It never built a house, a coop, a hive, a shrine or a plank bridge, made one
sword and one broth, and forged a saw five times. Each of those has a test that it does
its job; whether each comes at a good moment is for a person to say. It also cannot say
whether any of this is fun.
