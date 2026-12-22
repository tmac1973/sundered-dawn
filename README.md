# Sundered Dawn

A turn-based dungeon crawler in the spirit of Dungeon Crawl Stone Soup. Go down ten
generated floors, kill Vorthas the Lich King, and take the Orb. Death is permanent.

## Play

Open `index.html` in a browser. There is nothing to install or build. Press `?` in the game for the keys;
`o` explores, `Tab` attacks, `>` goes down. The game saves itself in the browser as you play.

Every new game has a new dungeon. Type a seed on the character screen to replay one.

## Code

| File | What it holds |
| --- | --- |
| `src/data.js` | All content: races, backgrounds, items, spells, monsters, gods, floor themes |
| `src/dungeon.js` | Seeded random numbers, floor layouts, line of sight |
| `src/game.js` | The rules. No drawing or input, so it runs in Node |
| `src/tiles.js` | Draws every floor, wall, door and liquid tile in code; recolours sprites |
| `src/view.js`, `src/ui.js` | The map and effects; screens, keys, mouse, sound, saving |
| `src/sprites.js` | Generated from `assets/sprites/`. Run `npm run sprites` after changing a PNG |

To add or remake a sprite, write its prompt in `assets/sprite-prompts.json`. Then run `npm run gen -- NAME`,
look at the pictures in `assets/candidates/`, choose one with `npm run gen -- --pick NAME 1`, and run
`npm run sprites`. This needs Python 3 with Pillow, and the image server (set `SPRITE_SERVER` if it is not compute2).

`npm test` runs the tests (Node 22 or later). `npm run balance` has a simple bot play 240 games and
reports where it dies. Difficulty is set by `hpScale` and `dmgScale` at the top of `src/game.js`.
