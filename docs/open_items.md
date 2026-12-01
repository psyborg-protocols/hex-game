# Open items

Things agreed or noticed along the way that are waiting to be done. The big stages
(the Hearth, the Wall, the Wilds, production, multiplayer groundwork) are in
[production_plan.md](production_plan.md); this is the smaller list that falls out of day to
day work. Add to it when something is set aside, and strike it when it lands.

## Systems

- **Resource rarity rework.** How common each hidden resource is (berries, wild grain, herbs,
  flint, clay, fish), where it turns up, and how many can share one hex. A cap of two per hex
  was tried in the chapter 1 pass and removed: rarity should be set on purpose, not trimmed
  after the roll. The chances live in `HIDDEN` and `resourcesAt` in `src/game/discovery.js`.
- **Skills to level ten.** Jobs teach up to level three; the skill and item tree needs enough
  content to stretch every skill to ten, with the XP curve and recipe levels redrawn together.
- **The skill and craft tree** (chapter 1, 6.10). How the craft screen presents recipes and
  what each skill opens.
- **Recipes, less obtuse.** When recipes are redone, make what each one needs easier to read.
- **Knives.** Flint knives may not stay; rework knives with the tools.

## Writing

- **The writing review, chapter by chapter.** Chapter 1 (the opening and Stranded) is done.
  Chapter 2 (the first village) is under way in `docs/writing/02-first-village.md`. Still to
  come: the first night, the first raid, the homestead, the river, the Iron Age, the Reckoning,
  and the screens, menus and multiplayer (How to play among them).
- **Forage, twice.** Berries and wild grain are both called "Forage", so a hex with both shows
  two harvests with the same name.

## Screens

- **The workshop card** shows the job's name above your rank, just under the card's own title,
  so the name appears twice.
