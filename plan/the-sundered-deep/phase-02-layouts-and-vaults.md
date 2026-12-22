# Phase 02 — New layouts and vaults

**Depends on:** 01 · **Enables:** 07, 08, 09, 10, 12

## Goal
Give floors 1–9 many more shapes: 8 new layout types and the first 18 hand-made vaults. Six of the vaults are also marked for the Deep, which phase 07 builds. Floor 10 keeps its throne layout.

## Files touched
- `src/layouts.js` — new; holds all layout functions, including the four that move out of `src/dungeon.js`.
- `src/vaults.js` — new; vault maps and their rules.
- `src/dungeon.js` — layout registry, style order, vault placement.
- `src/data.js` — new `gens` lists for the five themes.
- `src/game.js` — `stock()` places the contents of vaults.
- `index.html`, `tools/load.mjs` — load the two new files.
- `test/dungeon.test.mjs` — connectivity and variety tests.

## Steps
1. **Registry.** `DC.LAYOUTS[id] = (t, R, theme) => ({ rooms, extra })`. Move `rooms`, `halls`, `cave`, `mixed` and `throne` into it unchanged.
2. **New layouts:**
   - `maze` — wide-corridor maze with dead ends removed until at most 8 remain, and 4–6 small rooms.
   - `islands` — land masses in deep liquid, joined by bridges two tiles wide.
   - `ring` — two concentric loops with rooms between them and 4–6 cross links.
   - `greathall` — one very large pillared hall with side chambers.
   - `river` — a winding channel splits the map; 3–4 bridges cross it, and each bank uses `rooms` or `cave`.
   - `forest` — open ground with scattered `PILLAR` trunks in clumps and clearings.
   - `shards` — 6–9 angular pieces separated by walls, joined by short narrow links.
   - `blocks` — a street grid of rectangular buildings with doors and inner rooms.
3. **Theme lists.** Cellars: `rooms, halls, maze, blocks`. Warrens: `cave, mixed, forest, river`. Crypts: `halls, ring, islands, greathall`. Emberforge: `mixed, cave, river, shards`. Palace floor 9: `greathall, ring, halls`.
4. **Style order.** `DC.styleFor(seed, place)` walks the floors in order and never picks the style of the floor before it. It depends only on the seed, not on the floors visited. A failed attempt keeps the same style.
5. **Vault format.** `{ id, map: [strings], places: [theme or branch ids], danger: [min, max], weight, once, mons, loot }`. Map letters: `#` wall, `.` floor, `+` door, `~` liquid, `P` pillar, `M` monster, `$` item, `C` chest, `A` altar, `?` keep what is there. Vaults may rotate and mirror.
6. **Placement.** After the layout and before the lakes, place 1–2 vaults per floor. Use `tryPlace` logic: keep a vault only if every walkable tile stays joined. If no position works in 40 tries, skip the vault.
7. **First 18 vaults:** six of them (2 treasure rooms, 2 dens, 1 ambush, 1 scenic) have the place tag `deep` and a danger range up to 15. The list is 5 treasure rooms with guards, 4 monster dens, 3 shrines with an altar, 3 ambush rooms, 3 scenic rooms. Floors 10, 15 and rune floors take no random vaults. A shrine vault replaces the normal altar roll of its floor. Vault monsters count towards the normal number for the floor, and vault loot replaces normal drops, so total danger and loot stay level.

## Build gate
`npm test` and `npm run balance:check`

## Test plan
- 1,000 floors of each layout type: all walkable tiles joined, border closed, and stairs at least 15 steps apart.
- 200 seeds: no two neighbouring floors share a style, and every style and vault appears at least once.
- In the browser: look at each new layout once at normal zoom and on the minimap.

## Commit
`feat: eight new floor layouts and the first vaults`

## Rollback
Revert the commit. Saves still load, because visited floors are stored whole.
