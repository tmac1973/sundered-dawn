# Phase 01 — Places, saves and faster checks

**Depends on:** nothing · **Enables:** 02, 04, 05, 06, 07, 08, 09, 10, 11, 12

## Goal
Replace the single floor number with named places, so that the dungeon can branch. Move saves to version 2. Make the balance bot run in parallel. The game plays exactly as before.

## Files touched
- `src/data.js` — add `DC.PLACES`; give each theme a `main` floor range.
- `src/dungeon.js` — `generate(gameSeed, place)`; levels return an `exits` list.
- `src/game.js` — place-based levels, run plan, save version 2.
- `src/ui.js`, `src/view.js` — read the place name and exits instead of `depth`, `up` and `down`.
- `tools/load.mjs` — new; imports every rules file in order. The bot and both tests use it.
- `tools/bot.mjs` — worker pool, fixed core set, Vorthas statistic.
- `test/dungeon.test.mjs`, `test/game.test.mjs` — use places; add save tests.

## Steps
1. **Place ids.** A place is a string: `main:1` to `main:10` now, `hive:2` and similar later. `DC.PLACES[branch] = { name, floors, theme(n), danger(plan, n) }`. For `main`, danger equals the floor number.
2. **Game state.** Add `g.place`. Key `g.levels` by place id. Make `g.depth` a getter that returns the danger number of the current place, so item and monster formulas keep working. Remove `depth` from the saved fields.
3. **Exits.** Each level has `exits: [{ at, to, dir }]`, with `dir` equal to `up` or `down`. `enter(place, from)` puts the player on the exit whose `to` is `from`. Remove `l.up` and `l.down`; add a helper `g.exit(dir)` for the stairs keys.
4. **Danger cap.** Replace every literal `10` that means "deepest floor" with one of two things. `dangerCap(place)` limits out-of-depth monsters: it is 10 on main floors 1–10, in every version of the game. `isThrone(place)` controls the altar and monster-count rules of floor 10. Later phases add caps for new places and never change the cap of floors 1–10.
5. **Run plan.** At game start, build `g.plan = { finale: 'floor10', branches: [], needs: 0, uniques: null }`. `uniques: null` means "use today's placement", so this phase changes no dungeon. Later choices use their own `Rng`, made from the seed. A game always finishes under the plan it started with. Later phases only add fields, and `Game.load` fills a missing field with the value that keeps the old behaviour.
6. **Saves.** Set `v: 2`. `Game.load` throws `OldSave` for `v: 1`. The title screen catches it, shows "This save is from an older version of the dungeon and cannot continue.", and offers a button that deletes it. It does not delete the save by itself.
7. **Bot.** Run games in `worker_threads`, with `min(8, cpus / 2)` workers. Keep the seed of each game equal to today's formula. The core set is the 8 races × the 10 original backgrounds × 3 seeds, written as a fixed list, so later backgrounds do not change the comparison. Report the share of games that reach floor 10 and the share that kill Vorthas.
8. Add `npm run balance:check`. It runs the core set and exits with an error when a share is outside 40–55% (floor 10) or 3–10% (Vorthas).

## Build gate
`npm test` and `npm run balance:check`

## Test plan
- The bot result for the core set is the same as the baseline: 15 of 240 kill Vorthas and 112 reach floor 10. The rules did not change, so the numbers must match exactly.
- A version 2 save round-trips on floor 3 and plays on identically. A version 1 save gives the message and no crash.
- In the browser: start a game, go down and up, save, reload and continue.

## Commit
`refactor: key levels by place, version saves, run the bot in parallel`

## Rollback
Revert the commit. Version 2 saves then fail to load, so do not leave this phase partly applied.
