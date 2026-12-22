# Phase 06 — New magic, weapons, amulets and the top tier

**Depends on:** 01, 03, 04, 05 · **Enables:** 07, 08, 09, 10, 12

## Goal
Give characters room to grow past floor 10, and add new ways to play: two spell schools, two weapon types and an equipment slot.

## Files touched
- `src/data.js` — skills, items, spells, races, backgrounds.
- `src/game.js` — spell effects, reach, thrown attacks, amulet slot.
- `src/gods.js` — Oru-Mai and Ashael react to the new schools.
- `src/ui.js` — slot in the bag, new backgrounds, spell window.
- `tools/bot.mjs`, `assets/sprites/`, `src/sprites.js`, `test/game.test.mjs`.

## Steps
1. **Skills.** Add `polearms`, `throwing`, `storm` and `summon`. `Game.load` gives them 0 in older saves. Racial aptitudes: elf +2 in both schools; minotaur −4 in both and +1 polearms; dwarf +1 throwing; ratkin +2 throwing; drakeling +2 storm; mycon +2 summoning; human through `all`; revenant 0 in all four.
2. **Fifth tier.** Add tier 4: skill 15, base failure 84, 13 mana.
   - Fire: **Sunfall** — a radius-3 blast after a one-turn delay.
   - Ice: **Absolute Zero** — freezes all in view for 3 turns, but not Vorthas, the Eclipse or a rune guardian. Named monsters are frozen for 1 turn.
   - Necromancy: **Lichdom** — for 20 turns, damage takes mana before health.
   - Arcane: **Sundering** — a beam that also destroys walls, but never the map border.
3. **Storm:** Spark (tier 0), Static Field (tier 1, shocks attackers), Chain Lightning (tier 2, moved from arcane), Thunderhead (tier 3, cloud that strikes for 6 turns), Tempest (tier 4, repeated strikes in view for 5 turns). Arcane gets **Force Lance** at tier 2: damage and knockback.
4. **Summoning:** Call Whelp, Spectral Blades, Call Warbear, Wild Pack, Avatar of the Deep. At most 6 summoned allies at once. Allies from spells, gods and raised corpses share this cap, and a new one replaces the oldest.
5. **Spell numbers** (p = spell power, in the form the game uses now):

   | Spell | Mana | Effect |
   | --- | --- | --- |
   | Sunfall | 13 | 6d(5 + p/5) fire, radius 3 |
   | Absolute Zero | 13 | 2d(4 + p/6) cold and frozen for 3 turns |
   | Lichdom | 13 | 20 turns |
   | Sundering | 13 | 7d(5 + p/5) arcane beam |
   | Force Lance | 5 | 3d(4 + p/6), pushes back 2 tiles |
   | Spark | 1 | 2d(3 + p/7) lightning |
   | Static Field | 3 | 15 turns; each melee attacker takes 1d(4 + p/5) |
   | Chain Lightning | 5 | as today |
   | Thunderhead | 9 | radius 2 for 6 turns, 2d(4 + p/6) each turn |
   | Tempest | 13 | 5 turns; two random enemies in view take 3d(5 + p/5) each turn |
   | Call Whelp | 2 | 1 ally, hit dice 2 + p/20, 30 turns |
   | Spectral Blades | 3 | 3 fast allies, hit dice 1 + p/25, 12 turns |
   | Call Warbear | 5 | 1 ally, hit dice 5 + p/15, 40 turns |
   | Wild Pack | 9 | 4 allies, hit dice 4 + p/18, 40 turns |
   | Avatar of the Deep | 13 | 1 ally, hit dice 10 + p/12, 30 turns |

6. **Backgrounds:** Stormcaller and Summoner, with the same skill totals as the other casters. In the god table, Stormcaller pairs with Ashael and Summoner with Oru-Mai.
7. **Polearms:** spear (tier 1), glaive (tier 4, two hands), sarissa (tier 7, two hands). They hit at exactly 1 or 2 tiles if the tile between is not a wall. `autofight` attacks from 2 tiles.
8. **Thrown weapons:** throwing knives (tier 1), hatchets (tier 4), javelins (tier 7). One hand, range 5, full damage in melee, and they return to the hand, so there is no ammunition. `fire` accepts any weapon with `range`; only bows keep the weak melee hit.
9. **Amulets:** new slot `amulet` with 8 kinds: warding, the healer, clarity, the leech, the archer, the beastmaster, the anchor (no knockback or forced teleport), last breath (prevents one death, then breaks). They appear from danger 4.
10. **Top tier.** 8 weapons, one for each weapon skill group (short, long, axes, maces, staves, bows, polearms, throwing), and 5 armour pieces, which start to drop at danger 11, so floors 1–10 are not affected. About 25% stronger than the current best.
11. **Balance.** Amulets take 30% of the current ring rate, so the number of items per floor does not change.

## Build gate
`npm test` and `npm run balance:check`

## Test plan
- Extend the "every potion, scroll, spell and ability runs" test to the new content.
- A spear hits at 2 tiles and not through a wall. A thrown hatchet needs no ammunition.
- A character from a phase 05 save that knew Chain Lightning loses it, because its school changed. The game then grants Storm skill equal to half its arcane skill, once.
- The bot plays 48 games with the two new backgrounds with no crash and no stuck game.

## Commit
`feat: storm and summoning magic, polearms, throwing, amulets, top gear tier`

## Rollback
Revert the commit. Saves with new items then fail to load, so revert only before release.
