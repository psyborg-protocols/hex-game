// tuning.js
// The numbers the simulated games (tools/play.mjs) are allowed to move. What a
// thing *is* lives in data/game_data.js; how quick, how likely and how much is here.

export const TUNING = {
  // ------------------------------------------------------------- learning
  xpCurve: [10, 28, 55, 95, 150],       // to reach 1, 2, 3, 4, 5
  mindCurve: [14, 130, 145, 160, 175],  // quick to open, and then the slowest of the five
  repeat: [1, 0.75, 0.55, 0.4, 0.3, 0.2],   // what the nth making of one thing teaches
  gatherTeaches: [1, 1, 0.5, 0.25, 0.15, 0.1],  // what plain gathering teaches at each level

  // ---------------------------------------------------------------- finds
  look: 0.42,             // the share of a hex's hidden finds a first look shows
  readLand: 0.05,         // Read the Land itself...
  lookPerMind: 0.12,      // ...and each level of Mind after it
  lookMost: 0.95,
  again: 0.08,            // what coming back on another day adds
  highGround: 0.5,        // a look from a height is worth this much of one on the spot
  scarce: 0.35,           // the two scarce kinds of find in a world
  plenty: 1.6,            // and the plentiful one

  // ----------------------------------------------------------------- Mind
  mindPerHex: 0.2,        // standing on a hex and looking
  mindFromHeight: 0.06,   // each hex first seen from a height
  mindPerFind: 0.2,       // each hidden thing found by hand
  mindPerFirst: 1.5,        // anything at all, done for the first time

  // ----------------------------------------------------------------- tools
  taughtGrade: 2, taughtCap: 4, ownCap: 8, boughtGrade: 4,
  failAt0: 0.5, failPerGrade: 0.13,       // the chance a tool you are working out breaks in your hands
  axeBreak: 0.40, axeBreakPer: 0.035, axeStrokes: 2, axeStrokesPer: 0.5,
  axeHeadLost: 0.6, axeHeadLostPer: 0.06, // when it breaks, the chance the head is lost with it; less for a better one
  hammerBreak: 0.20, hammerBreakPer: 0.02,
  knifeEdge: 6, knifeEdgePer: 1.25,       // how many jobs an edge lasts before the knife is dull; more, the better you know it
  dullOpen: 3,            // what a dull knife does to something open (a keen one: ITEMS.bone_knife)
  knifeThrift: 5,         // from this grade, one hide more from anything bigger than a rabbit
  sharpenCost: 0.5,
  edgeTeaches: 4,           // stonework learnt by grinding an edge, the first times
  whetstone: 0.75,        // breaking chances with a whetstone in the pack; a knife's edge lasts as much longer
  crackAt0: 0.45, crackPerLevel: 0.12,    // a pot or a batch of bricks spoiling in a fire
  greenTongsUses: 3,

  // ---------------------------------------------------------------- fires
  campfireTurns: 14, logTurns: 24, branchTurns: 6, hearthMost: 240,
  restEnergy: 4, restWarm: 6,             // energy a turn of rest gives back, and by a fire or at home
  crackRockTurns: 4, crackedStone: 4, crackedOre: 2,
  lightSeen: 7,           // how far off a fire at night is seen

  // --------------------------------------------------------------- raids
  raidBase: 0.5, raidPerMoon: 1.6, raidMost: 8, campGrowsEvery: 1,
  foeHexesPerTurn: 5,

  // ------------------------------------------------------ a cold night (sleep.js)
  cold: 0.07,             // the chance each turn that the cold takes a heart, asleep in the open in the valley
  coldPerHeight: 0.022,   // more for every level above the valley floor (2)
  coldFar: 0.02,          // and a little more across the river
  coldMost: 0.30, coldHearts: 3,          // and never more hearts than this in a night

  // ------------------------------------------------- the thief (bandit.js)
  banditNights: [0, 0, 0.35, 0.6, 0.75],  // the chance he finds you outside, by the night of the moon
  banditFire: 0.15,       // more, if there is a fire to see you by
  banditTent: 0.5,        // less, in a tent
  banditTrees: 0.5,       // and less among trees, in the dark
  banditWake: [0.10, 0.25, 0.42, 0.60, 0.78, 0.95],  // the chance you wake, by your Mind
  banditOff: 0.35,        // and the chance that he is already running when you do
  // Fighters who came to help: what one wants for another day, and how much more the day after that.
  fighterGold: 3, fighterFood: 4, fighterMore: 2,
  fighterAlone: 1,        // what a blow of theirs does with you nowhere near (2 beside you)
  fighterWarn: 6,         // hours before they go that they say so
  swarmEvening: 0.85, swarmDay: 0.45,   // catching wild bees with them all at home, and with half of them out
  banditCart: 0.5,        // the same chances again, by half, for a cart left standing out in the open
  banditDog: 0.10,        // and a little more if there is a dog beside you
  banditCoin: 12, banditWorth: 24,        // the most coin he takes (a third of it, if less), and the most in goods
};
