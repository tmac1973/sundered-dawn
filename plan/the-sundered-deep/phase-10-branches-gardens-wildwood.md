# Phase 10 — Bone Gardens and Fae Wildwood

**Depends on:** 01, 02, 03, 04, 06, 07, 08, 09 · **Enables:** 11, 12

## Goal
Add the last two branches. A run now contains 4 of 6.

## Files touched
- `src/branches.js`, `src/layouts.js`, `src/vaults.js`, `src/traits.js` — content.
- `src/game.js`, `src/view.js`, `src/tiles.js`, `src/ui.js` — graves and illusions.
- `tools/bot.mjs`, `assets/sprites/`, `src/sprites.js`, `test/*.mjs`.

## Steps
1. **The Bone Gardens.** Layouts for floors 1 and 2: `terraces` then `ring`. `terraces` has stepped plots, hedges of bone and grave rows. A grave opens when a living creature dies within 4 tiles, and one undead rises; each grave opens once. Monsters: Gravedigger, Bone Hydra, Mourner (drains), Ossuary Guard, Carrion Flock, Pale Gardener (raises the dead). Guardian: **The Last Gardener**, who heals 2 health each turn for every open grave, up to 10 graves. Artifacts: **Reaper's Due** (sarissa +6, vampiric), **Shroud of Petals** (robe +6, drain resistance 1, regeneration +3), **Wreath of the Quiet** (great helm +4, stealth +8, Int +4).
2. **The Fae Wildwood.** Layouts for floors 1 and 2: `wildwood` then `forest`. `wildwood` has open ground, glades and brooks, with no straight walls. Monsters: Thornling (pack), Will-o'-Wisp (leads you away), Dryad (roots you), Glamour Fox (makes 2 false copies), Moon Stag (charges), Fae Knight (blinks). False copies die at the first hit, deal no damage and give no experience. Guardian: **The Lady Under Leaves**, who changes places with her images; only the true one casts a shadow. Artifacts: **Thornsong** (longbow +6, venom, shots root for 1 turn), **Cloak of Seeming** (leather armour +6, evasion +5; 15% of attacks hit a false image), **Foxfire Knives** (throwing knives +7, flaming, hit two targets).
3. **Fairness.** The shadow clue is drawn at every zoom level and is also given by the look command, so it does not depend on eyesight alone.
4. **Roles:** Flock, Thornling swarm; Mourner, Pale Gardener, Wisp, Dryad caster; Glamour Fox, Moon Stag, Fae Knight fast; Bone Hydra brute; Ossuary Guard guard; Gravedigger plain.
5. **Vaults.** 4 new vaults, 2 for each branch. The total is then 30.
6. **Bot.** It treats a false copy like any enemy.

## Build gate
`npm test`, `npm run balance:check`, and `npm run balance:deep` with 2–10% success.

## Test plan
- Over 200 seeds each branch appears in 55–80% of runs.
- 1,000 floors of each layout: joined, and the rune is reachable.
- A grave opens once only. False copies give no experience and no items.
- In the browser: beat one Wildwood encounter with copies.

## Commit
`feat: the Bone Gardens and the Fae Wildwood`

## Rollback
Revert the commit. New games return to 4 fixed branches; saves inside these branches cannot continue.
