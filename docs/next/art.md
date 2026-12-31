# Drawing for this game

What was learnt from the artist's own sheets (`new_tiles/`, `decor/Decor.png`) and from reading how
pixel artists teach shading. Everything the update adds is held to it.

## The rules

1. **The silhouette first.** Fill it with one colour. If it cannot be told what it is, no shading will
   say. A mine is a hole in a cliff, not a tent of rock; a boar is all shoulder; a deer is legs.
2. **Light from the top left**, always, and nothing lit from anywhere else. Not from the middle: a shape
   that is pale inside and dark all round its edge ("pillow shading") has no light on it at all.
3. **Three close tones a material**, sometimes four. The sheets never jump from near white to near black
   in one plank. The step between tones is small, and the shade is a **different colour**, not the same
   one with black in it: stone goes to mauve, wood to red-brown, leaves to olive.
4. **The outline is the thing's own dark.** Dark slate round stone, dark brown round wood, dark olive
   round leaves. Ink is for holes you could fall into: a mine's mouth, a doorway, the inside of an oven.
5. **Clusters, not dots.** A pixel alone is noise, unless it is an eye or a spark. No stripes that follow
   the outline (banding), no chequers to blend two tones.
6. **One shadow on the ground**: `rgba(100, 0, 56, 0.2)`, flat, a little to the right, as in Decor.png.
7. **His scale.** A hut is 20 wide and 22 high, a bush 12, an oak 22. Whatever stands beside one has to
   make sense beside it: a tent is smaller than a hut, a house is one storey taller.
8. **Lit with its ground.** The tiles are paler the higher they are, and the trees with them; so is
   everything here that is part of the land.

## How it is made

`tools/art/palette.mjs` has a letter for every colour, each picked out of his sheets. `tools/art/*.mjs`
paint with those letters, mostly a row of text to a row of pixels, so a sprite can be read and changed
in the file. `node tools/build_art.mjs` packs them into `decor/Works.png` with `decor/works.json`, and
`src/render/works.js` draws from it. Only what moves is drawn in code, over the top: a flame, smoke,
bees, the lamp by the mine, eyes in the cave.

The two ends of the broken bridge are cut from his own bridge sheet and weathered
(`tools/art/broken.mjs`), so what is broken is plainly the thing you will be mending.

The item icons keep to their own older convention (16 by 16, sixteen colours, an ink line round them),
because they sit in rows with the ones that were there before.
