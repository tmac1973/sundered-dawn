# Phase 08 — Branch system, Weeping Hive and Rimeglass Deep

**Depends on:** 01, 02, 03, 04, 06, 07 · **Enables:** 09, 10, 11, 12

## Goal
Build the branch system and prove it with the first two branches. Runes start to matter.

## Files touched
- `src/branches.js` — new; one entry for each branch: name, theme, layouts, monsters, guardian, rune, artifacts, vaults.
- `src/dungeon.js`, `src/layouts.js` — branch entrances, ice tile, `cells` and `icecave` layouts, two rune floors.
- `src/vaults.js` — 4 branch vaults.
- `src/game.js`, `src/traits.js` — runes, sliding, guardians.
- `src/ui.js`, `src/view.js`, `src/tiles.js` — entrance tiles, rune display, dungeon overview (`D`), travel between floors.
- `tools/bot.mjs`, `assets/sprites/`, `src/sprites.js`, `index.html`, `tools/load.mjs`, `test/*.mjs`.

## Steps
1. **Selection.** At game start pick `min(4, branches that exist)` branches and give each a different floor from 11 to 14. Set `needs = min(3, branches in the run)`: 2 in this phase. The rule needs no change when more branches arrive.
2. **Entrances.** `T.BRANCH` is an exit with `dir: 'branch'`, at least 10 steps from both stairs. The first visit to a floor names the branch: "You smell honey and rot. The Weeping Hive opens here."
3. **Danger.** Branch floor *n*, entered from main floor *e*, has danger *e + n*, so 12 to 17. Branch monsters have no fixed range: they use the phase 04 stat table with the danger of their floor. Guardians have hit dice *e* + 6 (17 to 20), AC 12 and EV 12. Their base health is 200 and base damage 22 for an entrance on floor 11, plus 8% health and 6% damage for each floor after 11. So every guardian stays weaker than the Eclipse. A guardian's own trick is in its entry. The danger cap of a branch floor is its own danger.
4. **Rune floors.** The third floor has a designed layout with random details. The rune lies behind the guardian and can be taken only after its death. The rune chamber has `T.SEALED` walls and one sealed door. The door opens for good when the guardian dies from any cause, and the save keeps that state. Blink and teleport cannot reach the chamber until then. The first pickup of each rune gives 1,500 score.
5. **Artifacts.** Each branch owns 3 fixed artifacts. The seed picks 2 of them for the run: one drops from the guardian, and one lies in a branch vault on floor 1 or 2. If no vault fits by floor 2, a chest on floor 2 holds it.
   Each branch also has two layouts, its own and one from phase 02, Its own layout is always floor 1, and the other is always floor 2, so no floor repeats the layout of its neighbour: Hive `cells` then `cave`; Rimeglass `icecave` then `islands`.
6. **The Weeping Hive.** Layout `cells`: wax chambers and tunnels. Monsters: Drone (swarm), Spitter (ranged poison), Nurse (heals), Honey Ooze (slows), Wasp Lancer (fast, charges), Larva Sac (bursts into drones). Guardian: **Queen Amberthrace**, who calls drones until her 3 sacs are destroyed. Artifacts: **Stinger of Amberthrace** (stiletto +6, venom, hits always poison), **Waxen Aegis** (kite shield +5, poison resistance 2), **Royal Jelly** (amulet, regeneration +4, health +20).
7. **The Rimeglass Deep.** Layout `icecave` with `T.ICE`: a move on ice goes on in the same direction until something stops you; monsters that belong here do not slide. There is no ice on exits, the rune tile, doorways or the tiles beside them. Monsters: Ice Imp, Glass Wolf (pack), Frost Giant, Snowblind Seer (slows), Rime Wraith (current sprite), Frozen Sleeper (wakes when near). Guardian: **Old Father Hoar**, who refreezes the floor and throws walls of ice that melt after 10 turns. New ice follows the same no-ice rule, ice walls never close the last route, and the first ice pattern returns when he dies. Artifacts: **Hoarfang** (broad axe +6, freezing, slows for 3 turns), **Mantle of the Long Night** (robe +5, cold resistance 2, stealth +6), **Ring of Still Water** (mana +12, spell power +15, no sliding).
8. **Roles** (phase 04 stat table): Drone, Ice Imp, Glass Wolf swarm; Spitter, Nurse, Seer, Rime Wraith caster; Wasp Lancer fast; Honey Ooze, Frost Giant brute; Frozen Sleeper guard. A Larva Sac cannot move or attack.
9. **Overview screen.** `D` lists known places, runes, altars and named monsters seen. A click or key travels to a visited place, floor by floor, and stops when an enemy comes into view.
10. **Bot.** It enters a branch when found, leaves once it has the rune, and goes to floor 15 when it holds enough runes.

## Build gate
`npm test`, `npm run balance:check`, and `npm run balance:deep` with 3–15% success.

## Test plan
- 200 seeds: entrances are on different floors and reachable, and the danger numbers match the rule.
- 1,000 floors for each new layout and rune floor. On ice floors the test searches over real slide moves: from the entrance to the stairs, the guardian and the rune, and back again. The rune door opens after the guardian dies by the player, an ally or poison, and also after a save and load.
- Sliding never puts an actor in a wall, on another actor or in an endless loop, and never crosses deep liquid.
- A phase 07 save keeps `needs: 0` and can still be won.
- In the browser: finish one branch and see the rune counted at the door.

## Commit
`feat: branch system with the Weeping Hive and the Rimeglass Deep`

## Rollback
Revert the commit. New games fall back to a Deep with no runes; saves inside a branch cannot continue.
