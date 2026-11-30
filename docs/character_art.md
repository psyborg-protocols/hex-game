# Character art: the hooded traveller

The player sprite lives in `src/render/player_sprite.js`. It is about 17px tall at 1x and is shown at 3x in game. It is the hooded figure from before the Wanderer (git `ec9bd62`), redrawn for the hex grid's six directions. These rules keep it, and any character drawn later, in the same style.

## Rules

1. **Blocky, not round.** The head is a six-wide box with straight sides and a full ink line under it, sitting square on the shoulders. The body is a straight eight-wide box. Nothing flares out much: the only extra is a pixel of cloak trailing behind in the north-east and north-west views, and a one-pixel flick of the hem on each footfall.
2. **A peak, off-centre.** From the side the hood's peak sits at the back, as in the original. From the front and back it stands on one corner and slopes away on the other, so the hood never reads as a round cap; that taller corner still loses its outer corner pixel.
3. **One ink line.** Everything is closed in the same dark ink (`#1b1420`). The cloak is the player's colour (`CLOAK_COLORS`) in four tones lit from the top left; gold trims the hem and the clasp.
4. **Short legs, a pixel apart.** Two stubby legs, two pixels wide and one pixel of ground between them. Boots are leather; without them, dark wraps.
5. **The face says which way.** Front: two eyes. Three-quarters: the face shifted to the way they are facing, one eye, the hood bulging behind. From behind: all hood, a collar of what is worn underneath, and a sliver of cheek in three-quarters.
6. **Things move on their own beat.** The walking stick walks like a staff: planted for most of each stride, then one quick lift and swing forward, sliding back while planted as the body passes it. It never just bobs with the body.

## Directions

- Four views are authored (`s`, `se`, `ne`, `n`); `sw` and `nw` are `se` and `ne` mirrored about the figure's centre line, so turning never shifts it a pixel.
- `Player.faceToward` sets `dir6`. On a walk it looks a step further down the route than the next hex and holds its heading until a turn is clearly better (`dirToward`'s stickiness): a route across hexes zig-zags, and facing each hex would flip the figure every step. Ties face the viewer.
- On a ladder the climber faces the cliff: the way they go when climbing up, back toward it when climbing down (`Player.climbDir`).

## Poses and moods

- **Standing:** a breath (a long hold, a short dip), a blink every few seconds, and now and then the head turns to glance aside.
- **Walking:** four frames. From the front and back, each foot lifts in turn; three-quarters, the feet step a pixel apart. The body rises a pixel on the passing frames.
- **Work:** chop, mine and attack swing in three keys (wind-up, strike with a pale smear, follow-through) with chips or sparks; building is two taps, the hammer raised on a sleeved arm then brought down; foraging is a crouch and a reach.
- **Sitting:** a shorter version of the standing box, boots peeking out, the stick laid down beside.
- **Asleep:** lying on the side, no bedroll, nothing moving but the Z's. The hood comes down over the face, further at the crown end, leaving one shut eye and the chin.
- **Climbing:** hand over hand in every direction, one arm high while the opposite knee lifts; what was in the hand is slung behind.
- **Rowing:** sitting up in the boat, shoulders above the side.
- **Moods** (`Player.playEmote`): eat (a berry to the mouth), wave (coming into a village), cheer (a hop when a skill goes up), hurt (a pale flash and a flinch), die (kneel, then fall, held until you get up). The game plays them from what happens: health dropping, energy coming back while awake, a level gained.
- **Without a cloak** the traveller wears an undyed wool hood and cloak; a bought cloak dyes it the player's colour.

## How it's built

- Body parts are pixel grids, one letter per pixel, `.` for empty, drawn at `(x0, y0)` from the feet. Letters: `k` ink, `h l m s` cloak tones, `g G` gold, `F f` skin, `e` eye, `t T` what shows under the cloak, `B b q` feet.
- Held items are authored once, upright, with a grip cell; `rotateItem` turns them for swings.
- `demos/hooded/` has a gallery of every move in every direction, and a page that plays the game with a panel to trigger each move.

## Preview

Render a contact sheet with any 2D-context shim (see `tests/player_sprite.test.mjs` for a minimal mock) and look at it at 3x as well as zoomed in. A sprite that only looks good at 10x is not done.
