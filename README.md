# Hex Quest: the next update (prototype)

A 2.5D hex survival, crafting and strategy game. You wake beside a dead campfire
with a handful of berries. Learn a tool, settle, farm, trade or do without, and
one day cross the river and burn the raiders' camps.

This branch is a **prototype of the next update**: the engine, the art and the voice
are the game's own, and the rules are new. It was made from the design notes of
December 31. `docs/next/design.md` says what was decided and why (section 12 is the
list of calls that are easiest to overrule), and `docs/next/results.md` what a few
dozen simulated games made of it. `docs/next/art.md` is how the new pictures are drawn.

What is different, in short:

- **No chapters and no goals on screen.** What you see pulls you on: seven old
  places, heights that want a ladder, smoke over the river, and a journal of what
  you have seen and not yet understood.
- **Three tools to work out for yourself** (axe, hammer, knife), one insight at a
  time. The first axes break, and leave you the handle and sometimes the head; the bone
  knife goes dull and any stone brings it back. Nobody has all three early.
- **Every level wants breadth as well as time.** Making one thing over and over is
  not a trade.
- **Fire anywhere:** three branches and a flint.
- **A farm that matters:** soil, four crops, weeds, hens, bees, and a house with
  somebody in it.
- **Fights without dice.** They show what they are about to do; you move, and then it
  happens. Where you stand decides it, and what you carry decides how.
- **A pack you arrange,** food slots eaten in order, a skill tree with a picture for everything,
  walls that join up, a cart you can leave standing, fighters who hold a place, and wild bees.
- **A smaller, deeper world,** where the same hex has more to show later.

Plain ES modules and canvas 2D. No build step, no dependencies.

```
node tools/serve.js                        # then open http://localhost:8080
node tests/all.mjs                         # 25 suites
node tools/play.mjs 1 wild axe,hammer,knife 0/1 45 trace    # watch a game played by nobody
sh tools/batch.sh 8 village axe,knife,hammer 65 | node tools/summary.mjs
node tools/build_art.mjs                   # repaint decor/Works.png from tools/art
node tools/bundle.mjs dist/index.html      # one page with everything in it (needs esbuild)
```

In the browser console `game.g.sim` is the whole of the rules: the page, the tests and
the simulated player all play through it.

**Gone from the released game:** the five chapters and their goals. A game saved by the released
version doesn't open in this one (the rules underneath are different); it is left where it is in the
browser, untouched.

## With friends

Menu, **Play with friends**, "Open the world", and send the link. Two to four players, each in their
own browser, with no server of our own: PeerJS introduces the browsers to each other and they talk
directly from then on.

- Everybody plays **their own day at their own pace**. Morning comes when all of you have gone to
  sleep or dropped where you stood. On the night of a raid you reach nightfall together, and stay
  within two hours of each other until it is over.
- **Together**: one world, one set of houses, villages that know you all. Fights are side by side:
  each of you does one thing, and then they answer. If you go down, a friend can help you up.
- **A race**: the most camps burned wins. Your houses and your name with the villages are your own, and
  you can fight each other, both choosing in secret.
- Loading the page again puts you back where you were. If the host leaves, the world moves to the
  next player's browser and the game goes on. `docs/next/design.md`, section 13, says how and why.

`src/game/party.js` holds the rules of it (and `duel.js` the fights between you), with no network in
it; `src/net/` is the line between the browsers. Every browser plays the whole game for itself and
sends what it changed; where two of you change the same thing at once, the host's order decides.

```
node tools/coop.mjs 3 16 someworld 40 village         # three simulated players, 40 ms apart (add "race")
tests/together.html                                   # real copies of the game playing each other, on one page
tests/together.html?n=4&lag=150&drop=25               # ... four of them, on a slow line that keeps breaking
tests/together.html?line=tab                          # ... without a direct connection, for browsers that bar it
```

## The map editor and saved files

`editor.html` paints land, puts down anything the game can build or grow, opens a saved game, and plays
the result. The menu has **Save to a file** and **Open a saved file**.

## Layout

```
index.html            the page
src/
  main.js             the game on screen: input, the frame loop, the wiring
  core/               camera, seeded noise
  world/              the lattice, terrain, the map format, worldgen, pathfinding
  render/             columns, resources, structures, beasts, figures, villages
  game/               THE RULES. No drawing and no DOM in here.
    sim.js            one door in: everything a player can do, and what came of it
    fight.js          the fight, a beat at a time      raiders.js  animals.js
    skills.js ways.js crafting.js build.js fires.js farm.js economy.js jobs.js
    discovery.js mind.js places.js journal.js thoughts.js     what pulls you on
    offers.js         what can be done from where you stand
    party.js shared.js duel.js     playing with friends, and against them
    tuning.js         every number worth turning
  view/               what the rules look like: movers, scene, fight, village, words
  ui/                 panels and the row along the bottom
  net/                the line between the browsers, trading, and the others on your screen
editor.html/.css/.js  the map editor
data/game_data.js     items, recipes, skills, crops, villages, old places
tests/                laws.test.mjs holds the design; rules and fight hold the play
tools/bot/            the simulated player
```

## How it works

**The lattice.** `src/world/hexgrid.js` is the single source of truth: flat-top
hexes in odd-q offset coordinates, `stepX 26`, `stepY 24`, odd columns pushed
down 12. Everything imports it, so nothing can drift.
`tests/hexgrid.test.mjs` proves the plane tiles with zero gaps and zero overlaps.

**Cliffs.** A tile frame is a flat-top hexagon in rows 16-39 extruded straight
down by its 8px wall — every tile already carries its own side section. So
`columns.js` just stacks whole frames, each lifted by exactly that wall height:
each copy covers the face of the one below and leaves only its side showing, so
an *h*-high column draws one surface over *h* bands of wall. On stone those bands
read as bedding planes, on grass as a cut earth bank. Nothing is synthesised.

**Height lighting.** Ground darkens below `LIGHT_BASE` and lightens above it,
5% a level. Applied per *level* rather than per column, which is what gives a
cliff face its gradient: the stacked bands darken as they descend, so a tall
column stands in its own shadow at the foot and its crown reads as a snowcap.
The base sits at 3, roughly the median of a generated world — centring it on
worldgen's `baseHeight` of 5 rendered the whole map dim, because most of a map
lies below that. The clamps at -20%/+95% are a safety net for hand-edited maps:
the full range worldgen produces, height 0 to 20, lands inside them at 85% to
185% and never reaches either end.

It is baked, not filtered. `ctx.filter` expresses it in one line but flushes
canvas state on every change, and the exposure changes per level — 193ms a frame
against a 16.7ms budget. `litImage` runs the same filter once per (sheet,
exposure) pair at first use instead, which brings it to 13.5ms.

**Scale.** Everything is drawn at 1x into an offscreen buffer and upscaled once
by a whole number, with smoothing off. Fractional device pixel ratios are floored
for the same reason. `docs/new_tiles.md` is explicit that this art crawls at
fractional zoom.

**The UI whispers.** Nothing on screen announces itself: no banners, no boxes
round the numbers, no checklist of instructions (`src/ui/ui.js` states the rule
at the top). What the game has to say it says once, quietly, as near the thing
as it can: a place's name rises from the hex you found it on; what you gathered
rises from your head; anything else is one plain line bottom-left that fades.
The corners hold two thin bars and the moon. Each opens when you point at it (or tap it) to give the numbers, and
the skills. They speak first only when it
matters: a bar pulses when it runs low, a menu button keeps its name beside it until you
have opened it once, and a raid night darkens the edges of the screen.

**Lakes and reeds.** Lakes sit at the level of the ground they are in, not at
the bottom of the world, and the ring of ground round each is eased to within a
step of the water. Reeds and clay want exactly that: a shore no more than one
level over the water beside it (`harvests.js: waterside`). So they are found
round lakes and along streams, and not on the lip of the river gorge. One lake
is always put a short walk from where you start.

**Where things come from.** Ten raw materials are inputs to recipes and the
output of none, so the world supplies them. `src/game/harvests.js` binds every
harvest to terrain and is the one place that decides what a hex is worth walking
to. Harvests spend the world: woods fell to bare floor, cliffs mine down until
they can be climbed, veins run out.

**The river.** It divides the board and is meant to. The far bank, where the
raider camps are, waits on a boat (woodworking 4, or bought from fishers) or a
bridge (woodworking 5, three planks a hex). The generator therefore puts the spawn
and every village on the near one. Raiders cross on rafts, slowly, and only at
the crossings the generator marks (`worldgen.js: placeCrossings`) or over a
bridge of yours, so a raid has a route and a defence has somewhere to stand.

**Bridges.** A deck rests on its lower bank rather than on the water, on
trestles, so a hex under a bridge has two heights: the water's (`heightAt`)
and the one you walk at (`surfaceAt`). Anything that puts a figure on the map
asks the second.

**The mountains.** Base terrain gets its own low ceiling (`baseHeight`) and the
massifs get the rest, up to 20 levels — the split the old three.js generator used,
and the reason its worlds were rolling country with real mountains in them rather
than uniform noise nobody could cross. The two barriers that fall out of that are
not treated alike. Low ground cut off by a step or two is an accident of the
noise and gets a staircase; high ground ringed by a sheer face is left standing,
because those plateaus are ladder country (woodworking 3) and carving a way up
would throw away the reason to build one. Ramping therefore stops at
`rampCeiling`, and `tests/worldgen.test.mjs` holds both halves of that: nothing
low is ever walled off, and something high always is.

## Free-resource mode

A testing switch: the toggle under **Game → Testing**. It turns
off every *cost* — materials, tools, skill levels, `needs` gates, energy, gold,
rental fees — and not one *rule*. Harvests still only work on the terrain they
belong to, buildings still need legal ground, cliffs still have to be climbed,
the river still has to be crossed, and felling a wood still uses it up. XP is
still awarded, so you level up as you go.

It is one flag on the state, read through `isFree` in `src/game/state.js`, so it
saves and loads with the game and there is exactly one thing to grep for. The
HUD says `FREE RESOURCES` while it is on, because nothing is more confusing than
wondering why a recipe you have no materials for is green.

The one cost it keeps is a full pack: free mode would otherwise drop what you
just made without saying so.

## Placeholder art

The asset set covers terrain, paths, shorelines and crops. It has no characters
and no buildings, so the player and every structure are drawn procedurally in the
tile palette's idiom — dark outline, light from the top left. Swapping in real
sprites means replacing `drawPawn` in `src/game/player.js` and `drawStructure` in
`src/render/structures.js`, and nothing else.

Item icons use SWEETIE-16, which shares no colours with the tiles, so they appear
only on UI panels and never on the map.

## Tests

No framework — `tests/_harness.mjs` is thirty lines.

| suite | what it pins down |
|---|---|
| `hexgrid` | the lattice tiles the plane, neighbours are reciprocal at both parities, picking prefers the column in front |
| `autotile` | all 64 masks land on real art; path coverage matches what `docs/new_tiles.md` measured |
| `decor` | the prop index still describes the sheet, and the game only asks for sprites it has |
| `lighting` | the height curve is monotonic, clamped, and centred where the ground actually is |
| `worldgen` | determinism, a walkable low country, a height for each length of ladder, peaks reach 20 |
| `pathfinding` | climb 1 / drop 2, ladders, bridges, and every returned step is legal |
| `laws` | the design notes as law: every item has a source and a use, no two routes alike, two keys to every gate, no first tool a dead end, nothing sold back at a profit |
| `fight` | no dice, the number on a hex is what it costs, each weapon does its own thing, looking beats swinging |
| `rules` | fires, first tools, skills, the farm, villages, raids, what the row offers, and twelve days on each path |
| `keep_online` | the second copy of a kept game, when the page has somewhere to put one |
| `save` | a save restores the world you left, not the world the seed would generate |
| `freemode` | the testing switch lifts every cost and not one rule |

## The art pipeline

Unchanged, and still the way to regenerate the assets:

```
node tools/generate_icons.js          # validate + write icons/
node tools/generate_tiles.js          # validate + write tiles/
node tools/newtiles_index.js --json   # derive the autotile tables
node tools/newtiles_gen.js            # generate matching extra terrain
node tools/newtiles_map.js out.png mixed 4
node tools/decor_index.js --json      # derive the decor sprite boxes
node tools/to_json.js                 # rewrite data/game_data.json
```

See `docs/icon_pipeline.md`, `docs/tile_pipeline.md`, `docs/new_tiles.md` and
`docs/decor.md` — `new_tiles.md` is the reference for anything that touches how
tiles are drawn.

## Known gaps

- No friends: `src/net` belongs to the released rules and was left out.
- No saving to a file. The game keeps itself in the browser, and beside the page when it
  is published on claude.ai.
- The new pictures (old places, beasts, crops, a few icons) are drawn in code in the
  game's palette, like the rest of the placeholder art.
