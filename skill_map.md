# Skill map: the next update

Five skills, nothing to five, two of them never quite alone. `data/game_data.js` is the
source of truth, `src/game/tuning.js` has the numbers, and `tests/laws.test.mjs` fails
when a law below is broken. The reasons are in `docs/next/design.md`.

```
WOOD CRAFTING          STONEWORKING           HOMESTEADING             FORGING              MIND
0 cord, STONE AXE      0 HAMMER               0 fire anywhere, roast,  0 pot                0 look around you
1 basket, rod, staff,  1 blocks, whetstone      BONE KNIFE             1 bricks             1 an insight
  spear                2 stone furnace,       1 read the land, field,  2 smelt, tongs,      2 an insight, a dog
2 planks, palisade       stone hearth,          tent                     iron hammer        3 an insight, read
3 ladder, bow, shield    wedges               2 hut, hearth, bread,    3 axe, saw, pick       the rock
4 boat, watchtower     3 wall                   stew, boots, hens,     4 sword, mail        4 see further
5 bridge, cart         4 shrine                 bees                   5 one more ingot     5 wake at a step
                       5 nothing wasted       3 brick furnace, cake,
                                                broth, hide armour
                                              4 house
                                              5 a feast
```

A level wants time **and** breadth: so many different things made (`WORKS_FOR`).

## How they lean on each other

- **Mind** gives the three insights; each is an axe, a hammer or a knife. It is the slowest
  to level, and every first thing you do teaches it a little.
- The **axe** gives planks, planks a ladder, a ladder the first height; on it stand the
  stones, which give an insight more.
- **Homesteading 1** lets Mind see what the ground hides. **Mind 2 with Homesteading 2**
  cracks rock with fire: stone and ore with no hammer.
- **Clay** (Forging) makes the bricks that make the hearth (Homesteading) that becomes
  the furnace (Forging again). Or blocks (Stoneworking) make one that cooks nothing.
- **Bone** comes off anything Homesteading catches; a stone puts the edge on it and is kept.
- **Iron wants a whetstone** to take an edge (axe, sword): Stoneworking 1, the masons' to lend,
  or the smiths' own.
- **Tongs make tongs.** In by green wood (Wood 3 and Home 2), by the pair under the bench
  in the cold smithy, or by the smiths.
- A **house** wants the hut, the field, blocks, planks and a forged hammer at once.

## The laws

1. Everything can be come by, and everything is for something.
2. No two routes to a thing are the same route.
3. Every gate has two keys, in different hands.
4. With any one first tool you can settle; with any two, reach iron.
5. The wild path reaches everything but what each village keeps for itself.
6. No weapon, dish or crop makes another pointless.
7. Where you build matters.
8. Nothing can be bought, worked and sold back at a profit.
