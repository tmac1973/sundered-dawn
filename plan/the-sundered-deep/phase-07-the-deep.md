# Phase 07 — The Sundered Deep and the new ending

**Depends on:** 01, 02, 03, 04, 05, 06 · **Enables:** 08, 09, 10, 11, 12

## Goal
Open floors 11–15: the key, the sealed gate, the final boss, the Orb and the escape. Branches do not exist yet, so the Orb door needs 0 runes in this phase, and the full loop can already be won.

## Files touched
- `src/data.js` — Deep theme, 8 monsters, key item, danger caps for the new places.
- `src/dungeon.js`, `src/layouts.js`, `src/vaults.js` — gate, rune-door and sealed-wall tiles, floor-15 layout, vaults tagged `deep`.
- `src/traits.js` — the Eclipse and the hunters.
- `src/game.js` — key, gate, rune door, escape, victory, score.
- `src/tiles.js`, `src/view.js`, `src/ui.js` — new tiles, light effects, escape banner, texts.
- `tools/bot.mjs`, `tools/fixture.mjs` — bot goals and a floor-11 starting character.
- `assets/sprites/`, `src/sprites.js`, `test/*.mjs`.

## Steps
1. **Run plan.** New games get `finale: 'deep'`. A loaded game with `finale: 'floor10'` keeps the old ending on floor 10.
2. **Floor 10.** For `deep` games, the gate stands where the Orb stood. Vorthas drops the Jailer's Key when he dies for good. `T.GATE` works as stairs down once the player holds the key; without it, a message explains what is missing. The key, the runes and the Orb are run flags (`g.quest`), not bag items, so nothing can steal, drop or destroy them. The key lands on the nearest reachable dry tile.
3. **Main floors 11–15.** Extend `DC.PLACES.main` to 15 floors. Styles: `shards, islands, ring, maze, river`, and `eclipse` for floor 15. Lower floors use a paler, broken palette. Floors 11–14 take 1–2 vaults tagged `deep`. The danger cap of floors 11–15 is 15; floors 1–10 keep their cap of 10.
4. **Deep monsters** (danger): Hollow Pilgrim (11–13), Shard Hound (11–14, packs), Light-Eater (11–15, shortens sight), Unmade Knight (12–15), Gravity Wisp (12–16, pulls you), Mirror Shade (13–17, copies your weapon), Dawnless Choir (13–17, silences spells), Broken Colossus (14–17). Roles in the phase 04 stat table: Hound swarm; Wisp and Choir caster; Shade fast; Knight guard; Colossus brute. Values above 15 apply only inside branches, where Deep monsters are 25% of the random monsters. Golem, death knight, pit demon and rime wraith also appear on 11–13; this does not change floors 1–10.
5. **Rune door.** `T.RUNEDOOR` is solid and opaque. It opens for good on touch when `runes held >= plan.needs`. It is the only way into the boss hall. The hall uses `T.SEALED` walls, which no spell, beam, burrowing or phasing monster can pass. While the door is shut, the hall is not a target for blink, teleport, charge or summons.
6. **The Eclipse** (hit dice 22, 300 base health, AC 14, EV 12, damage 32). Phase 1: telegraphed beams along rows and columns. Phase 2, below 66%: sight drops to 4 tiles and it calls Light-Eaters. Phase 3, below 33%: it splits into 3 shards that must all fall within 12 turns, or the fallen ones return. Each shard has 25% of its full health. A beam deals 30% of the player's maximum health, less with AC. All large hits show their area 3 turns before.
7. **The Orb** lies behind the boss and can be taken only after its death. Taking it starts the escape.
8. **Escape.** Every 25 turns a **Dusk Hunter** arrives 8–12 steps from the player, at most 4 at a time (hit dice 13, 60 base health, AC 8, EV 14, damage 24, speed 110, no experience). Every 8 turns a 3×3 patch near the player shakes for 3 turns, then deals 15% of maximum health. No tile becomes blocked for good, so the player cannot be trapped. Stairs down, branch entrances and rests are refused. The player wins on going up through the gate from floor 11.
9. **Texts.** Change the title line, the welcome line, the help and the floor-10 speeches to fit the new story. Show "The Orb is yours. Run." with the floors left.
10. **Score.** 250 per danger level reached at the deepest point, plus 10,000 for the win and the existing speed bonus, with its limit raised to 30,000 turns.
11. **Bot.** Goals in order: explore, take the key, use the gate, open the rune door, kill the boss, take the Orb, climb.
12. **Fixture.** `fixture.mjs` builds a level-17 character from a seed: skills trained in the pattern of the background with the spells they allow, a god from a fixed rotation at 60 piety, the best of 12 gear rolls at danger 8–10, 4 mending potions and 6 other consumables. `npm run balance:deep` starts 240 of these on floor 11 (12 backgrounds × 20 seeds, races in rotation) with the gate open, and reports results for each floor.

## Build gate
`npm test`, `npm run balance:check`, and `npm run balance:deep`. In this phase the Orb should come out in 5–20% of the Deep games, because the runes and their rewards do not exist yet.

## Test plan
- The key drops exactly once, also when Vorthas dies to an ally or poison, or on a tile beside liquid.
- The gate refuses without the key. The rune door is the only way in, over 1,000 floor-15 maps. With the door shut, Sundering, blink, teleport, charge and Force Lance never put the player in the hall.
- The escape works from floor 15 to 11, and also after a save and load in the middle.
- A phase 06 save with `finale: 'floor10'` can still be won on floor 10.
- In the browser: play the ending from a fixture save.

## Commit
`feat: the Sundered Deep, the Eclipse and the escape`

## Rollback
Revert the commit. Games with `finale: 'deep'` then cannot continue, so revert only before release.
