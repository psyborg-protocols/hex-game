// palette.mjs — every colour the new pieces may use, one letter each.
//
// Nearly all of them are picked off the artist's own sheets (the sheet is named
// beside each ramp), so that a rock here is the same rock as decor/Decor.png's.
// A ramp runs dark to light and turns as it goes: shadows lean violet, lights
// lean yellow. Neighbours in a ramp are close; the only hard step is the outline.

export const PAL = {
  // Stone: Tiles_Stony and the boulders in Decor.png. 3 is the mauve they put in the shade.
  0: '#4d4e5b', 1: '#606479', 2: '#787c96', 3: '#8885a6', 4: '#8a8ea8', 5: '#969cbc', 6: '#a1a6c3', 7: '#b7bdd4',
  // Wood: Tiles_Bridge, and the trunks and logs in Decor.png.
  a: '#482a20', b: '#5c2e18', c: '#763e22', d: '#924f2c', e: '#a75f3d', f: '#b26a42', g: '#c27a4c', h: '#d39a70', i: '#e6bd92',
  // Weathered wood: the same, half way to stone.
  A: '#443a3f', B: '#5d5054', C: '#7b6c6c', D: '#968782', E: '#b0a299',
  // Leaves: Decor.png, dark to light. w is the grass itself.
  q: '#41480c', r: '#525a14', s: '#5f6219', t: '#727426', u: '#7d882b', v: '#939d46', w: '#a2b32d', x: '#68882b', y: '#5f7426',
  // The dark inside a hole.
  X: '#17121d', Y: '#241d2c', Z: '#372d3d',
  // Iron, and rust.
  I: '#3b3c4b', J: '#5e6279', K: '#8c92ac', L: '#c5ccdd',
  R: '#703b1f', S: '#964c29', T: '#c06b3c', U: '#e39a62',
  // Fire and lamplight.
  F: '#904110', G: '#cf5308', H: '#f08a2c', M: '#ffc25a', N: '#fff0b8',
  // Thatch and straw: Tiles_Steppes.
  O: '#826b47', P: '#a89244', Q: '#c8b65c', V: '#ded07e',
  // Plaster, bone and cloth: the pale end of the tan bank.
  j: '#8f7f78', k: '#b7a596', l: '#d6c6ae', m: '#ece0c8', n: '#fbf4e2',
  // Fur and hide.
  o: '#3c2418', p: '#6b4229',
  // Fired brick: the lake shore's reds.
  W: '#8a4128', z: '#d08058',
  // Pumpkin, and a hen's comb.
  '!': '#904110', '@': '#cf5308', '#': '#e56f29', $: '#f7a14e', '%': '#c23a22',
  // Trodden earth: Tiles_ForestFloor and the paths.
  '(': '#7c5634', ')': '#966a40', '[': '#a37446', ']': '#b98a56', '{': '#cfa56c',
  // Roofs, the game's own: slate, and thatch (PAL in render/structures.js), each with a line of its own dark.
  '-': '#35414f', '+': '#46576b', '=': '#687f96', '<': '#94acc2', '>': '#b8cde0',
  '?': '#5e3f16', ':': '#8d6526', ';': '#c4963e', ',': '#e5c165', '|': '#f3d884',
  // Water and glow.
  '~': '#8e9eee', '^': '#c3ccfa', '*': '#73eff7', '&': '#d6fbff',
};
/** The shadow under everything in Decor.png: one colour, one strength. */
export const SHADE = [100, 0, 56, 51];
