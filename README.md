# Sundered Dawn

A turn-based dungeon crawler in the spirit of Dungeon Crawl Stone Soup. Go down ten
generated floors, kill Vorthas the Lich King, and take his key to the Sundered Deep. Win three runes from the
branches below, take the Orb from floor 15, and get it out again. Death is permanent.

## Play

Open `index.html` in a browser. There is nothing to install or build. Press `?` in the game for the keys;
`o` explores, `Tab` attacks, `>` goes down, `D` lists the places you know and takes you there. The game saves itself in the browser as you play.

Every new game has a new dungeon. Type a seed on the character screen to replay one. Choose Easy, Standard or Hard
there too. The floors keep their shape on every level, but the monsters and the treasure differ.

## Code

| File | What it holds |
| --- | --- |
| `src/data.js` | Races, backgrounds, items, spells, the monsters of floors 1-10, floor themes, places |
| `src/gods.js` | The ten gods and their powers |
| `src/traits.js` | Monster behaviour in small pieces, which monsters list in data |
| `src/mutations.js` | The gifts of the god Quillith |
| `src/uniques.js` | The 45 named monsters, the strength table for monsters, and who appears in a run |
| `src/deep.js` | Floors 11-15: monsters, the Eclipse, the rune door, the escape |
| `src/branches.js` | The six branches: monsters, guardians, artifacts, tides, traps, graves, false copies |
| `src/dungeon.js` | Seeded random numbers, the floor generator, line of sight |
| `src/layouts.js`, `src/branchmaps.js` | Floor layouts, shared ones and those of the branches |
| `src/vaults.js` | 30 small hand-made maps that are stamped into random floors |
| `src/game.js` | The rules. No drawing or input, so it runs in Node |
| `src/tiles.js` | Draws every floor, wall, door and liquid tile in code; recolours sprites |
| `src/tips.js` | What the tooltips say, and what a piece of gear would change |
| `src/view.js`, `src/ui.js` | The map and effects; screens, keys, mouse, sound, saving |
| `src/sprites.js` | Generated from `assets/sprites/`. Run `npm run sprites` after changing a PNG |

To add or remake a sprite, write its prompt in `assets/sprite-prompts.json`. Then run `npm run gen -- NAME`,
look at the pictures in `assets/candidates/`, choose one with `npm run gen -- --pick NAME 1`, and run
`npm run sprites`. This needs Python 3 with Pillow, and the image server (set `SPRITE_SERVER` if it is not compute2).

`npm test` runs the tests (Node 22 or later). A simple bot measures the difficulty:

| Command | What it measures |
| --- | --- |
| `npm run balance` | 240 new games. Where do they end? |
| `npm run balance:check` | 640 new games. Fails if floors 1-10 leave the agreed range |
| `npm run balance:standard`, `balance:hard` | The same for the harder levels, with a bot that dodges marked areas |
| `npm run balance:deep` | 240 strong characters that start on floor 11. Fails if more than 10% or fewer than 2% escape |
| `npm run balance:wide` | Every background with every race, from floor 11 |
| `npm run balance:gods` | 60 games for each god, from floor 11 |

Add `-- --diff=standard` or `-- --diff=hard` to the other commands to measure another level.

The last results are in `plan/the-sundered-deep/balance.md`. Difficulty is set by `hpScale` and `dmgScale` at the
top of `src/game.js`, and below floor 10 by `DC.statsFor` in `src/uniques.js`.
What Standard and Hard change is in `DC.DIFFICULTY` in `src/data.js`.
